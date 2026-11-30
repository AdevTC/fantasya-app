const { logger } = require('firebase-functions');
const { db } = require('../lib/firebase');
const { requireAuth, requireSuperAdmin } = require('../lib/authz');
const { rebuildCatalogSnapshot, syncFantasyCatalog } = require('../lib/fantasy-catalog');

const STATUS_DOC = 'config/fantasyCatalogSync';
const isEmulator = (env) => env.FUNCTIONS_EMULATOR === 'true';

/**
 * Solo superadmins. Trae los datos reales; la muestra local (`source: 'fixture'`)
 * solo se acepta en el emulador, para no llenar producción con datos de prueba.
 */
async function syncFantasyCatalogHandler(request, options = {}) {
  const uid = await requireSuperAdmin(request);
  const env = options.env || process.env;
  const source = request.data?.source === 'fixture' && isEmulator(env) ? 'fixture' : 'live';
  const syncImpl = options.syncImpl || syncFantasyCatalog;
  const result = await syncImpl({ requestedBy: uid, source, fetchImpl: options.fetchImpl });
  const merged = result.mergedDuplicates ? `, ${result.mergedDuplicates} duplicados unidos` : '';
  return {
    ...result,
    message: `Catálogo actualizado: ${result.created} nuevos, ${result.updated} actualizados${merged}.`,
  };
}

async function getFantasyCatalogStatusHandler(request) {
  requireAuth(request);
  const snapshot = await db.doc(STATUS_DOC).get();
  if (!snapshot.exists) return { status: 'never_synced', lastSync: null, catalogCount: 0 };
  const data = snapshot.data();
  return {
    status: data.status || 'unknown',
    lastSync: data.lastSync?.toMillis?.() || null,
    catalogCount: data.catalogCount || 0,
    created: data.created || 0,
    updated: data.updated || 0,
    matchedByName: data.matchedByName || 0,
    mergedDuplicates: data.mergedDuplicates || 0,
    lastError: data.lastError || null,
    source: data.source || null,
  };
}

/** Tras editar jugadores a mano, vuelve a publicar la copia compacta del catálogo. */
async function rebuildPlayersCatalogHandler(request) {
  await requireSuperAdmin(request);
  return rebuildCatalogSnapshot();
}

/**
 * Sincronización diaria. No hace nada hasta que un superadmin haya completado
 * la primera a mano: así nada se escribe en producción sin decidirlo.
 */
async function runScheduledFantasySync(options = {}) {
  const syncImpl = options.syncImpl || syncFantasyCatalog;
  const status = await db.doc(STATUS_DOC).get();
  if (!status.exists || !status.data().lastSync) {
    logger.info('Sincronización diaria omitida: aún no se ha hecho la primera a mano.');
    return { skipped: 'never_synced' };
  }
  try {
    const result = await syncImpl({ requestedBy: 'scheduler', source: 'live', fetchImpl: options.fetchImpl });
    logger.info('Catálogo de LaLiga Fantasy sincronizado.', {
      created: result.created,
      updated: result.updated,
      mergedDuplicates: result.mergedDuplicates,
      catalogCount: result.catalogCount,
    });
    return result;
  } catch (error) {
    if (error?.code === 'already-exists') {
      logger.info('Sincronización diaria omitida: ya hay otra en curso.');
      return { skipped: 'in_progress' };
    }
    logger.error('Falló la sincronización diaria del catálogo.', { message: error?.message });
    throw error;
  }
}

module.exports = {
  getFantasyCatalogStatusHandler,
  rebuildPlayersCatalogHandler,
  runScheduledFantasySync,
  syncFantasyCatalogHandler,
};
