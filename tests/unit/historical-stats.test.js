import test from 'node:test';
import assert from 'node:assert/strict';
import { compareGroups, filterScores, flattenScores, rankScores } from '../../src/utils/historicalStats.js';

const seasons = [
  { id: 's1', name: 'Temporada 1', seasonNumber: 1, members: { a: { teamName: 'Los Rayos', username: 'ana' }, b: { teamName: 'Bea FC', username: 'bea' } } },
  { id: 's2', name: 'Temporada 2', seasonNumber: 2, members: { a: { teamName: 'Rayos 2.0', username: 'ana' }, b: { teamName: 'Bea FC', username: 'bea' }, c: { teamName: 'Fantasma' } } },
];
const roundsBySeason = {
  s1: [{ roundNumber: 1, scores: { a: 50, b: 60 } }, { roundNumber: 2, scores: { a: 70, b: 'NR' } }],
  s2: [{ roundNumber: 1, scores: { a: 40, b: 40, c: 90, ghost: 99 } }],
};

test('flattens only numeric scores of known members', () => {
  const rows = flattenScores(seasons, roundsBySeason);
  assert.equal(rows.length, 6);
  assert.ok(!rows.some((r) => r.uid === 'ghost'));
  assert.deepEqual(rows.find((r) => r.uid === 'c'), {
    id: 's2-1-c', seasonId: 's2', seasonNumber: 2, seasonName: 'Temporada 2', round: 1, score: 90, uid: 'c', team: 'Fantasma', username: '',
  });
});

test('filters by season, team name and score range', () => {
  const rows = flattenScores(seasons, roundsBySeason);
  assert.equal(filterScores(rows, { seasonIds: ['s1'] }).length, 3);
  assert.equal(filterScores(rows, { teams: ['Bea FC'] }).length, 2);
  assert.deepEqual(filterScores(rows, { min: 50, max: 70 }).map((r) => r.score).sort(), [50, 60, 70]);
});

test('ranks with shared positions and oldest first on ties', () => {
  const ranked = rankScores(flattenScores(seasons, roundsBySeason));
  assert.deepEqual(ranked.map((r) => [r.score, r.position]), [[90, 1], [70, 2], [60, 3], [50, 4], [40, 5], [40, 5]]);
});

test('compares groups of teams round by round', () => {
  const rows = flattenScores(seasons, roundsBySeason);
  const result = compareGroups(rows, [
    { name: 'Ana', teams: ['Los Rayos', 'Rayos 2.0'] },
    { name: 'Bea', teams: ['Bea FC'] },
    { name: 'Vacío', teams: [] },
  ]);
  assert.equal(result.groups.length, 2);
  assert.deepEqual(result.groups[0], { name: 'Ana', teams: ['Los Rayos', 'Rayos 2.0'], wins: 0, ties: 1, rounds: 3, average: 160 / 3, best: 70 });
  assert.equal(result.groups[1].wins, 1);
  // S1-J2 no cuenta: Bea no puntuó.
  assert.equal(result.matchups.length, 2);
  assert.equal(result.ties, 1);
  assert.deepEqual(result.matchups[1], { seasonNumber: 2, seasonName: 'Temporada 2', round: 1, scores: [40, 40], winners: [0, 1] });
});
