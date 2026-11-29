import React from 'react';
import toast from 'react-hot-toast';
import FootballPitch from './FootballPitch';
import PlayerSlot from './PlayerSlot';
import { formationLayouts } from '../utils/formationLayouts';

const formations = ['3-3-4', '3-4-3', '3-5-2', '3-6-1', '4-2-4', '4-3-3', '4-4-2', '4-5-1', '4-6-0', '5-2-3', '5-3-2', '5-4-1'];

const BENCH_KEY_BY_POSITION = { Portero: 'GK', Defensa: 'DF', Centrocampista: 'MF', Delantero: 'FW' };

/** Recoloca a los jugadores al cambiar de formación; los que no caben van al banquillo. */
function rearrangeForFormation(current, newFormation) {
    const newLayout = formationLayouts[newFormation];
    const oldPlayers = Object.values(current.players || {});
    const playersByPos = {
        GK: oldPlayers.filter((p) => p.positionAtTheTime === 'Portero'),
        DF: oldPlayers.filter((p) => p.positionAtTheTime === 'Defensa'),
        MF: oldPlayers.filter((p) => p.positionAtTheTime === 'Centrocampista'),
        FW: oldPlayers.filter((p) => p.positionAtTheTime === 'Delantero'),
    };

    const newPlayersOnPitch = {};
    Object.keys(newLayout).forEach((posType) => {
        const slotsForPos = newLayout[posType]?.length || 0;
        for (let i = 0; i < slotsForPos; i += 1) {
            const playerToPlace = playersByPos[posType]?.shift();
            if (playerToPlace) newPlayersOnPitch[`players-${posType}-${i}`] = playerToPlace;
        }
    });

    const newBench = { ...current.bench };
    let discarded = 0;
    Object.values(playersByPos).flat().forEach((player) => {
        const benchPos = BENCH_KEY_BY_POSITION[player.positionAtTheTime] || 'FW';
        if (!newBench[benchPos]) newBench[benchPos] = player;
        else discarded += 1;
    });
    if (discarded > 0) {
        toast.error(`${discarded} jugador(es) no caben en el nuevo esquema ni en el banquillo y se han quitado.`);
    }

    return { ...current, formation: newFormation, players: newPlayersOnPitch, bench: newBench };
}

export default function LineupDisplay({
    lineupData,
    setLineupData,
    selectedRound,
    onRoundChange,
    onSlotClick,
    isEditable,
    onSetCaptain,
    captainSlot,
    onToggleActive,
    onLineupCommit,
    totalRounds,
}) {
    const handleFormationChange = (newFormation) => {
        if (!isEditable || !lineupData) return;
        const updated = rearrangeForFormation(lineupData, newFormation);
        setLineupData(updated);
        // Antes el cambio de formación solo se veía: no se guardaba hasta tocar otro hueco.
        onLineupCommit?.(updated);
    };

    const benchSlots = [
        { key: 'GK', label: 'POR' },
        { key: 'DF', label: 'DEF' },
        { key: 'MF', label: 'MED' },
        { key: 'FW', label: 'DEL' },
    ];

    return (
        <section className="card p-3 sm:p-5 space-y-5">
            <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-sm font-bold text-muted">
                    Jornada
                    <select value={selectedRound} onChange={(e) => onRoundChange(Number(e.target.value))} className="input !w-auto !py-1.5" disabled={!totalRounds}>
                        {Array.from({ length: totalRounds }, (_, i) => i + 1).map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                </label>
                <label className="flex items-center gap-2 text-sm font-bold text-muted">
                    Formación
                    <select value={lineupData?.formation || '4-4-2'} onChange={(e) => handleFormationChange(e.target.value)} className="input !w-auto !py-1.5" disabled={!isEditable}>
                        {formations.map((f) => <option key={f} value={f}>{f}</option>)}
                    </select>
                </label>
                {isEditable && <p className="text-xs text-muted basis-full sm:basis-auto sm:ml-auto">Toca un hueco para poner jugador · C = capitán · T = suplente que puntúa</p>}
            </div>

            <div className="overflow-x-auto -mx-3 sm:mx-0 px-3 sm:px-0 pb-1">
                <FootballPitch formationLayout={formationLayouts[lineupData?.formation || '4-4-2']} lineup={lineupData?.players || {}} onSlotClick={onSlotClick} onSetCaptain={onSetCaptain} captainSlot={captainSlot} isEditable={isEditable} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[10rem_minmax(0,1fr)] gap-3">
                <div className="rounded-2xl p-4 pb-14 flex flex-col items-center gap-2" style={{ background: '#0E3B2A' }}>
                    <span className="eyebrow !text-white/70">Entrenador</span>
                    <PlayerSlot
                        player={lineupData?.coach || null}
                        isEditable={isEditable}
                        isInline
                        isCoach
                        onClick={() => onSlotClick('coach-COACH')}
                        onSetCaptain={() => onSetCaptain('coach-COACH')}
                        isCaptain={captainSlot === 'coach-COACH'}
                    />
                </div>
                <div className="rounded-2xl p-4 pb-14 grid grid-cols-4 gap-2 bg-[#202A45]">
                    {benchSlots.map(({ key, label }) => (
                        <div key={key} className="flex flex-col items-center gap-2">
                            <span className="eyebrow !text-white/70">{label}</span>
                            <PlayerSlot
                                player={lineupData?.bench?.[key]}
                                isEditable={isEditable}
                                isInline
                                onClick={() => onSlotClick(`bench-${key}`)}
                                onToggleActive={() => onToggleActive(`bench-${key}`)}
                                onSetCaptain={() => onSetCaptain(`bench-${key}`)}
                                isCaptain={captainSlot === `bench-${key}`}
                            />
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
}
