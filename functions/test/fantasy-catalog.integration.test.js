const test = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('../lib/firebase');
const { seedEmulators } = require('../scripts/seed-emulators');
const { resetTestEmulators } = require('./support/emulator-test-env');
const fixture = require('../fixtures/laliga-fantasy.json');
const { FANTASY_HEADERS, syncFantasyCatalog } = require('../lib/fantasy-catalog');
const {
  getFantasyCatalogStatusHandler,
  rebuildPlayersCatalogHandler,
  runScheduledFantasySync,
  syncFantasyCatalogHandler,
} = require('../handlers/fantasy-catalog');

const noNetwork = () => {
  throw new Error('network must not be called');
};

async function readSnapshot() {
  const index = (await db.doc('catalog/players').get()).data();
  const chunks = await Promise.all(
    Array.from({ length: index.chunks }, (_, i) => db.doc(`catalog/players-${i}`).get()),
  );
  return { index, players: chunks.flatMap((c) => c.data().players) };
}

test.beforeEach(async () => {
  await resetTestEmulators();
  await seedEmulators();
});

test('fixture sync adds Fantasy players, keeps manual ones and publishes the snapshot', async () => {
  const result = await syncFantasyCatalog({
    requestedBy: 'dev-superadmin',
    source: 'fixture',
    fetchImpl: noNetwork,
    now: () => new Date('2026-11-29T10:00:00Z'),
  });

  assert.equal(result.created, fixture.players.length);
  assert.equal(result.updated, 0);
  const simon = (await db.doc('players/lf-68').get()).data();
  assert.equal(simon.name, 'Unai Simón');
  assert.equal(simon.status, 'ok');
  assert.match(simon.photoUrl, /^https:\/\/assets-fantasy/);
  assert.ok(simon.fantasyUpdatedAt);
  assert.ok((await db.doc('players/dev-player').get()).exists, 'manual player is kept');

  const { index, players } = await readSnapshot();
  assert.equal(index.count, fixture.players.length + 1);
  assert.equal(players.length, index.count);
  assert.deepEqual(players.find((p) => p.id === 'lf-68'), {
    id: 'lf-68',
    name: 'Unai Simón',
    team: 'Athletic Club',
    position: 'Portero',
    photo: simon.photoUrl,
    badge: simon.teamBadgeUrl,
    status: 'ok',
    value: simon.marketValue,
    points: simon.fantasyPoints,
  });

  const status = await getFantasyCatalogStatusHandler({ auth: { uid: 'dev-user' } });
  assert.equal(status.status, 'completed');
  assert.equal(status.catalogCount, index.count);
});

test('a second sync updates instead of duplicating', async () => {
  const options = { requestedBy: 'dev-superadmin', source: 'fixture', fetchImpl: noNetwork };
  await syncFantasyCatalog(options);
  const second = await syncFantasyCatalog(options);
  assert.equal(second.created, 0);
  assert.equal(second.updated, fixture.players.length);
  assert.equal((await db.collection('players').get()).size, fixture.players.length + 1);
});

test('live sync sends the required headers and refuses an incomplete answer', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, headers: init.headers });
    return { ok: true, status: 200, json: async () => (url.includes('teams') ? fixture.teams : fixture.players) };
  };

  await assert.rejects(
    syncFantasyCatalog({ requestedBy: 'dev-superadmin', source: 'live', fetchImpl }),
    /incompleta/,
  );
  assert.equal(calls.length, 2);
  assert.ok(calls.every((c) => c.headers['x-app'] === FANTASY_HEADERS['x-app'] && c.url.includes('x-lang=es')));
  assert.ok(calls.some((c) => c.url.endsWith('/api/v1/competition/1/players?x-lang=es')));
  assert.equal((await db.doc('players/lf-68').get()).exists, false, 'nothing is written on failure');
  const status = (await db.doc('config/fantasyCatalogSync').get()).data();
  assert.equal(status.status, 'error');
});

test('only superadmins can sync or rebuild, and a running sync blocks another', async () => {
  await assert.rejects(
    syncFantasyCatalogHandler({ auth: { uid: 'dev-user' }, data: { source: 'fixture' } }),
    (error) => error.code === 'permission-denied',
  );
  await assert.rejects(
    rebuildPlayersCatalogHandler({ auth: { uid: 'dev-league-admin' } }),
    (error) => error.code === 'permission-denied',
  );

  await db.doc('config/fantasyCatalogSync').set({
    status: 'in_progress',
    leaseUntil: new Date(Date.now() + 60_000),
  });
  await assert.rejects(
    syncFantasyCatalogHandler({ auth: { uid: 'dev-superadmin' }, data: { source: 'fixture' } }),
    (error) => error.code === 'already-exists',
  );
});

test('rebuild publishes manual edits made directly in players', async () => {
  await db.doc('players/manual-new').set({
    name: 'Nuevo Manual',
    teamHistory: [{ teamName: 'Sevilla FC', endDate: null }],
    positionHistory: [{ position: 'Defensa', endDate: null }],
  });
  const result = await rebuildPlayersCatalogHandler({ auth: { uid: 'dev-superadmin' } });
  assert.equal(result.count, 2);
  const { players } = await readSnapshot();
  assert.deepEqual(players.find((p) => p.id === 'manual-new'), {
    id: 'manual-new', name: 'Nuevo Manual', team: 'Sevilla FC', position: 'Defensa',
  });
});

test('duplicates created by an earlier sync are folded into the manual players', async () => {
  const options = { requestedBy: 'dev-superadmin', source: 'fixture', fetchImpl: noNetwork };
  await syncFantasyCatalog(options);

  // Como en producción: jugadores manuales con el nombre completo y el equipo antiguo.
  await db.doc('players/manual-guruzeta').set({
    name: 'Gorka Guruzeta',
    teamHistory: [{ teamName: 'Athletic Club', startDate: new Date('2025-01-01'), endDate: null }],
    positionHistory: [{ position: 'Delantero', startDate: new Date('2025-01-01'), endDate: null }],
  });
  await db.doc('players/manual-simeone').set({
    name: 'Diego Pablo Simeone',
    teamHistory: [{ teamName: 'Club Atlético de Madrid', startDate: new Date('2025-01-01'), endDate: null }],
    positionHistory: [{ position: 'Entrenador', startDate: new Date('2025-01-01'), endDate: null }],
  });
  // Y uno vinculado a mano desde la gestión: solo lleva el fantasyId.
  await db.doc('players/manual-llorente').set({ name: 'Marcos Llorente Moreno', fantasyId: '67' });

  const second = await syncFantasyCatalog(options);
  assert.equal(second.mergedDuplicates, 3);
  assert.equal(second.created, 0);

  const guruzeta = (await db.doc('players/manual-guruzeta').get()).data();
  assert.equal(guruzeta.name, 'Gorka Guruzeta');
  assert.equal(guruzeta.fantasyId, '1484');
  assert.equal(guruzeta.status, 'injured');
  assert.match(guruzeta.photoUrl, /^https:\/\//);
  const leftover = (await db.doc('players/lf-1484').get()).data();
  assert.equal(leftover.mergedInto, 'manual-guruzeta', 'the duplicate is kept for old references');
  assert.equal(leftover.fantasyId, undefined);
  assert.equal((await db.doc('players/lf-67').get()).data().mergedInto, 'manual-llorente');
  assert.equal((await db.doc('players/manual-llorente').get()).data().teamName, 'Atlético de Madrid');

  const { index, players } = await readSnapshot();
  const ids = players.map((p) => p.id);
  assert.equal(index.count, fixture.players.length + 1, 'same size as before: duplicates left the catalog');
  assert.ok(!ids.includes('lf-1484') && !ids.includes('lf-2527') && !ids.includes('lf-67'));
  assert.equal(players.find((p) => p.id === 'manual-simeone').team, 'Atlético de Madrid');

  const third = await syncFantasyCatalog(options);
  assert.equal(third.mergedDuplicates, 0);
  assert.equal(third.created, 0, 'merged duplicates are not created again');
  assert.equal((await db.doc('players/lf-1484').get()).data().mergedInto, 'manual-guruzeta');

  const status = await getFantasyCatalogStatusHandler({ auth: { uid: 'dev-user' } });
  assert.equal(status.mergedDuplicates, 0);
});

test('outside the emulator the sample data is never used', async () => {
  let received = null;
  const syncImpl = async (input) => {
    received = input;
    return { created: 0, updated: 0 };
  };
  await syncFantasyCatalogHandler(
    { auth: { uid: 'dev-superadmin' }, data: { source: 'fixture' } },
    { env: { FUNCTIONS_EMULATOR: 'false' }, syncImpl },
  );
  assert.equal(received.source, 'live');
  assert.equal(received.requestedBy, 'dev-superadmin');
});

test('the daily job waits for a first manual sync and skips a running one', async () => {
  const calls = [];
  const syncImpl = async (input) => {
    calls.push(input);
    return { created: 0, updated: 7, catalogCount: 8 };
  };

  assert.deepEqual(await runScheduledFantasySync({ syncImpl }), { skipped: 'never_synced' });
  assert.equal(calls.length, 0);

  await syncFantasyCatalog({ requestedBy: 'dev-superadmin', source: 'fixture', fetchImpl: noNetwork });
  const result = await runScheduledFantasySync({ syncImpl });
  assert.equal(result.updated, 7);
  assert.deepEqual(calls.map((c) => [c.requestedBy, c.source]), [['scheduler', 'live']]);

  const busy = async () => {
    const error = new Error('busy');
    error.code = 'already-exists';
    throw error;
  };
  assert.deepEqual(await runScheduledFantasySync({ syncImpl: busy }), { skipped: 'in_progress' });
});
