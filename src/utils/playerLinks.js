// Vincular a mano un jugador del catálogo con su ficha de LaLiga Fantasy.
//
// La sincronización une sola los jugadores manuales cuando nombre, equipo y
// posición encajan sin dudas. Para el resto, un superadmin guarda el
// `fantasyId` en el jugador manual y la siguiente sincronización pasa los
// datos de la ficha `lf-*` al manual (que conserva su id y su nombre).
import { normalizeText } from './text.js';
import { currentEntry } from './players.js';

const SYNC_ID_PREFIX = 'lf-';

export const isSyncCreated = (id) => String(id || '').startsWith(SYNC_ID_PREFIX);

const words = (value) => normalizeText(value).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
const positionOf = (player) => player?.position || currentEntry(player?.positionHistory)?.position || null;
export const teamOf = (player) => player?.teamName || currentEntry(player?.teamHistory)?.teamName || null;

/** Jugadores que se ven en la gestión: los ya unidos a otro quedan fuera. */
export const visiblePlayers = (players) => players.filter((player) => !player.mergedInto);

/** Manual sin ficha de LaLiga Fantasy: se puede vincular. */
export const canLink = (player) => !isSyncCreated(player.id) && !player.fantasyId && !player.mergedInto;

/**
 * Vinculaciones guardadas que esperan a la sincronización: el manual ya tiene
 * el `fantasyId` y la ficha `lf-*` con ese id todavía existe.
 */
export function pendingLinks(players) {
    const syncCreated = new Set(players
        .filter((p) => isSyncCreated(p.id) && p.fantasyId && !p.mergedInto)
        .map((p) => String(p.fantasyId)));
    return players.filter((p) => !isSyncCreated(p.id) && p.fantasyId && !p.mergedInto && syncCreated.has(String(p.fantasyId)));
}

/**
 * Fichas de LaLiga Fantasy que se pueden vincular con `manual`, de más a menos
 * probable. Sin texto se busca por las palabras de su nombre.
 */
export function linkCandidates(manual, players, search = '', limit = 30) {
    const claimed = new Set(players.filter((p) => !isSyncCreated(p.id) && p.fantasyId).map((p) => String(p.fantasyId)));
    const terms = words(search).length > 0 ? words(search) : words(manual?.name).filter((w) => w.length > 2);
    if (terms.length === 0) return [];
    const manualPosition = positionOf(manual);
    const manualTeam = normalizeText(teamOf(manual) || '');

    return players
        .filter((p) => isSyncCreated(p.id) && p.fantasyId && !p.mergedInto && !claimed.has(String(p.fantasyId)))
        .map((p) => {
            const nameWords = words(p.name);
            const hits = terms.filter((term) => nameWords.some((w) => w.startsWith(term) || term.startsWith(w) && w.length > 2)).length;
            if (hits === 0) return null;
            let score = hits * 10;
            if (manualPosition && positionOf(p) === manualPosition) score += 3;
            if (manualTeam && normalizeText(teamOf(p) || '') === manualTeam) score += 2;
            return { player: p, score };
        })
        .filter(Boolean)
        .sort((a, b) => b.score - a.score || a.player.name.localeCompare(b.player.name, 'es'))
        .slice(0, limit)
        .map((entry) => entry.player);
}
