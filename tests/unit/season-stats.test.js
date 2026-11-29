import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEvolution,
  computeSeasonStats,
  median,
  modes,
  rankWithTies,
  standardDeviation,
} from '../../src/utils/seasonStats.js';

const members = {
  ana: { teamName: 'Ana FC', username: 'ana', finances: { teamValue: 120 } },
  bea: { teamName: 'Bea United', username: 'bea', finances: { teamValue: 100 } },
  carla: { teamName: 'Carla CF', username: 'carla' },
};

const rounds = [
  { roundNumber: 1, scores: { ana: 50, bea: 40, carla: 40 } },
  { roundNumber: 2, scores: { ana: 30, bea: 60, carla: 'NR' } },
  { roundNumber: 3, scores: { ana: 70, bea: 20, carla: 45 } },
];

const lineups = {
  '1-ana': {
    captainSlot: 'players-DEL-0',
    players: {
      'players-DEL-0': { playerId: 'p9', name: 'Delantero', points: 10, status: 'playing', positionAtTheTime: 'Delantero' },
      'players-POR-0': { playerId: 'p1', name: 'Portero', points: 4, status: 'playing', positionAtTheTime: 'Portero' },
    },
    bench: {
      GK: { playerId: 'p2', name: 'Suplente', points: 6, status: 'playing', active: false },
      DF: { playerId: 'p3', name: 'Revulsivo', points: 3, status: 'playing', active: true },
    },
    coach: { playerId: 'c1', name: 'Míster', points: 2, status: 'playing' },
  },
};

const byUid = (stats) => Object.fromEntries(stats.players.map((p) => [p.uid, p]));

test('helpers: ties share position, median, modes and sample deviation', () => {
  assert.deepEqual(rankWithTies([
    { uid: 'a', points: 10 }, { uid: 'b', points: 20 }, { uid: 'c', points: 10 }, { uid: 'd', points: 5 },
  ]), { b: 1, a: 2, c: 2, d: 4 });
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 2, 3]), 2.5);
  assert.equal(median([]), null);
  assert.deepEqual(modes([5, 3, 5, 3, 1]), [3, 5]);
  assert.deepEqual(modes([1, 2, 3]), []);
  assert.equal(standardDeviation([2]), 0);
  assert.equal(standardDeviation([2, 4, 4, 4, 5, 5, 7, 9]).toFixed(3), '2.138');
});

test('totals, averages, finishes and non-scoring rounds', () => {
  const stats = byUid(computeSeasonStats({ members, rounds }));
  assert.equal(stats.ana.totalPoints, 150);
  assert.equal(stats.ana.average, 50);
  assert.equal(stats.ana.best, 70);
  assert.equal(stats.ana.worst, 30);
  assert.equal(stats.ana.wins, 2);
  assert.equal(stats.bea.wins, 1);
  // Jornada 1: Bea y Carla empatan en segunda posición.
  assert.deepEqual(stats.carla.roundFinishes, [0, 2, 0]);
  assert.equal(stats.carla.participations, 2);
  assert.equal(stats.carla.nonScoringRounds, 1);
  assert.equal(stats.bea.lastPlaces, 2);
  assert.equal(stats.carla.lastPlaces, 1);
  assert.equal(stats.ana.averagePosition, (1 + 2 + 1) / 3);
});

test('head to head, matchup balance and rivalry extremes', () => {
  const result = computeSeasonStats({ members, rounds });
  const stats = byUid(result);
  assert.equal(stats.ana.h2h.bea, 2);
  assert.equal(stats.bea.h2h.ana, 1);
  assert.deepEqual(stats.bea.h2hRecord, { wins: 1, draws: 1, losses: 3 });
  assert.deepEqual(stats.ana.matchupRecord, { wins: 2, draws: 0, losses: 0, score: 6 });
  assert.deepEqual(result.rivalry.ana.bea.biggestWin, { value: 50, round: 3 });
  assert.deepEqual(result.rivalry.ana.bea.biggestLoss, { value: -30, round: 2 });
  assert.equal(result.rivalry.ana.bea.matchups, 3);
  assert.deepEqual(result.rivalry.ana.bea.biggestLead, { value: 30, round: 3 });
});

test('streaks follow consecutive rounds and the general table moves', () => {
  const stats = byUid(computeSeasonStats({ members, rounds }));
  assert.deepEqual(stats.ana.streaks.win, { max: 1, current: 1 });
  assert.deepEqual(stats.ana.streaks.podium, { max: 3, current: 3 });
  assert.deepEqual(stats.carla.streaks.scoring, { max: 1, current: 1 });
  // Carla en la general: 2ª tras J1, 3ª tras J2 y sigue 3ª tras J3.
  assert.equal(stats.carla.rankMoves.down, 1);
  assert.equal(stats.carla.rankMoves.same, 1);
  assert.equal(stats.carla.rankMoves.up, 0);
  assert.equal(stats.carla.rankMoves.biggestDrop, -1);
});

test('records name every holder', () => {
  const { records } = computeSeasonStats({ members, rounds });
  assert.deepEqual(records.bestScore, { value: 70, holders: ['Ana FC'] });
  assert.deepEqual(records.mostWins, { value: 2, holders: ['Ana FC'] });
  assert.deepEqual(records.mostPodiums, { value: 3, holders: ['Ana FC', 'Bea United'] });
});

test('lineups: captain, bench and points by position', () => {
  const result = computeSeasonStats({ members, rounds, lineups });
  const ana = byUid(result).ana;
  assert.equal(ana.captainPoints, 10);
  assert.equal(ana.pointsFromBench, 3);
  assert.equal(ana.wastedBenchPoints, 6);
  assert.equal(ana.pointsByPosition.Delantero, 10);
  assert.equal(ana.pointsByPosition.Portero, 4);
  assert.equal(ana.pointsByPosition.Entrenador, 2);
  assert.deepEqual(result.performance.ana.p9, { name: 'Delantero', fielded: 1, total: 20, bench: 0, captain: 10, wasted: 0 });
  assert.equal(result.performance.general.p2.wasted, 6);
  assert.equal(result.performance.general.p3.bench, 3);
});

test('evolution builds cumulative points and positions for a round range', () => {
  const evolution = computeEvolution({ members, rounds, from: 2, to: 3 });
  assert.equal(evolution.points.length, 2);
  assert.deepEqual(evolution.points[1], { name: 'J3', ana: 100, bea: 80, carla: 45 });
  assert.deepEqual(evolution.positions[0], { name: 'J2', bea: 1, ana: 2, carla: 3 });
  assert.equal(evolution.averages[0].average, 45);
  assert.equal(evolution.averages[0].carla, null);
});

test('empty season gives empty but valid stats', () => {
  const result = computeSeasonStats({ members, rounds: [] });
  assert.equal(result.records.bestScore.value, null);
  assert.deepEqual(result.records.mostWins, { value: 0, holders: [] });
  assert.equal(byUid(result).ana.average, null);
});
