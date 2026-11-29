import React, { useEffect, useMemo, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../config/firebase';
import LoadingSpinner from './LoadingSpinner';
import EmptyState from './EmptyState';
import { StatCard, TeamLink } from './stats/StatsKit';
import { Filter, History, Swords, Plus, X, Trophy, Crown } from './icons';
import { compareGroups, filterScores, flattenScores, rankScores } from '../utils/historicalStats';
import { fmt } from '../utils/format';

const PAGE = 25;
const MAX_GROUPS = 4;
const GROUP_TONES = ['text-brand-text', 'text-cyan', 'text-gold', 'text-up'];

/** Jornadas de todas las temporadas, leídas en paralelo. */
function useLeagueHistory(leagueId, seasons) {
    const [state, setState] = useState({ rows: [], loading: true, error: null });
    const seasonKey = seasons.map((s) => s.id).join('|');

    useEffect(() => {
        if (!leagueId || seasons.length === 0) {
            setState({ rows: [], loading: false, error: null });
            return undefined;
        }
        let cancelled = false;
        setState((s) => ({ ...s, loading: true, error: null }));
        Promise.all(seasons.map((season) => getDocs(collection(db, 'leagues', leagueId, 'seasons', season.id, 'rounds'))
            .then((snapshot) => [season.id, snapshot.docs.map((d) => d.data())])))
            .then((entries) => {
                if (!cancelled) setState({ rows: flattenScores(seasons, Object.fromEntries(entries)), loading: false, error: null });
            })
            .catch((error) => {
                console.error('Error cargando el histórico:', error);
                if (!cancelled) setState({ rows: [], loading: false, error });
            });
        return () => { cancelled = true; };
    }, [leagueId, seasonKey]); // eslint-disable-line react-hooks/exhaustive-deps

    return state;
}

function Chip({ active, onClick, children }) {
    return (
        <button type="button" onClick={onClick} aria-pressed={active} className={`chip ${active ? 'chip-active' : ''}`}>
            {children}
        </button>
    );
}

const toNumber = (value) => (value === '' ? null : Number(value));

function GroupComparison({ rows, teams }) {
    const [groups, setGroups] = useState([{ name: 'Grupo 1', teams: [] }, { name: 'Grupo 2', teams: [] }]);
    const assigned = new Map();
    groups.forEach((group, index) => group.teams.forEach((team) => assigned.set(team, index)));
    const result = useMemo(() => compareGroups(rows, groups), [rows, groups]);
    const ready = groups.filter((g) => g.teams.length > 0).length >= 2;
    const activeIndexes = groups.map((g, i) => (g.teams.length ? i : -1)).filter((i) => i >= 0);

    const update = (index, change) => setGroups((list) => list.map((g, i) => (i === index ? { ...g, ...change } : g)));
    const toggleTeam = (index, team) => setGroups((list) => list.map((g, i) => {
        if (i === index) return { ...g, teams: g.teams.includes(team) ? g.teams.filter((t) => t !== team) : [...g.teams, team] };
        return { ...g, teams: g.teams.filter((t) => t !== team) };
    }));

    return (
        <StatCard
            title="Comparar entre temporadas"
            icon={Swords}
            description="Junta en un grupo los nombres que ha usado cada persona a lo largo de las temporadas y compáralos jornada a jornada."
        >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {groups.map((group, index) => (
                    <div key={index} className="sub p-3 space-y-2.5">
                        <div className="flex items-center gap-2">
                            <input
                                value={group.name}
                                onChange={(e) => update(index, { name: e.target.value })}
                                className={`input !py-1.5 font-bold ${GROUP_TONES[index]}`}
                                aria-label={`Nombre del grupo ${index + 1}`}
                                maxLength={30}
                            />
                            {groups.length > 2 && (
                                <button type="button" onClick={() => setGroups((list) => list.filter((_, i) => i !== index))} className="icon-btn" aria-label="Quitar grupo">
                                    <X size={18} />
                                </button>
                            )}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {teams.map((team) => {
                                const owner = assigned.get(team);
                                const mine = owner === index;
                                return (
                                    <button
                                        key={team}
                                        type="button"
                                        onClick={() => toggleTeam(index, team)}
                                        aria-pressed={mine}
                                        className={`chip !text-xs ${mine ? 'chip-active' : owner !== undefined ? 'opacity-40' : ''}`}
                                        title={owner !== undefined && !mine ? `Está en ${groups[owner].name}` : undefined}
                                    >
                                        {team}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                ))}
            </div>
            {groups.length < MAX_GROUPS && (
                <button type="button" onClick={() => setGroups((list) => [...list, { name: `Grupo ${list.length + 1}`, teams: [] }])} className="btn-ghost mt-3 -ml-2">
                    <Plus size={16} /> Añadir grupo
                </button>
            )}

            {ready && (
                <div className="mt-5 space-y-4">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        {result.groups.map((group, i) => (
                            <div key={group.name + i} className="sub p-4 text-center">
                                <p className={`font-bold truncate ${GROUP_TONES[activeIndexes[i]]}`}>{group.name}</p>
                                <p className="num text-3xl text-fg mt-1">{group.wins}</p>
                                <p className="text-xs text-muted">victorias · {group.ties} empates</p>
                            </div>
                        ))}
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b bg-surface-2/60">
                                    <th scope="col" className="px-3 py-2 text-left eyebrow">Grupo</th>
                                    <th scope="col" className="px-3 py-2 eyebrow">Media</th>
                                    <th scope="col" className="px-3 py-2 eyebrow">Mejor</th>
                                    <th scope="col" className="px-3 py-2 eyebrow">Jornadas</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {result.groups.map((group, i) => (
                                    <tr key={group.name + i}>
                                        <td className={`px-3 py-2 font-bold ${GROUP_TONES[activeIndexes[i]]}`} title={group.teams.join(', ')}>{group.name}</td>
                                        <td className="px-3 py-2 text-center num">{fmt(group.average, 1)}</td>
                                        <td className="px-3 py-2 text-center num">{fmt(group.best)}</td>
                                        <td className="px-3 py-2 text-center num">{group.rounds}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <details className="sub">
                        <summary className="px-4 py-3 cursor-pointer font-semibold text-fg">
                            Jornadas en las que puntuaron todos ({result.matchups.length})
                        </summary>
                        {result.matchups.length ? (
                            <div className="overflow-x-auto border-t">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="border-b">
                                            <th scope="col" className="px-3 py-2 text-left eyebrow">Jornada</th>
                                            {result.groups.map((group, i) => <th key={group.name + i} scope="col" className={`px-3 py-2 eyebrow ${GROUP_TONES[activeIndexes[i]]}`}>{group.name}</th>)}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                        {result.matchups.map((match) => (
                                            <tr key={`${match.seasonNumber}-${match.round}`}>
                                                <td className="px-3 py-2 text-muted whitespace-nowrap">T{match.seasonNumber} · J{match.round}</td>
                                                {match.scores.map((score, i) => {
                                                    const won = match.winners.includes(i);
                                                    const tie = match.winners.length > 1;
                                                    return (
                                                        <td key={i} className={`px-3 py-2 text-center num ${won ? (tie ? 'text-gold font-bold' : 'text-up font-bold') : 'text-muted'}`}>
                                                            <span className="inline-flex items-center gap-1">
                                                                {score}
                                                                {won && !tie && <Crown size={13} weight="fill" aria-label="Gana la jornada" />}
                                                            </span>
                                                        </td>
                                                    );
                                                })}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : <p className="px-4 pb-4 text-sm text-muted">Ninguna jornada en la que puntúen todos los grupos a la vez.</p>}
                    </details>
                </div>
            )}
        </StatCard>
    );
}

export default function HistoricalStatsTab({ league, seasons = [] }) {
    const orderedSeasons = useMemo(() => [...seasons].sort((a, b) => (a.seasonNumber || 0) - (b.seasonNumber || 0)), [seasons]);
    const { rows, loading, error } = useLeagueHistory(league?.id, orderedSeasons);
    const [seasonIds, setSeasonIds] = useState([]);
    const [teams, setTeams] = useState([]);
    const [min, setMin] = useState('');
    const [max, setMax] = useState('');
    const [shown, setShown] = useState(PAGE);

    const allTeams = useMemo(() => [...new Set(rows.map((r) => r.team))].sort((a, b) => a.localeCompare(b, 'es')), [rows]);
    const filtered = useMemo(() => filterScores(rows, { seasonIds, teams, min: toNumber(min), max: toNumber(max) }), [rows, seasonIds, teams, min, max]);
    const ranked = useMemo(() => rankScores(filtered), [filtered]);

    useEffect(() => { setShown(PAGE); }, [seasonIds, teams, min, max]);

    const toggle = (list, setList, value) => setList(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

    if (loading) return <LoadingSpinner text="Cargando el histórico..." />;
    if (error) return <EmptyState icon={History} title="No se pudo cargar el histórico" description="Revisa tu conexión e inténtalo de nuevo." />;
    if (rows.length === 0) return <EmptyState icon={History} title="Sin jornadas todavía" description="El histórico reúne las puntuaciones de todas las temporadas de la liga." />;

    const hasFilters = seasonIds.length || teams.length || min !== '' || max !== '';

    return (
        <div className="space-y-5">
            <StatCard
                title="Filtros"
                icon={Filter}
                action={hasFilters ? <button type="button" className="btn-ghost !py-1 text-sm" onClick={() => { setSeasonIds([]); setTeams([]); setMin(''); setMax(''); }}>Quitar filtros</button> : null}
            >
                <div className="space-y-4">
                    <div>
                        <p className="eyebrow mb-2">Temporadas</p>
                        <div className="flex flex-wrap gap-1.5">
                            <Chip active={seasonIds.length === 0} onClick={() => setSeasonIds([])}>Todas</Chip>
                            {orderedSeasons.map((s) => <Chip key={s.id} active={seasonIds.includes(s.id)} onClick={() => toggle(seasonIds, setSeasonIds, s.id)}>{s.name}</Chip>)}
                        </div>
                    </div>
                    <div>
                        <p className="eyebrow mb-2">Equipos</p>
                        <div className="flex flex-wrap gap-1.5">
                            <Chip active={teams.length === 0} onClick={() => setTeams([])}>Todos</Chip>
                            {allTeams.map((team) => <Chip key={team} active={teams.includes(team)} onClick={() => toggle(teams, setTeams, team)}>{team}</Chip>)}
                        </div>
                    </div>
                    <div className="flex flex-wrap items-end gap-3">
                        <label className="text-sm text-muted">
                            Puntos mínimos
                            <input type="number" inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value)} className="input !py-1.5 mt-1 !w-32" placeholder="—" />
                        </label>
                        <label className="text-sm text-muted">
                            Puntos máximos
                            <input type="number" inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value)} className="input !py-1.5 mt-1 !w-32" placeholder="—" />
                        </label>
                    </div>
                </div>
            </StatCard>

            <StatCard title={`Mejores jornadas de la historia · ${fmt(ranked.length)}`} icon={Trophy} flush>
                {ranked.length === 0 ? (
                    <p className="px-5 pb-6 text-sm text-muted">Ninguna puntuación coincide con los filtros.</p>
                ) : (
                    <>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b bg-surface-2/60">
                                        <th scope="col" className="px-3 py-2.5 eyebrow w-16">#</th>
                                        <th scope="col" className="px-3 py-2.5 text-left eyebrow">Equipo</th>
                                        <th scope="col" className="px-3 py-2.5 eyebrow">Puntos</th>
                                        <th scope="col" className="px-3 py-2.5 eyebrow">Jornada</th>
                                        <th scope="col" className="px-3 py-2.5 text-left eyebrow">Temporada</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {ranked.slice(0, shown).map((row) => (
                                        <tr key={row.id} className="hover:bg-surface-2/70">
                                            <td className="px-3 py-2.5 text-center num text-muted">{row.position}º</td>
                                            <td className="px-3 py-2.5 whitespace-nowrap">
                                                <TeamLink row={{ name: row.team, username: row.username }} />
                                                {!row.username && <span className="text-xs text-subtle ml-1.5">sin cuenta</span>}
                                            </td>
                                            <td className="px-3 py-2.5 text-center num font-bold text-fg">{row.score}</td>
                                            <td className="px-3 py-2.5 text-center num">{row.round}</td>
                                            <td className="px-3 py-2.5 text-muted whitespace-nowrap">{row.seasonName}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        {shown < ranked.length && (
                            <div className="p-3 border-t text-center">
                                <button type="button" onClick={() => setShown((n) => n + PAGE)} className="btn-secondary">
                                    Ver {Math.min(PAGE, ranked.length - shown)} más
                                </button>
                            </div>
                        )}
                    </>
                )}
            </StatCard>

            {allTeams.length >= 2 && <GroupComparison rows={rows} teams={allTeams} />}
        </div>
    );
}
