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

// Nombres de equipo que la app usaba antes de LaLiga Fantasy (alta manual y
// editor de alineación) → nombre que usa LaLiga Fantasy en la temporada 26/27.
const TEAM_ALIASES = Object.freeze({
  'ca osasuna': 'C.A. Osasuna',
  osasuna: 'C.A. Osasuna',
  'rc celta de vigo': 'Celta',
  'celta de vigo': 'Celta',
  'racing de santander': 'R. Racing Club',
  'deportivo la coruna': 'RC Deportivo',
  'real betis balompie': 'Real Betis',
  alaves: 'Deportivo Alavés',
  barcelona: 'FC Barcelona',
  'club atletico de madrid': 'Atlético de Madrid',
  elche: 'Elche CF',
  espanyol: 'RCD Espanyol',
  getafe: 'Getafe CF',
  levante: 'Levante UD',
  sevilla: 'Sevilla FC',
  valencia: 'Valencia CF',
  villarreal: 'Villarreal CF',
});

// Ids que crea la sincronización para jugadores que no estaban en el catálogo.
const SYNC_ID_PREFIX = 'lf-';

function normalizeName(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Palabras de un nombre sin tildes ni signos: "Álvaro F. Carreras" → ['alvaro', 'f', 'carreras']. */
function nameWords(value) {
  return normalizeName(value).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
}

/** Nombre de equipo de LaLiga Fantasy para un nombre antiguo; el resto se queda igual. */
function canonicalTeamName(value) {
  if (!value) return null;
  return TEAM_ALIASES[nameWords(value).join(' ')] || String(value);
}

function sameTeam(a, b) {
  return nameWords(canonicalTeamName(a)).join(' ') === nameWords(canonicalTeamName(b)).join(' ');
}

/**
 * Cuánto se parece el apodo de LaLiga Fantasy al nombre de un jugador manual.
 * 4: igual · 3: inicial y apellido ("A. Abqar" ↔ "Abdel Abqar") ·
 * 2: apellido o nombre compuesto ("Rüdiger" ↔ "Antonio Rüdiger") ·
 * 1: solo el nombre de pila ("Aimar" ↔ "Aimar Oroz") · 0: nada.
 */
function nameMatchTier(nickname, fullName) {
  const nick = normalizeName(nickname);
  const full = normalizeName(fullName);
  if (!nick || !full) return 0;
  if (nick === full) return 4;

  const words = nameWords(full);
  if (words.length < 2) return 0;
  const abbreviated = nick.match(/^([a-z])\.\s*(.+)$/);
  if (abbreviated) {
    const surname = nameWords(abbreviated[2]).join(' ');
    const rest = ` ${words.slice(1).join(' ')} `;
    return surname && words[0].startsWith(abbreviated[1]) && rest.includes(` ${surname} `) ? 3 : 0;
  }

  const nickWords = nameWords(nick);
  if (nickWords.length === 0) return 0;
  const joined = words.join(' ');
  const nickJoined = nickWords.join(' ');
  if (joined.endsWith(` ${nickJoined}`)) return 2;
  if (nickWords.length >= 2 && joined.startsWith(`${nickJoined} `)) return 2;
  if (nickWords.length === 1 && words[0] === nickJoined) return 1;
  return 0;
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

// Las fichas importadas antes del historial guardan el club en `team` (texto).
const legacyTeam = (data) => (typeof data?.team === 'string' && data.team.trim() ? data.team.trim() : null);
const teamOf = (data) => data?.teamName || currentEntry(data?.teamHistory)?.teamName || legacyTeam(data) || null;
const positionOf = (data) => data?.position || currentEntry(data?.positionHistory)?.position || null;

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

const isSyncCreated = (id) => String(id).startsWith(SYNC_ID_PREFIX);

/**
 * Empareja jugadores de LaLiga Fantasy con jugadores manuales (sin `fantasyId`).
 * Solo acepta una pareja si no hay dudas en ningún sentido:
 * - El nombre de pila solo vale si el jugador manual es del mismo equipo.
 * - Si los dos tienen posición y no coincide, solo vale el nombre exacto.
 * - Sin el mismo equipo, un parecido que no sea el nombre exacto necesita que
 *   los dos tengan posición (y por tanto la misma).
 * - Entre varios candidatos se prefieren los del mismo equipo y, después, el
 *   parecido más alto; si quedan dos empatados no se elige ninguno.
 * - Un jugador manual reclamado por dos de Fantasy no se une a ninguno.
 * `pending`: [{ fantasyId, nickname, teamName, position }].
 * Devuelve Map fantasyId → { id, data } del jugador manual.
 */
function matchManualPlayers(pending, manualDocs) {
  const manual = manualDocs.map((doc) => ({ ...doc, team: teamOf(doc.data), position: positionOf(doc.data) }));
  const proposals = new Map();
  const claims = new Map();

  pending.forEach((player) => {
    const candidates = [];
    manual.forEach((doc) => {
      const tier = nameMatchTier(player.nickname, doc.data?.name);
      if (tier === 0) return;
      const teamMatches = Boolean(doc.team && player.teamName && sameTeam(doc.team, player.teamName));
      if (tier === 1 && !teamMatches) return;
      if (tier < 4 && doc.position && player.position && doc.position !== player.position) return;
      if (tier < 4 && !teamMatches && !(doc.position && player.position)) return;
      candidates.push({ doc, tier, teamMatches });
    });
    if (candidates.length === 0) return;
    const pool = candidates.some((c) => c.teamMatches) ? candidates.filter((c) => c.teamMatches) : candidates;
    const best = Math.max(...pool.map((c) => c.tier));
    const top = pool.filter((c) => c.tier === best);
    if (top.length !== 1) return;
    proposals.set(player.fantasyId, top[0].doc);
    claims.set(top[0].doc.id, (claims.get(top[0].doc.id) || 0) + 1);
  });

  const accepted = new Map();
  proposals.forEach((doc, fantasyId) => {
    if (claims.get(doc.id) === 1) accepted.set(fantasyId, { id: doc.id, data: doc.data });
  });
  return accepted;
}

/**
 * Calcula qué escribir en `players`.
 * - Un jugador ya sincronizado se reconoce por `fantasyId`.
 * - Uno añadido a mano se reconoce por su nombre (ver `matchManualPlayers`);
 *   conserva su id y su nombre para que las alineaciones y fichajes guardados
 *   sigan apuntando a él.
 * - Si una sincronización anterior creó un `lf-*` para alguien que ya estaba a
 *   mano, los datos pasan al manual y el `lf-*` queda como unido (`merges`):
 *   no se borra por si algo guardado apunta a él, pero sale del catálogo.
 * - El resto se crea con id `lf-<id de Fantasy>`.
 * `existing`: [{ id, data }] del catálogo actual. `now`: fecha para los historiales.
 */
function buildCatalogUpdates({ rawPlayers, rawTeams, existing = [], now }) {
  if (!Array.isArray(rawPlayers)) throw new Error('LaLiga Fantasy no devolvió la lista de jugadores.');
  const teamsById = new Map((rawTeams || []).map((team) => [String(team.id), team]));

  const linked = new Map();
  const manualDocs = [];
  const merges = new Map();
  existing.forEach(({ id, data }) => {
    if (data?.mergedInto) return;
    const fantasyId = data?.fantasyId ? String(data.fantasyId) : null;
    if (!fantasyId) {
      if (normalizeName(data?.name)) manualDocs.push({ id, data });
      return;
    }
    const current = linked.get(fantasyId);
    if (!current) {
      linked.set(fantasyId, { id, data });
    } else if (isSyncCreated(current.id) !== isSyncCreated(id)) {
      // Una unión que se quedó a medias: el manual ya tiene el fantasyId y el lf-* también.
      const [keep, drop] = isSyncCreated(id) ? [current, { id, data }] : [{ id, data }, current];
      linked.set(fantasyId, keep);
      merges.set(drop.id, keep.id);
    }
  });

  const players = [];
  let skipped = 0;
  rawPlayers.forEach((raw) => {
    const fantasyId = validFantasyId(raw?.id);
    const nickname = String(raw?.nickname || '').trim();
    if (!fantasyId || !nickname) {
      skipped += 1;
      return;
    }
    const team = teamsById.get(String(raw.teamId)) || null;
    players.push({
      raw,
      fantasyId,
      nickname,
      team,
      teamName: team?.name ? String(team.name) : null,
      position: POSITION_NAMES[Number(raw.positionId)] || null,
    });
  });

  const pending = players.filter((p) => !linked.has(p.fantasyId) || isSyncCreated(linked.get(p.fantasyId).id));
  const manualMatches = matchManualPlayers(pending, manualDocs);

  const writes = [];
  const stats = { created: 0, updated: 0, matchedByName: 0, mergedDuplicates: 0, skipped };
  players.forEach(({ raw, fantasyId, nickname, team, teamName, position }) => {
    const link = linked.get(fantasyId) || null;
    const manual = manualMatches.get(fantasyId) || null;
    let match = link;
    if (manual) {
      match = manual;
      if (link && isSyncCreated(link.id)) {
        merges.set(link.id, manual.id);
      } else {
        stats.matchedByName += 1;
      }
    }

    const previous = match?.data || {};
    const status = PLAYER_STATUSES.has(raw.playerStatus) ? raw.playerStatus : 'ok';
    const averagePoints = toNumber(raw.averagePoints);

    writes.push({
      id: match ? match.id : `${SYNC_ID_PREFIX}${fantasyId}`,
      created: !match,
      data: {
        name: previous.name || nickname,
        fantasyId,
        photoUrl: safeUrl(raw.image),
        teamId: team ? String(team.id) : null,
        teamName: teamName || teamOf(previous),
        teamShort: team?.shortName ? String(team.shortName) : null,
        teamBadgeUrl: safeUrl(team?.badgeColor),
        position: position || positionOf(previous),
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
  // Incluye las uniones a medias y las vinculaciones hechas a mano.
  stats.mergedDuplicates = merges.size;

  return {
    writes,
    merges: [...merges].map(([id, mergedInto]) => ({ id, mergedInto })),
    stats,
  };
}

/** Entrada compacta del catálogo para la copia de solo lectura que descarga la app. */
function toSnapshotEntry(id, data) {
  if (!data?.name || data.mergedInto) return null;
  const entry = {
    id,
    name: String(data.name),
    team: canonicalTeamName(teamOf(data)),
    position: positionOf(data),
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
  SYNC_ID_PREFIX,
  buildCatalogUpdates,
  canonicalTeamName,
  matchManualPlayers,
  moveHistory,
  nameMatchTier,
  normalizeName,
  toSnapshotEntry,
};
