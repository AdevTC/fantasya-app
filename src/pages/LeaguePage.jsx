import React, { useState, useEffect, useMemo, useCallback, lazy, Suspense } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { onSnapshot, collection, query, orderBy, where } from 'firebase/firestore';
import { db, auth } from '../config/firebase';
import { ArrowLeft, Settings, BookOpen, Eye, ChevronDown, Trophy } from '../components/icons';
import { useLeagueData } from '../hooks/useLeagueData';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';
import ClassificationTab from '../components/ClassificationTab';
import SettingsModal from '../components/SettingsModal';
import RulesModal from '../components/RulesModal';
import LeagueSummaryModal from '../components/LeagueSummaryModal';

// Las pestañas pesadas (gráficas, editor de alineación…) se cargan al abrirlas.
const AdminTab = lazy(() => import('../components/AdminTab'));
const RoundsTab = lazy(() => import('../components/RoundsTab'));
const StatsTab = lazy(() => import('../components/StatsTab'));
const TransfersTab = lazy(() => import('../components/TransfersTab'));
const MyTeamTab = lazy(() => import('../components/MyTeamTab'));
const HallOfFameTab = lazy(() => import('../components/HallOfFameTab'));
const ChallengesTab = lazy(() => import('../components/ChallengesTab'));
const PorraTab = lazy(() => import('../components/PorraTab'));
const PorraHistoryTab = lazy(() => import('../components/PorraHistoryTab'));
const PorraSubmissionsTab = lazy(() => import('../components/PorraSubmissionsTab'));

const TABS = [
    { id: 'clasificacion', label: 'Clasificación' },
    { id: 'jornadas', label: 'Jornadas' },
    { id: 'mi-equipo', label: 'Mi equipo', memberOnly: true },
    { id: 'mercado', label: 'Mercado', memberOnly: true },
    { id: 'estadisticas', label: 'Estadísticas' },
    { id: 'palmares', label: 'Palmarés' },
    { id: 'admin', label: 'Admin', adminOnly: true },
];

// Nombres antiguos de pestañas que pueden venir en enlaces guardados.
const TAB_ALIASES = { fichajes: 'mercado', retos: 'palmares', 'salon-de-la-fama': 'palmares' };

const JORNADAS_VIEWS = [
    { id: 'resultados', label: 'Resultados' },
    { id: 'porra', label: 'Hacer porra' },
    { id: 'porras', label: 'Porras enviadas' },
    { id: 'historial', label: 'Historial' },
];

const PALMARES_VIEWS = [
    { id: 'retos', label: 'Retos' },
    { id: 'fama', label: 'Salón de la fama' },
];

function Segmented({ options, value, onChange, label }) {
    return (
        <div className="seg" role="tablist" aria-label={label}>
            {options.map((option) => (
                <button
                    key={option.id}
                    type="button"
                    role="tab"
                    aria-selected={value === option.id}
                    onClick={() => onChange(option.id)}
                    className={`seg-item ${value === option.id ? 'seg-item-active' : ''}`}
                >
                    {option.label}
                </button>
            ))}
        </div>
    );
}

function leagueInitials(name = '') {
    const words = name.replace(/^(liga|la liga)\s+(de\s+)?(los|las|la|el)?\s*/i, '').split(/\s+/).filter(Boolean);
    return (words.slice(0, 2).map((w) => w[0]).join('') || name.slice(0, 2)).toUpperCase();
}

export default function LeaguePage() {
    const { leagueId } = useParams();
    const [searchParams, setSearchParams] = useSearchParams();
    const { league, seasons, loading, error } = useLeagueData(leagueId);
    const [roundsData, setRoundsData] = useState([]);
    const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
    const [isRulesModalOpen, setIsRulesModalOpen] = useState(false);
    const [isSummaryModalOpen, setIsSummaryModalOpen] = useState(false);
    const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
    // En móvil la barra de pestañas se desplaza: la activa siempre queda a la vista.
    const revealActiveTab = useCallback((node) => {
        const bar = node?.parentElement;
        if (bar) bar.scrollLeft = node.offsetLeft - bar.offsetLeft - (bar.clientWidth - node.offsetWidth) / 2;
    }, []);

    const user = auth.currentUser;
    const seasonParam = searchParams.get('season');
    const selectedSeason = useMemo(() => {
        if (!league || seasons.length === 0) return null;
        return seasons.find((s) => s.id === seasonParam)
            || seasons.find((s) => s.id === league.activeSeason)
            || seasons[seasons.length - 1];
    }, [league, seasons, seasonParam]);
    const seasonId = selectedSeason?.id;

    const member = selectedSeason?.members?.[user?.uid];
    const isMember = Boolean(user && member);
    const userRole = isMember ? member.role : 'guest';
    const isAdmin = userRole === 'admin';

    const rawTab = searchParams.get('tab') || 'clasificacion';
    const requestedTab = TAB_ALIASES[rawTab] || rawTab;
    const visibleTabs = TABS.filter((tab) => (!tab.memberOnly || isMember) && (!tab.adminOnly || isAdmin));
    const activeTab = visibleTabs.some((tab) => tab.id === requestedTab) ? requestedTab : 'clasificacion';
    const subView = searchParams.get('vista');

    const updateParams = (changes) => {
        const next = new URLSearchParams(searchParams);
        Object.entries(changes).forEach(([key, value]) => {
            if (value === null || value === undefined) next.delete(key);
            else next.set(key, value);
        });
        setSearchParams(next, { replace: true });
    };

    const selectTab = (tabId) => {
        const next = new URLSearchParams(searchParams);
        next.set('tab', tabId);
        next.delete('vista');
        setSearchParams(next);
    };

    // Jornadas de la temporada seleccionada, en tiempo real.
    useEffect(() => {
        if (!seasonId || !leagueId) return undefined;
        setRoundsData([]);
        const roundsRef = collection(db, 'leagues', leagueId, 'seasons', seasonId, 'rounds');
        return onSnapshot(query(roundsRef, orderBy('roundNumber')), (snapshot) => {
            setRoundsData(snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })));
        }, (err) => console.error('Error cargando jornadas:', err));
    }, [seasonId, leagueId]);

    // Contador de solicitudes pendientes (solo administradores).
    useEffect(() => {
        if (!leagueId || !seasonId || !isAdmin) {
            setPendingRequestsCount(0);
            return undefined;
        }
        const requestsRef = collection(db, 'leagues', leagueId, 'seasons', seasonId, 'joinRequests');
        return onSnapshot(query(requestsRef, where('status', '==', 'pending')),
            (snapshot) => setPendingRequestsCount(snapshot.size),
            (err) => console.error('Error cargando solicitudes:', err));
    }, [leagueId, seasonId, isAdmin]);

    if (error) {
        return (
            <div className="max-w-3xl mx-auto px-4 py-16">
                <EmptyState icon={Trophy} title="Liga no disponible" description={error} action={<Link to="/dashboard" className="btn-primary">Volver a mis ligas</Link>} />
            </div>
        );
    }
    if (loading || !league || !selectedSeason) return <LoadingSpinner text="Cargando liga..." />;

    const memberCount = Object.keys(selectedSeason.members || {}).length;
    const props = { league, season: selectedSeason, roundsData, userRole, seasons };

    const renderTab = () => {
        switch (activeTab) {
            case 'clasificacion':
                return <ClassificationTab {...props} />;
            case 'jornadas': {
                const view = JORNADAS_VIEWS.some((v) => v.id === subView) ? subView : 'resultados';
                return (
                    <div className="space-y-5">
                        <Segmented label="Vista de jornadas" options={JORNADAS_VIEWS} value={view} onChange={(id) => updateParams({ vista: id })} />
                        {view === 'resultados' && <RoundsTab {...props} />}
                        {view === 'porra' && <PorraTab {...props} />}
                        {view === 'porras' && <PorraSubmissionsTab {...props} />}
                        {view === 'historial' && <PorraHistoryTab {...props} />}
                    </div>
                );
            }
            case 'mi-equipo':
                return <MyTeamTab {...props} />;
            case 'mercado':
                return <TransfersTab {...props} />;
            case 'estadisticas':
                return <StatsTab {...props} />;
            case 'palmares': {
                const view = PALMARES_VIEWS.some((v) => v.id === subView) ? subView : 'retos';
                return (
                    <div className="space-y-5">
                        <Segmented label="Vista de palmarés" options={PALMARES_VIEWS} value={view} onChange={(id) => updateParams({ vista: id })} />
                        {view === 'retos' ? <ChallengesTab {...props} /> : <HallOfFameTab {...props} />}
                    </div>
                );
            }
            case 'admin':
                return <AdminTab {...props} />;
            default:
                return null;
        }
    };

    return (
        <>
            <SettingsModal isOpen={isSettingsModalOpen} onClose={() => setIsSettingsModalOpen(false)} league={league} seasons={seasons} />
            <RulesModal isOpen={isRulesModalOpen} onClose={() => setIsRulesModalOpen(false)} leagueName={league.name} rules={league.rules} />
            <LeagueSummaryModal isOpen={isSummaryModalOpen} onClose={() => setIsSummaryModalOpen(false)} league={league} season={selectedSeason} />

            <section className="bg-surface border-b relative overflow-hidden">
                <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-32 w-[26rem] h-[26rem] rounded-full border-2 border-line" />
                <div aria-hidden="true" className="pointer-events-none absolute right-32 -top-10 w-0.5 h-[28rem] bg-line" />
                <div className="relative max-w-7xl mx-auto px-4 md:px-6 pt-5 md:pt-6">
                    <div className="flex flex-wrap items-center gap-3 md:gap-4">
                        <Link to="/dashboard" className="icon-btn -ml-2" aria-label="Volver a mis ligas">
                            <ArrowLeft size={22} />
                        </Link>
                        {selectedSeason.seasonPhotoURL ? (
                            <img src={selectedSeason.seasonPhotoURL} alt="" className="w-12 h-12 md:w-14 md:h-14 rounded-2xl object-cover" />
                        ) : (
                            <span className="grid place-items-center w-12 h-12 md:w-14 md:h-14 rounded-2xl bg-brand text-white font-display font-bold text-xl md:text-2xl">
                                {leagueInitials(league.name)}
                            </span>
                        )}
                        <div className="flex-1 min-w-[12rem]">
                            <h1 className="heading text-2xl md:text-4xl truncate">{league.name}</h1>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                                <label className="relative inline-flex items-center">
                                    <span className="sr-only">Temporada</span>
                                    <select
                                        value={selectedSeason.id}
                                        onChange={(e) => updateParams({ season: e.target.value })}
                                        className="appearance-none bg-transparent font-semibold text-muted hover:text-fg pr-5 cursor-pointer focus:outline-none"
                                    >
                                        {seasons.map((s) => (
                                            <option key={s.id} value={s.id} className="bg-surface text-fg">
                                                {s.name}{s.id === league.activeSeason ? ' (actual)' : ''}
                                            </option>
                                        ))}
                                    </select>
                                    <ChevronDown size={14} className="absolute right-0 pointer-events-none" />
                                </label>
                                <span aria-hidden="true">·</span>
                                <span>{memberCount} {memberCount === 1 ? 'equipo' : 'equipos'}</span>
                                {isAdmin && <span className="pill pill-brand">Admin</span>}
                            </div>
                        </div>
                        <div className="flex items-center gap-1">
                            <button type="button" onClick={() => setIsSummaryModalOpen(true)} className="icon-btn" aria-label="Resumen de la temporada" title="Resumen de la temporada">
                                <Eye size={20} />
                            </button>
                            <button type="button" onClick={() => setIsRulesModalOpen(true)} className="icon-btn" aria-label="Reglas de la liga" title="Reglas de la liga">
                                <BookOpen size={20} />
                            </button>
                            {league.ownerId === user?.uid && (
                                <button type="button" onClick={() => setIsSettingsModalOpen(true)} className="icon-btn" aria-label="Ajustes de la liga" title="Ajustes de la liga">
                                    <Settings size={20} />
                                </button>
                            )}
                        </div>
                    </div>

                    <nav aria-label="Secciones de la liga" className="mt-4 -mb-px flex gap-1 overflow-x-auto scrollbar-none">
                        {visibleTabs.map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => selectTab(tab.id)}
                                aria-current={activeTab === tab.id ? 'page' : undefined}
                                ref={activeTab === tab.id ? revealActiveTab : undefined}
                                className={`tab-link ${activeTab === tab.id ? 'tab-link-active' : ''}`}
                            >
                                {tab.label}
                                {tab.id === 'admin' && pendingRequestsCount > 0 && (
                                    <span className="pill pill-brand !px-2" aria-label={`${pendingRequestsCount} solicitudes pendientes`}>
                                        {pendingRequestsCount > 99 ? '99+' : pendingRequestsCount}
                                    </span>
                                )}
                            </button>
                        ))}
                    </nav>
                </div>
            </section>

            <div className="max-w-7xl mx-auto px-4 md:px-6 py-6">
                {!isMember && (
                    <p className="mb-5 sub px-4 py-3 text-sm text-muted">
                        No juegas en esta temporada: estás viendo la parte pública de la liga.
                    </p>
                )}
                <Suspense fallback={<LoadingSpinner />}>
                    {renderTab()}
                </Suspense>
            </div>
        </>
    );
}
