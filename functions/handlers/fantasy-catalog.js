const { db } = require('../lib/firebase');
const { requireAuth, requireSuperAdmin } = require('../lib/authz');
const { rebuildCatalogSnapshot, syncFantasyCatalog } = require('../lib/fantasy-catalog');

/** Solo superadmins. Por defecto trae los datos reales; `source: 'fixture'` usa la muestra local. */
async function syncFantasyCatalogHandler(request, options = {}) {
  const uid = await requireSuperAdmin(request);
  const source = request.data?.source === 'fixture' ? 'fixture' : 'live';
  const syncImpl = options.syncImpl || syncFantasyCatalog;
  const result = await syncImpl({ requestedBy: uid, source, fetchImpl: options.fetchImpl });
  return {
    ...result,
    message: `Catálogo actualizado: ${result.created} nuevos, ${result.updated} actualizados.`,
  };
}

async function getFantasyCatalogStatusHandler(request) {
  requireAuth(request);
  const snapshot = await db.doc('config/fantasyCatalogSync').get();
  if (!snapshot.exists) return { status: 'never_synced', lastSync: null, catalogCount: 0 };
  const data = snapshot.data();
  return {
    status: data.status || 'unknown',
    lastSync: data.lastSync?.toMillis?.() || null,
    catalogCount: data.catalogCount || 0,
    created: data.created || 0,
    updated: data.updated || 0,
    matchedByName: data.matchedByName || 0,
    lastError: data.lastError || null,
    source: data.source || null,
  };
}

/** Tras editar jugadores a mano, vuelve a publicar la copia compacta del catálogo. */
async function rebuildPlayersCatalogHandler(request) {
  await requireSuperAdmin(request);
  return rebuildCatalogSnapshot();
}

module.exports = {
  getFantasyCatalogStatusHandler,
  rebuildPlayersCatalogHandler,
  syncFantasyCatalogHandler,
};
