import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { collection, query, onSnapshot, getDocs, doc, updateDoc } from 'firebase/firestore';
import toast from 'react-hot-toast';
import { auth, db } from '../config/firebase';
import { useAuth } from '../hooks/useAuth';
import CreateLeagueModal from '../components/CreateLeagueModal';
import JoinLeagueModal from '../components/JoinLeagueModal';
import LoadingSpinner from '../components/LoadingSpinner';
import InfoModal from '../components/InfoModal';
import RulesModal from '../components/RulesModal';
import RequestJoinModal from '../components/RequestJoinModal';
import LeagueSummaryModal from '../components/LeagueSummaryModal';
import MembersModal from '../components/MembersModal';
import AdBanner from '../components/AdBanner';
import EmptyState from '../components/EmptyState';
import { Plus, Users, Info, BookOpen, Copy, Send, Eye, Trophy, Flag, ChevronRight, Archive } from '../components/icons';

function leagueInitials(name = '') {
    const words = name.replace(/^(liga|la liga)\s+(de\s+)?(los|las|la|el)?\s*/i, '').split(/\s+/).filter(Boolean);
    return (words.slice(0, 2).map((w) => w[0]).join('') || name.slice(0, 2)).toUpperCase();
}

// Posición del usuario según los puntos totales guardados en la temporada.
function standingOf(members, uid) {
    const entries = Object.entries(members || {}).map(([id, m]) => ({ id, points: Number(m.totalPoints) || 0 }));
    entries.sort((a, b) => b.points - a.points);
    const index = entries.findIndex((e) => e.id === uid);
    if (index === -1) return null;
    const points = entries[index].points;
    const rank = entries.findIndex((e) => e.points === points) + 1;
    return { rank, points, total: entries.length, gap: points - (entries[0]?.points ?? 0) };
}

const formatDate = () => new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });

function LeagueCard({ league, uid, onShowRules, onShowSummary, onShowRequest, onShowMembers, onArchive, onUnarchive }) {
    const isMember = Boolean(league.members?.[uid]);
    const isOwner = league.ownerId === uid;
    const isActiveSeason = league.activeSeason === league.seasonId;
    const standing = isMember ? standingOf(league.members, uid) : null;
    const memberCount = Object.keys(league.members || {}).length;
    const href = `/league/${league.id}?season=${league.seasonId}`;

    const copyCode = async () => {
        try {
            await navigator.clipboard.writeText(league.inviteCode);
            toast.success('Código de invitación copiado');
        } catch {
            toast.error('No se pudo copiar el código');
        }
    };

    return (
        <article className="card p-4 sm:p-5 flex flex-col gap-4 transition-shadow hover:shadow-lg">
            <Link to={href} className="flex items-center gap-3 group">
                {league.seasonPhotoURL ? (
                    <img src={league.seasonPhotoURL} alt="" loading="lazy" className="w-12 h-12 rounded-xl object-cover flex-none" />
                ) : (
                    <span className="grid place-items-center w-12 h-12 rounded-xl bg-brand text-white font-display font-bold text-xl flex-none">
                        {leagueInitials(league.name)}
                    </span>
                )}
                <div className="flex-1 min-w-0">
                    <h3 className="font-bold text-lg text-fg truncate group-hover:text-brand-text transition-colors">{league.name}</h3>
                    <p className="text-sm text-muted truncate">
                        {league.seasonName} · {memberCount} {memberCount === 1 ? 'equipo' : 'equipos'}
                    </p>
                </div>
                <span className={`pill ${isActiveSeason ? 'pill-up' : 'pill-muted'}`}>{isActiveSeason ? 'En juego' : 'Finalizada'}</span>
            </Link>

            {standing ? (
                <Link to={href} className="flex items-end gap-4">
                    <div>
                        <p className="eyebrow">Posición</p>
                        <p className="num text-4xl leading-none mt-1">
                            {standing.rank}º<span className="text-lg text-muted font-semibold">/{standing.total}</span>
                        </p>
                    </div>
                    <span className="flex-1" />
                    <div className="text-right">
                        <p className="eyebrow">Puntos</p>
                        <p className="num text-2xl leading-none mt-1">{standing.points.toLocaleString('es-ES')}</p>
                    </div>
                    <ChevronRight size={20} className="text-subtle mb-0.5" />
                </Link>
            ) : (
                league.description && <p className="text-sm text-muted line-clamp-2">{league.description}</p>
            )}

            {standing && (
                <p className="sub px-3 py-2 text-sm text-muted">
                    {standing.rank === 1
                        ? (standing.total > 1 ? 'Vas líder de la liga' : 'Eres el único equipo por ahora')
                        : `A ${Math.abs(standing.gap).toLocaleString('es-ES')} puntos del líder`}
                </p>
            )}

            <div className="mt-auto flex items-center gap-1 pt-1 border-t -mx-1 px-1">
                {isMember ? (
                    <button type="button" onClick={copyCode} className="btn-ghost !px-2.5 !py-1.5 text-sm" title="Copiar código de invitación">
                        <Copy size={16} /> <span className="font-mono tracking-wide">{league.inviteCode}</span>
                    </button>
                ) : (
                    <button type="button" onClick={() => onShowRequest(league)} className="btn-secondary !py-1.5 text-sm">
                        <Send size={16} /> Solicitar unirse
                    </button>
                )}
                <span className="flex-1" />
                <button type="button" onClick={() => onShowMembers(league.members)} className="icon-btn" aria-label="Ver participantes" title="Participantes">
                    <Users size={18} />
                </button>
                <button type="button" onClick={() => onShowSummary(league)} className="icon-btn" aria-label="Ver resumen" title="Resumen">
                    <Eye size={18} />
                </button>
                <button type="button" onClick={() => onShowRules(league.name, league.rules)} className="icon-btn" aria-label="Ver reglas" title="Reglas">
                    <BookOpen size={18} />
                </button>
                {isOwner && (
                    league.archived ? (
                        <button type="button" onClick={() => onUnarchive(league)} className="icon-btn" aria-label="Recuperar temporada" title="Recuperar temporada">
                            <Flag size={18} />
                        </button>
                    ) : (
                        <button type="button" onClick={() => onArchive(league)} className="icon-btn" aria-label="Archivar temporada" title="Archivar temporada">
                            <Archive size={18} />
                        </button>
                    )
                )}
            </div>
        </article>
    );
}

const VIEWS = [
    { id: 'mine', label: 'Mis ligas' },
    { id: 'explore', label: 'Explorar' },
    { id: 'archived', label: 'Archivadas' },
];

export default function DashboardPage() {
    const { profile } = useAuth();
    const uid = auth.currentUser?.uid;
    const [entries, setEntries] = useState([]);
    const [loading, setLoading] = useState(true);
    const [view, setView] = useState('mine');
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);
    const [isInfoModalOpen, setIsInfoModalOpen] = useState(false);
    const [rulesModal, setRulesModal] = useState({ isOpen: false, name: '', rules: '' });
    const [requestModal, setRequestModal] = useState({ isOpen: false, league: null });
    const [summaryModal, setSummaryModal] = useState({ isOpen: false, league: null, season: null });
    const [membersModal, setMembersModal] = useState({ isOpen: false, members: null });
    const [exploreSeed] = useState(() => Math.random());

    // Ligas y sus temporadas. Las temporadas de cada liga se leen en paralelo.
    useEffect(() => {
        if (!uid) {
            setLoading(false);
            return undefined;
        }
        let cancelled = false;
        const unsubscribe = onSnapshot(query(collection(db, 'leagues')), async (leaguesSnapshot) => {
            try {
                const perLeague = await Promise.all(leaguesSnapshot.docs.map(async (leagueDoc) => {
                    const leagueData = leagueDoc.data();
                    const seasonsSnapshot = await getDocs(collection(db, 'leagues', leagueDoc.id, 'seasons'));
                    return seasonsSnapshot.docs.map((seasonDoc) => {
                        const seasonData = seasonDoc.data();
                        return {
                            id: leagueDoc.id,
                            name: leagueData.name,
                            ownerId: leagueData.ownerId,
                            createdAt: leagueData.createdAt?.toDate ? leagueData.createdAt.toDate() : null,
                            activeSeason: leagueData.activeSeason,
                            rules: leagueData.rules || '',
                            seasonId: seasonDoc.id,
                            seasonNumber: seasonData.seasonNumber ?? 0,
                            seasonName: seasonData.name,
                            seasonPhotoURL: seasonData.seasonPhotoURL,
                            description: seasonData.description || '',
                            prizes: seasonData.prizes || '',
                            members: seasonData.members || {},
                            inviteCode: seasonData.inviteCode,
                            archived: seasonData.archived === true,
                        };
                    });
                }));
                if (!cancelled) setEntries(perLeague.flat());
            } catch (error) {
                console.error('Error al obtener las ligas:', error);
                if (!cancelled) toast.error('No se pudieron cargar las ligas.');
            } finally {
                if (!cancelled) setLoading(false);
            }
        }, (error) => {
            console.error('Error al obtener las ligas:', error);
            setLoading(false);
        });
        return () => {
            cancelled = true;
            unsubscribe();
        };
    }, [uid]);

    // Mantiene la foto del usuario al día en sus equipos (solo si ha cambiado).
    useEffect(() => {
        if (!uid || !profile) return;
        const photoURL = profile.photoURL || '';
        entries
            .filter((e) => e.members[uid] && !e.archived && (e.members[uid].photoURL || '') !== photoURL)
            .forEach((e) => {
                updateDoc(doc(db, 'leagues', e.id, 'seasons', e.seasonId), { [`members.${uid}.photoURL`]: photoURL })
                    .catch((error) => console.error('No se pudo actualizar la foto del equipo:', error));
            });
    }, [entries, uid, profile?.photoURL]); // eslint-disable-line react-hooks/exhaustive-deps

    const groups = useMemo(() => {
        const byActivity = (a, b) => (b.activeSeason === b.seasonId) - (a.activeSeason === a.seasonId) || b.seasonNumber - a.seasonNumber;
        const mine = entries.filter((e) => e.members[uid] && !e.archived).sort(byActivity);
        const archived = entries.filter((e) => e.members[uid] && e.archived).sort(byActivity);
        // Explorar: temporadas activas de ligas en las que no juegas, en orden aleatorio estable.
        const explore = entries
            .filter((e) => !e.members[uid] && !e.archived && e.activeSeason === e.seasonId)
            .map((e) => ({ e, k: Math.sin(exploreSeed * 1000 + e.id.length * 7 + e.id.charCodeAt(0)) }))
            .sort((a, b) => a.k - b.k)
            .slice(0, 9)
            .map(({ e }) => e);
        return { mine, archived, explore };
    }, [entries, uid, exploreSeed]);

    const setSeasonArchived = async (league, archived) => {
        const verb = archived ? 'Archivar' : 'Recuperar';
        if (!window.confirm(`¿${verb} la temporada "${league.seasonName}" de "${league.name}"?`)) return;
        const loadingToast = toast.loading(archived ? 'Archivando...' : 'Recuperando...');
        try {
            await updateDoc(doc(db, 'leagues', league.id, 'seasons', league.seasonId), { archived });
            toast.success(archived ? 'Temporada archivada' : 'Temporada recuperada', { id: loadingToast });
        } catch (error) {
            console.error('Error archivando temporada:', error);
            toast.error('No se pudo completar la acción.', { id: loadingToast });
        }
    };

    const handlers = {
        uid,
        onShowRules: (name, rules) => setRulesModal({ isOpen: true, name, rules }),
        onShowRequest: (league) => setRequestModal({ isOpen: true, league }),
        onShowMembers: (members) => setMembersModal({ isOpen: true, members }),
        onShowSummary: (league) => setSummaryModal({
            isOpen: true,
            league,
            season: { seasonName: league.seasonName, seasonPhotoURL: league.seasonPhotoURL, description: league.description, prizes: league.prizes, members: league.members },
        }),
        onArchive: (league) => setSeasonArchived(league, true),
        onUnarchive: (league) => setSeasonArchived(league, false),
    };

    const list = groups[view];
    const counts = { mine: groups.mine.length, archived: groups.archived.length };

    return (
        <>
            <CreateLeagueModal isOpen={isCreateModalOpen} onClose={() => setIsCreateModalOpen(false)} onLeagueCreated={() => {}} />
            <JoinLeagueModal isOpen={isJoinModalOpen} onClose={() => setIsJoinModalOpen(false)} onLeagueJoined={() => {}} />
            <InfoModal isOpen={isInfoModalOpen} onClose={() => setIsInfoModalOpen(false)} />
            <RulesModal isOpen={rulesModal.isOpen} onClose={() => setRulesModal({ isOpen: false, name: '', rules: '' })} leagueName={rulesModal.name} rules={rulesModal.rules} />
            <RequestJoinModal isOpen={requestModal.isOpen} onClose={() => setRequestModal({ isOpen: false, league: null })} league={requestModal.league} />
            <LeagueSummaryModal isOpen={summaryModal.isOpen} onClose={() => setSummaryModal({ isOpen: false, league: null, season: null })} league={summaryModal.league} season={summaryModal.season} />
            <MembersModal isOpen={membersModal.isOpen} onClose={() => setMembersModal({ isOpen: false, members: null })} members={membersModal.members} />

            <div className="max-w-7xl mx-auto px-4 md:px-6 py-6 md:py-8 space-y-6">
                <header className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <p className="eyebrow first-letter:uppercase">{formatDate()}</p>
                        <h1 className="heading text-4xl md:text-5xl mt-1.5">
                            Hola{profile?.username ? `, ${profile.username}` : ''}
                        </h1>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button type="button" onClick={() => setIsInfoModalOpen(true)} className="icon-btn" aria-label="Cómo funciona Fantasya" title="Cómo funciona Fantasya">
                            <Info size={20} />
                        </button>
                        <button type="button" onClick={() => setIsJoinModalOpen(true)} className="btn-secondary">Unirse con código</button>
                        <button type="button" onClick={() => setIsCreateModalOpen(true)} className="btn-primary"><Plus size={18} /> Crear liga</button>
                    </div>
                </header>

                <div className="seg" role="tablist" aria-label="Ligas">
                    {VIEWS.map((v) => (
                        <button
                            key={v.id}
                            type="button"
                            role="tab"
                            aria-selected={view === v.id}
                            onClick={() => setView(v.id)}
                            className={`seg-item ${view === v.id ? 'seg-item-active' : ''}`}
                        >
                            {v.label}{counts[v.id] ? ` · ${counts[v.id]}` : ''}
                        </button>
                    ))}
                </div>

                {loading ? (
                    <LoadingSpinner text="Cargando ligas..." />
                ) : list.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {list.map((league) => (
                            <LeagueCard key={`${league.id}-${league.seasonId}`} league={league} {...handlers} />
                        ))}
                    </div>
                ) : view === 'mine' ? (
                    <EmptyState
                        icon={Trophy}
                        title="Todavía no juegas en ninguna liga"
                        description="Crea una e invita a tus amigos con el código, o únete a una que ya exista."
                        action={(
                            <div className="flex flex-wrap justify-center gap-2">
                                <button type="button" onClick={() => setIsJoinModalOpen(true)} className="btn-secondary">Tengo un código</button>
                                <button type="button" onClick={() => setIsCreateModalOpen(true)} className="btn-primary"><Plus size={18} /> Crear liga</button>
                            </div>
                        )}
                    />
                ) : view === 'explore' ? (
                    <EmptyState icon={Users} title="No hay otras ligas abiertas" description="Cuando otros creen ligas aparecerán aquí para que pidas unirte." />
                ) : (
                    <EmptyState icon={Archive} title="Nada archivado" description="Las temporadas que archives se guardan aquí y puedes recuperarlas cuando quieras." />
                )}

                <AdBanner slot={import.meta.env.VITE_ADSENSE_DASHBOARD_FOOTER_SLOT} />
            </div>
        </>
    );
}
