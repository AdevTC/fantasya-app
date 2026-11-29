import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { db } from '../config/firebase';
import { loadPlayersCatalog } from './players';
import { currentEntry, positionCode } from '../utils/players';
import { normalizeText } from '../utils/text';

// Búsquedas compartidas por la página de búsqueda y el buscador rápido (Ctrl+K).

let leagueNamesPromise = null;

/** Nombres de todas las ligas, descargados una vez por sesión. */
function loadLeagueNames() {
    if (!leagueNamesPromise) {
        leagueNamesPromise = getDocs(collection(db, 'leagues'))
            .then((snapshot) => snapshot.docs.map((d) => ({ id: d.id, name: d.data().name || '' })))
            .catch((error) => {
                leagueNamesPromise = null;
                throw error;
            });
    }
    return leagueNamesPromise;
}

/** Usuarios cuyo nombre empieza por el texto (los nombres se guardan en minúsculas). */
export async function searchUsers(term, max = 10) {
    const prefix = term.replace(/^@/, '').trim().toLowerCase();
    if (!prefix) return [];
    const snapshot = await getDocs(query(
        collection(db, 'users'),
        where('username', '>=', prefix),
        where('username', '<=', `${prefix}`),
        limit(max),
    ));
    return snapshot.docs.map((d) => ({ id: d.id, username: d.data().username, photoURL: d.data().photoURL }));
}

export async function searchLeagues(term, max = 8) {
    const needle = normalizeText(term.trim());
    if (!needle) return [];
    const leagues = await loadLeagueNames();
    return leagues.filter((league) => normalizeText(league.name).includes(needle)).slice(0, max);
}

export async function searchPlayers(term, max = 8) {
    const needle = normalizeText(term.trim());
    if (!needle) return [];
    const catalog = await loadPlayersCatalog();
    return catalog
        .filter((player) => normalizeText(player.name).includes(needle))
        .slice(0, max)
        .map((player) => ({
            id: player.id,
            name: player.name,
            photoUrl: player.photoUrl || null,
            team: currentEntry(player.teamHistory)?.teamName || 'Sin equipo',
            code: positionCode(currentEntry(player.positionHistory)?.position),
        }));
}

export async function searchPostsByTag(rawTag, max = 20) {
    const tag = normalizeText(rawTag).replace(/[^a-z0-9]/g, '');
    if (!tag) return { tag, posts: [] };
    const snapshot = await getDocs(query(
        collection(db, 'posts'),
        where('tags', 'array-contains', tag),
        orderBy('createdAt', 'desc'),
        limit(max),
    ));
    return { tag, posts: snapshot.docs.map((d) => ({ id: d.id, ...d.data() })) };
}

/**
 * Busca a la vez usuarios, ligas y jugadores; con "#etiqueta" busca publicaciones.
 * Si una fuente falla, las demás siguen devolviendo resultados.
 */
export async function searchAll(term) {
    if (term.startsWith('#')) return searchPostsByTag(term.slice(1));
    const [users, leagues, players] = await Promise.all([
        searchUsers(term).catch(() => []),
        searchLeagues(term.replace(/^@/, '')).catch(() => []),
        searchPlayers(term.replace(/^@/, '')).catch(() => []),
    ]);
    return { users, leagues, players };
}
