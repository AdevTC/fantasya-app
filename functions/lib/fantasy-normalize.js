// Convierte los datos públicos de LaLiga Fantasy al catálogo `players` de la app.
// Sin Firebase: solo datos, para poder probarlo sin emuladores.

const POSITION_NAMES = Object.freeze({
  1: 'Portero',
  2: 'Defensa',
  3: 'Centrocampista',
  4: 'Delantero',
  5: 'Entrenador',
});

const PLAYER_STATUSES = new Set(['ok', 'injured', 'suspended', 'doubtful', 'out_of_league']);

function normalizeName(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function toNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function safeUrl(value) {
  const url = String(value || '');
  return /^https:\/\/[^\s]{1,500}$/.test(url) ? url : null;
}

function currentEntry(history) {
  if (!Array.isArray(history) || history.length === 0) return null;
  return history.find((entry) => !entry?.endDate) || history[history.length - 1];
}

/**
 * Añade un valor al historial ({ [key], startDate, endDate }) cerrando el
 * vigente, solo si ha cambiado. Así se conserva en qué equipo estaba antes.
 */
function moveHistory(history, key, value, now) {
  const list = Array.isArray(history) ? history.map((entry) => ({ ...entry })) : [];
  if (!value) return list;
  const openIndex = list.findIndex((entry) => !entry?.endDate);
  if (openIndex >= 0 && list[openIndex][key] === value) return list;
  if (openIndex >= 0) list[openIndex].endDate = now;
  list.push({ [key]: value, startDate: now, endDate: null });
  return list;
}

function validFantasyId(value) {
  const id = String(value ?? '').trim();
  return id && /^[A-Za-z0-9_-]{1,40}$/.test(id) ? id : null;
}

/**
 * Calcula qué escribir en `players`.
 * - Un jugador ya sincronizado se reconoce por `fantasyId`.
 * - Uno añadido a mano se reconoce por su nombre si solo hay uno así; conserva
 *   su id para que las alineaciones y fichajes guardados sigan apuntando a él.
 * - El resto se crea con id `lf-<id de Fantasy>`.
 * `existing`: [{ id, data }] del catálogo actual. `now`: fecha para los historiales.
 */
function buildCatalogUpdates({ rawPlayers, rawTeams, existing = [], now }) {
  if (!Array.isArray(rawPlayers)) throw new Error('LaLiga Fantasy no devolvió la lista de jugadores.');
  const teamsById = new Map((rawTeams || []).map((team) => [String(team.id), team]));

  const byFantasyId = new Map();
  const manualByName = new Map();
  existing.forEach(({ id, data }) => {
    if (data?.fantasyId) byFantasyId.set(String(data.fantasyId), { id, data });
    else {
      const key = normalizeName(data?.name);
      if (!key) return;
      manualByName.set(key, [...(manualByName.get(key) || []), { id, data }]);
    }
  });

  const claimed = new Set();
  const writes = [];
  const stats = { created: 0, updated: 0, matchedByName: 0, skipped: 0 };

  rawPlayers.forEach((raw) => {
    const fantasyId = validFantasyId(raw?.id);
    const nickname = String(raw?.nickname || '').trim();
    if (!fantasyId || !nickname) {
      stats.skipped += 1;
      return;
    }

    let match = byFantasyId.get(fantasyId);
    if (!match) {
      const candidates = (manualByName.get(normalizeName(nickname)) || []).filter((c) => !claimed.has(c.id));
      if (candidates.length === 1) {
        match = candidates[0];
        stats.matchedByName += 1;
      }
    }
    if (match) claimed.add(match.id);

    const previous = match?.data || {};
    const team = teamsById.get(String(raw.teamId)) || null;
    const teamName = team?.name ? String(team.name) : null;
    const position = POSITION_NAMES[Number(raw.positionId)] || null;
    const status = PLAYER_STATUSES.has(raw.playerStatus) ? raw.playerStatus : 'ok';
    const averagePoints = toNumber(raw.averagePoints);

    writes.push({
      id: match ? match.id : `lf-${fantasyId}`,
      created: !match,
      data: {
        name: previous.name || nickname,
        fantasyId,
        photoUrl: safeUrl(raw.image),
        teamId: team ? String(team.id) : null,
        teamName: teamName || previous.teamName || currentEntry(previous.teamHistory)?.teamName || null,
        teamShort: team?.shortName ? String(team.shortName) : null,
        teamBadgeUrl: safeUrl(team?.badgeColor),
        position: position || previous.position || null,
        status,
        marketValue: toNumber(raw.marketValue),
        fantasyPoints: toNumber(raw.points),
        averagePoints: averagePoints === null ? null : Math.round(averagePoints * 100) / 100,
        teamHistory: moveHistory(previous.teamHistory, 'teamName', teamName, now),
        positionHistory: moveHistory(previous.positionHistory, 'position', position, now),
      },
    });
    if (match) stats.updated += 1;
    else stats.created += 1;
  });

  return { writes, stats };
}

/** Entrada compacta del catálogo para la copia de solo lectura que descarga la app. */
function toSnapshotEntry(id, data) {
  if (!data?.name) return null;
  const entry = {
    id,
    name: String(data.name),
    team: data.teamName || currentEntry(data.teamHistory)?.teamName || null,
    position: data.position || currentEntry(data.positionHistory)?.position || null,
    photo: data.photoUrl || null,
    badge: data.teamBadgeUrl || null,
    status: data.status || null,
    value: typeof data.marketValue === 'number' ? data.marketValue : null,
    points: typeof data.fantasyPoints === 'number' ? data.fantasyPoints : null,
  };
  Object.keys(entry).forEach((key) => { if (entry[key] === null) delete entry[key]; });
  return entry;
}

module.exports = {
  POSITION_NAMES,
  buildCatalogUpdates,
  moveHistory,
  normalizeName,
  toSnapshotEntry,
};
