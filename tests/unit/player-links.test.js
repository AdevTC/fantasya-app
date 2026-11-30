import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { canLink, linkCandidates, pendingLinks, visiblePlayers } from '../../src/utils/playerLinks.js';
import { LALIGA_TEAMS } from '../../src/config/laligaTeams.js';
import { currentTeam } from '../../src/utils/players.js';

const require = createRequire(import.meta.url);
const { canonicalTeamName } = require('../../functions/lib/fantasy-normalize.js');

const history = (key, value) => [{ [key]: value, endDate: null }];
const players = [
    { id: 'manual-abqar', name: 'Abdel Abqar', positionHistory: history('position', 'Defensa'), teamHistory: history('teamName', 'Getafe CF') },
    { id: 'manual-pedri', name: 'Pedri González', positionHistory: history('position', 'Centrocampista') },
    { id: 'manual-linked', name: 'Ayoze Pérez', fantasyId: '700' },
    { id: 'lf-2776', name: 'A. Abqar', fantasyId: '2776', position: 'Defensa', teamName: 'Getafe CF' },
    { id: 'lf-2777', name: 'Abqar', fantasyId: '2777', position: 'Delantero', teamName: 'Elche CF' },
    { id: 'lf-500', name: 'Pedri', fantasyId: '500', position: 'Centrocampista', teamName: 'FC Barcelona' },
    { id: 'lf-700', name: 'Ayoze', fantasyId: '700', position: 'Delantero', teamName: 'Villarreal CF' },
    { id: 'lf-old', name: 'Viejo', mergedInto: 'manual-x' },
];

test('merged documents are hidden and only manual players without a link can be linked', () => {
    assert.ok(!visiblePlayers(players).some((p) => p.id === 'lf-old'));
    assert.deepEqual(players.filter(canLink).map((p) => p.id), ['manual-abqar', 'manual-pedri']);
});

test('saved links wait for the sync while the lf-* document is still there', () => {
    assert.deepEqual(pendingLinks(players).map((p) => p.id), ['manual-linked']);
    const done = players.map((p) => (p.id === 'lf-700' ? { ...p, fantasyId: undefined, mergedInto: 'manual-linked' } : p));
    assert.deepEqual(pendingLinks(done), []);
});

test('candidates come from free Fantasy documents, best first', () => {
    const abqar = linkCandidates(players[0], players);
    assert.deepEqual(abqar.map((p) => p.id), ['lf-2776', 'lf-2777'], 'same position and team ranks first');
    assert.deepEqual(linkCandidates(players[1], players, 'pedri').map((p) => p.id), ['lf-500']);
    assert.deepEqual(linkCandidates(players[1], players, 'ayoze'), [], 'an lf-* already claimed by a manual link is not offered');
});

test('the client team list uses the LaLiga Fantasy names the server keeps', () => {
    assert.equal(LALIGA_TEAMS.length, 20);
    for (const team of LALIGA_TEAMS) assert.equal(canonicalTeamName(team), team);
});

test('old imported players show the club stored in the legacy team field', () => {
    assert.equal(currentTeam({ name: 'Nacho Vidal', team: 'Real Oviedo' }), 'Real Oviedo');
    assert.equal(currentTeam({ team: 'Real Oviedo', teamHistory: history('teamName', 'RC Deportivo') }), 'RC Deportivo',
        'the history wins over the legacy field');
    assert.equal(currentTeam({ team: 'Real Oviedo', teamName: 'Getafe CF' }), 'Getafe CF');
    assert.equal(currentTeam({ team: '  ' }), null);
    assert.equal(currentTeam({ team: { name: 'not a string' } }), null);
    assert.equal(currentTeam(null), null);
    const legacyManual = { id: 'manual-legacy', name: 'Aitor Paredes', team: 'Athletic Club', positionHistory: history('position', 'Defensa') };
    // lf-2 va primero en la lista: solo el club antiguo puede adelantar a lf-1.
    const pool = [legacyManual,
        { id: 'lf-2', name: 'Paredes', fantasyId: '2', position: 'Defensa', teamName: 'Elche CF' },
        { id: 'lf-1', name: 'Paredes', fantasyId: '1', position: 'Defensa', teamName: 'Athletic Club' }];
    assert.deepEqual(linkCandidates(legacyManual, pool).map((p) => p.id), ['lf-1', 'lf-2'], 'the legacy club ranks the same team first');
});
