const test = require('node:test');
const assert = require('node:assert/strict');
const fixture = require('../fixtures/laliga-fantasy.json');
const {
  buildCatalogUpdates,
  canonicalTeamName,
  matchManualPlayers,
  nameMatchTier,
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
  assert.deepEqual(stats, { created: fixture.players.length, updated: 0, matchedByName: 0, mergedDuplicates: 0, skipped: 0 });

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

test('name tiers understand LaLiga Fantasy nicknames', () => {
  assert.equal(nameMatchTier('Unai Simón', 'Unai Simon'), 4);
  assert.equal(nameMatchTier('A. Abqar', 'Abdel Abqar'), 3);
  assert.equal(nameMatchTier('Á. Carreras', 'Álvaro F. Carreras'), 3);
  assert.equal(nameMatchTier('A. Abqar', 'Bruno Abqar'), 0, 'the initial must match the first name');
  assert.equal(nameMatchTier('Rüdiger', 'Antonio Rüdiger'), 2);
  assert.equal(nameMatchTier('De Frutos', 'Jorge de Frutos'), 2);
  assert.equal(nameMatchTier('Raúl García', 'Raúl García de Haro'), 2);
  assert.equal(nameMatchTier('Aimar', 'Aimar Oroz'), 1);
  assert.equal(nameMatchTier('Oroz', 'Aimar'), 0, 'a one-word manual name only matches exactly');
  assert.equal(nameMatchTier('Pedri', 'Pedro González'), 0);
  assert.equal(nameMatchTier('', 'Alguien'), 0);
});

test('old team names map to the LaLiga Fantasy ones', () => {
  assert.equal(canonicalTeamName('CA Osasuna'), 'C.A. Osasuna');
  assert.equal(canonicalTeamName('Real Betis Balompié'), 'Real Betis');
  assert.equal(canonicalTeamName('Club Atlético de Madrid'), 'Atlético de Madrid');
  assert.equal(canonicalTeamName('Getafe CF'), 'Getafe CF');
  assert.equal(canonicalTeamName('Girona FC'), 'Girona FC', 'unknown teams stay as they are');
  assert.equal(canonicalTeamName(null), null);
});

const manualDoc = (id, name, teamName, position) => ({
  id,
  data: {
    name,
    ...(teamName ? { teamHistory: [{ teamName, startDate: BEFORE, endDate: null }] } : {}),
    ...(position ? { positionHistory: [{ position, startDate: BEFORE, endDate: null }] } : {}),
  },
});
const pendingPlayer = (fantasyId, nickname, teamName, position) => ({ fantasyId, nickname, teamName, position });

test('manual matching only accepts pairs without doubts', () => {
  const manual = [
    manualDoc('abqar', 'Abdel Abqar', null, 'Defensa'),
    manualDoc('aimar', 'Aimar Oroz', 'CA Osasuna', 'Centrocampista'),
    manualDoc('eric-a', 'Eric Bailly', null, 'Defensa'),
    manualDoc('eric-b', 'Eric García', null, 'Defensa'),
    manualDoc('ayoze', 'Ayoze Pérez', null, 'Delantero'),
    manualDoc('nopos', 'Nahuel Molina', null, null),
    manualDoc('romero-a', 'Carlos Romero', null, 'Defensa'),
    manualDoc('romero-b', 'Cayetano Romero', null, 'Defensa'),
    manualDoc('lemar', 'Thomas Lemar', 'Atlético de Madrid', 'Centrocampista'),
  ];
  const matches = matchManualPlayers([
    pendingPlayer('1', 'A. Abqar', 'Getafe CF', 'Defensa'),
    pendingPlayer('2', 'Aimar', 'C.A. Osasuna', 'Centrocampista'),
    pendingPlayer('3', 'Eric', 'FC Barcelona', 'Defensa'),
    pendingPlayer('4', 'Ayoze', 'Villarreal CF', 'Delantero'),
    pendingPlayer('5', 'Molina', 'Atlético de Madrid', 'Defensa'),
    pendingPlayer('6', 'C. Romero', 'RCD Espanyol', 'Defensa'),
    pendingPlayer('7', 'Lemar', 'Elche CF', 'Delantero'),
  ], manual);

  assert.equal(matches.get('1')?.id, 'abqar', 'initial and surname, same position');
  assert.equal(matches.get('2')?.id, 'aimar', 'first name is enough inside the same team (old team name)');
  assert.equal(matches.has('3'), false, 'first name without a team is too weak');
  assert.equal(matches.has('4'), false, 'first name without a team is too weak even if unique');
  assert.equal(matches.has('5'), false, 'without team or position only the exact name is trusted');
  assert.equal(matches.has('6'), false, 'two manual players fit: no guessing');
  assert.equal(matches.has('7'), false, 'a different position rejects a surname match');
});

test('a manual player claimed by two Fantasy players is left alone', () => {
  const matches = matchManualPlayers([
    pendingPlayer('1', 'Navarro', 'Athletic Club', 'Centrocampista'),
    pendingPlayer('2', 'Navarro', 'Valencia CF', 'Centrocampista'),
  ], [manualDoc('navarro', 'Robert Navarro', null, 'Centrocampista')]);
  assert.equal(matches.size, 0);
});

const RAW_TEAMS = [{ id: 't1', name: 'Getafe CF', shortName: 'GET', badgeColor: 'https://example.com/get.png' }];
const RAW_ABQAR = { id: '2776', nickname: 'A. Abqar', positionId: '2', teamId: 't1', image: 'https://example.com/abqar.png' };

test('a sync-created duplicate is folded into the manual player', () => {
  const existing = [
    manualDoc('manual-abqar', 'Abdel Abqar', 'Getafe CF', 'Defensa'),
    { id: 'lf-2776', data: { name: 'A. Abqar', fantasyId: '2776', teamName: 'Getafe CF', position: 'Defensa' } },
  ];
  const { writes, merges, stats } = buildCatalogUpdates({ rawPlayers: [RAW_ABQAR], rawTeams: RAW_TEAMS, existing, now: NOW });
  assert.deepEqual(stats, { created: 0, updated: 1, matchedByName: 0, mergedDuplicates: 1, skipped: 0 });
  assert.equal(writes[0].id, 'manual-abqar');
  assert.equal(writes[0].data.name, 'Abdel Abqar', 'the manual name is kept');
  assert.equal(writes[0].data.fantasyId, '2776');
  assert.equal(writes[0].data.photoUrl, 'https://example.com/abqar.png');
  assert.equal(writes[0].data.teamHistory.length, 1, 'same team: the old history is kept as is');
  assert.deepEqual(merges, [{ id: 'lf-2776', mergedInto: 'manual-abqar' }]);
});

test('a half-finished merge or a manual link is completed on the next sync', () => {
  const existing = [
    { id: 'manual-abqar', data: { name: 'Abdel', fantasyId: '2776' } },
    { id: 'lf-2776', data: { name: 'A. Abqar', fantasyId: '2776' } },
  ];
  const { writes, merges, stats } = buildCatalogUpdates({ rawPlayers: [RAW_ABQAR], rawTeams: RAW_TEAMS, existing, now: NOW });
  assert.equal(writes[0].id, 'manual-abqar');
  assert.equal(stats.created, 0);
  assert.equal(stats.mergedDuplicates, 1);
  assert.deepEqual(merges, [{ id: 'lf-2776', mergedInto: 'manual-abqar' }]);
});

test('merged documents are ignored: no rematch and no resurrection while the manual exists', () => {
  const existing = [
    { id: 'manual-abqar', data: { name: 'Abdel Abqar', fantasyId: '2776' } },
    { id: 'lf-2776', data: { name: 'A. Abqar', mergedInto: 'manual-abqar' } },
  ];
  const { writes, merges, stats } = buildCatalogUpdates({ rawPlayers: [RAW_ABQAR], rawTeams: RAW_TEAMS, existing, now: NOW });
  assert.equal(writes.length, 1);
  assert.equal(writes[0].id, 'manual-abqar');
  assert.deepEqual(merges, []);
  assert.equal(stats.updated, 1);
});

test('snapshot hides merged documents and uses the LaLiga Fantasy team names', () => {
  assert.equal(toSnapshotEntry('lf-1', { name: 'A. Abqar', mergedInto: 'manual-abqar' }), null);
  assert.deepEqual(toSnapshotEntry('old', {
    name: 'Viejo',
    teamHistory: [{ teamName: 'Real Betis Balompié', endDate: null }],
  }), { id: 'old', name: 'Viejo', team: 'Real Betis' });
});

test('old imported players keep the club stored in the legacy team field', () => {
  assert.deepEqual(toSnapshotEntry('legacy', { name: 'Nacho Vidal', team: 'Real Oviedo', position: 'Defensa' }),
    { id: 'legacy', name: 'Nacho Vidal', team: 'Real Oviedo', position: 'Defensa' });
  assert.equal(toSnapshotEntry('legacy-alias', { name: 'Aimar Oroz', team: 'CA Osasuna' }).team, 'C.A. Osasuna',
    'legacy names are mapped like the rest');
  assert.equal(toSnapshotEntry('newer', {
    name: 'Iker', team: 'Real Oviedo', teamHistory: [{ teamName: 'RC Deportivo', endDate: null }],
  }).team, 'RC Deportivo', 'the history wins over the legacy field');
  assert.equal(toSnapshotEntry('blank', { name: 'Sin club', team: '   ' }).team, undefined);

  const legacyDoc = (id, name, team, position) => ({ id, data: { name, team, positionHistory: [{ position, endDate: null }] } });
  const matches = matchManualPlayers([pendingPlayer('9', 'Aimar', 'C.A. Osasuna', 'Centrocampista')],
    [legacyDoc('aimar', 'Aimar Oroz', 'CA Osasuna', 'Centrocampista')]);
  assert.equal(matches.get('9')?.id, 'aimar', 'the legacy club counts as the same team for matching');
});
