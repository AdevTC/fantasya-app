import React, { useState, useEffect } from 'react';
import { doc, updateDoc, deleteField, collection, query, onSnapshot, writeBatch, getDocs, where, FieldPath } from 'firebase/firestore';
import { db } from '../config/firebase';
import toast from 'react-hot-toast';
import { v4 as uuidv4 } from 'uuid';
import LoadingSpinner from './LoadingSpinner';
import { Calendar, List, Award, UserCheck } from './icons';
import JoinRequestCard from './JoinRequestCard';
import { reviewJoinRequest } from '../services/league-api';
import { fetchUsersByIds } from '../services/users';
import { unlinkUserFromTeam } from '../services/admin-api';
import { TROPHY_DEFINITIONS } from '../constants/trophies';

export default function AdminTab({ league, season }) {
    const [viewMode, setViewMode] = useState('single');
    const [round, setRound] = useState(season?.currentRound || 1);
    const [totalRounds, setTotalRounds] = useState(season?.totalRounds || 38);
    const [scores, setScores] = useState({});
    const [loading, setLoading] = useState(false);
    const [members, setMembers] = useState(season?.members || {});
    const [newTeamName, setNewTeamName] = useState('');
    const [joinRequests, setJoinRequests] = useState([]);
    const [loadingRequests, setLoadingRequests] = useState(true);
    const [processingRequest, setProcessingRequest] = useState(null);
    const [requestUserProfiles, setRequestUserProfiles] = useState({});

    useEffect(() => {
        if (!season) return;
        const seasonRef = doc(db, 'leagues', league.id, 'seasons', season.id);
        const unsubscribe = onSnapshot(seasonRef, (docSnap) => {
            if (docSnap.exists()) {
                const data = docSnap.data();
                setMembers(data.members || {});
                setTotalRounds(data.totalRounds || 38);
                setRound(data.currentRound || 1);
            }
        });
        return () => unsubscribe();
    }, [league.id, season.id]);
    
    useEffect(() => {
        if (!season) return;
        const roundsRef = collection(db, 'leagues', league.id, 'seasons', season.id, 'rounds');
        const q = query(roundsRef);
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const allScores = {};
            snapshot.forEach(doc => {
                allScores[doc.id] = doc.data().scores;
            });
            setScores(allScores);
        });
        return () => unsubscribe();
    }, [league.id, season.id]);

    // Listen for join requests
    useEffect(() => {
        if (!league?.id || !season?.id) return;
        setLoadingRequests(true);

        const requestsRef = collection(db, 'leagues', league.id, 'seasons', season.id, 'joinRequests');
        const q = query(requestsRef, where('status', '==', 'pending'));

        const unsubscribe = onSnapshot(q, async (snapshot) => {
            const requests = [];
            snapshot.forEach(doc => {
                requests.push({ id: doc.id, ...doc.data() });
            });
            // Sort by createdAt descending (newest first)
            requests.sort((a, b) => {
                const timeA = a.createdAt?.toMillis?.() || 0;
                const timeB = b.createdAt?.toMillis?.() || 0;
                return timeB - timeA;
            });
            setJoinRequests(requests);

            // Fetch user profiles for the requests
            try {
                // En lotes de 30: antes solo se cargaban los 10 primeros perfiles.
                setRequestUserProfiles(await fetchUsersByIds(requests.map(r => r.userId)));
            } catch (profileError) {
                console.error('Error cargando perfiles de solicitudes:', profileError);
            }
            setLoadingRequests(false);
        }, (error) => {
            console.error("Error listening to join requests:", error);
            setLoadingRequests(false);
        });

        return () => unsubscribe();
    }, [league?.id, season?.id]);

    const handleScoreChange = (roundNum, uid, value) => {
        setScores((previous) => ({
            ...previous,
            [roundNum]: { ...(previous[roundNum] || {}), [uid]: value },
        }));
    };

    // Convierte lo escrito en el campo: número (admite coma decimal), "NR"/"NO11" o vacío.
    const normalizeScore = (rawValue) => {
        if (rawValue === null || rawValue === undefined || String(rawValue).trim() === '') return undefined;
        const upperCaseValue = String(rawValue).trim().toUpperCase();
        if (upperCaseValue === 'NO11' || upperCaseValue === 'NR') return upperCaseValue;
        const numValue = Number(upperCaseValue.replace(',', '.'));
        return Number.isFinite(numValue) ? numValue : undefined;
    };

    const handleSaveScores = async () => {
        setLoading(true);
        const loadingToast = toast.loading('Guardando y recalculando...');
        try {
            const batch = writeBatch(db);
            const seasonRef = doc(db, 'leagues', league.id, 'seasons', season.id);
            const roundsRef = collection(db, 'leagues', league.id, 'seasons', season.id, 'rounds');

            const totals = Object.fromEntries(Object.keys(members).map((uid) => [uid, 0]));

            for (const roundNum in scores) {
                if (Number(roundNum) > totalRounds) continue;
                const scoresForRound = {};
                for (const uid in scores[roundNum]) {
                    const value = normalizeScore(scores[roundNum][uid]);
                    if (value === undefined) continue;
                    scoresForRound[uid] = value;
                    if (typeof value === 'number' && uid in totals) totals[uid] += value;
                }
                // mergeFields sustituye el mapa de puntos entero: así un valor borrado
                // desaparece de verdad, sin tocar otros campos de la jornada.
                batch.set(
                    doc(roundsRef, String(roundNum)),
                    { scores: scoresForRound, roundNumber: Number(roundNum) },
                    { mergeFields: ['scores', 'roundNumber'] },
                );
            }

            const existingRoundsSnap = await getDocs(roundsRef);
            existingRoundsSnap.forEach((roundDoc) => {
                if (Number(roundDoc.id) > totalRounds) batch.delete(roundDoc.ref);
            });

            // Solo se actualizan los totales; el resto de datos de cada miembro queda intacto.
            const fieldUpdates = Object.entries(totals).flatMap(([uid, total]) => [new FieldPath('members', uid, 'totalPoints'), total]);
            batch.update(seasonRef, 'totalRounds', totalRounds, ...fieldUpdates);

            await batch.commit();
            toast.success('Datos guardados y totales recalculados.', { id: loadingToast });
        } catch (error) {
            console.error("Error al guardar los datos:", error);
            toast.error("Error al guardar los datos.", { id: loadingToast });
        } finally {
            setLoading(false);
        }
    };

    const handleAddGhostTeam = async () => {
        if (!newTeamName.trim()) {
            toast.error("El nombre del equipo no puede estar vacío.");
            return;
        }
        setLoading(true);
        const loadingToast = toast.loading('Añadiendo equipo fantasma...');
        try {
            const seasonRef = doc(db, 'leagues', league.id, 'seasons', season.id);
            const placeholderId = `placeholder_${uuidv4()}`;
            await updateDoc(seasonRef, {
                [`members.${placeholderId}`]: {
                    teamName: newTeamName.trim(),
                    role: 'member',
                    isPlaceholder: true,
                    totalPoints: 0,
                    finances: { budget: 200, teamValue: 0 }
                }
            });
            toast.success('Equipo añadido.', { id: loadingToast });
            setNewTeamName('');
        } catch (error) {
            console.error("Error al añadir equipo:", error);
            toast.error("No se pudo añadir el equipo.", { id: loadingToast });
        } finally {
            setLoading(false);
        }
    };
    
    const handleSetRole = async (targetUid, newRole) => {
        const loadingToast = toast.loading('Cambiando rol...');
        try {
            const seasonRef = doc(db, 'leagues', league.id, 'seasons', season.id);
            await updateDoc(seasonRef, {
                [`members.${targetUid}.role`]: newRole
            });
            toast.success('Rol actualizado.', { id: loadingToast });
        } catch (error) {
            console.error("Error changing member role:", error);
            toast.error('No se pudo cambiar el rol.', { id: loadingToast });
        }
    };
    
    const handleKickUser = async (targetUid, teamName) => {
        if (!window.confirm(`¿Seguro que quieres expulsar a "${teamName}" de la temporada?`)) return;
        const loadingToast = toast.loading('Expulsando jugador...');
        try {
            const seasonRef = doc(db, 'leagues', league.id, 'seasons', season.id);
            await updateDoc(seasonRef, {
                [`members.${targetUid}`]: deleteField()
            });
            toast.success('Jugador expulsado.', { id: loadingToast });
        } catch (error) {
            console.error("Error kicking member:", error);
            toast.error('No se pudo expulsar al jugador.', { id: loadingToast });
        }
    };

    // --- NUEVA FUNCIÓN ---
    const handleUnlinkPlayer = async (targetUid, teamName) => {
        const confirmationMessage = `¿Estás seguro? ${teamName} perderá el acceso a este equipo, que se convertirá en un equipo fantasma. Todo su historial (puntos, fichajes) se conservará.`;
        if (window.confirm(confirmationMessage)) {
            const loadingToast = toast.loading(`Desvinculando a ${teamName}...`);
            try {
                await unlinkUserFromTeam({
                    leagueId: league.id,
                    seasonId: season.id,
                    userIdToUnlink: targetUid
                });
                toast.success(`${teamName} ha sido desvinculado y ahora es un equipo fantasma.`, { id: loadingToast });
            } catch (error) {
                console.error("Error al desvincular usuario:", error);
                toast.error(`Error al desvincular: ${error.message}`, { id: loadingToast });
            }
        }
    };

    // --- JOIN REQUEST HANDLERS ---
    const handleApproveRequest = async (request) => {
        if (!window.confirm(`¿Aprobar a "${request.username}" con el equipo "${request.teamName}"?`)) return;

        setProcessingRequest(request.id);
        const loadingToast = toast.loading('Aprobando solicitud...');

        try {
            await reviewJoinRequest({
                leagueId: league.id,
                seasonId: season.id,
                requestId: request.id,
                action: 'approve'
            });

            toast.success(`¡${request.username} ha sido aprobado!`, { id: loadingToast });
        } catch (error) {
            console.error("Error approving request:", error);
            toast.error('Error al aprobar la solicitud.', { id: loadingToast });
        } finally {
            setProcessingRequest(null);
        }
    };

    const handleRejectRequest = async (request) => {
        if (!window.confirm(`¿Rechazar la solicitud de "${request.username}"?`)) return;

        setProcessingRequest(request.id);
        const loadingToast = toast.loading('Rechazando solicitud...');

        try {
            await reviewJoinRequest({
                leagueId: league.id,
                seasonId: season.id,
                requestId: request.id,
                action: 'reject'
            });

            toast.success('Solicitud rechazada.', { id: loadingToast });
        } catch (error) {
            console.error("Error rejecting request:", error);
            toast.error('Error al rechazar la solicitud.', { id: loadingToast });
        } finally {
            setProcessingRequest(null);
        }
    };
    
    if (!season || !members) {
        return <LoadingSpinner text="Cargando datos de administrador..." />;
    }

    const roundNumbers = Array.from({ length: totalRounds }, (_, i) => i + 1);
    const roleLabel = (uid, member) => (uid === league.ownerId ? 'Creador' : member.role === 'admin' ? 'Admin' : 'Miembro');

    return (
        <div className="space-y-6">
            {joinRequests.length > 0 && (
                <section className="card p-4 sm:p-6">
                    <div className="flex items-center gap-3 mb-4">
                        <span className="grid place-items-center w-10 h-10 rounded-xl bg-brand-soft text-brand-text"><UserCheck size={22} /></span>
                        <div>
                            <h3 className="heading text-xl">Solicitudes pendientes</h3>
                            <p className="text-sm text-muted">
                                {joinRequests.length} {joinRequests.length === 1 ? 'persona quiere' : 'personas quieren'} unirse a la temporada
                            </p>
                        </div>
                    </div>
                    {loadingRequests ? (
                        <LoadingSpinner text="Cargando solicitudes..." />
                    ) : (
                        <div className="space-y-3">
                            {joinRequests.map(request => (
                                <JoinRequestCard
                                    key={request.id}
                                    request={request}
                                    userProfile={requestUserProfiles[request.userId]}
                                    onApprove={handleApproveRequest}
                                    onReject={handleRejectRequest}
                                    processing={processingRequest === request.id}
                                />
                            ))}
                        </div>
                    )}
                </section>
            )}

            <section className="card p-4 sm:p-6">
                <div className="flex flex-wrap justify-between items-center gap-3 mb-5">
                    <div>
                        <h3 className="heading text-xl">Puntos de las jornadas</h3>
                        <p className="text-sm text-muted mt-1">Escribe los puntos de cada equipo. Usa <b>NR</b> si no puntuó o <b>NO11</b> si no alineó once.</p>
                    </div>
                    <div className="seg" role="tablist" aria-label="Vista del editor">
                        <button type="button" role="tab" aria-selected={viewMode === 'single'} onClick={() => setViewMode('single')} className={`seg-item inline-flex items-center gap-1.5 ${viewMode === 'single' ? 'seg-item-active' : ''}`}><List size={16} /> Jornada</button>
                        <button type="button" role="tab" aria-selected={viewMode === 'grid'} onClick={() => setViewMode('grid')} className={`seg-item inline-flex items-center gap-1.5 ${viewMode === 'grid' ? 'seg-item-active' : ''}`}><Calendar size={16} /> Temporada</button>
                    </div>
                </div>

                {viewMode === 'single' ? (
                    <div className="space-y-4">
                        <div className="flex items-center gap-3">
                            <label className="label !mb-0" htmlFor="admin-round">Jornada</label>
                            <input id="admin-round" type="number" value={round} onChange={(e) => setRound(Math.max(1, Number(e.target.value) || 1))} className="input !w-24 text-center" min="1" max={totalRounds} />
                        </div>
                        <div className="divide-y border rounded-xl">
                            {Object.keys(members).map(uid => (
                                <div key={uid} className="flex items-center justify-between gap-3 px-4 py-2.5">
                                    <label htmlFor={`score-${uid}`} className="font-semibold text-fg truncate">{members[uid].teamName}</label>
                                    <input
                                        id={`score-${uid}`}
                                        type="text"
                                        inputMode="decimal"
                                        placeholder="—"
                                        value={scores[round]?.[uid] ?? ''}
                                        onChange={(e) => handleScoreChange(round, uid, e.target.value)}
                                        className="input !w-24 !py-2 text-center font-display font-bold text-lg"
                                    />
                                </div>
                            ))}
                        </div>
                    </div>
                ) : (
                    <div className="space-y-4">
                        <div className="flex items-center gap-3">
                            <label className="label !mb-0" htmlFor="admin-total-rounds">Jornadas de la temporada</label>
                            <input id="admin-total-rounds" type="number" value={totalRounds} onChange={(e) => setTotalRounds(Math.min(50, Math.max(1, Number(e.target.value) || 1)))} className="input !w-24 text-center" min="1" max="50" />
                        </div>
                        <div className="overflow-x-auto border rounded-xl">
                            <table className="min-w-full text-sm text-center">
                                <thead className="bg-surface-2">
                                    <tr>
                                        <th className="p-2 text-left sticky left-0 bg-surface-2 eyebrow z-10 min-w-[11rem]">Equipo</th>
                                        {roundNumbers.map(r => (<th key={r} className="p-2 eyebrow min-w-[4rem]">{r}</th>))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {Object.entries(members).map(([uid, member]) => (
                                        <tr key={uid}>
                                            <td className="p-2 text-left sticky left-0 bg-surface font-semibold text-fg whitespace-nowrap z-10">{member.teamName}</td>
                                            {roundNumbers.map(r => (
                                                <td key={r} className="p-0.5">
                                                    <input
                                                        type="text"
                                                        inputMode="decimal"
                                                        placeholder="·"
                                                        aria-label={`${member.teamName}, jornada ${r}`}
                                                        value={scores[r]?.[uid] ?? ''}
                                                        onChange={(e) => handleScoreChange(r, uid, e.target.value)}
                                                        className="w-full p-1.5 text-center bg-transparent text-fg rounded-md focus:outline-none focus:bg-brand-soft"
                                                    />
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
                <div className="mt-6 pt-4 border-t flex justify-end">
                    <button type="button" onClick={handleSaveScores} disabled={loading} className="btn-primary">
                        {loading ? 'Guardando...' : 'Guardar puntos'}
                    </button>
                </div>
            </section>

            <section className="card p-4 sm:p-6">
                <h3 className="heading text-xl">Miembros</h3>
                <p className="text-sm text-muted mt-1 mb-4">Los equipos sin cuenta los puede reclamar alguien al unirse con el código.</p>
                <ul className="divide-y border rounded-xl">
                    {Object.entries(members).map(([uid, member]) => (
                        <li key={uid} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3">
                            <div className="min-w-0">
                                <p className="font-bold text-fg truncate">{member.teamName}</p>
                                <p className="text-sm text-muted flex items-center gap-2">
                                    {member.isPlaceholder ? 'Sin cuenta' : `@${member.username || 'usuario'}`}
                                    <span className={`pill ${member.role === 'admin' ? 'pill-brand' : 'pill-muted'}`}>{roleLabel(uid, member)}</span>
                                </p>
                            </div>
                            {uid !== league.ownerId && (
                                <div className="flex flex-wrap gap-2">
                                    {!member.isPlaceholder && (
                                        member.role === 'member' ? (
                                            <button type="button" onClick={() => handleSetRole(uid, 'admin')} className="btn-secondary !py-1.5 !px-3 text-sm">Hacer admin</button>
                                        ) : (
                                            <button type="button" onClick={() => handleSetRole(uid, 'member')} className="btn-secondary !py-1.5 !px-3 text-sm">Quitar admin</button>
                                        )
                                    )}
                                    {!member.isPlaceholder && (
                                        <button type="button" onClick={() => handleUnlinkPlayer(uid, member.teamName)} className="btn-secondary !py-1.5 !px-3 text-sm" title="El equipo se queda en la liga sin cuenta asociada">Desvincular</button>
                                    )}
                                    <button type="button" onClick={() => handleKickUser(uid, member.teamName)} className="btn-secondary !py-1.5 !px-3 text-sm !text-down">Expulsar</button>
                                </div>
                            )}
                        </li>
                    ))}
                </ul>
                <div className="mt-5 flex flex-col sm:flex-row gap-2">
                    <label className="sr-only" htmlFor="ghost-team">Nombre del equipo sin cuenta</label>
                    <input id="ghost-team" type="text" value={newTeamName} onChange={(e) => setNewTeamName(e.target.value)} className="input flex-1" placeholder="Añadir equipo sin cuenta" maxLength={24} />
                    <button type="button" onClick={handleAddGhostTeam} disabled={loading} className="btn-primary whitespace-nowrap">Añadir equipo</button>
                </div>
            </section>

            <section className="card p-4 sm:p-6">
                <h3 className="heading text-xl flex items-center gap-2"><Award size={22} /> Fin de temporada</h3>
                <p className="text-sm text-muted mt-2">
                    Para repartir los trofeos, abre los <b className="text-fg">ajustes de la liga</b> y marca la temporada como <b className="text-fg">finalizada</b>. Se calculan solos. Si la vuelves a poner activa, los trofeos se retiran.
                </p>
            </section>
        </div>
    );
}
