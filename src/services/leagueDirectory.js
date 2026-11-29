import { collection, getDocs, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';

/**
 * Directorio de ligas y temporadas compartido por toda la app (inicio,
 * buscador…). Aunque lo usen varias pantallas a la vez hay una sola
 * suscripción a `leagues`, y cuando cambia una liga solo se vuelven a leer las
 * temporadas de esa liga, no las de todas.
 *
 * Cada entrada es una temporada con los datos de su liga:
 * { id (liga), name, ownerId, activeSeason, seasonId, seasonName, members, … }
 */

const EMPTY = { entries: [], loading: true, error: null };

const listeners = new Set();
const seasonsByLeague = new Map();
let state = EMPTY;
let lastLeagueIds = [];
let stopCurrent = null;

function toEntries(leagueDoc, seasonsSnapshot) {
    const league = leagueDoc.data();
    return seasonsSnapshot.docs.map((seasonDoc) => {
        const season = seasonDoc.data();
        return {
            id: leagueDoc.id,
            name: league.name || '',
            ownerId: league.ownerId,
            createdAt: league.createdAt?.toDate ? league.createdAt.toDate() : null,
            activeSeason: league.activeSeason,
            rules: league.rules || '',
            seasonId: seasonDoc.id,
            seasonNumber: season.seasonNumber ?? 0,
            seasonName: season.name || '',
            seasonPhotoURL: season.seasonPhotoURL,
            description: season.description || '',
            prizes: season.prizes || '',
            members: season.members || {},
            inviteCode: season.inviteCode,
            archived: season.archived === true,
        };
    });
}

async function loadLeague(leagueDoc) {
    const seasons = await getDocs(collection(db, 'leagues', leagueDoc.id, 'seasons'));
    seasonsByLeague.set(leagueDoc.id, toEntries(leagueDoc, seasons));
}

function emit(next) {
    state = next;
    listeners.forEach((listener) => listener(state));
}

function emitEntries() {
    emit({ entries: lastLeagueIds.flatMap((id) => seasonsByLeague.get(id) || []), loading: false, error: null });
}

function start() {
    let active = true;
    // Los cambios se procesan en orden para no mezclar lecturas de dos instantáneas.
    let queue = Promise.resolve();
    const leagueDocs = new Map();

    const unsubscribe = onSnapshot(
        collection(db, 'leagues'),
        (snapshot) => {
            queue = queue
                .then(async () => {
                    const changes = snapshot.docChanges();
                    await Promise.all(changes.map(({ type, doc: leagueDoc }) => {
                        if (type === 'removed') {
                            seasonsByLeague.delete(leagueDoc.id);
                            leagueDocs.delete(leagueDoc.id);
                            return null;
                        }
                        leagueDocs.set(leagueDoc.id, leagueDoc);
                        return loadLeague(leagueDoc);
                    }));
                    if (!active) return;
                    lastLeagueIds = snapshot.docs.map((d) => d.id);
                    emitEntries();
                })
                .catch((error) => {
                    console.error('Error cargando las ligas:', error);
                    if (active) emit({ ...state, loading: false, error });
                });
        },
        (error) => {
            console.error('Error cargando las ligas:', error);
            emit({ ...state, loading: false, error });
        },
    );

    stopCurrent = {
        leagueDocs,
        stop: () => {
            active = false;
            unsubscribe();
            seasonsByLeague.clear();
            lastLeagueIds = [];
            state = EMPTY;
            stopCurrent = null;
        },
    };
}

/** Escucha el directorio; devuelve la función para dejar de escuchar. */
export function subscribeLeagueDirectory(listener) {
    listeners.add(listener);
    if (!stopCurrent) start();
    listener(state);
    return () => {
        listeners.delete(listener);
        if (listeners.size === 0) stopCurrent?.stop();
    };
}

/**
 * Vuelve a leer las temporadas de una liga. Hace falta tras cambios que solo
 * tocan la temporada (unirse con código, archivar), porque la suscripción
 * escucha las ligas, no sus temporadas.
 */
export async function refreshLeague(leagueId) {
    const leagueDoc = stopCurrent?.leagueDocs.get(leagueId);
    if (!leagueDoc) return;
    await loadLeague(leagueDoc);
    if (stopCurrent) emitEntries();
}
