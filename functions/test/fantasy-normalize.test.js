const test = require('node:test');
const assert = require('node:assert/strict');
const fixture = require('../fixtures/laliga-fantasy.json');
const {
  buildCatalogUpdates,
  moveHistory,
  normalizeName,
  toSnapshotEntry,
} = require('../lib/fantasy-normalize');

const NOW = new Date('2026-11-29T10:00:00Z');
const BEFORE = new Date('2026-01-01T00:00:00Z');

test('normalizes names for matching', () => {
  assert.equal(normalizeName('  Iñaki   WILLIAMS '), 'inaki williams');
  assert.equal(normalizeName('Unai Simón'), 'unai simon');
});

test('history only moves when the value changes', () => {
  const start = [{ teamName: 'Athletic Club', startDate: BEFORE, endDate: null }];
  assert.deepEqual(moveHistory(start, 'teamName', 'Athletic Club', NOW), start);
  const moved = moveHistory(start, 'teamName', 'Real Madrid', NOW);
  assert.deepEqual(moved, [
    { teamName: 'Athletic Club', startDate: BEFORE, endDate: NOW },
    { teamName: 'Real Madrid', startDate: NOW, endDate: null },
  ]);
  assert.equal(start[0].endDate, null, 'the input history is not mutated');
});

test('new catalog gets one document per Fantasy player with photo, team and status', () => {
  const { writes, stats } = buildCatalogUpdates({ rawPlayers: fixture.players, rawTeams: fixture.teams, now: NOW });
  assert.equal(writes.length, fixture.players.length);
  assert.deepEqual(stats, { created: fixture.players.length, updated: 0, matchedByName: 0, skipped: 0 });

  const simon = writes.find((w) => w.data.fantasyId === '68');
  assert.equal(simon.id, 'lf-68');
  assert.equal(simon.data.name, 'Unai Simón');
  assert.equal(simon.data.position, 'Portero');
  assert.equal(simon.data.teamName, 'Athletic Club');
  assert.match(simon.data.photoUrl, /^https:\/\/assets-fantasy\.llt-services\.com\/players\//);
  assert.match(simon.data.teamBadgeUrl, /^https:\/\//);
  assert.equal(typeof simon.data.marketValue, 'number');
  assert.deepEqual(simon.data.teamHistory, [{ teamName: 'Athletic Club', startDate: NOW, endDate: null }]);

  assert.equal(writes.find((w) => w.data.fantasyId === '2527').data.position, 'Entrenador');
  assert.equal(writes.find((w) => w.data.fantasyId === '1484').data.status, 'injured');
});

test('manual players keep their id and name; synced ones are found by fantasyId', () => {
  const existing = [
    { id: 'manual-simon', data: { name: 'Unai Simon', teamHistory: [{ teamName: 'Athletic Club', startDate: BEFORE, endDate: null }] } },
    { id: 'lf-67', data: { name: 'Marcos Llorente', fantasyId: '67', teamHistory: [{ teamName: 'Real Madrid', startDate: BEFORE, endDate: null }] } },
    { id: 'dup-a', data: { name: 'Barrios' } },
    { id: 'dup-b', data: { name: 'Barrios' } },
  ];
  const { writes, stats } = buildCatalogUpdates({ rawPlayers: fixture.players, rawTeams: fixture.teams, existing, now: NOW });

  const simon = writes.find((w) => w.data.fantasyId === '68');
  assert.equal(simon.id, 'manual-simon');
  assert.equal(simon.data.name, 'Unai Simon');
  assert.equal(simon.data.teamHistory.length, 1);

  const llorente = writes.find((w) => w.data.fantasyId === '67');
  assert.equal(llorente.id, 'lf-67');
  assert.equal(llorente.data.teamHistory.length, 2, 'a team change closes the previous entry');
  assert.equal(llorente.data.teamHistory[0].endDate, NOW);

  // Dos jugadores manuales con el mismo nombre: no se adivina, se crea uno nuevo.
  assert.equal(writes.find((w) => w.data.fantasyId === '1565').id, 'lf-1565');
  assert.equal(stats.matchedByName, 1);
  assert.equal(stats.updated, 2);
});

test('invalid entries are skipped and unsafe image URLs dropped', () => {
  const { writes, stats } = buildCatalogUpdates({
    rawPlayers: [
      { id: '', nickname: 'Sin id' },
      { id: 'a/b', nickname: 'Con barra' },
      { id: '9', nickname: 'Bien', image: 'javascript:alert(1)', positionId: '4', teamId: 'x' },
    ],
    rawTeams: [],
    now: NOW,
  });
  assert.equal(stats.skipped, 2);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].data.photoUrl, null);
  assert.equal(writes[0].data.teamName, null);
});

test('snapshot entries are compact and fall back to the histories', () => {
  assert.deepEqual(toSnapshotEntry('p1', {
    name: 'Manual',
    teamHistory: [{ teamName: 'Old', endDate: BEFORE }, { teamName: 'Sevilla FC', endDate: null }],
    positionHistory: [{ position: 'Defensa', endDate: null }],
  }), { id: 'p1', name: 'Manual', team: 'Sevilla FC', position: 'Defensa' });
  assert.equal(toSnapshotEntry('p2', {}), null);
});
