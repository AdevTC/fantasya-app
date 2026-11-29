import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { db } from '../config/firebase';

// El catálogo de jugadores se descarga una vez y se reutiliza unos minutos
// entre pantallas (editor de alineación, estadísticas de fichajes…).
const CACHE_MS = 5 * 60 * 1000;
let cache = { at: 0, promise: null };

export function loadPlayersCatalog({ force = false } = {}) {
    if (!force && cache.promise && Date.now() - cache.at < CACHE_MS) return cache.promise;
    cache = {
        at: Date.now(),
        promise: getDocs(query(collection(db, 'players'), orderBy('name')))
            .then((snapshot) => snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })))
            .catch((error) => {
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
