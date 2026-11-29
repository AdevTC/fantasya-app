// Histórico de puntuaciones de todas las temporadas de una liga.
// Funciones puras: la carga de datos vive en el componente.

const isScore = (value) => typeof value === 'number' && Number.isFinite(value);

/**
 * Una fila por puntuación: { id, seasonId, seasonNumber, seasonName, round, score, uid, team, username }.
 * `roundsBySeason` es { seasonId: [ { roundNumber, scores } ] }.
 */
export function flattenScores(seasons, roundsBySeason) {
    const rows = [];
    seasons.forEach((season, index) => {
        const seasonNumber = season.seasonNumber || index + 1;
        (roundsBySeason[season.id] || []).forEach((roundDoc) => {
            Object.entries(roundDoc.scores || {}).forEach(([uid, score]) => {
                const member = season.members?.[uid];
                if (!member || !isScore(score)) return;
                rows.push({
                    id: `${season.id}-${roundDoc.roundNumber}-${uid}`,
                    seasonId: season.id,
                    seasonNumber,
                    seasonName: season.name || `Temporada ${seasonNumber}`,
                    round: roundDoc.roundNumber,
                    score,
                    uid,
                    team: member.teamName || 'Equipo sin nombre',
                    username: member.username || '',
                });
            });
        });
    });
    return rows;
}

/** Filtra por temporadas, equipos (por nombre) y rango de puntos. Conjuntos vacíos = todos. */
export function filterScores(rows, { seasonIds = [], teams = [], min = null, max = null } = {}) {
    const seasonSet = new Set(seasonIds);
    const teamSet = new Set(teams);
    return rows.filter((row) => (seasonSet.size === 0 || seasonSet.has(row.seasonId))
        && (teamSet.size === 0 || teamSet.has(row.team))
        && (min === null || row.score >= min)
        && (max === null || row.score <= max));
}

/** Ordena de más a menos puntos (empates por antigüedad) y añade la posición compartida. */
export function rankScores(rows) {
    const sorted = [...rows].sort((a, b) => b.score - a.score || a.seasonNumber - b.seasonNumber || a.round - b.round);
    let position = 0;
    return sorted.map((row, index) => {
        if (index === 0 || row.score !== sorted[index - 1].score) position = index + 1;
        return { ...row, position };
    });
}

/**
 * Compara grupos de equipos (p. ej. la misma persona con nombres distintos en
 * cada temporada). En cada jornada en la que puntúan todos los grupos, cuenta
 * la mejor puntuación de cada grupo; gana el más alto y si hay empate cuenta
 * como empate para los empatados.
 * `groups`: [{ name, teams: ['Nombre de equipo', …] }] (solo los que tienen equipos).
 */
export function compareGroups(rows, groups) {
    const active = groups.filter((g) => g.teams.length > 0);
    const groupOf = new Map();
    active.forEach((group, index) => group.teams.forEach((team) => groupOf.set(team, index)));

    const stats = active.map((group) => ({ name: group.name, teams: group.teams, scores: [], wins: 0, ties: 0 }));
    const rounds = new Map();
    rows.forEach((row) => {
        const index = groupOf.get(row.team);
        if (index === undefined) return;
        stats[index].scores.push(row.score);
        const key = `${row.seasonId}-${row.round}`;
        if (!rounds.has(key)) rounds.set(key, { seasonNumber: row.seasonNumber, seasonName: row.seasonName, round: row.round, best: Array(active.length).fill(null) });
        const entry = rounds.get(key);
        if (entry.best[index] === null || row.score > entry.best[index]) entry.best[index] = row.score;
    });

    const matchups = [];
    let ties = 0;
    rounds.forEach((entry) => {
        if (entry.best.some((score) => score === null)) return;
        const top = Math.max(...entry.best);
        const winners = entry.best.map((score, i) => (score === top ? i : -1)).filter((i) => i >= 0);
        if (winners.length === 1) stats[winners[0]].wins += 1;
        else {
            ties += 1;
            winners.forEach((i) => { stats[i].ties += 1; });
        }
        matchups.push({ seasonNumber: entry.seasonNumber, seasonName: entry.seasonName, round: entry.round, scores: entry.best, winners });
    });
    matchups.sort((a, b) => a.seasonNumber - b.seasonNumber || a.round - b.round);

    return {
        groups: stats.map(({ scores, ...rest }) => ({
            ...rest,
            rounds: scores.length,
            average: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null,
            best: scores.length ? Math.max(...scores) : null,
        })),
        matchups,
        ties,
    };
}
