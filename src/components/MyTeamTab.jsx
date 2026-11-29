// src/components/MyTeamTab.jsx

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { db } from '../config/firebase';
import { useAuth } from '../hooks/useAuth';
import { doc, updateDoc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { Edit, X, Check, Eye, CheckCircle, AlertTriangle, Save, ArrowLeftRight, TrendingUp, TrendingDown, Minus, Calendar, Users, Trophy } from './icons';
import toast from 'react-hot-toast';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import LineupDisplay from './LineupDisplay';
import EditSlotModal from './EditSlotModal';
import { formatCurrency } from '../utils/helpers';
import LoadingSpinner from './LoadingSpinner';
import Modal from './Modal';

export default function MyTeamTab({ league, season, roundsData }) {
    const { user } = useAuth();
    const userId = user?.uid;
    const memberData = (season && season.members && season.members[userId]) ? season.members[userId] : null;
    const userRole = memberData?.role;

    const [isEditingFinances, setIsEditingFinances] = useState(false);
    const [finances, setFinances] = useState({});
    const [activeSubTab, setActiveSubTab] = useState('myTeam');
    const [viewedUserId, setViewedUserId] = useState(userId);
    const [selectedRound, setSelectedRound] = useState(season?.currentRound || 1);
    const [lineup, setLineup] = useState({ formation: '4-4-2', players: {}, coach: {}, bench: {}, captainSlot: null });
    const [isSlotModalOpen, setIsSlotModalOpen] = useState(false);
    const [editingSlot, setEditingSlot] = useState(null);
    const [loadingLineup, setLoadingLineup] = useState(true);

    const [isEditingTeamName, setIsEditingTeamName] = useState(false);
    const [teamName, setTeamName] = useState(memberData?.teamName || '');

    const [isEditingOtherTeamValue, setIsEditingOtherTeamValue] = useState(false);
    const [otherTeamValue, setOtherTeamValue] = useState(0);

    const [isComparing, setIsComparing] = useState(false);
    const [comparisonMode, setComparisonMode] = useState('previous'); // 'previous' | 'rival'
    const [comparisonRivalId, setComparisonRivalId] = useState(null);
    const [comparisonLineup, setComparisonLineup] = useState(null);
    const [loadingComparison, setLoadingComparison] = useState(false);
    const [compareRound, setCompareRound] = useState(null);

    const viewedMemberData = (season && season.members && season.members[viewedUserId]) ? season.members[viewedUserId] : null;

    const isEditableForLineup = activeSubTab === 'myTeam' || (activeSubTab === 'viewOther' && userRole === 'admin');

    const seasonId = season?.id;
    // Depende solo del id de la temporada: si otro guarda algo en la temporada,
    // la alineación no se vuelve a descargar (ni parpadea ni pisa lo que editas).
    const fetchLineup = useCallback(async (round, uId) => {
        const empty = { formation: '4-4-2', players: {}, coach: {}, bench: {}, captainSlot: null };
        if (!uId || !seasonId) {
            setLoadingLineup(false);
            setLineup(empty);
            return;
        }
        setLoadingLineup(true);
        try {
            const docSnap = await getDoc(doc(db, 'leagues', league.id, 'seasons', seasonId, 'lineups', `${round}-${uId}`));
            if (docSnap.exists()) {
                const data = docSnap.data();
                setLineup({ formation: data.formation || '4-4-2', players: data.players || {}, coach: data.coach || {}, bench: data.bench || {}, captainSlot: data.captainSlot || null });
            } else {
                setLineup(empty);
            }
        } catch (error) {
            console.error('Error cargando la alineación:', error);
            setLineup(empty);
            toast.error('No se pudo cargar la alineación.');
        } finally {
            setLoadingLineup(false);
        }
    }, [league.id, seasonId]);

    useEffect(() => {
        fetchLineup(selectedRound, viewedUserId);
    }, [viewedUserId, selectedRound, fetchLineup]);

    // Valores guardados → formulario, salvo mientras se están editando.
    const viewedTeamValue = viewedMemberData?.finances?.teamValue || 0;
    useEffect(() => {
        if (!isEditingOtherTeamValue) setOtherTeamValue(viewedTeamValue);
    }, [viewedTeamValue, isEditingOtherTeamValue]);

    const savedBudget = memberData?.finances?.budget || 0;
    const savedTeamValue = memberData?.finances?.teamValue || 0;
    const savedTeamName = memberData?.teamName || '';
    useEffect(() => {
        if (!isEditingFinances) setFinances({ budget: savedBudget, teamValue: savedTeamValue });
    }, [savedBudget, savedTeamValue, isEditingFinances]);
    useEffect(() => {
        if (!isEditingTeamName) setTeamName(savedTeamName);
    }, [savedTeamName, isEditingTeamName]);

    const lastUpdated = memberData?.finances?.lastUpdated;

    const handleCancelFinances = () => {
        setIsEditingFinances(false);
        if (memberData) {
            setFinances({ budget: memberData.finances?.budget || 0, teamValue: memberData.finances?.teamValue || 0 });
        }
    };

    const handleSaveFinances = async () => {
        const loadingToast = toast.loading('Guardando...');
        const seasonRef = doc(db, 'leagues', league.id, 'seasons', season.id);
        const budgetToSave = parseFloat(String(finances.budget).replace(',', '.')) || 0;
        const teamValueToSave = parseFloat(String(finances.teamValue).replace(',', '.')) || 0;
        try {
            await updateDoc(seasonRef, { [`members.${userId}.finances`]: { budget: budgetToSave, teamValue: teamValueToSave, lastUpdated: serverTimestamp() } });
            toast.success('Finanzas actualizadas', { id: loadingToast });
            setIsEditingFinances(false);
        } catch (error) {
            console.error(error);
            toast.error('No se pudo guardar.', { id: loadingToast });
        }
    };

    // Función para que el admin guarde el valor de equipo de otro
    const handleSaveOtherTeamValue = async () => {
        const loadingToast = toast.loading('Guardando valor de equipo...');
        const seasonRef = doc(db, 'leagues', league.id, 'seasons', season.id);
        const teamValueToSave = parseFloat(String(otherTeamValue).replace(',', '.')) || 0;

        // Mantener el presupuesto existente sin tocarlo
        const existingBudget = viewedMemberData.finances?.budget || 0;

        try {
            await updateDoc(seasonRef, { [`members.${viewedUserId}.finances`]: { budget: existingBudget, teamValue: teamValueToSave, lastUpdated: serverTimestamp() } });
            toast.success('Valor de equipo actualizado', { id: loadingToast });
            setIsEditingOtherTeamValue(false);
        } catch (error) {
            console.error(error);
            toast.error('No se pudo guardar el valor.', { id: loadingToast });
        }
    };

    const handleSaveTeamName = async () => {
        if (!teamName.trim() || teamName.length > 24) { toast.error("El nombre del equipo no es válido (máx. 24 caracteres)."); return; }
        const loadingToast = toast.loading('Actualizando nombre...');
        const seasonRef = doc(db, 'leagues', league.id, 'seasons', season.id);
        try {
            await updateDoc(seasonRef, { [`members.${userId}.teamName`]: teamName.trim() });
            toast.success('Nombre del equipo actualizado', { id: loadingToast });
            setIsEditingTeamName(false);
        } catch (error) {
            console.error(error);
            toast.error('No se pudo guardar el nombre.', { id: loadingToast });
        }
    };

    const handleSlotClick = (slotId) => { if (isEditableForLineup) { setEditingSlot(slotId); setIsSlotModalOpen(true); } };
    const validateAndSaveLineup = useCallback(async (currentLineup) => {
        const lineupRef = doc(db, 'leagues', league.id, 'seasons', season.id, 'lineups', `${selectedRound}-${viewedUserId}`);
        try {
            await setDoc(lineupRef, { ...currentLineup, lastUpdated: serverTimestamp() }, { merge: true });
            toast.success(`Alineación de ${season.members[viewedUserId]?.teamName} guardada.`);
        } catch (error) {
            console.error('Error guardando alineación:', error);
            toast.error('Error al guardar la alineación: ' + error.message);
        }
    }, [league.id, season, selectedRound, viewedUserId]);
    const handleSaveSlot = useCallback(async (playerData) => {
        const updatedLineup = JSON.parse(JSON.stringify(lineup));
        const slotType = editingSlot.split('-')[0];
        const slotKey = editingSlot.split('-')[1];
        if (playerData === null) {
            if (slotType === 'players') delete updatedLineup.players[editingSlot];
            else if (slotType === 'bench') delete updatedLineup.bench[slotKey];
            else if (slotType === 'coach') updatedLineup.coach = {};
        } else {
            if (slotType === 'players') updatedLineup.players[editingSlot] = playerData;
            else if (slotType === 'bench') updatedLineup.bench[slotKey] = playerData;
            else if (slotType === 'coach') updatedLineup.coach = playerData;
        }
        setLineup(updatedLineup);
        await validateAndSaveLineup(updatedLineup);
    }, [lineup, editingSlot, validateAndSaveLineup]);
    const handleSetCaptain = useCallback(async (slotId) => { if (!isEditableForLineup) return; const newCaptainSlot = lineup.captainSlot === slotId ? null : slotId; const updatedLineup = { ...lineup, captainSlot: newCaptainSlot }; setLineup(updatedLineup); await validateAndSaveLineup(updatedLineup); }, [isEditableForLineup, lineup, validateAndSaveLineup]);
    const handleToggleActive = useCallback(async (slotId) => { if (!isEditableForLineup) return; const [slotType, slotKey] = slotId.split('-'); const updatedLineup = JSON.parse(JSON.stringify(lineup)); let playerToUpdate; if (slotType === 'bench') { playerToUpdate = updatedLineup.bench[slotKey]; } if (!playerToUpdate || !playerToUpdate.playerId) { toast.error("Primero debes añadir un jugador a esta posición."); return; } playerToUpdate.active = !playerToUpdate.active; setLineup(updatedLineup); await validateAndSaveLineup(updatedLineup); }, [isEditableForLineup, lineup, validateAndSaveLineup]);
    const lineupPoints = useMemo(() => { const officialRoundData = roundsData.find(r => r.roundNumber === selectedRound); const officialScore = officialRoundData?.scores?.[viewedUserId]; let startersScore = 0, benchScore = 0; const inactivePositions = { DF: 0, MF: 0, FW: 0, GK: 0 }; Object.entries(lineup.players || {}).forEach(([slotId, player]) => { if (player.status === 'playing') { let points = player.points || 0; if (slotId === lineup.captainSlot) { points *= 2; } startersScore += points; } else if (player.status === 'did_not_play' || player.status === 'not_called_up') { const positionType = slotId.split('-')[1]; if (inactivePositions[positionType] !== undefined) { inactivePositions[positionType]++; } } }); const benchOrder = ['GK', 'DF', 'MF', 'FW']; benchOrder.forEach(pos => { const player = lineup.bench?.[pos]; if (player?.active && player.status === 'playing' && inactivePositions[pos] > 0) { let points = player.points || 0; if (`bench-${pos}` === lineup.captainSlot) { points *= 2; } benchScore += points; inactivePositions[pos]--; } }); const coach = lineup.coach; const coachScore = (coach?.status === 'playing') ? (coach.points || 0) * (lineup.captainSlot === 'coach-COACH' ? 2 : 1) : 0; const totalScore = startersScore + benchScore + coachScore; return { startersScore, benchScore, coachScore, totalScore, officialScore }; }, [lineup, roundsData, selectedRound, viewedUserId]);

    // Lógica de Puntos para la Alineación de Comparación
    const comparisonPoints = useMemo(() => {
        if (!comparisonLineup) return null;

        // Calcular puntos (lógica simplificada basada en la actual)
        // Nota: Idealmente esta lógica se extraería a una función utilitaria para reutilizar
        let totalScore = 0;

        // Sumar titulares
        Object.entries(comparisonLineup.players || {}).forEach(([slotId, player]) => {
            if (player.status === 'playing') {
                let points = player.points || 0;
                if (slotId === comparisonLineup.captainSlot) points *= 2;
                totalScore += points;
            }
        });

        // Sumar banquillo (simplificado para visualización rápida)
        // En una implementación real completa, replicaríamos toda la lógica de suplencias
        const benchOrder = ['GK', 'DF', 'MF', 'FW'];
        benchOrder.forEach(pos => {
            const player = comparisonLineup.bench?.[pos];
            if (player?.active && player.status === 'playing') {
                // Lógica simple de banquillo
                // totalScore += player.points || 0; 
            }
        });

        // Sumar entrenador
        if (comparisonLineup.coach?.status === 'playing') {
            totalScore += (comparisonLineup.coach.points || 0) * (comparisonLineup.captainSlot === 'coach-COACH' ? 2 : 1);
        }

        // Intentar obtener puntuación oficial si existe para esa jornada pasada
        const officialRoundData = roundsData.find(r => r.roundNumber === compareRound);
        const officialScore = officialRoundData?.scores?.[viewedUserId];

        return { totalScore: officialScore ?? totalScore, officialScore };
    }, [comparisonLineup, roundsData, compareRound, viewedUserId]);


    const handleCloseComparison = () => {
        setIsComparing(false);
        setComparisonLineup(null);
        setCompareRound(null);
        setComparisonMode('previous');
        setComparisonRivalId(null);
    };

    const loadComparisonLineup = async (mode, round, rivalId) => {
        setLoadingComparison(true);
        if (round) setCompareRound(round);
        if (rivalId) setComparisonRivalId(rivalId);

        // Target depends on mode. 
        // If 'round' or 'best'/'worst' (which use mode='round'), we target the currently viewed user (viewedUserId).
        // If 'rival', we target the rivalId.
        const targetUserId = mode === 'rival' ? rivalId : viewedUserId;

        if (!targetUserId) {
            setLoadingComparison(false);
            return;
        }

        try {
            const lineupRef = doc(db, 'leagues', league.id, 'seasons', season.id, 'lineups', `${round}-${targetUserId}`);
            const docSnap = await getDoc(lineupRef);

            if (docSnap.exists()) {
                const data = docSnap.data();
                setComparisonLineup({
                    formation: data.formation || '4-4-2',
                    players: data.players || {},
                    coach: data.coach || {},
                    bench: data.bench || {},
                    captainSlot: data.captainSlot || null
                });
            } else {
                setComparisonLineup({ formation: '4-4-2', players: {}, coach: {}, bench: {}, captainSlot: null });
                if (mode === 'rival') toast('El rival no tiene alineación guardada para esta jornada.', { icon: 'ℹ️' });
                else toast(`La alineación de la jornada ${round} estaba vacía.`, { icon: 'ℹ️' });
            }
        } catch (error) {
            console.error("Error fetching comparison lineup:", error);
            toast.error("Error al cargar la alineación de comparación.");
        } finally {
            setLoadingComparison(false);
        }
    };

    const handleOpenComparison = async (type) => {
        setIsComparing(true);
        setComparisonLineup(null);

        if (type === 'round') {
            setComparisonMode('round');
            const targetRound = selectedRound > 1 ? selectedRound - 1 : 1;
            await loadComparisonLineup('round', targetRound, null);
        } else if (type === 'rival') {
            setComparisonMode('rival');
            setCompareRound(selectedRound);
            setComparisonRivalId(null); // Reset rival so user has to select
        } else if (type === 'best') {
            setComparisonMode('round');
            // Find best round
            let bestR = 1;
            let maxScore = -1;
            if (roundsData) {
                roundsData.forEach(r => {
                    const s = r.scores?.[viewedUserId];
                    if (typeof s === 'number' && s > maxScore) {
                        maxScore = s;
                        bestR = r.roundNumber;
                    }
                });
            }
            await loadComparisonLineup('round', bestR, null);
            toast.success(`Tu mejor jornada: J${bestR} (${maxScore} pts)`);
        } else if (type === 'worst') {
            setComparisonMode('round');
            // Find worst round
            let worstR = 1;
            let minScore = 9999;
            let found = false;
            if (roundsData) {
                roundsData.forEach(r => {
                    if (typeof r.scores?.[viewedUserId] === 'number') {
                        const s = r.scores[viewedUserId];
                        if (s < minScore) {
                            minScore = s;
                            worstR = r.roundNumber;
                            found = true;
                        }
                    }
                });
            }
            if (!found) worstR = selectedRound > 1 ? selectedRound - 1 : 1;
            await loadComparisonLineup('round', worstR, null);
            toast.success(`Tu peor jornada: J${worstR} (${found ? minScore : 0} pts)`);
        }
    };

    const handleRivalChange = async (e) => {
        const rivalId = e.target.value;
        setComparisonRivalId(rivalId);
        if (!rivalId) return;
        await loadComparisonLineup('rival', selectedRound, rivalId);
    };

    const handleCompareRoundChange = async (e) => {
        const r = parseInt(e.target.value);
        setCompareRound(r);
        await loadComparisonLineup('round', r, null);
    }

    const handleComparisonModeChange = async (e) => {
        const mode = e.target.value;
        if (mode === 'round') {
            handleOpenComparison('round');
        } else {
            handleOpenComparison('rival');
        }
    };

    const handleSubTabChange = (tab) => { setActiveSubTab(tab); if (tab === 'myTeam') { setViewedUserId(userId); } else { const firstOtherUser = Object.keys(season.members).find(uid => uid !== userId); setViewedUserId(firstOtherUser || null); } };

    if (!memberData && activeSubTab === 'myTeam') {
        return <p className="card p-8 text-center text-muted">No juegas en esta temporada, así que no tienes equipo aquí.</p>;
    }

    const hasOfficialScore = typeof lineupPoints?.officialScore === 'number';
    const isScoreValidated = hasOfficialScore && Math.abs(lineupPoints.totalScore - lineupPoints.officialScore) < 0.01;
    const budgetNum = parseFloat(String(finances.budget).replace(',', '.')) || 0;
    const teamValueNum = parseFloat(String(finances.teamValue).replace(',', '.')) || 0;
    const currentPoints = lineupPoints.officialScore ?? lineupPoints.totalScore;
    const pointDiff = comparisonPoints ? currentPoints - comparisonPoints.totalScore : 0;
    const viewedTeamName = season.members[viewedUserId]?.teamName || 'Equipo';
    const totalRounds = season?.totalRounds || 38;
    const isOwnTeam = activeSubTab === 'myTeam';

    const lineupProps = {
        lineupData: lineup,
        setLineupData: setLineup,
        roundsData,
        selectedRound,
        onRoundChange: setSelectedRound,
        onSlotClick: handleSlotClick,
        isEditable: isEditableForLineup,
        onSetCaptain: handleSetCaptain,
        captainSlot: lineup.captainSlot,
        onToggleActive: handleToggleActive,
        onLineupCommit: isEditableForLineup ? validateAndSaveLineup : undefined,
        totalRounds,
    };

    const ScoreCheck = () => {
        if (isScoreValidated) {
            return (
                <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-up/10 text-up">
                    <CheckCircle size={22} />
                    <p className="font-bold">Coincide con los puntos oficiales: {lineupPoints.totalScore}</p>
                </div>
            );
        }
        return (
            <div className={`px-4 py-3 rounded-xl text-sm ${hasOfficialScore ? 'bg-down/10' : 'bg-surface-2'}`}>
                <p className={`flex items-center gap-2 font-bold ${hasOfficialScore ? 'text-down' : 'text-fg'}`}>
                    {hasOfficialScore ? <AlertTriangle size={18} /> : <Calendar size={18} />}
                    {hasOfficialScore
                        ? `La alineación de ${isOwnTeam ? 'tu equipo' : viewedTeamName} no cuadra con los puntos oficiales`
                        : 'Todavía no hay puntos oficiales de esta jornada'}
                </p>
                <dl className="mt-2 grid grid-cols-2 sm:grid-cols-5 gap-x-4 gap-y-1 text-muted">
                    <div><dt>Titulares (cap. ×2)</dt><dd className="num text-lg text-fg">{lineupPoints.startersScore}</dd></div>
                    <div><dt>Banquillo</dt><dd className="num text-lg text-fg">{lineupPoints.benchScore}</dd></div>
                    <div><dt>Entrenador</dt><dd className="num text-lg text-fg">{lineupPoints.coachScore}</dd></div>
                    <div><dt>Total alineación</dt><dd className="num text-lg text-fg">{lineupPoints.totalScore}</dd></div>
                    <div><dt>Oficial</dt><dd className="num text-lg text-fg">{hasOfficialScore ? lineupPoints.officialScore : '—'}</dd></div>
                </dl>
            </div>
        );
    };

    const CompareButtons = () => (
        <div className="flex flex-wrap gap-2 justify-end">
            <span className="text-sm text-muted self-center mr-1">Comparar con:</span>
            <button type="button" onClick={() => handleOpenComparison('round')} className="chip"><Calendar size={14} /> Otra jornada</button>
            <button type="button" onClick={() => handleOpenComparison('rival')} className="chip"><Users size={14} /> Un rival</button>
            <button type="button" onClick={() => handleOpenComparison('best')} className="chip"><Trophy size={14} /> Mejor jornada</button>
            <button type="button" onClick={() => handleOpenComparison('worst')} className="chip"><TrendingDown size={14} /> Peor jornada</button>
        </div>
    );

    const comparisonLabel = comparisonMode === 'round'
        ? `Jornada ${compareRound ?? ''}`
        : `${season.members[comparisonRivalId]?.teamName || 'Rival'} · J${selectedRound}`;

    return (
        <div className="space-y-6">
            <EditSlotModal isOpen={isSlotModalOpen} onClose={() => setIsSlotModalOpen(false)} onSave={handleSaveSlot} initialData={editingSlot?.startsWith('coach') ? lineup.coach : editingSlot?.startsWith('bench') ? lineup.bench?.[editingSlot.split('-')[1]] : lineup.players?.[editingSlot]} />

            <div className="seg" role="tablist" aria-label="Equipo">
                <button type="button" role="tab" aria-selected={isOwnTeam} onClick={() => handleSubTabChange('myTeam')} className={`seg-item ${isOwnTeam ? 'seg-item-active' : ''}`}>Mi equipo</button>
                <button type="button" role="tab" aria-selected={!isOwnTeam} onClick={() => handleSubTabChange('viewOther')} className={`seg-item ${!isOwnTeam ? 'seg-item-active' : ''}`}>Otros equipos</button>
            </div>

            {isOwnTeam ? (
                <section className="card p-4 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
                        <div className="min-w-0">
                            {!isEditingTeamName ? (
                                <div className="flex items-center gap-2">
                                    <h2 className="heading text-3xl truncate">{teamName}</h2>
                                    <button type="button" onClick={() => setIsEditingTeamName(true)} className="icon-btn" aria-label="Cambiar el nombre del equipo"><Edit size={18} /></button>
                                </div>
                            ) : (
                                <div className="flex items-center gap-2">
                                    <label className="sr-only" htmlFor="team-name-edit">Nombre del equipo</label>
                                    <input id="team-name-edit" type="text" value={teamName} maxLength={24} onChange={e => setTeamName(e.target.value)} className="input !py-1.5 !w-56" autoFocus />
                                    <button type="button" onClick={handleSaveTeamName} className="icon-btn text-up" aria-label="Guardar nombre"><Save size={20} /></button>
                                    <button type="button" onClick={() => { setIsEditingTeamName(false); setTeamName(memberData?.teamName || ''); }} className="icon-btn" aria-label="Cancelar"><X size={20} /></button>
                                </div>
                            )}
                            <p className="text-sm text-muted mt-1">
                                Tus finanzas son un bloc de notas privado.
                                {lastUpdated && lastUpdated.toDate && ` Actualizadas ${formatDistanceToNow(lastUpdated.toDate(), { addSuffix: true, locale: es })}.`}
                            </p>
                        </div>
                        {!isEditingFinances && <button type="button" onClick={() => setIsEditingFinances(true)} className="btn-secondary"><Edit size={16} /> Editar finanzas</button>}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sub p-4">
                            <label className="eyebrow" htmlFor="finance-budget">Saldo</label>
                            {isEditingFinances
                                ? <input id="finance-budget" type="text" inputMode="decimal" value={finances.budget} onChange={e => setFinances({ ...finances, budget: e.target.value })} className="input mt-2" placeholder="50000000" />
                                : <p className={`num text-3xl mt-1 ${budgetNum < 0 ? 'text-down' : 'text-up'}`}>{formatCurrency(finances.budget)}</p>}
                        </div>
                        <div className="sub p-4">
                            <label className="eyebrow" htmlFor="finance-value">Valor de la plantilla</label>
                            {isEditingFinances
                                ? <input id="finance-value" type="text" inputMode="decimal" value={finances.teamValue} onChange={e => setFinances({ ...finances, teamValue: e.target.value })} className="input mt-2" placeholder="250000000" />
                                : <p className="num text-3xl mt-1">{formatCurrency(finances.teamValue)}</p>}
                        </div>
                        <div className="sub p-4">
                            <p className="eyebrow">Patrimonio</p>
                            <p className="num text-3xl mt-1">{formatCurrency(budgetNum + teamValueNum)}</p>
                        </div>
                    </div>
                    {isEditingFinances && (
                        <div className="flex justify-end gap-2 mt-4">
                            <button type="button" onClick={handleCancelFinances} className="btn-secondary"><X size={18} /> Cancelar</button>
                            <button type="button" onClick={handleSaveFinances} className="btn-primary"><Check size={18} /> Guardar</button>
                        </div>
                    )}
                </section>
            ) : (
                <section className="card p-4 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-center gap-3">
                        <Eye size={20} className="text-muted" />
                        <label htmlFor="viewed-team" className="font-bold text-fg">Equipo</label>
                        <select id="viewed-team" value={viewedUserId || ''} onChange={e => setViewedUserId(e.target.value)} className="input !w-auto !py-1.5">
                            {Object.entries(season.members).filter(([uid]) => uid !== userId).map(([uid, member]) => <option key={uid} value={uid}>{member.teamName}</option>)}
                        </select>
                    </div>
                    {viewedMemberData && userRole === 'admin' && (
                        <div className="sub p-4 flex flex-wrap items-end gap-3">
                            <div className="flex-1 min-w-[12rem]">
                                <label className="eyebrow" htmlFor="other-team-value">Valor de la plantilla de {viewedMemberData.teamName}</label>
                                {isEditingOtherTeamValue
                                    ? <input id="other-team-value" type="text" inputMode="decimal" value={otherTeamValue} onChange={e => setOtherTeamValue(e.target.value)} className="input mt-2" placeholder="250000000" />
                                    : <p className="num text-3xl mt-1">{formatCurrency(viewedMemberData.finances?.teamValue || 0)}</p>}
                                <p className="text-xs text-muted mt-1">Como admin puedes corregir el valor; el saldo de cada uno es privado.</p>
                            </div>
                            {isEditingOtherTeamValue ? (
                                <div className="flex gap-2">
                                    <button type="button" onClick={() => { setIsEditingOtherTeamValue(false); setOtherTeamValue(viewedMemberData.finances?.teamValue || 0); }} className="btn-secondary">Cancelar</button>
                                    <button type="button" onClick={handleSaveOtherTeamValue} className="btn-primary">Guardar</button>
                                </div>
                            ) : (
                                <button type="button" onClick={() => setIsEditingOtherTeamValue(true)} className="btn-secondary"><Edit size={16} /> Corregir valor</button>
                            )}
                        </div>
                    )}
                </section>
            )}

            {!isOwnTeam && !viewedUserId ? (
                <p className="card p-8 text-center text-muted">No hay otros equipos en esta temporada.</p>
            ) : loadingLineup && !isOwnTeam ? (
                <LoadingSpinner text="Cargando alineación..." />
            ) : (
                <>
                    <ScoreCheck />
                    <CompareButtons />
                    <LineupDisplay {...lineupProps} />
                </>
            )}

            {isComparing && (
                <Modal
                    isOpen={isComparing}
                    onClose={handleCloseComparison}
                    title="Comparar alineaciones"
                    icon={<ArrowLeftRight size={20} />}
                    size="4xl"
                >
                    <div className="flex flex-wrap items-center gap-2 mb-4">
                        <label className="sr-only" htmlFor="compare-mode">Comparar con</label>
                        <select id="compare-mode" value={comparisonMode} onChange={handleComparisonModeChange} className="input !w-auto !py-1.5">
                            <option value="round">Otra jornada</option>
                            <option value="rival">Un rival en esta jornada</option>
                        </select>
                        {comparisonMode === 'round' ? (
                            <select aria-label="Jornada a comparar" value={compareRound || ''} onChange={handleCompareRoundChange} className="input !w-auto !py-1.5">
                                {Array.from({ length: totalRounds }, (_, i) => i + 1).map(r => <option key={r} value={r}>Jornada {r}</option>)}
                            </select>
                        ) : (
                            <select aria-label="Rival" value={comparisonRivalId || ''} onChange={handleRivalChange} className="input !w-auto !py-1.5">
                                <option value="">Elige un rival…</option>
                                {Object.entries(season.members).filter(([uid]) => uid !== viewedUserId).map(([uid, member]) => <option key={uid} value={uid}>{member.teamName}</option>)}
                            </select>
                        )}
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                        <div className="space-y-3 min-w-0">
                            <div className="sub px-4 py-3 flex items-center justify-between gap-3">
                                <span className="font-bold text-fg truncate">{comparisonLabel}</span>
                                <span className="num text-2xl">{comparisonPoints?.totalScore ?? 0}</span>
                            </div>
                            {loadingComparison ? (
                                <LoadingSpinner text="Cargando..." />
                            ) : !comparisonLineup ? (
                                <p className="text-center text-muted py-10">{comparisonMode === 'rival' && !comparisonRivalId ? 'Elige un rival arriba.' : 'Sin datos.'}</p>
                            ) : (
                                <div className="pointer-events-none">
                                    <LineupDisplay lineupData={comparisonLineup} setLineupData={() => {}} roundsData={roundsData} selectedRound={compareRound} onRoundChange={() => {}} onSlotClick={() => {}} isEditable={false} totalRounds={totalRounds} />
                                </div>
                            )}
                        </div>
                        <div className="space-y-3 min-w-0">
                            <div className="px-4 py-3 rounded-xl bg-brand-soft flex items-center justify-between gap-3">
                                <span className="font-bold text-fg truncate">{isOwnTeam ? 'Tu equipo' : viewedTeamName} · J{selectedRound}</span>
                                <span className="flex items-center gap-3">
                                    {comparisonPoints && (
                                        <span className={`flex items-center gap-1 text-sm font-bold ${pointDiff > 0 ? 'text-up' : pointDiff < 0 ? 'text-down' : 'text-muted'}`}>
                                            {pointDiff > 0 ? <TrendingUp size={16} /> : pointDiff < 0 ? <TrendingDown size={16} /> : <Minus size={16} />}
                                            {pointDiff > 0 ? '+' : ''}{pointDiff}
                                        </span>
                                    )}
                                    <span className="num text-2xl">{currentPoints}</span>
                                </span>
                            </div>
                            <LineupDisplay {...lineupProps} />
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
}
