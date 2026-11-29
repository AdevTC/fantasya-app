export const resolveCapabilities = ({ isDev, isUsingEmulators }) =>
  Object.freeze({
    playerSync: isDev === true && isUsingEmulators === true,
  });

export function assertPlayerSyncEnabled(enabled) {
  if (enabled !== true) {
    const error = new Error('La sincronización sólo está disponible en local.');
    error.code = 'failed-precondition';
    throw error;
  }
}

export function resolveCatalogueViewState({ error, isLoading, playersCount }) {
  if (error) return 'error';
  if (isLoading) return 'loading';
  if (playersCount === 0) return 'empty';
  return 'ready';
}

export const resolveCatalogueLoadPlan = ({ playerSyncEnabled }) =>
  Object.freeze({
    fetchSyncStatus: playerSyncEnabled === true,
    activeRunId: null,
  });

/**
 * Catálogo desde LaLiga Fantasy: siempre en el emulador local; en producción
 * solo cuando se activa VITE_ENABLE_FANTASY_CATALOG=true, después de desplegar
 * el grupo de funciones functions-fantasy-catalog.
 */
export const resolveFantasyCatalogEnabled = ({ isDev, isUsingEmulators, flag }) =>
  (isDev === true && isUsingEmulators === true) || flag === 'true';

export function assertFantasyCatalogEnabled(enabled) {
  if (enabled !== true) {
    const error = new Error('El catálogo de LaLiga Fantasy todavía no está activado.');
    error.code = 'failed-precondition';
    throw error;
  }
}
