import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../config/firebase';
import { collection, query, onSnapshot, orderBy, doc } from 'firebase/firestore';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import LoadingSpinner from './LoadingSpinner';
import EmptyState from './EmptyState';
import { Eye, Check, Lock } from './icons';
import { isPorraRevealed } from '../utils/porraUtils';

function realPositions(scores, members) {
    const sorted = Object.entries(scores || {})
        .filter(([uid, score]) => typeof score === 'number' && members[uid])
        .sort((a, b) => b[1] - a[1]);
    const map = {};
    let rank = 0;
    let last = null;
    sorted.forEach(([uid, score], index) => {
        if (score !== last) {
            rank = index + 1;
            last = score;
        }
        map[uid] = rank;
    });
    return Object.keys(map).length ? map : null;
}

export default function PorraSubmissionsTab({ league, season, roundsData, userRole }) {
    const isAdmin = userRole === 'admin';
    const members = useMemo(() => season.members || {}, [season.members]);
    const rounds = useMemo(() => {
        const total = season.totalRounds || 38; // 38 jornadas por defecto, como en Admin
        const numbers = total > 0 ? Array.from({ length: total }, (_, i) => i + 1) : roundsData.map((r) => r.roundNumber);
        return [...new Set(numbers)].sort((a, b) => a - b);
    }, [season.totalRounds, roundsData]);
    const defaultRound = useMemo(() => {
        if (season.currentRound) return season.currentRound;
        const played = roundsData.filter((r) => r.scores && Object.keys(r.scores).length).map((r) => r.roundNumber);
        return played.length ? Math.max(...played) : rounds[0] ?? null;
    }, [season.currentRound, roundsData, rounds]);

    const [selectedRound, setSelectedRound] = useState(null);
    const roundNumber = selectedRound ?? defaultRound;
    const [porra, setPorra] = useState(undefined);
    const [predictions, setPredictions] = useState(null);

    const porraRef = useMemo(
        () => (roundNumber ? doc(db, 'leagues', league.id, 'seasons', season.id, 'porra', `round_${roundNumber}`) : null),
        [league.id, season.id, roundNumber],
    );

    useEffect(() => {
        setPorra(undefined);
        if (!porraRef) return undefined;
        return onSnapshot(porraRef, (snapshot) => setPorra(snapshot.exists() ? snapshot.data() : null),
            (error) => {
                console.error('Error al leer la porra:', error);
                setPorra(null);
            });
    }, [porraRef]);

    const revealed = isPorraRevealed(porra);
    const canListAll = revealed || isAdmin;

    // Todas las predicciones solo cuando las reglas lo permiten (públicas o admin).
    useEffect(() => {
        setPredictions(null);
        if (!porraRef || !canListAll) return undefined;
        return onSnapshot(query(collection(porraRef, 'predictions'), orderBy('submittedAt', 'asc')), (snapshot) => {
            const all = {};
            snapshot.forEach((d) => { all[d.id] = d.data(); });
            setPredictions(all);
        }, (error) => {
            console.error('Error al cargar las porras:', error);
            setPredictions({});
        });
    }, [porraRef, canListAll]);

    const results = roundsData.find((r) => r.roundNumber === roundNumber)?.scores;
    const positions = useMemo(() => realPositions(results, members), [results, members]);
    const nameOf = (uid, prediction) => prediction?.username || members[uid]?.teamName || 'Equipo';

    if (rounds.length === 0) return <EmptyState icon={Eye} title="Sin jornadas" description="Todavía no hay jornadas en esta temporada." />;
    if (porra === undefined) return <LoadingSpinner text="Cargando porras..." />;

    const deadline = porra?.deadline?.toDate ? porra.deadline.toDate() : null;
    const submitted = Array.isArray(porra?.submitted) ? porra.submitted : [];
    const memberCount = Object.keys(members).length;

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3">
                <h2 className="heading text-3xl">Porras enviadas</h2>
                <label className="sr-only" htmlFor="submissions-round">Jornada</label>
                <select id="submissions-round" value={roundNumber} onChange={(e) => setSelectedRound(Number(e.target.value))} className="input !w-auto !py-1.5 font-bold">
                    {rounds.map((n) => <option key={n} value={n}>Jornada {n}</option>)}
                </select>
            </div>

            {!deadline ? (
                <EmptyState icon={Eye} title="Porra sin abrir" description={`La porra de la jornada ${roundNumber} todavía no se ha abierto.`} />
            ) : !revealed ? (
                <section className="card p-5 space-y-4">
                    <div className="flex items-start gap-3">
                        <span className="grid place-items-center w-10 h-10 rounded-xl bg-surface-2 text-muted flex-none"><Lock size={20} /></span>
                        <div>
                            <h3 className="font-bold text-fg">Las predicciones se destapan al cerrar</h3>
                            <p className="text-sm text-muted">Cierra el {format(deadline, "d 'de' MMMM 'a las' HH:mm", { locale: es })}. Mientras tanto solo se ve quién la ha enviado.</p>
                        </div>
                    </div>
                    {isAdmin && predictions ? (
                        <ul className="divide-y border rounded-xl">
                            {Object.entries(predictions).map(([uid, p]) => (
                                <li key={uid} className="flex justify-between gap-3 px-4 py-2.5 text-sm">
                                    <span className="font-semibold text-fg">{nameOf(uid, p)}</span>
                                    <span className="text-muted">{p.submittedAt ? format(p.submittedAt.toDate(), 'dd/MM HH:mm', { locale: es }) : ''}</span>
                                </li>
                            ))}
                            {Object.keys(predictions).length === 0 && <li className="px-4 py-3 text-sm text-muted">Nadie la ha enviado todavía.</li>}
                        </ul>
                    ) : (
                        <>
                            <p className="text-sm font-semibold text-fg">{submitted.length} de {memberCount} enviadas</p>
                            <div className="flex flex-wrap gap-2">
                                {submitted.filter((uid) => members[uid]).map((uid) => (
                                    <span key={uid} className="pill pill-up !py-1"><Check size={12} /> {members[uid].teamName}</span>
                                ))}
                            </div>
                        </>
                    )}
                </section>
            ) : predictions === null ? (
                <LoadingSpinner text="Cargando porras..." />
            ) : Object.keys(predictions).length === 0 ? (
                <EmptyState icon={Eye} title="Nadie envió la porra" description={`No hay predicciones para la jornada ${roundNumber}.`} />
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {Object.entries(predictions)
                        .sort(([a, pa], [b, pb]) => nameOf(a, pa).localeCompare(nameOf(b, pb), 'es'))
                        .map(([uid, prediction]) => {
                            const ranking = prediction.ranking || [];
                            const hits = positions ? ranking.filter((teamUid, i) => positions[teamUid] === i + 1).length : null;
                            return (
                                <article key={uid} className="card p-4">
                                    <div className="flex items-center justify-between gap-2 mb-3">
                                        <h3 className="font-bold text-fg truncate">{nameOf(uid, prediction)}</h3>
                                        {hits !== null && <span className={`pill ${hits >= 2 ? 'pill-up' : 'pill-muted'}`}>{hits} {hits === 1 ? 'acierto' : 'aciertos'}</span>}
                                    </div>
                                    <ol className="space-y-1 text-sm">
                                        {ranking.map((teamUid, index) => {
                                            const actual = positions?.[teamUid];
                                            const correct = positions && actual === index + 1;
                                            return (
                                                <li key={`${uid}-${teamUid}`} className={`flex items-center gap-2 px-2 py-1 rounded-md ${correct ? 'bg-up/15 text-up font-bold' : 'text-fg'}`}>
                                                    <span className="num w-5 text-right">{index + 1}</span>
                                                    <span className="truncate flex-1">{members[teamUid]?.teamName || 'Equipo'}</span>
                                                    {correct && <Check size={14} />}
                                                    {positions && !correct && actual && <span className="text-xs text-muted">real {actual}º</span>}
                                                </li>
                                            );
                                        })}
                                    </ol>
                                    {prediction.submittedAt && (
                                        <p className="text-xs text-muted mt-3">Enviada el {format(prediction.submittedAt.toDate(), 'dd/MM HH:mm', { locale: es })}</p>
                                    )}
                                </article>
                            );
                        })}
                </div>
            )}
        </div>
    );
}
