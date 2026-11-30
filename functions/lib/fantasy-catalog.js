// Sincroniza el catálogo `players` con la API pública (no oficial) de LaLiga Fantasy
// y publica una copia compacta en `catalog/players*` para que la app lo cargue
// con unas pocas lecturas en vez de una por jugador.
const fixture = require('../fixtures/laliga-fantasy.json');
const { HttpsError } = require('firebase-functions/v2/https');
const { Timestamp } = require('firebase-admin/firestore');
const { db, FieldValue } = require('./firebase');
const { requireDocumentId } = require('./league-authz');
const { buildCatalogUpdates, toSnapshotEntry } = require('./fantasy-normalize');

const FANTASY_API_BASE = 'https://fantasy-api.llt-services.com/api';
// Sin `x-app: 2` la API responde 404. El Referer imita a la web oficial.
const FANTASY_HEADERS = Object.freeze({
  Accept: 'application/json',
  Referer: 'https://fantasy.laliga.com/',
  'x-app': '2',
  'x-lang': 'es',
});
const STATUS_DOC = 'config/fantasyCatalogSync';
const LEASE_MS = 5 * 60 * 1000;
const WRITE_BATCH = 400;
const SNAPSHOT_CHUNK = 500;

async function fetchJson(path, { fetchImpl, timeoutMs }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const separator = path.includes('?') ? '&' : '?';
    const response = await fetchImpl(`${FANTASY_API_BASE}${path}${separator}x-lang=es`, {
      headers: FANTASY_HEADERS,
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`LaLiga Fantasy respondió ${response.status} en ${path}.`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

/** Jugadores y equipos de la temporada actual. */
async function fetchFantasyCatalog({ fetchImpl = fetch, timeoutMs = 20000 } = {}) {
  const [players, teams] = await Promise.all([
    fetchJson('/v1/competition/1/players', { fetchImpl, timeoutMs }),
    fetchJson('/v3/teams-master', { fetchImpl, timeoutMs }),
  ]);
  // Una lista corta suele significar que la API ha cambiado: mejor no tocar el catálogo.
  if (!Array.isArray(players) || players.length < 100) {
    throw new Error('LaLiga Fantasy devolvió una lista de jugadores incompleta.');
  }
  if (!Array.isArray(teams) || teams.length === 0) {
    throw new Error('LaLiga Fantasy no devolvió los equipos.');
  }
  return { players, teams };
}

/** Reescribe la copia compacta del catálogo a partir de `players`. */
async function rebuildCatalogSnapshot() {
  const snapshot = await db.collection('players').get();
  const entries = snapshot.docs
    .map((doc) => toSnapshotEntry(doc.id, doc.data()))
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));

  const chunks = [];
  for (let i = 0; i < entries.length; i += SNAPSHOT_CHUNK) chunks.push(entries.slice(i, i + SNAPSHOT_CHUNK));
  const indexRef = db.doc('catalog/players');
  const previous = (await indexRef.get()).data()?.chunks || 0;

  const batch = db.batch();
  chunks.forEach((players, i) => batch.set(db.doc(`catalog/players-${i}`), { players }));
  for (let i = chunks.length; i < previous; i += 1) batch.delete(db.doc(`catalog/players-${i}`));
  batch.set(indexRef, {
    chunks: chunks.length,
    count: entries.length,
    builtAt: FieldValue.serverTimestamp(),
  });
  await batch.commit();
  return { count: entries.length, chunks: chunks.length };
}

async function syncFantasyCatalog({
  requestedBy,
  source,
  fetchImpl = fetch,
  now = () => new Date(),
}) {
  const safeRequestedBy = requireDocumentId(requestedBy, 'requestedBy');
  if (source !== 'fixture' && source !== 'live') {
    throw new Error('Fantasy catalog source must be fixture or live.');
  }
  const nowValue = now();
  const statusRef = db.doc(STATUS_DOC);

  await db.runTransaction(async (transaction) => {
    const status = await transaction.get(statusRef);
    const data = status.exists ? status.data() : {};
    const leaseUntil = data.leaseUntil?.toMillis?.() || 0;
    if (data.status === 'in_progress' && leaseUntil > nowValue.getTime()) {
      throw new HttpsError('already-exists', 'Ya hay una sincronización de jugadores en curso.');
    }
    transaction.set(statusRef, {
      status: 'in_progress',
      leaseUntil: Timestamp.fromMillis(nowValue.getTime() + LEASE_MS),
      startedBy: safeRequestedBy,
      startedAt: FieldValue.serverTimestamp(),
      source,
      lastError: FieldValue.delete(),
    }, { merge: true });
  });

  try {
    const raw = source === 'fixture' ? fixture : await fetchFantasyCatalog({ fetchImpl });
    const existing = (await db.collection('players').get()).docs.map((doc) => ({ id: doc.id, data: doc.data() }));
    const { writes, merges, stats } = buildCatalogUpdates({
      rawPlayers: raw.players,
      rawTeams: raw.teams,
      existing,
      now: Timestamp.fromDate(nowValue),
    });

    // Primero los datos y después las uniones: si algo falla entre medias, el
    // manual y el lf-* comparten fantasyId y la siguiente ejecución termina la unión.
    const operations = [
      ...writes.map(({ id, data }) => ({
        ref: db.doc(`players/${id}`),
        data: { ...data, mergedInto: FieldValue.delete(), fantasyUpdatedAt: FieldValue.serverTimestamp() },
      })),
      ...merges.map(({ id, mergedInto }) => ({
        ref: db.doc(`players/${id}`),
        data: { mergedInto, fantasyId: FieldValue.delete(), mergedAt: FieldValue.serverTimestamp() },
      })),
    ];
    for (let offset = 0; offset < operations.length; offset += WRITE_BATCH) {
      const batch = db.batch();
      operations.slice(offset, offset + WRITE_BATCH).forEach(({ ref, data }) => batch.set(ref, data, { merge: true }));
      await batch.commit();
    }
    const catalog = await rebuildCatalogSnapshot();

    await statusRef.set({
      status: 'completed',
      leaseUntil: FieldValue.delete(),
      lastSync: FieldValue.serverTimestamp(),
      syncedBy: safeRequestedBy,
      source,
      ...stats,
      catalogCount: catalog.count,
    }, { merge: true });

    return { success: true, source, ...stats, catalogCount: catalog.count };
  } catch (error) {
    await statusRef.set({
      status: 'error',
      leaseUntil: FieldValue.delete(),
      lastError: error.message || 'Error desconocido al sincronizar.',
      failedAt: FieldValue.serverTimestamp(),
      source,
    }, { merge: true });
    throw error;
  }
}

module.exports = {
  FANTASY_HEADERS,
  fetchFantasyCatalog,
  rebuildCatalogSnapshot,
  syncFantasyCatalog,
};
