import { httpsCallable } from 'firebase/functions';
import { functions } from '../config/firebase';
import { playerSyncEnabled } from '../config/capabilities';
import { assertPlayerSyncEnabled } from '../config/capability-policy';

const call = (name, data, options) =>
  httpsCallable(functions, name, options)(data)
    .then(({ data: result }) => result);

export const createProfile = (username) =>
  call('createProfileDocumentsV2', { username });

export const unlinkUserFromTeam = (input) =>
  call('unlinkUserFromTeamV2', input);

export const createOrGetChat = (otherUserUid) =>
  call('createOrGetChatV2', { otherUserUid });

export const setUserAppRole = (userId, appRole) =>
  call('setUserAppRole', { userId, appRole });

export const recalculateXp = () => call('recalculateXp');

export const syncLaLigaPlayers = () => {
  assertPlayerSyncEnabled(playerSyncEnabled);
  return call('syncLaLigaPlayersV2', undefined, { timeout: 540000 });
};

export const getLaLigaSyncStatus = () => {
  assertPlayerSyncEnabled(playerSyncEnabled);
  return call('getLaLigaSyncStatusV2');
};

// Catálogo desde LaLiga Fantasy (de momento solo en el emulador local).
export const syncFantasyCatalog = (source = 'live') => {
  assertPlayerSyncEnabled(playerSyncEnabled);
  return call('syncFantasyCatalogV2', { source }, { timeout: 300000 });
};

export const getFantasyCatalogStatus = () => {
  assertPlayerSyncEnabled(playerSyncEnabled);
  return call('getFantasyCatalogStatusV2');
};

export const rebuildPlayersCatalog = () => {
  assertPlayerSyncEnabled(playerSyncEnabled);
  return call('rebuildPlayersCatalogV2', undefined, { timeout: 120000 });
};
