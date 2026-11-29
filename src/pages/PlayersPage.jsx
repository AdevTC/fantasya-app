import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { loadPlayersCatalog } from '../services/players';
import { normalizeText } from '../utils/text';
import { useAuth } from '../hooks/useAuth';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';
import { Search, SoccerBall } from '../components/icons';
import { currentEntry, positionClass, positionCode, PLAYER_STATUS } from '../utils/players';
import PlayerPhoto from '../components/PlayerPhoto';
import { usePageTitle } from '../hooks/usePageTitle';

const PlayersDatabasePage = lazy(() => import('./PlayersDatabasePage'));

const POSITION_FILTERS = ['Todos', 'POR', 'DEF', 'MED', 'DEL', 'ENT'];
const PAGE_SIZE = 60;

function PlayersCatalog({ initialTerm = '' }) {
    const [players, setPlayers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [term, setTerm] = useState(initialTerm);
    const [position, setPosition] = useState('Todos');
    const [team, setTeam] = useState('');
    const [visible, setVisible] = useState(PAGE_SIZE);

    useEffect(() => {
        let cancelled = false;
        loadPlayersCatalog()
            .then((list) => {
                if (cancelled) return;
                setPlayers(list.map((data) => {
                    const pos = currentEntry(data.positionHistory)?.position;
                    return {
                        id: data.id,
                        name: data.name,
                        photoUrl: data.photoUrl || null,
                        badge: data.teamBadgeUrl || null,
                        status: data.status || null,
                        points: typeof data.fantasyPoints === 'number' ? data.fantasyPoints : null,
                        value: typeof data.marketValue === 'number' ? data.marketValue : null,
                        team: currentEntry(data.teamHistory)?.teamName || 'Sin equipo',
                        position: pos || '',
                        code: positionCode(pos),
                        key: normalizeText(`${data.name} ${currentEntry(data.teamHistory)?.teamName || ''}`),
                    };
                }));
            })
            .catch((err) => {
                console.error('Error cargando jugadores:', err);
                if (!cancelled) setError('No se pudo cargar la base de jugadores.');
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => { cancelled = true; };
    }, []);

    const teams = useMemo(() => [...new Set(players.map((p) => p.team))].sort((a, b) => a.localeCompare(b, 'es')), [players]);

    const filtered = useMemo(() => {
        const needle = normalizeText(term.trim());
        return players.filter((p) =>
            (position === 'Todos' || p.code === position)
            && (!team || p.team === team)
            && (!needle || p.key.includes(needle)));
    }, [players, term, position, team]);

    useEffect(() => { setVisible(PAGE_SIZE); }, [term, position, team]);

    if (loading) return <LoadingSpinner text="Cargando jugadores..." />;
    if (error) return <EmptyState icon={SoccerBall} title="Algo ha fallado" description={error} />;

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap gap-3 items-center">
                <label className="relative flex-1 min-w-[240px]">
                    <span className="sr-only">Buscar jugador o equipo</span>
                    <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-subtle" />
                    <input
                        type="search"
                        value={term}
                        onChange={(e) => setTerm(e.target.value)}
                        placeholder="Buscar jugador o equipo"
                        className="input !pl-11"
                    />
                </label>
                <div className="flex gap-2 overflow-x-auto scrollbar-none" role="group" aria-label="Filtrar por posición">
                    {POSITION_FILTERS.map((code) => (
                        <button
                            key={code}
                            type="button"
                            onClick={() => setPosition(code)}
                            aria-pressed={position === code}
                            className={`chip ${position === code ? 'chip-active' : ''}`}
                        >
                            {code}
                        </button>
                    ))}
                </div>
                <label className="sr-only" htmlFor="team-filter">Equipo</label>
                <select id="team-filter" value={team} onChange={(e) => setTeam(e.target.value)} className="input !w-auto !py-2">
                    <option value="">Todos los equipos</option>
                    {teams.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
            </div>

            {filtered.length === 0 ? (
                <EmptyState
                    icon={SoccerBall}
                    title={players.length === 0 ? 'Todavía no hay jugadores' : 'Sin resultados'}
                    description={players.length === 0 ? 'El catálogo se rellena desde la administración.' : 'Prueba con otro nombre, equipo o posición.'}
                />
            ) : (
                <>
                    <p className="text-sm text-muted">{filtered.length.toLocaleString('es-ES')} {filtered.length === 1 ? 'jugador' : 'jugadores'}</p>
                    <ul className="card divide-y overflow-hidden">
                        {filtered.slice(0, visible).map((p) => (
                            <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                                <PlayerPhoto player={p} size={40} />
                                <span className="flex-1 min-w-0">
                                    <span className="flex items-center gap-2 min-w-0">
                                        <span className="font-bold text-fg truncate">{p.name}</span>
                                        {PLAYER_STATUS[p.status] && <span className={`${PLAYER_STATUS[p.status].className} !py-0 flex-none`}>{PLAYER_STATUS[p.status].label}</span>}
                                    </span>
                                    <span className="sm:hidden flex items-center gap-1.5 text-xs text-muted truncate">
                                        {p.badge && <img src={p.badge} alt="" className="w-3.5 h-3.5 object-contain" loading="lazy" />}{p.team}
                                    </span>
                                </span>
                                {p.points !== null && (
                                    <span className="hidden md:block text-right w-20">
                                        <span className="block num text-fg">{p.points.toLocaleString('es-ES')}</span>
                                        <span className="block text-[11px] text-muted">puntos</span>
                                    </span>
                                )}
                                {p.value !== null && (
                                    <span className="hidden lg:block text-right w-24">
                                        <span className="block num text-fg">{(p.value / 1_000_000).toLocaleString('es-ES', { maximumFractionDigits: 1 })} M€</span>
                                        <span className="block text-[11px] text-muted">valor</span>
                                    </span>
                                )}
                                <span className={positionClass(p.code)}>{p.code || '—'}</span>
                                <span className="hidden sm:flex items-center justify-end gap-2 text-sm text-muted truncate w-44">
                                    <span className="truncate">{p.team}</span>
                                    {p.badge && <img src={p.badge} alt="" className="w-5 h-5 object-contain flex-none" loading="lazy" />}
                                </span>
                            </li>
                        ))}
                    </ul>
                    {visible < filtered.length && (
                        <div className="text-center">
                            <button type="button" className="btn-secondary" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                                Ver más
                            </button>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

export default function PlayersPage() {
    usePageTitle('Jugadores');
    const { profile } = useAuth();
    const [params, setParams] = useSearchParams();
    const isSuperAdmin = profile?.appRole === 'superadmin';
    const view = isSuperAdmin && params.get('vista') === 'gestion' ? 'gestion' : 'catalogo';

    return (
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-6 md:py-8 space-y-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="eyebrow">LaLiga</p>
                    <h1 className="heading text-4xl md:text-5xl mt-1">Jugadores</h1>
                </div>
                {isSuperAdmin && (
                    <div className="seg" role="tablist" aria-label="Vista">
                        <button type="button" role="tab" aria-selected={view === 'catalogo'} onClick={() => setParams({})} className={`seg-item ${view === 'catalogo' ? 'seg-item-active' : ''}`}>Catálogo</button>
                        <button type="button" role="tab" aria-selected={view === 'gestion'} onClick={() => setParams({ vista: 'gestion' })} className={`seg-item ${view === 'gestion' ? 'seg-item-active' : ''}`}>Gestión</button>
                    </div>
                )}
            </header>
            {view === 'gestion' ? (
                <Suspense fallback={<LoadingSpinner />}>
                    <PlayersDatabasePage embedded />
                </Suspense>
            ) : (
                <PlayersCatalog key={params.get('q') || ''} initialTerm={params.get('q') || ''} />
            )}
        </div>
    );
}
