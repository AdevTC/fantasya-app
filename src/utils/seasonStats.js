// Estadísticas de una temporada a partir de sus jornadas y alineaciones.
//
// Todo son funciones puras (sin Firebase ni React) para poder probarlas y
// reutilizarlas. Los valores salen como números; el formato (decimales, "—")
// lo decide la pantalla.

const BENCH_SLOTS = ['GK', 'DF', 'MF', 'FW'];
export const POSITION_NAMES = ['Portero', 'Defensa', 'Centrocampista', 'Delantero', 'Entrenador'];

const isScore = (value) => typeof value === 'number' && Number.isFinite(value);
const sum = (values) => values.reduce((total, value) => total + value, 0);
const round = (value, decimals) => Number(value.toFixed(decimals));

/**
 * Posición de cada uno con empates compartidos (1, 2, 2, 4…).
 * `entries` es [{ uid, points }]; devuelve { uid: posición } empezando en 1.
 */
export function rankWithTies(entries) {
    const sorted = [...entries].sort((a, b) => b.points - a.points);
    const ranks = {};
    sorted.forEach((entry, index) => {
        ranks[entry.uid] = index > 0 && entry.points === sorted[index - 1].points
            ? ranks[sorted[index - 1].uid]
            : index + 1;
    });
    return ranks;
}

/** Desviación típica muestral (n − 1); 0 con menos de dos valores. */
export function standardDeviation(values) {
    if (values.length < 2) return 0;
    const mean = sum(values) / values.length;
    return Math.sqrt(sum(values.map((v) => (v - mean) ** 2)) / (values.length - 1));
}

export function median(values) {
    if (values.length === 0) return null;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Valores que más se repiten (solo si alguno se repite). */
export function modes(values) {
    if (values.length < 2) return [];
    const counts = new Map();
    values.forEach((v) => counts.set(v, (counts.get(v) || 0) + 1));
    const max = Math.max(...counts.values());
    if (max < 2) return [];
    return [...counts.entries()].filter(([, c]) => c === max).map(([v]) => v).sort((a, b) => a - b);
}

/** Racha actual y máxima de algo que se cumple o no jornada a jornada. */
function streak() {
    return { current: 0, max: 0 };
}
function advance(s, hit) {
    if (hit) {
        s.current += 1;
        if (s.current > s.max) s.max = s.current;
    } else {
        s.current = 0;
    }
}

function emptyPerformance(name) {
    return { name, fielded: 0, total: 0, bench: 0, captain: 0, wasted: 0 };
}

/**
 * Suma lo que aporta un futbolista alineado: puntos si jugó, el doble si era
 * capitán, y si estaba en el banquillo, solo cuenta si entró (si no, se pierde).
 */
function addPerformance(perf, player, { isBench, isCaptain }) {
    const points = Number(player.points) || 0;
    perf.fielded += 1;
    if (isBench) {
        if (player.active && player.status === 'playing') {
            perf.bench += points;
            perf.total += points;
            if (isCaptain) {
                perf.captain += points;
                perf.total += points;
            }
        } else if (points > 0) {
            perf.wasted += points;
        }
    } else if (player.status === 'playing') {
        perf.total += points;
        if (isCaptain) {
            perf.captain += points;
            perf.total += points;
        }
    }
}

/** Futbolista que lleva el brazalete según `captainSlot` ("players-…", "bench-GK", "coach-COACH"). */
function captainOf(lineup) {
    const slot = lineup.captainSlot;
    if (!slot) return null;
    const [type, ...rest] = slot.split('-');
    if (type === 'coach') return lineup.coach || null;
    if (type === 'players') return lineup.players?.[slot] || null;
    if (type === 'bench') return lineup.bench?.[rest.join('-')] || null;
    return null;
}

function newPlayer(uid, member, memberCount) {
    return {
        uid,
        name: member.teamName || member.username || 'Equipo',
        username: member.username || '',
        teamValue: Number(member.finances?.teamValue) || 0,
        scores: [],
        roundFinishes: Array(memberCount).fill(0),
        lastPlaces: 0,
        nonScoringRounds: 0,
        captainPoints: 0,
        pointsFromBench: 0,
        wastedBenchPoints: 0,
        pointsByPosition: Object.fromEntries(POSITION_NAMES.map((p) => [p, 0])),
        h2h: {},
        h2hRecord: { wins: 0, draws: 0, losses: 0 },
        rankMoves: { up: 0, same: 0, down: 0, biggestJump: 0, biggestDrop: 0 },
        lastRank: null,
        streaks: { win: streak(), podium: streak(), top5: streak(), top10: streak(), scoring: streak() },
    };
}

function newRivalry() {
    return {
        matchups: 0,
        totalDifference: 0,
        biggestWin: { value: 0, round: null },
        biggestLoss: { value: 0, round: null },
        biggestLead: { value: 0, round: null },
    };
}

function recordHolders(players, value, pick) {
    return players.filter((p) => pick(p) === value).map((p) => p.name);
}

/**
 * Calcula todas las estadísticas de la temporada.
 * @param {object} members  uid → { teamName, username, finances }
 * @param {Array}  rounds   jornadas ordenadas: [{ roundNumber, scores: { uid: número | 'NR' } }]
 * @param {object} lineups  "jornada-uid" → alineación guardada
 */
export function computeSeasonStats({ members = {}, rounds = [], lineups = {} }) {
    const uids = Object.keys(members);
    const memberCount = uids.length;
    const byUid = Object.fromEntries(uids.map((uid) => [uid, newPlayer(uid, members[uid], memberCount)]));
    const rivalry = Object.fromEntries(uids.map((a) => [a, Object.fromEntries(uids.filter((b) => b !== a).map((b) => [b, newRivalry()]))]));
    uids.forEach((a) => uids.forEach((b) => { if (a !== b) byUid[a].h2h[b] = 0; }));
    const performance = { general: {} };
    uids.forEach((uid) => { performance[uid] = {}; });
    const cumulative = Object.fromEntries(uids.map((uid) => [uid, 0]));

    rounds.forEach((roundDoc) => {
        const roundNumber = roundDoc.roundNumber;
        const scores = roundDoc.scores || {};
        const playing = uids.filter((uid) => isScore(scores[uid]));

        playing.forEach((uid) => {
            byUid[uid].scores.push({ roundNumber, score: scores[uid] });
            cumulative[uid] += scores[uid];
        });

        // Duelos de la jornada: cada pareja que puntuó.
        playing.forEach((a, i) => {
            playing.slice(i + 1).forEach((b) => {
                const diff = scores[a] - scores[b];
                [[a, b, diff], [b, a, -diff]].forEach(([me, rival, d]) => {
                    const r = rivalry[me][rival];
                    r.matchups += 1;
                    r.totalDifference += d;
                    if (d > r.biggestWin.value) r.biggestWin = { value: d, round: roundNumber };
                    if (d < r.biggestLoss.value) r.biggestLoss = { value: d, round: roundNumber };
                });
                if (diff > 0) {
                    byUid[a].h2h[b] += 1;
                    byUid[a].h2hRecord.wins += 1;
                    byUid[b].h2hRecord.losses += 1;
                } else if (diff < 0) {
                    byUid[b].h2h[a] += 1;
                    byUid[b].h2hRecord.wins += 1;
                    byUid[a].h2hRecord.losses += 1;
                } else {
                    byUid[a].h2hRecord.draws += 1;
                    byUid[b].h2hRecord.draws += 1;
                }
            });
        });

        // Mayor ventaja en la general entre cada pareja.
        uids.forEach((a) => uids.forEach((b) => {
            if (a === b) return;
            const lead = cumulative[a] - cumulative[b];
            if (lead > rivalry[a][b].biggestLead.value) rivalry[a][b].biggestLead = { value: lead, round: roundNumber };
        }));

        uids.forEach((uid) => {
            const player = byUid[uid];
            const raw = scores[uid];
            if (raw !== undefined && raw !== null && raw !== '' && !isScore(raw)) player.nonScoringRounds += 1;

            const lineup = lineups[`${roundNumber}-${uid}`];
            if (!lineup) return;

            const captainSlot = lineup.captainSlot;
            const track = (footballer, slotId, isBench) => {
                if (!footballer?.playerId) return;
                const options = { isBench, isCaptain: captainSlot === slotId };
                [performance[uid], performance.general].forEach((bucket) => {
                    bucket[footballer.playerId] = bucket[footballer.playerId] || emptyPerformance(footballer.name);
                    addPerformance(bucket[footballer.playerId], footballer, options);
                });
            };
            Object.entries(lineup.players || {}).forEach(([slotId, footballer]) => track(footballer, slotId, false));
            Object.entries(lineup.bench || {}).forEach(([slot, footballer]) => track(footballer, `bench-${slot}`, true));
            track(lineup.coach, 'coach-COACH', false);

            const captain = captainOf(lineup);
            if (captain?.points > 0) player.captainPoints += captain.points;

            Object.values(lineup.players || {}).forEach((footballer) => {
                if (footballer?.status === 'playing' && footballer.points > 0) {
                    const pos = footballer.positionAtTheTime;
                    player.pointsByPosition[pos] = (player.pointsByPosition[pos] || 0) + footballer.points;
                }
            });
            if (lineup.coach?.status === 'playing' && lineup.coach.points > 0) {
                player.pointsByPosition.Entrenador += lineup.coach.points;
            }

            BENCH_SLOTS.forEach((slot) => {
                const sub = lineup.bench?.[slot];
                if (sub?.points > 0 && sub.status === 'playing') {
                    if (sub.active) player.pointsFromBench += sub.points;
                    else player.wastedBenchPoints += sub.points;
                }
            });
        });

        // Puestos de la jornada (solo quien puntuó) y rachas.
        const roundRanks = rankWithTies(playing.map((uid) => ({ uid, points: scores[uid] })));
        const lowest = playing.length ? Math.min(...playing.map((uid) => scores[uid])) : null;
        uids.forEach((uid) => {
            const player = byUid[uid];
            const rank = roundRanks[uid];
            if (rank !== undefined) {
                player.roundFinishes[rank - 1] += 1;
                if (scores[uid] === lowest) player.lastPlaces += 1;
            }
            advance(player.streaks.win, rank === 1);
            advance(player.streaks.podium, rank !== undefined && rank <= 3);
            advance(player.streaks.top5, rank !== undefined && rank <= 5);
            advance(player.streaks.top10, rank !== undefined && rank <= 10);
            advance(player.streaks.scoring, isScore(scores[uid]));
        });

        // Movimientos en la general tras la jornada.
        const generalRanks = rankWithTies(uids.map((uid) => ({ uid, points: cumulative[uid] })));
        uids.forEach((uid) => {
            const player = byUid[uid];
            const rank = generalRanks[uid];
            if (player.lastRank !== null) {
                const moved = player.lastRank - rank;
                if (moved > 0) {
                    player.rankMoves.up += 1;
                    player.rankMoves.biggestJump = Math.max(player.rankMoves.biggestJump, moved);
                } else if (moved < 0) {
                    player.rankMoves.down += 1;
                    player.rankMoves.biggestDrop = Math.min(player.rankMoves.biggestDrop, moved);
                } else {
                    player.rankMoves.same += 1;
                }
            }
            player.lastRank = rank;
        });
    });

    const players = uids.map((uid) => {
        const p = byUid[uid];
        const values = p.scores.map((s) => s.score);
        const participations = values.length;
        const totalPoints = sum(values);
        const finishes = p.roundFinishes;
        const countTop = (n) => sum(finishes.slice(0, n));
        const basePoints = totalPoints - p.captainPoints;

        // Balance de enfrentamientos: gana el duelo quien más jornadas le ha ganado al otro.
        const matchupRecord = { wins: 0, draws: 0, losses: 0, score: 0 };
        uids.forEach((other) => {
            if (other === uid) return;
            const mine = p.h2h[other] || 0;
            const theirs = byUid[other].h2h[uid] || 0;
            if (mine > theirs) matchupRecord.wins += 1;
            else if (theirs > mine) matchupRecord.losses += 1;
            else matchupRecord.draws += 1;
        });
        matchupRecord.score = matchupRecord.wins * 3 + matchupRecord.draws;

        const sortedDesc = [...values].sort((a, b) => b - a);
        const top5 = sortedDesc.slice(0, 5);
        const worst5 = [...values].sort((a, b) => a - b).slice(0, 5);

        return {
            uid,
            name: p.name,
            username: p.username,
            teamValue: p.teamValue,
            scores: p.scores,
            participations,
            totalPoints,
            average: participations ? totalPoints / participations : null,
            best: participations ? sortedDesc[0] : null,
            worst: participations ? sortedDesc[sortedDesc.length - 1] : null,
            median: median(values),
            modes: modes(values),
            stdDev: participations > 1 ? standardDeviation(values) : null,
            roundFinishes: finishes,
            wins: finishes[0] || 0,
            podiums: countTop(3),
            top5Finishes: countTop(5),
            top10Finishes: countTop(10),
            lastPlaces: p.lastPlaces,
            averagePosition: participations ? sum(finishes.map((count, i) => count * (i + 1))) / participations : null,
            nonScoringRounds: p.nonScoringRounds,
            captainPoints: p.captainPoints,
            captainEffectiveness: basePoints > 0 ? (p.captainPoints / basePoints) * 100 : 0,
            pointsFromBench: p.pointsFromBench,
            wastedBenchPoints: p.wastedBenchPoints,
            pointsByPosition: p.pointsByPosition,
            h2h: p.h2h,
            h2hRecord: p.h2hRecord,
            matchupRecord,
            rankMoves: p.rankMoves,
            streaks: Object.fromEntries(Object.entries(p.streaks).map(([k, s]) => [k, { max: s.max, current: s.current }])),
            top5Scores: top5,
            worst5Scores: worst5,
            avgTop5: top5.length ? sum(top5) / top5.length : null,
            avgWorst5: worst5.length ? sum(worst5) / worst5.length : null,
        };
    });

    const withScores = players.filter((p) => p.participations > 0);
    const bestScore = withScores.length ? Math.max(...withScores.map((p) => p.best)) : null;
    const mostWins = Math.max(0, ...players.map((p) => p.wins));
    const mostPodiums = Math.max(0, ...players.map((p) => p.podiums));
    const regular = players.filter((p) => p.stdDev !== null);
    const mostRegular = regular.length ? Math.min(...regular.map((p) => round(p.stdDev, 2))) : null;

    const records = {
        bestScore: { value: bestScore, holders: bestScore === null ? [] : recordHolders(withScores, bestScore, (p) => p.best) },
        mostWins: { value: mostWins, holders: mostWins > 0 ? recordHolders(players, mostWins, (p) => p.wins) : [] },
        mostPodiums: { value: mostPodiums, holders: mostPodiums > 0 ? recordHolders(players, mostPodiums, (p) => p.podiums) : [] },
        mostRegular: { value: mostRegular, holders: mostRegular === null ? [] : recordHolders(regular, mostRegular, (p) => round(p.stdDev, 2)) },
    };

    const brackets = [
        { name: '≤20', test: (s) => s <= 20 },
        { name: '21–40', test: (s) => s <= 40 },
        { name: '41–60', test: (s) => s <= 60 },
        { name: '61–80', test: (s) => s <= 80 },
        { name: '81+', test: () => true },
    ];
    const scoreDistribution = brackets.map((b) => ({ name: b.name, value: 0 }));
    players.forEach((p) => p.scores.forEach(({ score }) => {
        scoreDistribution[brackets.findIndex((b) => b.test(score))].value += 1;
    }));

    const podiumTotals = players.reduce((acc, p) => ({
        gold: acc.gold + (p.roundFinishes[0] || 0),
        silver: acc.silver + (p.roundFinishes[1] || 0),
        bronze: acc.bronze + (p.roundFinishes[2] || 0),
    }), { gold: 0, silver: 0, bronze: 0 });

    const pointsByPosition = { general: Object.fromEntries(POSITION_NAMES.map((pos) => [pos, 0])) };
    players.forEach((p) => {
        pointsByPosition[p.uid] = p.pointsByPosition;
        Object.entries(p.pointsByPosition).forEach(([pos, pts]) => {
            pointsByPosition.general[pos] = (pointsByPosition.general[pos] || 0) + pts;
        });
    });

    return { players, rivalry, records, scoreDistribution, podiumTotals, pointsByPosition, performance };
}

/**
 * Series para las gráficas de evolución entre dos jornadas (posiciones 1-based
 * dentro de `rounds`). Las claves de cada punto son los uid.
 */
export function computeEvolution({ members = {}, rounds = [], from = 1, to = rounds.length }) {
    const uids = Object.keys(members);
    const cumulative = Object.fromEntries(uids.map((uid) => [uid, 0]));
    const points = [];
    const positions = [];
    const averages = [];

    rounds.slice(Math.max(0, from - 1), to).forEach((roundDoc) => {
        const scores = roundDoc.scores || {};
        const label = `J${roundDoc.roundNumber}`;
        const playing = uids.filter((uid) => isScore(scores[uid]));
        playing.forEach((uid) => { cumulative[uid] += scores[uid]; });
        const ranks = rankWithTies(uids.map((uid) => ({ uid, points: cumulative[uid] })));

        points.push({ name: label, ...cumulative });
        positions.push({ name: label, ...ranks });
        const roundScores = Object.fromEntries(uids.map((uid) => [uid, isScore(scores[uid]) ? scores[uid] : null]));
        averages.push({
            name: label,
            average: playing.length ? round(sum(playing.map((uid) => scores[uid])) / playing.length, 1) : null,
            ...roundScores,
        });
    });

    return { points, positions, averages };
}
