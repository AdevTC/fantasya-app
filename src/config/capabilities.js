import { isUsingEmulators } from './firebase';
import { resolveCapabilities, resolveFantasyCatalogEnabled } from './capability-policy';

const capabilities = resolveCapabilities({
  isDev: import.meta.env.DEV,
  isUsingEmulators,
});

export const playerSyncEnabled = capabilities.playerSync;

export const fantasyCatalogEnabled = resolveFantasyCatalogEnabled({
  isDev: import.meta.env.DEV,
  isUsingEmulators,
  flag: import.meta.env.VITE_ENABLE_FANTASY_CATALOG,
});
