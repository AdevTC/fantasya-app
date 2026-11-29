import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { fetchUsersByIds } from '../services/users';
import Avatar from './Avatar';
import EmptyState from './EmptyState';
import { Trophy } from './icons';

const numeric = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const fmt = (value) => (value ?? 0).toLocaleString('es-ES');

// Color de la chapa de una jornada de equipo según su distancia a la media de esa jornada.
function relativeClass(score, average) {
    if (score === null) return 'pt pt-none';
    const diff = score - average;
    if (diff >= 15) return 'pt pt-top';
    if (diff >= 5) return 'pt pt-high';
    if (diff > -5) return 'pt pt-mid';
    if (diff > -15) return 'pt pt-low';
    return 'pt pt-neg';
}

const RANK_CLASSES = { 1: 'rank rank-1', 2: 'rank rank-2', 3: 'rank rank-3' };
const rankClass = (rank) => RANK_CLASSES[rank] || 'rank';

function rankRows(rows, key) {
    const sorted = [...rows].sort((a, b) => b[key] - a[key]);
    let previous = null;
    return sorted.map((row, index) => {
        const rank = previous && previous[key] === row[key] ? previous.rank : index + 1;
        previous = { ...row, rank };
        return previous;
    });
}

function Movement({ value }) {
    if (!value) return <span className="text-xs font-bold text-subtle w-7">–</span>;
    const up = value > 0;
    return (
        <span className={`text-xs font-bold w-7 ${up ? 'text-up' : 'text-down'}`} aria-label={up ? `Sube ${value}` : `Baja ${-value}`}>
            {up ? '▲' : '▼'}{Math.abs(value)}
        </span>
    );
}

function Kpi({ label, value, detail, tone = '' }) {
    return (
        <div className="card px-4 py-3.5 md:px-5 md:py-4">
            <p className="eyebrow">{label}</p>
            <p className={`num text-3xl md:text-4xl mt-1.5 leading-none ${tone}`}>{value}</p>
            {detail && <p className="text-xs md:text-sm text-muted mt-1.5">{detail}</p>}
        </div>
    );
}

export default function ClassificationTab({ season, roundsData }) {
    const { user } = useAuth();
    const userId = user?.uid;
    const [mode, setMode] = useState('general');
    const [selectedRound, setSelectedRound] = useState(null);
    const [profiles, setProfiles] = useState({});

    const rounds = useMemo(
        () => [...(roundsData || [])].sort((a, b) => a.roundNumber - b.roundNumber),
        [roundsData],
    );
    const lastRound = rounds.length ? rounds[rounds.length - 1].roundNumber : null;
    const round = selectedRound && rounds.some((r) => r.roundNumber === selectedRound) ? selectedRound : lastRound;

    const members = season?.members || {};
    const memberIds = Object.keys(members);

    useEffect(() => {
        const ids = memberIds.filter((uid) => !members[uid].isPlaceholder);
        let cancelled = false;
        fetchUsersByIds(ids)
            .then((result) => { if (!cancelled) setProfiles(result); })
            .catch((err) => console.error('Error cargando perfiles:', err));
        return () => { cancelled = true; };
    }, [memberIds.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

    const data = useMemo(() => {
        if (!round) return null;
        const averages = {};
        rounds.forEach((r) => {
            const values = Object.values(r.scores || {}).map(numeric).filter((v) => v !== null);
            averages[r.roundNumber] = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
        });

        const totalsUntil = (roundNumber) => memberIds.map((uid) => {
            const total = rounds
                .filter((r) => r.roundNumber <= roundNumber)
                .reduce((sum, r) => sum + (numeric(r.scores?.[uid]) ?? 0), 0);
            return { uid, total };
        });

        const current = rankRows(totalsUntil(round), 'total');
        const previousRound = rounds.filter((r) => r.roundNumber < round).pop()?.roundNumber;
        const previous = previousRound ? rankRows(totalsUntil(previousRound), 'total') : null;
        const currentRound = rounds.find((r) => r.roundNumber === round);
        const roundRanking = rankRows(memberIds.map((uid) => ({ uid, total: numeric(currentRound?.scores?.[uid]) ?? -Infinity })), 'total');
        const leaderTotal = current[0]?.total ?? 0;
        const lastFive = rounds.filter((r) => r.roundNumber <= round).slice(-5);

        const rows = current.map((row, index) => {
            const prev = previous?.find((p) => p.uid === row.uid);
            const roundScore = currentRound?.scores?.[row.uid];
            const played = rounds.filter((r) => r.roundNumber <= round && numeric(r.scores?.[row.uid]) !== null).length;
            return {
                ...row,
                member: members[row.uid],
                movement: prev ? prev.rank - row.rank : 0,
                gap: row.total - leaderTotal,
                ahead: index > 0 ? row.total - current[index - 1].total : 0,
                roundScore,
                roundRank: roundRanking.find((r) => r.uid === row.uid)?.rank,
                average: played ? row.total / played : 0,
                form: lastFive.map((r) => {
                    const raw = r.scores?.[row.uid];
                    const value = numeric(raw);
                    return {
                        round: r.roundNumber,
                        label: value === null ? (typeof raw === 'string' ? raw : '–') : value,
                        className: relativeClass(value, averages[r.roundNumber]),
                    };
                }),
            };
        });

        const roundValues = memberIds
            .map((uid) => ({ uid, value: numeric(currentRound?.scores?.[uid]) }))
            .filter((entry) => entry.value !== null);
        const best = roundValues.reduce((a, b) => (b.value > (a?.value ?? -Infinity) ? b : a), null);
        const worst = roundValues.reduce((a, b) => (b.value < (a?.value ?? Infinity) ? b : a), null);

        return { rows, best, worst, roundAverage: averages[round] ?? 0, roundRanking };
    }, [rounds, round, memberIds.join('|'), season]); // eslint-disable-line react-hooks/exhaustive-deps

    if (!data) {
        return (
            <EmptyState
                icon={Trophy}
                title="Aún no hay jornadas"
                description="La clasificación aparecerá en cuanto se registren los puntos de la primera jornada."
            />
        );
    }

    const rows = mode === 'jornada'
        ? [...data.rows].sort((a, b) => (a.roundRank ?? 99) - (b.roundRank ?? 99))
        : data.rows;
    const me = data.rows.find((row) => row.uid === userId);
    const teamName = (uid) => members[uid]?.teamName || 'Equipo';
    const photoFor = (row) => row.member?.photoURL || profiles[row.uid]?.photoURL;
    const podium = data.rows.slice(0, 3);

    const TeamCell = ({ row }) => {
        const name = row.member?.teamName || 'Equipo sin nombre';
        const username = row.member?.username;
        return (
            <div className="flex items-center gap-3 min-w-0">
                <Avatar src={photoFor(row)} name={name} size="md" />
                <div className="min-w-0">
                    <p className="font-bold text-fg truncate">
                        {name}{row.uid === userId && <span className="text-brand-text"> · tú</span>}
                    </p>
                    {username && !row.member?.isPlaceholder ? (
                        <Link to={`/profile/${username}`} className="text-xs text-muted hover:text-fg hover:underline">@{username}</Link>
                    ) : (
                        <p className="text-xs text-muted">Sin cuenta</p>
                    )}
                </div>
            </div>
        );
    };

    return (
        <div className="space-y-6">
            {me && (
                <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
                    <Kpi
                        label="Tu posición"
                        value={`${me.rank}º`}
                        detail={me.movement ? `${me.movement > 0 ? 'Subes' : 'Bajas'} ${Math.abs(me.movement)} esta jornada` : 'Sin cambios esta jornada'}
                    />
                    <Kpi label="Puntos" value={fmt(me.total)} detail={numeric(me.roundScore) !== null ? `+${me.roundScore} en la J${round}` : null} />
                    <Kpi
                        label="Al líder"
                        value={me.gap === 0 ? 'Líder' : fmt(me.gap)}
                        tone={me.gap === 0 ? 'text-up' : 'text-gold'}
                        detail={me.rank > 1 && me.ahead ? `A ${fmt(-me.ahead)} del de delante` : null}
                    />
                    <Kpi label="Media por jornada" value={me.average.toLocaleString('es-ES', { maximumFractionDigits: 1 })} detail={`Media de la liga: ${data.roundAverage.toLocaleString('es-ES', { maximumFractionDigits: 1 })} en la J${round}`} />
                </section>
            )}

            <div className="flex flex-col lg:flex-row gap-6 items-start">
                <section className="card overflow-hidden w-full lg:flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 md:px-5 py-4">
                        <div className="seg" role="tablist" aria-label="Tipo de clasificación">
                            <button type="button" role="tab" aria-selected={mode === 'general'} onClick={() => setMode('general')} className={`seg-item ${mode === 'general' ? 'seg-item-active' : ''}`}>General</button>
                            <button type="button" role="tab" aria-selected={mode === 'jornada'} onClick={() => setMode('jornada')} className={`seg-item ${mode === 'jornada' ? 'seg-item-active' : ''}`}>Jornada</button>
                        </div>
                        <label className="flex items-center gap-2 text-sm font-semibold text-muted">
                            {mode === 'general' ? 'Tras la jornada' : 'Jornada'}
                            <select value={round} onChange={(e) => setSelectedRound(Number(e.target.value))} className="input !w-auto !py-1.5 !px-3">
                                {rounds.map((r) => <option key={r.roundNumber} value={r.roundNumber}>{r.roundNumber}</option>)}
                            </select>
                        </label>
                    </div>

                    {/* Escritorio */}
                    <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="text-left border-y bg-surface-2/60">
                                    <th className="px-5 py-3 eyebrow w-24">#</th>
                                    <th className="px-3 py-3 eyebrow">Equipo</th>
                                    {mode === 'general' && <th className="px-3 py-3 eyebrow">Últimas 5</th>}
                                    <th className="px-3 py-3 eyebrow text-right">J{round}</th>
                                    {mode === 'general' && <th className="px-3 py-3 eyebrow text-right">Puntos</th>}
                                    {mode === 'general' && <th className="px-5 py-3 eyebrow text-right">Al líder</th>}
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {rows.map((row) => {
                                    const rank = mode === 'jornada' ? row.roundRank : row.rank;
                                    return (
                                        <tr key={row.uid} className={row.uid === userId ? 'bg-brand-soft/60' : 'hover:bg-surface-2/60'}>
                                            <td className="px-5 py-3">
                                                <div className="flex items-center gap-2">
                                                    <span className={rankClass(rank)}>{rank ?? '–'}</span>
                                                    {mode === 'general' && <Movement value={row.movement} />}
                                                </div>
                                            </td>
                                            <td className="px-3 py-3"><TeamCell row={row} /></td>
                                            {mode === 'general' && (
                                                <td className="px-3 py-3">
                                                    <div className="flex gap-1">
                                                        {row.form.map((f) => (
                                                            <span key={f.round} className={`${f.className} !min-w-[1.9rem] !h-[22px] !text-[13px]`} title={`Jornada ${f.round}`}>{f.label}</span>
                                                        ))}
                                                    </div>
                                                </td>
                                            )}
                                            <td className="px-3 py-3 text-right num text-lg">{row.roundScore ?? '–'}</td>
                                            {mode === 'general' && <td className="px-3 py-3 text-right num text-xl">{fmt(row.total)}</td>}
                                            {mode === 'general' && <td className="px-5 py-3 text-right num text-base text-muted">{row.gap === 0 ? '—' : fmt(row.gap)}</td>}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Móvil */}
                    <ul className="md:hidden divide-y border-t">
                        {rows.map((row) => {
                            const rank = mode === 'jornada' ? row.roundRank : row.rank;
                            return (
                                <li key={row.uid} className={`flex items-center gap-3 px-4 py-3 ${row.uid === userId ? 'bg-brand-soft/60' : ''}`}>
                                    <span className={rankClass(rank)}>{rank ?? '–'}</span>
                                    {mode === 'general' && <Movement value={row.movement} />}
                                    <div className="flex-1 min-w-0"><TeamCell row={row} /></div>
                                    <div className="text-right">
                                        <p className="num text-xl leading-none">{mode === 'general' ? fmt(row.total) : (row.roundScore ?? '–')}</p>
                                        <p className="text-[11px] text-muted mt-1">
                                            {mode === 'general' ? (row.gap === 0 ? 'Líder' : fmt(row.gap)) : `J${round}`}
                                        </p>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </section>

                <aside className="w-full lg:w-80 flex-none space-y-4">
                    {podium.length >= 3 && (
                        <div className="card p-5">
                            <h2 className="heading text-xl mb-4">Podio</h2>
                            <div className="grid grid-cols-3 gap-2 items-end text-center">
                                {[podium[1], podium[0], podium[2]].map((row, index) => {
                                    const place = [2, 1, 3][index];
                                    const height = { 1: 'h-28', 2: 'h-20', 3: 'h-14' }[place];
                                    const tone = { 1: 'bg-[#F7B937] text-[#241700]', 2: 'bg-[#B5BFD3] text-[#11161F]', 3: 'bg-[#DB9562] text-[#220F02]' }[place];
                                    return (
                                        <div key={row.uid} className="flex flex-col items-center gap-1.5 min-w-0">
                                            <Avatar src={photoFor(row)} name={teamName(row.uid)} size={place === 1 ? 'lg' : 'md'} />
                                            <p className="text-xs font-bold text-fg truncate w-full">{teamName(row.uid)}</p>
                                            <div className={`w-full ${height} ${tone} rounded-t-xl grid place-items-center num text-3xl`}>{place}</div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                    <div className="card p-5 space-y-3">
                        <h2 className="heading text-xl">Jornada {round}</h2>
                        {data.best ? (
                            <>
                                <div className="flex items-center justify-between gap-3 text-sm">
                                    <span className="text-muted">Mejor</span>
                                    <span className="font-bold text-fg truncate">{teamName(data.best.uid)} <span className="num text-up text-base ml-1">{data.best.value}</span></span>
                                </div>
                                <div className="flex items-center justify-between gap-3 text-sm">
                                    <span className="text-muted">Peor</span>
                                    <span className="font-bold text-fg truncate">{teamName(data.worst.uid)} <span className="num text-down text-base ml-1">{data.worst.value}</span></span>
                                </div>
                                <div className="flex items-center justify-between gap-3 text-sm">
                                    <span className="text-muted">Media</span>
                                    <span className="num text-base">{data.roundAverage.toLocaleString('es-ES', { maximumFractionDigits: 1 })}</span>
                                </div>
                            </>
                        ) : (
                            <p className="text-sm text-muted">Sin puntuaciones en esta jornada.</p>
                        )}
                    </div>
                </aside>
            </div>
        </div>
    );
}
