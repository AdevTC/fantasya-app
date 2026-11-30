// Utilidades del catálogo de jugadores (`players`).

/** Entrada vigente de un historial ({..., endDate: null}) o la última. */
export function currentEntry(history) {
    if (!Array.isArray(history) || history.length === 0) return null;
    return history.find((entry) => !entry?.endDate) || history[history.length - 1];
}

/**
 * Equipo actual de un jugador: el de LaLiga Fantasy, el del historial o, en
 * las fichas importadas antes del historial, el texto que guardan en `team`.
 */
export function currentTeam(player) {
    const legacy = typeof player?.team === 'string' ? player.team.trim() : '';
    return player?.teamName || currentEntry(player?.teamHistory)?.teamName || legacy || null;
}

const POSITION_CODES = {
    portero: 'POR',
    defensa: 'DEF',
    centrocampista: 'MED',
    delantero: 'DEL',
    entrenador: 'ENT',
    por: 'POR',
    def: 'DEF',
    med: 'MED',
    del: 'DEL',
};

/** Código corto de posición (POR, DEF, MED, DEL, ENT) a partir del nombre largo. */
export function positionCode(position) {
    if (!position) return '';
    return POSITION_CODES[String(position).trim().toLowerCase()] || String(position).slice(0, 3).toUpperCase();
}

// Clases literales (Tailwind solo conserva las clases que aparecen escritas tal cual).
const POSITION_CLASSES = {
    POR: 'pos pos-por',
    DEF: 'pos pos-def',
    MED: 'pos pos-med',
    DEL: 'pos pos-del',
};

/** Clases de la etiqueta de posición (POR, DEF, MED, DEL; resto en neutro). */
export function positionClass(code) {
    return POSITION_CLASSES[code] || 'pos bg-surface-3 !text-fg';
}

/** Clase de la chapa de puntos según la puntuación de un jugador en una jornada. */
export function pointsClass(points) {
    if (points === null || points === undefined || Number.isNaN(Number(points))) return 'pt pt-none';
    const n = Number(points);
    if (n < 0) return 'pt pt-neg';
    if (n < 5) return 'pt pt-low';
    if (n < 10) return 'pt pt-mid';
    if (n < 15) return 'pt pt-high';
    return 'pt pt-top';
}

// Estado del jugador según LaLiga Fantasy ("ok" no se muestra).
export const PLAYER_STATUS = Object.freeze({
    injured: { label: 'Lesionado', className: 'pill pill-down' },
    suspended: { label: 'Sancionado', className: 'pill pill-down' },
    doubtful: { label: 'Duda', className: 'pill pill-gold' },
    out_of_league: { label: 'Fuera de LaLiga', className: 'pill pill-muted' },
});
