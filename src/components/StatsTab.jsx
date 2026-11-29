import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
    ResponsiveContainer, Cell, ScatterChart, Scatter, ZAxis,
} from 'recharts';
import {
    Award, Star, Zap, Scale, Swords, Flame, Activity, UserCheck, Sofa, Shield, Users,
    TrendingUp, BarChart2, History, LoaderCircle, Target, SoccerBall,
} from './icons';
import EmptyState from './EmptyState';
import HistoricalStatsTab from './HistoricalStatsTab';
import SortableTable from './stats/SortableTable';
import { StatCard, TeamSelect, TeamLink, Empty } from './stats/StatsKit';
import { fmt, joinNames } from '../utils/format';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../hooks/useAuth';
import { useSeasonLineups } from '../hooks/useSeasonLineups';
import { chartTheme, SERIES_COLORS } from '../utils/chartTheme';
import { computeEvolution, computeSeasonStats, POSITION_NAMES } from '../utils/seasonStats';

const VIEWS = [
    { id: 'resumen', label: 'Resumen' },
    { id: 'cara-a-cara', label: 'Cara a cara' },
    { id: 'rachas', label: 'Rachas' },
    { id: 'alineaciones', label: 'Alineaciones' },
    { id: 'historico', label: 'Histórico' },
];

const CHART_HEIGHT = 280;

function useChart() {
    const { theme } = useTheme();
    return useMemo(() => {
        const chart = chartTheme(theme);
        const tick = { fill: chart.tick, fontSize: 12 };
        return {
            ...chart,
            grid: <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} vertical={false} />,
            tickStyle: tick,
            legend: <Legend wrapperStyle={{ color: chart.tick, fontSize: 12 }} />,
        };
    }, [theme]);
}

// ---------------------------------------------------------------------------
// Resumen
// ---------------------------------------------------------------------------

function RecordTile({ icon, label, value, holders }) {
    return (
        <div className="card p-4 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
                <p className="eyebrow">{label}</p>
                <span className="text-brand-text">{React.createElement(icon, { size: 18 })}</span>
            </div>
            <p className="num text-3xl leading-none text-fg">{value}</p>
            <p className="text-sm text-muted truncate" title={joinNames(holders)}>{holders.length ? joinNames(holders) : 'Sin datos aún'}</p>
        </div>
    );
}

function RoundRange({ total, from, to, onChange }) {
    const options = Array.from({ length: total }, (_, i) => i + 1);
    const select = 'input !w-auto !py-1.5 !pl-3 !pr-8 text-sm';
    return (
        <div className="flex items-center gap-2 text-sm text-muted">
            <select className={select} value={from} onChange={(e) => onChange(Number(e.target.value), Math.max(Number(e.target.value), to))} aria-label="Desde la jornada">
                {options.map((r) => <option key={r} value={r}>J{r}</option>)}
            </select>
            <span>a</span>
            <select className={select} value={to} onChange={(e) => onChange(from, Number(e.target.value))} aria-label="Hasta la jornada">
                {options.filter((r) => r >= from).map((r) => <option key={r} value={r}>J{r}</option>)}
            </select>
        </div>
    );
}

function SummaryView({ stats, members, rounds, colors, chart, defaultTeam }) {
    const [range, setRange] = useState(null);
    const [team, setTeam] = useState(defaultTeam);
    const total = rounds.length;
    const from = range?.from ?? 1;
    const to = Math.min(range?.to ?? total, total);
    const evolution = useMemo(() => computeEvolution({ members, rounds, from, to }), [members, rounds, from, to]);
    const { records } = stats;
    const uids = Object.keys(members);

    const columns = [
        { key: 'name', label: 'Equipo', render: (r) => <TeamLink row={r} />, firstDir: 'asc' },
        { key: 'totalPoints', label: 'Puntos', render: (r) => <b className="text-fg">{fmt(r.totalPoints)}</b> },
        { key: 'average', label: 'Media', render: (r) => fmt(r.average, 1) },
        { key: 'best', label: 'Mejor', render: (r) => <span className="text-up">{fmt(r.best)}</span> },
        { key: 'worst', label: 'Peor', render: (r) => <span className="text-down">{fmt(r.worst)}</span> },
        { key: 'wins', label: 'Victorias', title: 'Jornadas ganadas' },
        { key: 'podiums', label: 'Podios', title: 'Jornadas entre los tres primeros' },
        { key: 'averagePosition', label: 'Pos. media', firstDir: 'asc', title: 'Puesto medio en las jornadas que ha puntuado', render: (r) => fmt(r.averagePosition, 2) },
        { key: 'stdDev', label: 'Regularidad', firstDir: 'asc', title: 'Desviación típica de sus puntos: cuanto más baja, más regular', render: (r) => fmt(r.stdDev, 1) },
        { key: 'median', label: 'Mediana', render: (r) => fmt(r.median, r.median % 1 ? 1 : 0) },
        { key: 'modes', label: 'Moda', sortable: false, render: (r) => (r.modes.length ? r.modes.join(', ') : '—') },
        { key: 'captainEffectiveness', label: 'Capitán', title: 'Puntos extra del capitán sobre el resto de sus puntos', render: (r) => `${fmt(r.captainEffectiveness, 1)} %` },
    ];

    const teamName = members[team]?.teamName || 'Equipo';

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <RecordTile icon={Zap} label="Mejor jornada" value={records.bestScore.value === null ? '—' : `${fmt(records.bestScore.value)} pts`} holders={records.bestScore.holders} />
                <RecordTile icon={Award} label="Más victorias" value={fmt(records.mostWins.value)} holders={records.mostWins.holders} />
                <RecordTile icon={Star} label="Más podios" value={fmt(records.mostPodiums.value)} holders={records.mostPodiums.holders} />
                <RecordTile icon={Scale} label="Más regular (σ)" value={fmt(records.mostRegular.value, 1)} holders={records.mostRegular.holders} />
            </div>

            <StatCard title="Clasificación detallada" icon={BarChart2} flush>
                <SortableTable columns={columns} rows={stats.players} initialSort={{ key: 'totalPoints', dir: 'desc' }} caption="Estadísticas por equipo" />
            </StatCard>

            <StatCard
                title="Evolución"
                icon={TrendingUp}
                action={total > 1 ? <RoundRange total={total} from={from} to={to} onChange={(f, t) => setRange({ from: f, to: t })} /> : null}
            >
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                    <div>
                        <p className="eyebrow mb-2">Puntos acumulados</p>
                        <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
                            <LineChart data={evolution.points}>
                                {chart.grid}
                                <XAxis dataKey="name" tick={chart.tickStyle} />
                                <YAxis tick={chart.tickStyle} width={44} domain={['auto', 'auto']} />
                                <Tooltip {...chart.tooltip} />
                                {chart.legend}
                                {uids.map((uid) => <Line key={uid} type="monotone" dataKey={uid} name={members[uid].teamName} stroke={colors[uid]} strokeWidth={2} dot={false} activeDot={{ r: 5 }} />)}
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                    <div>
                        <p className="eyebrow mb-2">Posición en la general</p>
                        <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
                            <LineChart data={evolution.positions}>
                                {chart.grid}
                                <XAxis dataKey="name" tick={chart.tickStyle} />
                                <YAxis reversed allowDecimals={false} domain={[1, Math.max(uids.length, 1)]} tick={chart.tickStyle} width={32} />
                                <Tooltip {...chart.tooltip} formatter={(value) => `${value}º`} />
                                {chart.legend}
                                {uids.map((uid) => <Line key={uid} type="stepAfter" dataKey={uid} name={members[uid].teamName} stroke={colors[uid]} strokeWidth={2} dot={false} activeDot={{ r: 5 }} />)}
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </StatCard>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                <StatCard title="Frente a la media" icon={Target} action={<TeamSelect members={members} value={team} onChange={setTeam} label="Equipo a comparar con la media" />}>
                    <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
                        <LineChart data={evolution.averages}>
                            {chart.grid}
                            <XAxis dataKey="name" tick={chart.tickStyle} />
                            <YAxis tick={chart.tickStyle} width={36} />
                            <Tooltip {...chart.tooltip} />
                            {chart.legend}
                            <Line connectNulls type="monotone" dataKey={team} name={teamName} stroke={chart.brand} strokeWidth={2.5} dot={false} activeDot={{ r: 5 }} />
                            <Line connectNulls type="monotone" dataKey="average" name="Media de la liga" stroke={chart.muted} strokeDasharray="5 4" strokeWidth={2} dot={false} />
                        </LineChart>
                    </ResponsiveContainer>
                </StatCard>

                <StatCard title="Reparto de puntuaciones" icon={BarChart2} description="Cuántas veces se ha puntuado en cada tramo.">
                    <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
                        <BarChart data={stats.scoreDistribution}>
                            {chart.grid}
                            <XAxis dataKey="name" tick={chart.tickStyle} />
                            <YAxis allowDecimals={false} tick={chart.tickStyle} width={32} />
                            <Tooltip {...chart.tooltip} />
                            <Bar dataKey="value" name="Jornadas" fill={chart.brand} radius={[6, 6, 0, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                </StatCard>
            </div>
        </div>
    );
}

// ---------------------------------------------------------------------------
// Cara a cara
// ---------------------------------------------------------------------------

function DuelTile({ label, value, note, tone = 'text-fg' }) {
    return (
        <div className="sub p-4 text-center">
            <p className="eyebrow">{label}</p>
            <p className={`num text-2xl mt-1 ${tone}`}>{value}</p>
            {note && <p className="text-xs text-muted mt-0.5">{note}</p>}
        </div>
    );
}

function HeadToHeadView({ stats, members, rounds, colors, chart, defaultTeam }) {
    const uids = Object.keys(members);
    const [a, setA] = useState(defaultTeam);
    const [b, setB] = useState(() => uids.find((uid) => uid !== defaultTeam) || '');
    const byUid = useMemo(() => Object.fromEntries(stats.players.map((p) => [p.uid, p])), [stats.players]);
    const evolution = useMemo(() => computeEvolution({ members, rounds }), [members, rounds]);
    const ordered = useMemo(() => [...stats.players].sort((x, y) => y.matchupRecord.score - x.matchupRecord.score
        || y.matchupRecord.wins - x.matchupRecord.wins
        || x.matchupRecord.losses - y.matchupRecord.losses), [stats.players]);

    if (uids.length < 2) return <EmptyState icon={Swords} title="Hace falta rival" description="El cara a cara aparece cuando hay al menos dos equipos." />;

    const rivalry = stats.rivalry[a]?.[b];
    const winsA = byUid[a]?.h2h[b] || 0;
    const winsB = byUid[b]?.h2h[a] || 0;
    const reverse = stats.rivalry[b]?.[a];
    const nameA = members[a]?.teamName;
    const nameB = members[b]?.teamName;
    const average = rivalry?.matchups ? rivalry.totalDifference / rivalry.matchups : 0;

    return (
        <div className="space-y-5">
            <StatCard
                title="Duelo"
                icon={Swords}
                action={(
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                        <TeamSelect className="flex-1 min-w-0 sm:flex-none sm:max-w-[12rem]" members={members} value={a} onChange={(v) => { setA(v); if (v === b) setB(uids.find((u) => u !== v)); }} label="Primer equipo" />
                        <span className="font-display font-bold text-muted">VS</span>
                        <TeamSelect className="flex-1 min-w-0 sm:flex-none sm:max-w-[12rem]" members={members} value={b} onChange={setB} exclude={a} label="Segundo equipo" />
                    </div>
                )}
            >
                {rivalry && (
                    <div className="space-y-5">
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                            <DuelTile label="Jornadas ganadas" value={<><span className="text-up">{winsA}</span><span className="text-muted mx-1.5">–</span><span className="text-down">{winsB}</span></>} note={`${rivalry.matchups - winsA - winsB} empates`} />
                            <DuelTile label="Diferencia media" value={`${average > 0 ? '+' : ''}${fmt(average, 1)}`} note="puntos por jornada" tone={average > 0 ? 'text-up' : average < 0 ? 'text-down' : 'text-fg'} />
                            <DuelTile label={`Mayor paliza de ${nameA}`} value={rivalry.biggestWin.round ? `+${fmt(rivalry.biggestWin.value)}` : '—'} note={rivalry.biggestWin.round ? `Jornada ${rivalry.biggestWin.round}` : null} tone="text-up" />
                            <DuelTile label={`Mayor paliza de ${nameB}`} value={reverse?.biggestWin.round ? `+${fmt(reverse.biggestWin.value)}` : '—'} note={reverse?.biggestWin.round ? `Jornada ${reverse.biggestWin.round}` : null} tone="text-down" />
                        </div>
                        <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
                            <LineChart data={evolution.points}>
                                {chart.grid}
                                <XAxis dataKey="name" tick={chart.tickStyle} />
                                <YAxis tick={chart.tickStyle} width={44} domain={['auto', 'auto']} />
                                <Tooltip {...chart.tooltip} />
                                {chart.legend}
                                <Line type="monotone" dataKey={a} name={nameA} stroke={colors[a]} strokeWidth={2.5} dot={false} activeDot={{ r: 5 }} />
                                <Line type="monotone" dataKey={b} name={nameB} stroke={colors[b]} strokeWidth={2.5} dot={false} activeDot={{ r: 5 }} />
                            </LineChart>
                        </ResponsiveContainer>
                        <p className="text-sm text-muted">
                            Mayor ventaja en la general: {nameA} {rivalry.biggestLead.round ? <b className="text-fg num">+{fmt(rivalry.biggestLead.value)}</b> : '—'}
                            {rivalry.biggestLead.round && ` (tras la J${rivalry.biggestLead.round})`} · {nameB} {reverse?.biggestLead.round ? <b className="text-fg num">+{fmt(reverse.biggestLead.value)}</b> : '—'}
                            {reverse?.biggestLead.round && ` (tras la J${reverse.biggestLead.round})`}
                        </p>
                    </div>
                )}
            </StatCard>

            <StatCard title="Todos contra todos" icon={Users} description="Jornadas que el equipo de la fila le ha ganado al de la columna. Verde: gana el duelo; rojo: lo pierde." flush>
                <div className="overflow-x-auto">
                    <table className="text-sm border-separate border-spacing-0">
                        <thead>
                            <tr>
                                <th scope="col" className="sticky left-0 z-10 bg-surface-2 px-3 py-2 text-left eyebrow border-b">Equipo</th>
                                <th scope="col" className="px-3 py-2 eyebrow border-b bg-surface-2" title="Duelos ganados, empatados y perdidos (3 puntos por duelo ganado)">Duelos</th>
                                <th scope="col" className="px-3 py-2 eyebrow border-b bg-surface-2" title="Jornadas ganadas, empatadas y perdidas contra todos">Jornadas</th>
                                {ordered.map((col) => (
                                    <th key={col.uid} scope="col" className="px-2 py-2 border-b bg-surface-2 text-[11px] font-bold text-muted max-w-[5rem] truncate" title={col.name}>
                                        {col.name.length > 9 ? `${col.name.slice(0, 8)}…` : col.name}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {ordered.map((row) => (
                                <tr key={row.uid} className="group">
                                    <th scope="row" className="sticky left-0 z-10 bg-surface group-hover:bg-surface-2 px-3 py-2 text-left whitespace-nowrap border-b font-normal"><TeamLink row={row} /></th>
                                    <td className="px-3 py-2 text-center num whitespace-nowrap border-b">
                                        <span className="text-up">{row.matchupRecord.wins}</span>-<span className="text-gold">{row.matchupRecord.draws}</span>-<span className="text-down">{row.matchupRecord.losses}</span>
                                    </td>
                                    <td className="px-3 py-2 text-center num whitespace-nowrap border-b text-muted">
                                        {row.h2hRecord.wins}-{row.h2hRecord.draws}-{row.h2hRecord.losses}
                                    </td>
                                    {ordered.map((col) => {
                                        if (col.uid === row.uid) return <td key={col.uid} className="border-b bg-surface-3" aria-label="Mismo equipo" />;
                                        const won = row.h2h[col.uid] || 0;
                                        const lost = col.h2h[row.uid] || 0;
                                        const tone = won > lost ? 'bg-up/15 text-up' : lost > won ? 'bg-down/15 text-down' : 'text-muted';
                                        return (
                                            <td key={col.uid} className={`px-2 py-2 text-center num font-bold border-b ${tone}`} title={`${row.name} ${won} – ${lost} ${col.name}`}>
                                                {won}
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </StatCard>
        </div>
    );
}

// ---------------------------------------------------------------------------
// Rachas
// ---------------------------------------------------------------------------

function StreakCell({ value }) {
    const { max, current } = value;
    return (
        <span className="inline-flex items-center gap-1.5">
            <b className={max > 0 ? 'text-fg' : 'text-subtle'}>{max}</b>
            {current > 0 && (
                <span className="pill !py-0 !px-1.5 bg-brand-soft text-brand-text text-[11px]" title={`Racha activa: ${current}`}>
                    <Flame size={11} weight="fill" /> {current}
                </span>
            )}
        </span>
    );
}

function StreaksView({ stats, memberCount, chart }) {
    const streakColumns = [
        { key: 'name', label: 'Equipo', render: (r) => <TeamLink row={r} />, firstDir: 'asc' },
        { key: 'win', label: 'Victorias', title: 'Más jornadas seguidas ganando', value: (r) => r.streaks.win.max, render: (r) => <StreakCell value={r.streaks.win} /> },
        { key: 'podium', label: 'Podio', title: 'Más jornadas seguidas entre los tres primeros', value: (r) => r.streaks.podium.max, render: (r) => <StreakCell value={r.streaks.podium} /> },
        { key: 'top5', label: 'Top 5', value: (r) => r.streaks.top5.max, render: (r) => <StreakCell value={r.streaks.top5} /> },
        ...(memberCount > 10 ? [{ key: 'top10', label: 'Top 10', value: (r) => r.streaks.top10.max, render: (r) => <StreakCell value={r.streaks.top10} /> }] : []),
        { key: 'scoring', label: 'Puntuando', title: 'Más jornadas seguidas con puntos', value: (r) => r.streaks.scoring.max, render: (r) => <StreakCell value={r.streaks.scoring} /> },
    ];

    const moveColumns = [
        { key: 'name', label: 'Equipo', render: (r) => <TeamLink row={r} />, firstDir: 'asc' },
        { key: 'up', label: 'Sube', value: (r) => r.rankMoves.up, render: (r) => <span className="text-up">{r.rankMoves.up}</span> },
        { key: 'same', label: 'Igual', value: (r) => r.rankMoves.same, render: (r) => <span className="text-muted">{r.rankMoves.same}</span> },
        { key: 'down', label: 'Baja', value: (r) => r.rankMoves.down, render: (r) => <span className="text-down">{r.rankMoves.down}</span> },
        { key: 'jump', label: 'Mejor subida', value: (r) => r.rankMoves.biggestJump, render: (r) => <b className="text-up">{r.rankMoves.biggestJump ? `+${r.rankMoves.biggestJump}` : '0'}</b> },
        { key: 'drop', label: 'Peor caída', firstDir: 'asc', value: (r) => r.rankMoves.biggestDrop, render: (r) => <b className="text-down">{r.rankMoves.biggestDrop}</b> },
    ];

    const positions = Array.from({ length: memberCount }, (_, i) => i);
    const finishColumns = [
        { key: 'name', label: 'Equipo', render: (r) => <TeamLink row={r} />, firstDir: 'asc' },
        ...positions.map((i) => ({
            key: `p${i}`,
            label: `${i + 1}º`,
            value: (r) => r.roundFinishes[i] || 0,
            render: (r) => <span className={r.roundFinishes[i] ? 'text-fg font-bold' : 'text-subtle'}>{r.roundFinishes[i] || 0}</span>,
            className: i < 3 ? 'bg-gold/5' : '',
        })),
        { key: 'podiums', label: 'Podios' },
        { key: 'lastPlaces', label: 'Último', render: (r) => <span className={r.lastPlaces ? 'text-down font-bold' : 'text-subtle'}>{r.lastPlaces}</span> },
        { key: 'participations', label: 'Jugadas' },
    ];

    const extremesColumns = [
        { key: 'name', label: 'Equipo', render: (r) => <TeamLink row={r} />, firstDir: 'asc' },
        { key: 'top5Scores', label: 'Mejores 5', sortable: false, align: 'left', render: (r) => <span className="text-up">{r.top5Scores.join(' · ') || '—'}</span> },
        { key: 'avgTop5', label: 'Media', render: (r) => <b className="text-up">{fmt(r.avgTop5, 1)}</b> },
        { key: 'worst5Scores', label: 'Peores 5', sortable: false, align: 'left', render: (r) => <span className="text-down">{r.worst5Scores.join(' · ') || '—'}</span> },
        { key: 'avgWorst5', label: 'Media', firstDir: 'asc', render: (r) => <b className="text-down">{fmt(r.avgWorst5, 1)}</b> },
    ];

    const lastPlaces = stats.players.filter((p) => p.lastPlaces > 0).sort((x, y) => y.lastPlaces - x.lastPlaces).map((p) => ({ name: p.name, value: p.lastPlaces }));
    const nonScoring = stats.players.filter((p) => p.nonScoringRounds > 0).sort((x, y) => y.nonScoringRounds - x.nonScoringRounds).map((p) => ({ name: p.name, value: p.nonScoringRounds }));
    const barHeight = (n) => Math.max(160, n * 36 + 40);

    return (
        <div className="space-y-5">
            <StatCard title="Rachas de jornada" icon={Flame} description="Récord de jornadas seguidas de cada equipo; la llama marca la racha que sigue viva." flush>
                <SortableTable columns={streakColumns} rows={stats.players} initialSort={{ key: 'win', dir: 'desc' }} caption="Rachas de jornada" />
            </StatCard>
            <StatCard title="Subidas y bajadas en la general" icon={Activity} flush>
                <SortableTable columns={moveColumns} rows={stats.players} initialSort={{ key: 'up', dir: 'desc' }} caption="Movimientos en la clasificación general" />
            </StatCard>
            <StatCard title="Puestos por jornada" icon={Award} description="Cuántas veces ha acabado cada equipo en cada puesto de la jornada." flush>
                <SortableTable columns={finishColumns} rows={stats.players} initialSort={{ key: 'p0', dir: 'desc' }} caption="Puestos por jornada" />
            </StatCard>
            <StatCard title="Mejores y peores jornadas" icon={TrendingUp} flush>
                <SortableTable columns={extremesColumns} rows={stats.players} initialSort={{ key: 'avgTop5', dir: 'desc' }} caption="Mejores y peores puntuaciones" />
            </StatCard>
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                <StatCard title="Farolillo rojo" icon={Target} description="Veces que cada equipo ha sido el peor de la jornada.">
                    {lastPlaces.length ? (
                        <ResponsiveContainer width="100%" height={barHeight(lastPlaces.length)}>
                            <BarChart layout="vertical" data={lastPlaces} margin={{ left: 8, right: 16 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} horizontal={false} />
                                <XAxis type="number" allowDecimals={false} tick={chart.tickStyle} />
                                <YAxis dataKey="name" type="category" width={110} tick={chart.tickStyle} />
                                <Tooltip {...chart.tooltip} />
                                <Bar dataKey="value" name="Últimos puestos" fill={chart.down} radius={[0, 6, 6, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    ) : <Empty>Nadie ha quedado último todavía.</Empty>}
                </StatCard>
                <StatCard title="Jornadas sin puntuar" icon={Shield} description="Jornadas marcadas sin puntos (NR, sin once…).">
                    {nonScoring.length ? (
                        <ResponsiveContainer width="100%" height={barHeight(nonScoring.length)}>
                            <BarChart layout="vertical" data={nonScoring} margin={{ left: 8, right: 16 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} horizontal={false} />
                                <XAxis type="number" allowDecimals={false} tick={chart.tickStyle} />
                                <YAxis dataKey="name" type="category" width={110} tick={chart.tickStyle} />
                                <Tooltip {...chart.tooltip} />
                                <Bar dataKey="value" name="Jornadas sin puntuar" fill={chart.muted} radius={[0, 6, 6, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    ) : <Empty>Todos han puntuado siempre.</Empty>}
                </StatCard>
            </div>
        </div>
    );
}

// ---------------------------------------------------------------------------
// Alineaciones
// ---------------------------------------------------------------------------

const POSITION_COLOR_KEYS = { Portero: 'gold', Defensa: 'blue', Centrocampista: 'up', Delantero: 'down', Entrenador: 'muted' };

function LineupsView({ stats, members, colors, chart, loading, hasLineups }) {
    const [team, setTeam] = useState('general');
    const [positionsOf, setPositionsOf] = useState('general');

    if (loading) {
        return <div className="flex items-center justify-center gap-2 p-10 text-muted"><LoaderCircle size={20} className="animate-spin" /> Cargando alineaciones…</div>;
    }
    if (!hasLineups) {
        return <EmptyState icon={SoccerBall} title="Aún no hay alineaciones" description="Cuando los equipos guarden su once en «Mi equipo», aquí verás capitanes, banquillo y qué futbolistas puntúan más." />;
    }

    const performance = Object.entries(stats.performance[team] || {}).map(([id, p]) => ({ id, ...p }));
    const perfColumns = [
        { key: 'name', label: 'Futbolista', render: (r) => <span className="font-semibold text-fg">{r.name}</span>, firstDir: 'asc' },
        { key: 'fielded', label: 'Alineado', title: 'Veces en el once o el banquillo' },
        { key: 'total', label: 'Puntos', render: (r) => <b className="text-up">{fmt(r.total)}</b> },
        { key: 'captain', label: 'Extra capitán' },
        { key: 'bench', label: 'Desde el banquillo', title: 'Puntos de cuando entró desde el banquillo' },
        { key: 'wasted', label: 'Perdidos', title: 'Puntos que hizo mientras se quedó en el banquillo', render: (r) => <span className={r.wasted ? 'text-down' : 'text-subtle'}>{fmt(r.wasted)}</span> },
    ];

    const captain = [...stats.players].sort((x, y) => y.captainPoints - x.captainPoints).map((p) => ({ uid: p.uid, name: p.name, value: p.captainPoints }));
    const bench = stats.players
        .filter((p) => p.pointsFromBench || p.wastedBenchPoints)
        .sort((x, y) => (y.pointsFromBench + y.wastedBenchPoints) - (x.pointsFromBench + x.wastedBenchPoints))
        .map((p) => ({ name: p.name, gained: p.pointsFromBench, wasted: p.wastedBenchPoints }));
    const positionTotals = stats.pointsByPosition[positionsOf] || {};
    const positions = POSITION_NAMES.map((pos) => ({ name: pos, value: positionTotals[pos] || 0 }));
    const value = stats.players.filter((p) => p.teamValue > 0).map((p) => ({ uid: p.uid, name: p.name, x: p.teamValue, y: p.totalPoints }));
    const barHeight = (n) => Math.max(160, n * 36 + 40);
    const positionColor = (pos) => {
        const key = POSITION_COLOR_KEYS[pos];
        return key === 'blue' ? '#4EA8FF' : chart[key];
    };

    return (
        <div className="space-y-5">
            <StatCard title="Rendimiento de los futbolistas" icon={UserCheck} action={<TeamSelect members={members} value={team} onChange={setTeam} label="Equipo" includeAll="Todos los equipos" />} flush>
                {performance.length
                    ? <SortableTable columns={perfColumns} rows={performance} rowKey={(r) => r.id} initialSort={{ key: 'total', dir: 'desc' }} caption="Rendimiento por futbolista" />
                    : <Empty>Este equipo no tiene alineaciones guardadas.</Empty>}
            </StatCard>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                <StatCard title="Puntos extra del capitán" icon={Star}>
                    <ResponsiveContainer width="100%" height={barHeight(captain.length)}>
                        <BarChart layout="vertical" data={captain} margin={{ left: 8, right: 16 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} horizontal={false} />
                            <XAxis type="number" tick={chart.tickStyle} />
                            <YAxis dataKey="name" type="category" width={110} tick={chart.tickStyle} />
                            <Tooltip {...chart.tooltip} formatter={(v) => `${v} pts`} />
                            <Bar dataKey="value" name="Puntos extra" radius={[0, 6, 6, 0]}>
                                {captain.map((row) => <Cell key={row.uid} fill={colors[row.uid]} />)}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </StatCard>

                <StatCard title="Banquillo" icon={Sofa} description="Puntos que entraron desde el banquillo frente a los que se quedaron fuera.">
                    {bench.length ? (
                        <ResponsiveContainer width="100%" height={barHeight(bench.length)}>
                            <BarChart layout="vertical" data={bench} margin={{ left: 8, right: 16 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} horizontal={false} />
                                <XAxis type="number" tick={chart.tickStyle} />
                                <YAxis dataKey="name" type="category" width={110} tick={chart.tickStyle} />
                                <Tooltip {...chart.tooltip} formatter={(v) => `${v} pts`} />
                                {chart.legend}
                                <Bar dataKey="gained" name="Sumaron" stackId="b" fill={chart.up} />
                                <Bar dataKey="wasted" name="Se perdieron" stackId="b" fill={chart.down} radius={[0, 6, 6, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    ) : <Empty>El banquillo todavía no ha puntuado.</Empty>}
                </StatCard>

                <StatCard title="Puntos por posición" icon={Shield} action={<TeamSelect members={members} value={positionsOf} onChange={setPositionsOf} label="Equipo" includeAll="Toda la liga" />}>
                    <ResponsiveContainer width="100%" height={240}>
                        <BarChart layout="vertical" data={positions} margin={{ left: 8, right: 16 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} horizontal={false} />
                            <XAxis type="number" tick={chart.tickStyle} />
                            <YAxis dataKey="name" type="category" width={110} tick={chart.tickStyle} />
                            <Tooltip {...chart.tooltip} formatter={(v) => `${fmt(v)} pts`} />
                            <Bar dataKey="value" name="Puntos" radius={[0, 6, 6, 0]}>
                                {positions.map((row) => <Cell key={row.name} fill={positionColor(row.name)} />)}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </StatCard>

                <StatCard title="Valor de equipo y puntos" icon={TrendingUp} description="Cada punto es un equipo: más a la derecha, plantilla más cara; más arriba, más puntos.">
                    {value.length ? (
                        <ResponsiveContainer width="100%" height={260}>
                            <ScatterChart margin={{ top: 10, right: 16, bottom: 10, left: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                                <XAxis type="number" dataKey="x" name="Valor" tickFormatter={(v) => `${fmt(v / 1_000_000, 0)} M`} tick={chart.tickStyle} domain={['auto', 'auto']} />
                                <YAxis type="number" dataKey="y" name="Puntos" tick={chart.tickStyle} width={44} domain={['auto', 'auto']} />
                                <ZAxis range={[90, 90]} />
                                <Tooltip
                                    {...chart.tooltip}
                                    cursor={{ strokeDasharray: '3 3' }}
                                    formatter={(v, name) => (name === 'Valor' ? `${fmt(v / 1_000_000, 1)} M €` : `${fmt(v)} pts`)}
                                    labelFormatter={() => ''}
                                />
                                <Scatter data={value} name="Equipos">
                                    {value.map((row) => <Cell key={row.uid} fill={colors[row.uid]} />)}
                                </Scatter>
                            </ScatterChart>
                        </ResponsiveContainer>
                    ) : <Empty>Nadie ha apuntado aún el valor de su equipo.</Empty>}
                </StatCard>
            </div>
        </div>
    );
}

// ---------------------------------------------------------------------------

export default function StatsTab({ league, season, seasons, roundsData }) {
    const { user } = useAuth();
    const chart = useChart();
    const [params, setParams] = useSearchParams();
    const requested = params.get('vista');
    const view = VIEWS.some((v) => v.id === requested) ? requested : 'resumen';
    const members = useMemo(() => season?.members || {}, [season?.members]);
    const rounds = useMemo(() => roundsData || [], [roundsData]);
    const { lineups, loading: lineupsLoading } = useSeasonLineups(league?.id, season?.id);

    const stats = useMemo(() => computeSeasonStats({ members, rounds, lineups }), [members, rounds, lineups]);
    const colors = useMemo(() => Object.fromEntries(Object.keys(members).map((uid, i) => [uid, SERIES_COLORS[i % SERIES_COLORS.length]])), [members]);
    const defaultTeam = members[user?.uid] ? user.uid : Object.keys(members)[0] || '';
    const hasScores = stats.players.some((p) => p.participations > 0);
    const hasLineups = Object.keys(lineups).length > 0;

    const setView = (id) => {
        const next = new URLSearchParams(params);
        next.set('vista', id);
        setParams(next, { replace: true });
    };

    const shared = { stats, members, rounds, colors, chart, defaultTeam };

    return (
        <div className="space-y-5">
            <div className="seg" role="tablist" aria-label="Vista de estadísticas">
                {VIEWS.map((v) => (
                    <button key={v.id} type="button" role="tab" aria-selected={view === v.id} onClick={() => setView(v.id)} className={`seg-item ${view === v.id ? 'seg-item-active' : ''}`}>
                        {v.label}
                    </button>
                ))}
            </div>

            {view === 'historico' ? (
                <HistoricalStatsTab league={league} seasons={seasons} />
            ) : !hasScores ? (
                <EmptyState
                    icon={BarChart2}
                    title="Todavía no hay estadísticas"
                    description="Aparecerán en cuanto se registren los puntos de la primera jornada."
                    action={seasons?.length > 1 ? <button type="button" onClick={() => setView('historico')} className="btn-secondary"><History size={16} /> Ver el histórico</button> : null}
                />
            ) : view === 'cara-a-cara' ? (
                <HeadToHeadView {...shared} />
            ) : view === 'rachas' ? (
                <StreaksView stats={stats} memberCount={Object.keys(members).length} chart={chart} />
            ) : view === 'alineaciones' ? (
                <LineupsView {...shared} loading={lineupsLoading} hasLineups={hasLineups} />
            ) : (
                <SummaryView {...shared} />
            )}
        </div>
    );
}
