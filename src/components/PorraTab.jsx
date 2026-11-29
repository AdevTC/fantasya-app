import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { db } from '../config/firebase';
import { useAuth } from '../hooks/useAuth';
import { doc, setDoc, collection, query, onSnapshot, serverTimestamp, updateDoc, arrayUnion } from 'firebase/firestore';
import toast from 'react-hot-toast';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import {
    DndContext,
    closestCenter,
    PointerSensor,
    TouchSensor,
    KeyboardSensor,
    useSensor,
    useSensors,
    DragOverlay,
} from '@dnd-kit/core';
import {
    arrayMove,
    SortableContext,
    useSortable,
    verticalListSortingStrategy,
    sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Send, Clock, Crown, GripVertical, Edit, Info } from './icons';
import LoadingSpinner from './LoadingSpinner';
import EmptyState from './EmptyState';
import Avatar from './Avatar';
import {
    calculatePorraWinner,
    toLocalInputValue,
    isPorraAcceptingPredictions,
    isPorraRevealed,
} from '../utils/porraUtils';

const RANK_CLASSES = { 1: 'rank rank-1', 2: 'rank rank-2', 3: 'rank rank-3' };

function useNow(intervalMs = 30000) {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const id = setInterval(() => setNow(new Date()), intervalMs);
        return () => clearInterval(id);
    }, [intervalMs]);
    return now;
}

function Countdown({ deadline, now }) {
    const ms = Math.max(0, deadline.getTime() - now.getTime());
    const days = Math.floor(ms / 86400000);
    const hours = Math.floor((ms % 86400000) / 3600000);
    const minutes = Math.floor((ms % 3600000) / 60000);
    const parts = [['días', days], ['horas', hours], ['min', minutes]];
    return (
        <div className="grid grid-cols-3 gap-2 text-center" aria-label={`Quedan ${days} días, ${hours} horas y ${minutes} minutos`}>
            {parts.map(([label, value]) => (
                <div key={label} className="sub py-2.5">
                    <p className="num text-3xl leading-none">{String(value).padStart(2, '0')}</p>
                    <p className="eyebrow mt-1">{label}</p>
                </div>
            ))}
        </div>
    );
}

const SortableItem = ({ id, member, index, overlay = false }) => {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging && !overlay ? 0.4 : 1,
    };
    const position = index + 1;
    return (
        <li ref={setNodeRef} style={style} className={`flex items-center gap-3 px-3 py-2.5 rounded-xl border bg-surface ${overlay ? 'shadow-xl' : ''}`}>
            <span className={RANK_CLASSES[position] || 'rank'}>{position}</span>
            <Avatar src={member?.photoURL} name={member?.teamName} size="sm" />
            <span className="font-bold text-fg truncate flex-1" title={member?.teamName}>{member?.teamName || 'Equipo'}</span>
            {member?.isPlaceholder && <span className="pill pill-muted">Sin cuenta</span>}
            <button
                type="button"
                {...attributes}
                {...listeners}
                className="icon-btn !w-9 !h-9 cursor-grab active:cursor-grabbing touch-none"
                aria-label={`Mover ${member?.teamName || 'equipo'} (posición ${position})`}
            >
                <GripVertical size={20} />
            </button>
        </li>
    );
};

export default function PorraTab({ league, season, roundsData, userRole }) {
    const { user } = useAuth();
    const userId = user?.uid;
    const isAdmin = userRole === 'admin';
    const now = useNow();
    const members = useMemo(() => season.members || {}, [season.members]);

    const rounds = useMemo(() => {
        const total = season.totalRounds || 38; // 38 jornadas por defecto, como en Admin
        const numbers = total > 0
            ? Array.from({ length: total }, (_, i) => i + 1)
            : roundsData.map((r) => r.roundNumber);
        return [...new Set(numbers)].sort((a, b) => a - b);
    }, [season.totalRounds, roundsData]);

    // Por defecto, la primera jornada sin resultados (la que viene).
    const defaultRound = useMemo(() => {
        if (season.currentRound) return season.currentRound;
        const played = new Set(roundsData.filter((r) => r.scores && Object.keys(r.scores).length).map((r) => r.roundNumber));
        return rounds.find((n) => !played.has(n)) ?? rounds[rounds.length - 1] ?? null;
    }, [season.currentRound, roundsData, rounds]);

    const [selectedRound, setSelectedRound] = useState(null);
    const roundNumber = selectedRound ?? defaultRound;

    const [porra, setPorra] = useState(undefined);
    const [deadlineInput, setDeadlineInput] = useState('');
    const [isEditingDeadline, setIsEditingDeadline] = useState(false);
    const [targetUid, setTargetUid] = useState(userId);
    const [ranking, setRanking] = useState([]);
    const [hasPrediction, setHasPrediction] = useState(false);
    const [predictionLoading, setPredictionLoading] = useState(true);
    const [winner, setWinner] = useState(null);
    const [saving, setSaving] = useState(false);
    const [activeId, setActiveId] = useState(null);

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
    );

    const porraRef = useMemo(
        () => (roundNumber ? doc(db, 'leagues', league.id, 'seasons', season.id, 'porra', `round_${roundNumber}`) : null),
        [league.id, season.id, roundNumber],
    );

    const alphabetical = useMemo(
        () => Object.keys(members).sort((a, b) => (members[a].teamName || '').localeCompare(members[b].teamName || '', 'es')),
        [members],
    );

    // Estado de la porra de la jornada.
    useEffect(() => {
        setPorra(undefined);
        setIsEditingDeadline(false);
        setTargetUid(userId);
        if (!porraRef) return undefined;
        return onSnapshot(porraRef, (snapshot) => {
            const data = snapshot.exists() ? snapshot.data() : { isOpen: false, deadline: null };
            setPorra(data);
        }, (error) => {
            console.error('Error al cargar la porra:', error);
            setPorra({ isOpen: false, deadline: null });
        });
    }, [porraRef, userId]);

    useEffect(() => {
        if (!isEditingDeadline) setDeadlineInput(toLocalInputValue(porra?.deadline));
    }, [porra?.deadline, isEditingDeadline]);

    // Predicción propia (o la del equipo que edita el admin).
    useEffect(() => {
        if (!porraRef || !targetUid) return undefined;
        setPredictionLoading(true);
        return onSnapshot(doc(porraRef, 'predictions', targetUid), (snapshot) => {
            const exists = snapshot.exists();
            const saved = exists ? (snapshot.data()?.ranking || []).filter((uid) => members[uid]) : [];
            const missing = alphabetical.filter((uid) => !saved.includes(uid));
            setHasPrediction(exists);
            setRanking([...saved, ...missing]);
            setPredictionLoading(false);
        }, (error) => {
            console.error('Error al cargar la predicción:', error);
            setHasPrediction(false);
            setRanking(alphabetical);
            setPredictionLoading(false);
        });
    }, [porraRef, targetUid, alphabetical]); // eslint-disable-line react-hooks/exhaustive-deps

    const results = roundsData.find((r) => r.roundNumber === roundNumber)?.scores || null;
    const hasResults = Boolean(results && Object.keys(results).length);
    const revealed = isPorraRevealed(porra, now);
    const accepting = isPorraAcceptingPredictions(porra, now);

    // Ganador: solo se pueden leer todas las porras cuando ya son públicas (o si eres admin).
    useEffect(() => {
        setWinner(null);
        if (!porraRef || !hasResults || !(revealed || isAdmin)) return undefined;
        return onSnapshot(query(collection(porraRef, 'predictions')), (snapshot) => {
            const all = {};
            snapshot.forEach((d) => { all[d.id] = d.data(); });
            setWinner(Object.keys(all).length ? calculatePorraWinner(all, results, members) : null);
        }, (error) => {
            console.error('Error al calcular el ganador:', error);
            setWinner(null);
        });
    }, [porraRef, hasResults, revealed, isAdmin, results, members]);

    const handleDragEnd = ({ active, over }) => {
        setActiveId(null);
        if (!over || active.id === over.id) return;
        setRanking((items) => {
            const from = items.indexOf(active.id);
            const to = items.indexOf(over.id);
            return from === -1 || to === -1 ? items : arrayMove(items, from, to);
        });
    };

    const run = async (task, success, failure) => {
        setSaving(true);
        try {
            await task();
            if (success) toast.success(success);
        } catch (error) {
            console.error(failure, error);
            toast.error(failure);
        } finally {
            setSaving(false);
        }
    };

    const parseDeadline = () => {
        const date = new Date(deadlineInput);
        if (!deadlineInput || Number.isNaN(date.getTime())) {
            toast.error('Pon una fecha y hora límite válidas.');
            return null;
        }
        return date;
    };

    const handleOpen = () => {
        const date = parseDeadline();
        if (!date) return;
        run(() => setDoc(porraRef, { isOpen: true, deadline: date, openedAt: serverTimestamp() }, { merge: true }),
            `Porra de la jornada ${roundNumber} abierta`, 'No se pudo abrir la porra.');
    };
    const handleClose = () => run(() => updateDoc(porraRef, { isOpen: false }), `Porra de la jornada ${roundNumber} cerrada`, 'No se pudo cerrar la porra.');
    const handleSaveDeadline = () => {
        const date = parseDeadline();
        if (!date) return;
        run(async () => {
            await updateDoc(porraRef, { deadline: date });
            setIsEditingDeadline(false);
        }, 'Plazo actualizado', 'No se pudo cambiar el plazo.');
    };

    const handleSubmit = () => {
        if (!accepting) {
            toast.error(porra?.isOpen ? 'El plazo ya ha terminado.' : 'La porra no está abierta.');
            return;
        }
        const wasExisting = hasPrediction;
        const forOther = targetUid !== userId;
        run(async () => {
            const target = members[targetUid];
            await setDoc(doc(porraRef, 'predictions', targetUid), {
                ranking,
                submittedAt: serverTimestamp(),
                username: target?.username || target?.teamName || 'Desconocido',
            }, { merge: true });
            // Registro público de quién ha enviado (sin su predicción).
            await updateDoc(porraRef, { submitted: arrayUnion(targetUid) }).catch((error) => {
                console.warn('No se pudo registrar el envío:', error);
            });
        }, forOther
            ? `Porra ${wasExisting ? 'actualizada' : 'enviada'} para ${members[targetUid]?.teamName}`
            : `Porra ${wasExisting ? 'actualizada' : 'enviada'}`,
        'No se pudo enviar la porra.');
    };

    if (rounds.length === 0) {
        return <EmptyState icon={Clock} title="Sin jornadas" description="Configura el número de jornadas de la temporada en Admin para poder abrir porras." />;
    }
    if (!userId || porra === undefined) return <LoadingSpinner text="Cargando porra..." />;

    const deadline = porra?.deadline?.toDate ? porra.deadline.toDate() : null;
    const status = accepting ? { label: 'Abierta', cls: 'pill-up' }
        : porra?.isOpen ? { label: 'Plazo terminado', cls: 'pill-gold' }
            : deadline ? { label: 'Cerrada', cls: 'pill-muted' }
                : { label: 'Sin abrir', cls: 'pill-muted' };
    const submittedCount = Array.isArray(porra?.submitted) ? porra.submitted.length : null;
    const memberCount = Object.keys(members).length;

    return (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_22rem] gap-5 items-start">
            <section className="card p-4 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <h2 className="heading text-3xl">Porra</h2>
                        <label className="sr-only" htmlFor="porra-round">Jornada</label>
                        <select id="porra-round" value={roundNumber} onChange={(e) => setSelectedRound(Number(e.target.value))} className="input !w-auto !py-1.5 font-bold">
                            {rounds.map((n) => <option key={n} value={n}>Jornada {n}</option>)}
                        </select>
                    </div>
                    <span className={`pill ${status.cls} !py-1`}>{status.label}</span>
                </div>

                {accepting && deadline && <Countdown deadline={deadline} now={now} />}
                {deadline && (
                    <p className="text-sm text-muted flex items-center gap-2">
                        <Clock size={16} />
                        {accepting ? 'Cierra' : 'Cerró'} el {format(deadline, "EEEE d 'de' MMMM 'a las' HH:mm", { locale: es })}
                    </p>
                )}

                {hasResults && revealed && (
                    winner ? (
                        <div className="sub p-4 flex items-center gap-3">
                            <span className="grid place-items-center w-11 h-11 rounded-xl bg-[#F7B937] text-[#241700]"><Crown size={22} /></span>
                            <div>
                                <p className="eyebrow">Ganador de la porra</p>
                                <p className="font-bold text-fg text-lg">{winner.username}</p>
                                <p className="text-sm text-muted">{winner.score} aciertos · mejor acierto en el {winner.highestPositionMatched}º puesto</p>
                            </div>
                        </div>
                    ) : (
                        <p className="sub p-4 text-sm text-muted">Porra desierta: nadie ha acertado al menos 2 posiciones.</p>
                    )
                )}
                {!hasResults && porra?.isOpen && !accepting && (
                    <p className="sub p-4 text-sm text-muted">Plazo cerrado. Falta que se jueguen y se metan los puntos de la jornada.</p>
                )}

                {porra?.isOpen ? (
                    <>
                        <div>
                            <h3 className="font-bold text-fg">
                                {targetUid === userId ? 'Tu predicción' : `Predicción de ${members[targetUid]?.teamName}`}
                            </h3>
                            <p className="text-sm text-muted">Ordena los equipos de más a menos puntos en la jornada. Arrastra con el asa o usa el teclado.</p>
                        </div>
                        {predictionLoading ? (
                            <LoadingSpinner text="Cargando predicción..." />
                        ) : (
                            <DndContext
                                sensors={sensors}
                                collisionDetection={closestCenter}
                                onDragStart={({ active }) => setActiveId(active.id)}
                                onDragEnd={handleDragEnd}
                                onDragCancel={() => setActiveId(null)}
                            >
                                <SortableContext items={ranking} strategy={verticalListSortingStrategy}>
                                    <ol className="space-y-2">
                                        {ranking.map((uid, index) => (
                                            <SortableItem key={uid} id={uid} member={members[uid]} index={index} />
                                        ))}
                                    </ol>
                                </SortableContext>
                                {createPortal(
                                    <DragOverlay>
                                        {activeId ? <ul><SortableItem id={activeId} member={members[activeId]} index={ranking.indexOf(activeId)} overlay /></ul> : null}
                                    </DragOverlay>,
                                    document.body,
                                )}
                            </DndContext>
                        )}
                        {accepting && (
                            <button type="button" onClick={handleSubmit} disabled={saving || predictionLoading || ranking.length === 0} className="btn-primary w-full">
                                <Send size={18} /> {hasPrediction ? 'Actualizar porra' : 'Enviar porra'}
                                {targetUid !== userId && ` de ${members[targetUid]?.teamName}`}
                            </button>
                        )}
                    </>
                ) : (
                    <p className="text-muted">
                        {deadline ? `La porra de la jornada ${roundNumber} está cerrada.` : `La porra de la jornada ${roundNumber} todavía no se ha abierto.`}
                    </p>
                )}
            </section>

            <aside className="space-y-4">
                {submittedCount !== null && porra?.isOpen && (
                    <div className="card p-4">
                        <p className="eyebrow">Enviadas</p>
                        <p className="num text-3xl mt-1">{submittedCount}<span className="text-lg text-muted">/{memberCount}</span></p>
                    </div>
                )}
                <div className="card p-4 text-sm text-muted space-y-2">
                    <p className="font-bold text-fg flex items-center gap-2"><Info size={16} /> Cómo se gana</p>
                    <ul className="list-disc pl-5 space-y-1">
                        <li>Hacen falta al menos 2 posiciones acertadas.</li>
                        <li>Empate: gana quien acierte la posición más alta.</li>
                        <li>Si sigue el empate, quien la envió antes.</li>
                        <li>Las porras del resto se ven al cerrar el plazo.</li>
                    </ul>
                </div>

                {isAdmin && (
                    <div className="card p-4 space-y-4">
                        <p className="heading text-lg">Gestión · J{roundNumber}</p>
                        <div>
                            <label className="label" htmlFor="porra-deadline">Fecha y hora límite</label>
                            <input
                                id="porra-deadline"
                                type="datetime-local"
                                value={deadlineInput}
                                onChange={(e) => setDeadlineInput(e.target.value)}
                                className="input"
                                disabled={(porra?.isOpen && !isEditingDeadline) || saving}
                            />
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {!porra?.isOpen && (
                                <button type="button" onClick={handleOpen} disabled={saving || !deadlineInput} className="btn-primary flex-1">Abrir porra</button>
                            )}
                            {porra?.isOpen && !isEditingDeadline && (
                                <>
                                    <button type="button" onClick={() => setIsEditingDeadline(true)} disabled={saving} className="btn-secondary flex-1"><Edit size={16} /> Cambiar plazo</button>
                                    <button type="button" onClick={handleClose} disabled={saving} className="btn-secondary flex-1 !text-down">Cerrar</button>
                                </>
                            )}
                            {isEditingDeadline && (
                                <>
                                    <button type="button" onClick={handleSaveDeadline} disabled={saving || !deadlineInput} className="btn-primary flex-1">Guardar</button>
                                    <button type="button" onClick={() => setIsEditingDeadline(false)} disabled={saving} className="btn-secondary flex-1">Cancelar</button>
                                </>
                            )}
                        </div>
                        <div>
                            <label className="label" htmlFor="porra-target">Rellenar la porra de</label>
                            <select id="porra-target" value={targetUid} onChange={(e) => setTargetUid(e.target.value)} className="input" disabled={saving}>
                                <option value={userId}>Mi equipo ({members[userId]?.teamName})</option>
                                {alphabetical.filter((uid) => uid !== userId).map((uid) => (
                                    <option key={uid} value={uid}>{members[uid].teamName}{members[uid].isPlaceholder ? ' (sin cuenta)' : ''}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                )}
            </aside>
        </div>
    );
}
