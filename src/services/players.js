import { collection, doc, getDoc, getDocs, orderBy, query } from 'firebase/firestore';
import { db } from '../config/firebase';

// El catálogo de jugadores se descarga una vez y se reutiliza unos minutos
// entre pantallas (editor de alineación, estadísticas de fichajes…).
const CACHE_MS = 5 * 60 * 1000;
let cache = { at: 0, promise: null };

/** Entrada compacta de `catalog/players-N` → misma forma que un documento de `players`. */
function fromSnapshot(entry) {
    return {
        id: entry.id,
        name: entry.name,
        photoUrl: entry.photo || null,
        teamBadgeUrl: entry.badge || null,
        status: entry.status || null,
        marketValue: entry.value ?? null,
        fantasyPoints: entry.points ?? null,
        teamHistory: entry.team ? [{ teamName: entry.team, endDate: null }] : [],
        positionHistory: entry.position ? [{ position: entry.position, endDate: null }] : [],
    };
}

/**
 * Si el servidor ha publicado la copia compacta (`catalog/players`), se leen
 * unos pocos documentos en vez de uno por jugador. Si no, la colección entera.
 */
async function fetchCatalog() {
    const index = await getDoc(doc(db, 'catalog', 'players')).catch(() => null);
    const chunks = index?.exists() ? Number(index.data().chunks) || 0 : 0;
    if (chunks > 0) {
        const parts = await Promise.all(Array.from({ length: chunks }, (_, i) => getDoc(doc(db, 'catalog', `players-${i}`))));
        return parts.flatMap((part) => part.data()?.players || []).map(fromSnapshot);
    }
    const snapshot = await getDocs(query(collection(db, 'players'), orderBy('name')));
    // Las fichas unidas a otro jugador (`mergedInto`) se conservan pero no se listan.
    return snapshot.docs.map((d) => ({ id: d.id, ...d.data() })).filter((player) => !player.mergedInto);
}

export function loadPlayersCatalog({ force = false } = {}) {
    if (!force && cache.promise && Date.now() - cache.at < CACHE_MS) return cache.promise;
    cache = {
        at: Date.now(),
        promise: fetchCatalog().catch((error) => {
            cache = { at: 0, promise: null };
            throw error;
        }),
    };
    return cache.promise;
}

/** Olvida la copia en memoria (tras añadir, editar o borrar jugadores). */
export function invalidatePlayersCatalog() {
    cache = { at: 0, promise: null };
}
