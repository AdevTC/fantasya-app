import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import EmptyState from './EmptyState';
import { CalendarDays } from './icons';

const RANK_CLASSES = { 1: 'rank rank-1', 2: 'rank rank-2', 3: 'rank rank-3' };
const fmt1 = (n) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 });

/** Resultados de cada jornada. Usa las jornadas que ya carga la pantalla de liga. */
export default function RoundsTab({ season, roundsData }) {
    const { user } = useAuth();
    const userId = user?.uid;
    const rounds = useMemo(() => [...(roundsData || [])].sort((a, b) => a.roundNumber - b.roundNumber), [roundsData]);
    const [selected, setSelected] = useState(null);
    const round = rounds.find((r) => r.roundNumber === selected) || rounds[rounds.length - 1];

    const details = useMemo(() => {
        if (!round) return null;
        const members = season?.members || {};
        const entries = Object.entries(round.scores || {})
            .filter(([uid]) => members[uid])
            .map(([uid, points]) => ({ uid, points, member: members[uid] }));
        const scored = entries.filter((e) => typeof e.points === 'number').sort((a, b) => b.points - a.points);
        const unscored = entries.filter((e) => typeof e.points !== 'number');
        let previous = null;
        const ranked = scored.map((entry, index) => {
            const rank = previous && previous.points === entry.points ? previous.rank : index + 1;
            previous = { ...entry, rank };
            return previous;
        });
        const values = scored.map((e) => e.points);
        const best = values.length ? Math.max(...values) : null;
        const worst = values.length ? Math.min(...values) : null;
        const average = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
        const spread = values.length > 1
            ? Math.sqrt(values.reduce((sum, v) => sum + (v - average) ** 2, 0) / values.length)
            : null;
        return { ranked, unscored, best, worst, average, spread };
    }, [round, season]);

    if (!round) {
        return (
            <EmptyState
                icon={CalendarDays}
                title="Aún no hay jornadas"
                description="Cuando el administrador meta los puntos de la primera jornada, los verás aquí."
            />
        );
    }

    const maxPoints = Math.max(1, details.best ?? 1);

    return (
        <div className="space-y-5">
            <div className="flex gap-2 overflow-x-auto scrollbar-none pb-1" role="group" aria-label="Elegir jornada">
                {rounds.map((r) => {
                    const active = r.roundNumber === round.roundNumber;
                    return (
                        <button
                            key={r.id}
                            type="button"
                            onClick={() => setSelected(r.roundNumber)}
                            aria-pressed={active}
                            className={`flex-none w-14 h-14 rounded-2xl border flex flex-col items-center justify-center transition-colors ${active ? 'bg-brand border-brand text-white' : 'bg-surface text-fg hover:bg-surface-2'}`}
                        >
                            <span className="text-[10px] font-bold opacity-80">J</span>
                            <span className="num text-xl leading-none">{r.roundNumber}</span>
                        </button>
                    );
                })}
            </div>

            <section className="card p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                    <h2 className="heading text-3xl">Jornada {round.roundNumber}</h2>
                    {details.average !== null && (
                        <div className="flex flex-wrap gap-2">
                            <span className="pill pill-cyan !py-1">Media {fmt1(details.average)}</span>
                            {details.spread !== null && <span className="pill pill-cyan !py-1" title="Desviación típica">Dispersión {fmt1(details.spread)}</span>}
                            <span className="pill pill-up !py-1">Máx. {details.best}</span>
                            <span className="pill pill-down !py-1">Mín. {details.worst}</span>
                        </div>
                    )}
                </div>

                <ol className="space-y-2">
                    {details.ranked.map((entry) => {
                        const isMe = entry.uid === userId;
                        const name = entry.member.teamName || 'Equipo';
                        return (
                            <li
                                key={entry.uid}
                                className={`grid grid-cols-[2rem_minmax(0,1fr)_3.5rem] sm:grid-cols-[2rem_minmax(8rem,14rem)_minmax(0,1fr)_3.5rem] items-center gap-3 px-3 py-2.5 rounded-xl ${isMe ? 'bg-brand-soft/70 ring-1 ring-brand/40' : 'bg-surface-2/70'}`}
                            >
                                <span className={RANK_CLASSES[entry.rank] || 'rank'}>{entry.rank}</span>
                                {entry.member.username && !entry.member.isPlaceholder ? (
                                    <Link to={`/profile/${entry.member.username}`} className="font-bold text-fg truncate hover:underline">{name}</Link>
                                ) : (
                                    <span className="font-bold text-fg truncate">{name}</span>
                                )}
                                <div className="hidden sm:block h-2.5 rounded-full bg-surface-3 overflow-hidden" aria-hidden="true">
                                    <div
                                        className={`h-full rounded-full ${isMe ? 'bg-brand' : entry.rank === 1 ? 'bg-[#F7B937]' : 'bg-cyan'}`}
                                        style={{ width: `${Math.max(4, (entry.points / maxPoints) * 100)}%` }}
                                    />
                                </div>
                                <span className="num text-2xl text-right">{entry.points}</span>
                            </li>
                        );
                    })}
                </ol>

                {details.unscored.length > 0 && (
                    <div className="mt-4 pt-4 border-t flex flex-wrap gap-2">
                        {details.unscored.map((entry) => (
                            <span key={entry.uid} className="pill pill-muted !py-1">
                                {entry.member.teamName}: {entry.points === 'NO11' ? 'no alineó once' : 'no puntuó'}
                            </span>
                        ))}
                    </div>
                )}
            </section>
        </div>
    );
}
