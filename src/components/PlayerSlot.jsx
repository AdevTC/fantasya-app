import React from 'react';
import { Plus } from './icons';
import { pointsClass, positionCode } from '../utils/players';

// Anillo del color de la posición (clases literales para que Tailwind las conserve).
const RING_BY_POSITION = {
    POR: 'ring-pos-por',
    DEF: 'ring-pos-def',
    MED: 'ring-pos-med',
    DEL: 'ring-pos-del',
    ENT: 'ring-white/70',
};

const STATUS = {
    playing: { label: 'Jugó', className: 'bg-[#34D399]' },
    did_not_play: { label: 'No jugó', className: 'bg-[#FF6B6B]' },
    not_called_up: { label: 'No convocado', className: 'bg-[#F7B937]' },
    por_definir: { label: 'Por definir', className: 'bg-[#9AA3BF]' },
};

function initials(name = '') {
    const words = name.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return '?';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

/**
 * Ficha de un jugador en el campo o en el banquillo.
 * Mantiene la API anterior: onClick abre el editor, onSetCaptain marca capitán,
 * onToggleActive (banquillo) activa o no su puntuación.
 */
export default function PlayerSlot({ player, position, onClick, onSetCaptain, isCaptain, isEditable, onToggleActive, isInline = false, isCoach = false }) {
    const hasPlayer = Boolean(player && player.name);
    const code = isCoach ? 'ENT' : positionCode(player?.positionAtTheTime);
    const ring = RING_BY_POSITION[code] || 'ring-white/70';
    const status = hasPlayer ? STATUS[player.status] : null;
    const points = player?.points ?? null;
    const shownPoints = isCaptain && typeof points === 'number' ? points * 2 : points;

    const act = (event, action) => {
        event.stopPropagation();
        if (isEditable && action) action();
    };

    const label = hasPlayer
        ? `${player.name}${player.teamAtTheTime ? `, ${player.teamAtTheTime}` : ''}${typeof points === 'number' ? `, ${points} puntos` : ''}${isCaptain ? ', capitán' : ''}`
        : 'Hueco vacío';

    return (
        <div
            className={`${isInline ? 'relative' : 'absolute'} w-14 h-14 md:w-16 md:h-16`}
            style={position}
        >
            <button
                type="button"
                onClick={onClick}
                disabled={!isEditable && !hasPlayer}
                aria-label={isEditable ? `${label}. Editar` : label}
                className={`relative w-full h-full rounded-full grid place-items-center transition-transform ${isEditable ? 'hover:scale-105' : 'cursor-default'} ${hasPlayer ? `bg-[#F2F4FA] text-[#0B1022] ring-[3px] ${ring} shadow-md` : 'border-2 border-dashed border-white/60 bg-white/10 text-white/80'}`}
            >
                {hasPlayer
                    ? (player.photoUrl
                        ? <img src={player.photoUrl} alt="" loading="lazy" className="w-full h-full rounded-full object-cover object-top" />
                        : <span className="font-extrabold text-sm md:text-base">{initials(player.name)}</span>)
                    : <Plus size={22} />}
            </button>

            {hasPlayer && onSetCaptain && (
                <button
                    type="button"
                    onClick={(e) => act(e, onSetCaptain)}
                    aria-label={isCaptain ? 'Quitar capitán' : 'Hacer capitán'}
                    title={isCaptain ? 'Capitán (puntúa doble)' : 'Hacer capitán'}
                    className={`absolute -top-1.5 -right-2 min-w-[1.4rem] h-[1.4rem] px-1 rounded-full text-[11px] font-extrabold grid place-items-center shadow ${isCaptain ? 'bg-[#F7B937] text-[#241700]' : 'bg-[#202A45] text-white/70'} ${isEditable ? '' : 'pointer-events-none'}`}
                >
                    C
                </button>
            )}

            {status && (
                <span title={status.label} aria-hidden="true" className={`absolute -top-1 -left-1 w-3.5 h-3.5 rounded-full ring-2 ring-[#0E3B2A] ${status.className}`} />
            )}

            {hasPlayer && typeof onToggleActive === 'function' && !isCoach && (
                <button
                    type="button"
                    onClick={(e) => act(e, onToggleActive)}
                    aria-pressed={Boolean(player.active)}
                    aria-label={player.active ? 'Puntuación del suplente activada' : 'Puntuación del suplente desactivada'}
                    title={player.active ? 'Suplente que puntúa' : 'Suplente que no puntúa'}
                    className={`absolute -bottom-1.5 -left-2 w-[1.4rem] h-[1.4rem] rounded-full text-[11px] font-extrabold grid place-items-center shadow ${player.active ? 'bg-[#34D399] text-[#032417]' : 'bg-[#202A45] text-white/70'} ${isEditable ? '' : 'pointer-events-none'}`}
                >
                    T
                </button>
            )}

            {hasPlayer && (
                <div className="absolute left-1/2 -translate-x-1/2 top-full mt-1 flex flex-col items-center gap-0.5 pointer-events-none">
                    <span className="max-w-[6.5rem] truncate rounded-md bg-[rgba(9,13,24,0.85)] px-1.5 py-0.5 text-[11px] font-bold text-white">
                        {player.name}
                    </span>
                    {typeof shownPoints === 'number' && (
                        <span className={`${pointsClass(points)} !h-5 !min-w-[1.75rem] !text-[13px]`}>{shownPoints}</span>
                    )}
                </div>
            )}
        </div>
    );
}
