import React, { useState, useEffect, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { collection, query, where, getDocs, orderBy, doc, updateDoc, runTransaction, arrayUnion, arrayRemove, onSnapshot } from 'firebase/firestore';
import toast from 'react-hot-toast';
import { db } from '../config/firebase';
import { Trophy, Star, Edit, Pin, BarChart2, Medal, Calendar, UserPlus, UserCheck, MessageSquare, HelpCircle, Flame, User, ChevronRight } from '../components/icons';
import LoadingSpinner from '../components/LoadingSpinner';
import TrophyComponent from '../components/Trophy';
import FeatBadge from '../components/FeatBadge';
import Avatar from '../components/Avatar';
import EmptyState from '../components/EmptyState';
import { useAuth } from '../hooks/useAuth';
import TrophyDetailModal from '../components/TrophyDetailModal';
import FeatDetailModal from '../components/FeatDetailModal';
import XPGuideModal from '../components/XPGuideModal';
import FollowListModal from '../components/FollowListModal';
import { createOrGetChat } from '../services/admin-api';
import { usePageTitle } from '../hooks/usePageTitle';

const MAX_PINNED = 3;
const pinKey = (trophy) => [trophy.trophyId, trophy.leagueName || '', trophy.seasonName || ''].join('_');

/** Posición con empates (dos con los mismos puntos comparten puesto). */
function rankOf(entries, userId) {
    const sorted = [...entries].sort((a, b) => b.points - a.points);
    let rank = 0;
    for (let i = 0; i < sorted.length; i += 1) {
        if (i === 0 || sorted[i].points !== sorted[i - 1].points) rank = i + 1;
        if (sorted[i].uid === userId) return rank;
    }
    return null;
}

/** Temporadas del usuario y su carrera, leyendo ligas y jornadas en paralelo. */
async function loadCareer(userId) {
    const leaguesSnapshot = await getDocs(collection(db, 'leagues'));
    const perLeague = await Promise.all(leaguesSnapshot.docs.map(async (leagueDoc) => {
        const seasonsSnapshot = await getDocs(query(collection(db, 'leagues', leagueDoc.id, 'seasons'), where(`members.${userId}`, '!=', null)));
        return Promise.all(seasonsSnapshot.docs.map(async (seasonDoc) => {
            const season = seasonDoc.data();
            const rounds = await getDocs(collection(seasonDoc.ref, 'rounds'));
            return { leagueDoc, seasonDoc, season, rounds };
        }));
    }));

    const seasons = [];
    let roundWins = 0;
    let roundPodiums = 0;
    let roundsPlayed = 0;
    let pointsSum = 0;

    perLeague.flat().forEach(({ leagueDoc, seasonDoc, season, rounds }) => {
        const members = season.members || {};
        const member = members[userId] || {};
        const standings = Object.entries(members).map(([uid, m]) => ({ uid, points: m.totalPoints || 0 }));
        seasons.push({
            leagueId: leagueDoc.id,
            seasonId: seasonDoc.id,
            leagueName: leagueDoc.data().name,
            seasonName: season.name,
            teamName: member.teamName,
            rank: rankOf(standings, userId),
            totalPoints: member.totalPoints || 0,
            memberCount: Object.keys(members).length,
            finished: season.status === 'Finalizada',
        });

        rounds.forEach((roundDoc) => {
            const scores = roundDoc.data().scores || {};
            if (typeof scores[userId] !== 'number') return;
            roundsPlayed += 1;
            pointsSum += scores[userId];
            const numeric = Object.entries(scores)
                .filter(([, points]) => typeof points === 'number')
                .map(([uid, points]) => ({ uid, points }));
            const rank = rankOf(numeric, userId);
            if (rank === 1) roundWins += 1;
            if (rank && rank <= 3) roundPodiums += 1;
        });
    });

    // Primero las que siguen en juego, después las acabadas.
    seasons.sort((a, b) => Number(a.finished) - Number(b.finished) || a.leagueName.localeCompare(b.leagueName));

    return {
        seasons,
        stats: {
            seasonsPlayed: seasons.length,
            roundsPlayed,
            roundWins,
            roundPodiums,
            averagePoints: roundsPlayed > 0 ? (pointsSum / roundsPlayed).toFixed(1) : '—',
        },
    };
}

function StatTile({ icon, value, label }) {
    return (
        <div className="sub p-3 sm:p-4">
            <span className="text-subtle">{React.createElement(icon, { size: 18 })}</span>
            <p className="num text-2xl sm:text-3xl text-fg mt-1">{value}</p>
            <p className="text-xs text-muted leading-tight">{label}</p>
        </div>
    );
}

function SeasonRow({ season }) {
    const rankClass = season.rank === 1 ? 'rank-1' : season.rank === 2 ? 'rank-2' : season.rank === 3 ? 'rank-3' : '';
    return (
        <li>
            <Link to={`/league/${season.leagueId}?season=${season.seasonId}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2 transition-colors">
                <span className={`rank ${rankClass}`}>{season.rank ?? '–'}</span>
                <div className="flex-1 min-w-0">
                    <p className="font-bold text-fg truncate">{season.leagueName}</p>
                    <p className="text-sm text-muted truncate">
                        {season.teamName} · {season.seasonName}{season.finished ? ' · finalizada' : ''}
                    </p>
                </div>
                <div className="text-right">
                    <p className="num text-lg text-fg">{season.totalPoints}</p>
                    <p className="text-xs text-muted">de {season.memberCount}</p>
                </div>
                <ChevronRight size={18} className="text-subtle flex-none" />
            </Link>
        </li>
    );
}

export default function UserProfilePage() {
    const { username } = useParams();
    usePageTitle(username ? '@' + username : 'Perfil');
    const navigate = useNavigate();
    const { user: currentUser } = useAuth();
    const currentUid = currentUser?.uid;
    const [profile, setProfile] = useState(null);
    const [seasons, setSeasons] = useState([]);
    const [achievements, setAchievements] = useState([]);
    const [feats, setFeats] = useState([]);
    const [careerStats, setCareerStats] = useState(null);
    const [loading, setLoading] = useState(true);
    const [careerLoading, setCareerLoading] = useState(true);
    const [error, setError] = useState('');
    const [followBusy, setFollowBusy] = useState(false);
    const [selectedTrophy, setSelectedTrophy] = useState(null);
    const [selectedFeat, setSelectedFeat] = useState(null);
    const [isXPModalOpen, setIsXPModalOpen] = useState(false);
    const [followModal, setFollowModal] = useState({ isOpen: false, title: '', userIds: [] });

    useEffect(() => {
        if (!username) return undefined;
        let cancelled = false;
        let unsubscribeProfile = () => {};
        let unsubscribeFeats = () => {};

        setLoading(true);
        setCareerLoading(true);
        setError('');
        setProfile(null);
        setSeasons([]);
        setAchievements([]);
        setFeats([]);
        setCareerStats(null);

        (async () => {
            try {
                const userSnapshot = await getDocs(query(collection(db, 'users'), where('username', '==', username)));
                if (cancelled) return;
                if (userSnapshot.empty) {
                    setError('No hay ningún usuario con ese nombre.');
                    setLoading(false);
                    return;
                }
                const userId = userSnapshot.docs[0].id;
                setProfile({ id: userId, ...userSnapshot.docs[0].data() });
                setLoading(false);

                unsubscribeProfile = onSnapshot(doc(db, 'users', userId), (snapshot) => {
                    if (snapshot.exists()) setProfile({ id: snapshot.id, ...snapshot.data() });
                }, (err) => console.error('Error escuchando el perfil:', err));

                unsubscribeFeats = onSnapshot(collection(db, 'users', userId, 'feats'), (snapshot) => {
                    setFeats(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
                }, (err) => console.error('Error cargando retos:', err));

                const [achievementsSnapshot, career] = await Promise.all([
                    getDocs(query(collection(db, 'users', userId, 'achievements'), orderBy('seasonName', 'desc'))),
                    loadCareer(userId),
                ]);
                if (cancelled) return;

                const grouped = {};
                achievementsSnapshot.docs.forEach((achievementDoc) => {
                    const data = achievementDoc.data();
                    (data.trophies || []).forEach((trophy) => {
                        const win = { ...trophy, seasonName: data.seasonName, leagueName: data.leagueName };
                        if (!grouped[trophy.trophyId]) grouped[trophy.trophyId] = { ...win, wins: [] };
                        grouped[trophy.trophyId].wins.push(win);
                    });
                });
                setAchievements(Object.values(grouped));
                setSeasons(career.seasons);
                setCareerStats(career.stats);
            } catch (err) {
                console.error('Error al cargar el perfil:', err);
                if (!cancelled) setError('No se pudo cargar el perfil. Prueba de nuevo en un momento.');
            } finally {
                if (!cancelled) {
                    setLoading(false);
                    setCareerLoading(false);
                }
            }
        })();

        return () => {
            cancelled = true;
            unsubscribeProfile();
            unsubscribeFeats();
        };
    }, [username]);

    const isOwnProfile = Boolean(currentUid && profile && currentUid === profile.id);
    const isFollowing = Boolean(currentUid && profile?.followers?.includes(currentUid));
    const pinnedKeys = useMemo(() => new Set((profile?.pinnedTrophies || []).map(pinKey)), [profile?.pinnedTrophies]);

    const handlePinTrophy = async (achievement) => {
        if (!isOwnProfile) return;
        const current = profile.pinnedTrophies || [];
        const key = pinKey(achievement);
        const isPinned = current.some((p) => pinKey(p) === key);
        if (!isPinned && current.length >= MAX_PINNED) {
            toast.error(`Solo puedes destacar ${MAX_PINNED} trofeos.`);
            return;
        }
        const next = isPinned ? current.filter((p) => pinKey(p) !== key) : [...current, achievement];
        try {
            await updateDoc(doc(db, 'users', currentUid), { pinnedTrophies: next });
            toast.success(isPinned ? 'Trofeo quitado de destacados' : 'Trofeo destacado');
        } catch (err) {
            console.error('Error al destacar el trofeo:', err);
            toast.error('No se pudo actualizar.');
        }
    };

    const handleFollowToggle = async () => {
        if (!currentUid || !profile || isOwnProfile || followBusy) return;
        const currentUserRef = doc(db, 'users', currentUid);
        const targetUserRef = doc(db, 'users', profile.id);
        setFollowBusy(true);
        try {
            await runTransaction(db, async (transaction) => {
                if (isFollowing) {
                    transaction.update(currentUserRef, { following: arrayRemove(profile.id) });
                    transaction.update(targetUserRef, { followers: arrayRemove(currentUid) });
                } else {
                    transaction.update(currentUserRef, { following: arrayUnion(profile.id) });
                    transaction.update(targetUserRef, { followers: arrayUnion(currentUid) });
                }
            });
        } catch (err) {
            console.error('Error al actualizar seguimiento:', err);
            toast.error('No se pudo completar la acción.');
        } finally {
            setFollowBusy(false);
        }
    };

    const handleStartChat = async () => {
        if (!currentUid || !profile || isOwnProfile) return;
        const loadingToast = toast.loading('Abriendo chat...');
        try {
            const result = await createOrGetChat(profile.id);
            toast.dismiss(loadingToast);
            if (!result?.chatId) throw new Error('No se pudo abrir el chat.');
            navigate(`/chat/${result.chatId}`);
        } catch (err) {
            console.error('Error al abrir el chat:', err);
            toast.error(err.message || 'No se pudo abrir el chat ahora mismo.', { id: loadingToast });
        }
    };

    if (error) {
        return (
            <div className="max-w-3xl mx-auto px-4 py-16">
                <EmptyState icon={User} title="Perfil no disponible" description={error} action={<Link to="/dashboard" className="btn-primary">Ir a mis ligas</Link>} />
            </div>
        );
    }
    if (loading || !profile) return <LoadingSpinner text="Cargando perfil..." />;

    const xp = profile.xp || 0;
    const level = Math.floor(xp / 1000);
    const xpInLevel = xp % 1000;
    const followers = profile.followers || [];
    const following = profile.following || [];
    const pinned = profile.pinnedTrophies || [];

    return (
        <>
            <TrophyDetailModal isOpen={Boolean(selectedTrophy)} onClose={() => setSelectedTrophy(null)} achievement={selectedTrophy} />
            <FeatDetailModal isOpen={Boolean(selectedFeat)} onClose={() => setSelectedFeat(null)} feat={selectedFeat} />
            <XPGuideModal isOpen={isXPModalOpen} onClose={() => setIsXPModalOpen(false)} />
            <FollowListModal
                isOpen={followModal.isOpen}
                onClose={() => setFollowModal({ isOpen: false, title: '', userIds: [] })}
                title={followModal.title}
                userIds={followModal.userIds}
            />

            <section className="bg-surface border-b relative overflow-hidden">
                <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-32 w-[26rem] h-[26rem] rounded-full border-2 border-line" />
                <div className="relative max-w-5xl mx-auto px-4 md:px-6 py-6 md:py-8">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                        <div className="relative w-fit">
                            <Avatar src={profile.photoURL} name={profile.username} size="xl" />
                            <span className="absolute -bottom-1 -right-1 pill pill-brand !px-2 border-2 border-surface" title={`Nivel ${level}`}>
                                Nv {level}
                            </span>
                        </div>
                        <div className="flex-1 min-w-0">
                            <h1 className="heading text-3xl md:text-5xl truncate">{profile.username}</h1>
                            {profile.bio && <p className="mt-1 text-muted max-w-xl">{profile.bio}</p>}
                            <div className="mt-3 flex items-center gap-1 -ml-2">
                                <button type="button" onClick={() => setFollowModal({ isOpen: true, title: 'Seguidores', userIds: followers })} className="btn-ghost !px-2 !py-1">
                                    <span className="num text-lg text-fg">{followers.length}</span>
                                    <span className="text-sm text-muted">{followers.length === 1 ? 'seguidor' : 'seguidores'}</span>
                                </button>
                                <button type="button" onClick={() => setFollowModal({ isOpen: true, title: 'Siguiendo', userIds: following })} className="btn-ghost !px-2 !py-1">
                                    <span className="num text-lg text-fg">{following.length}</span>
                                    <span className="text-sm text-muted">siguiendo</span>
                                </button>
                            </div>
                        </div>
                        <div className="flex sm:flex-col gap-2 sm:w-44">
                            {isOwnProfile ? (
                                <Link to="/edit-profile" className="btn-secondary flex-1"><Edit size={16} /> Editar perfil</Link>
                            ) : currentUid ? (
                                <>
                                    <button type="button" onClick={handleFollowToggle} disabled={followBusy} className={`flex-1 ${isFollowing ? 'btn-secondary' : 'btn-primary'}`}>
                                        {isFollowing ? <UserCheck size={16} /> : <UserPlus size={16} />}
                                        {isFollowing ? 'Siguiendo' : 'Seguir'}
                                    </button>
                                    <button type="button" onClick={handleStartChat} className="btn-secondary flex-1">
                                        <MessageSquare size={16} /> Mensaje
                                    </button>
                                </>
                            ) : null}
                        </div>
                    </div>

                    <div className="mt-5 max-w-xl">
                        <div className="flex items-center justify-between text-xs text-muted mb-1.5">
                            <span><span className="font-bold text-fg">{xpInLevel}</span> / 1000 XP para el nivel {level + 1}</span>
                            <button type="button" onClick={() => setIsXPModalOpen(true)} className="inline-flex items-center gap-1 hover:text-fg">
                                <HelpCircle size={14} /> Cómo se gana
                            </button>
                        </div>
                        <div className="h-2 rounded-full bg-surface-3 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={1000} aria-valuenow={xpInLevel} aria-label="Progreso de nivel">
                            <div className="h-full rounded-full bg-brand" style={{ width: `${xpInLevel / 10}%` }} />
                        </div>
                    </div>
                </div>
            </section>

            <div className="max-w-5xl mx-auto px-4 md:px-6 py-6 space-y-6">
                <section>
                    <h2 className="eyebrow mb-2">Carrera</h2>
                    {careerLoading ? (
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3" aria-busy="true">
                            {Array.from({ length: 5 }, (_, i) => <div key={i} className="sub h-[92px] animate-pulse" />)}
                        </div>
                    ) : careerStats && (
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                            <StatTile icon={Trophy} value={careerStats.seasonsPlayed} label="Temporadas" />
                            <StatTile icon={Calendar} value={careerStats.roundsPlayed} label="Jornadas jugadas" />
                            <StatTile icon={Star} value={careerStats.roundWins} label="Jornadas ganadas" />
                            <StatTile icon={Medal} value={careerStats.roundPodiums} label="Podios de jornada" />
                            <StatTile icon={BarChart2} value={careerStats.averagePoints} label="Media por jornada" />
                        </div>
                    )}
                </section>

                <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_22rem] gap-6 items-start">
                    <section className="card overflow-hidden">
                        <header className="px-4 pt-4 pb-2 flex items-center justify-between">
                            <h2 className="heading text-xl">Temporadas</h2>
                            {!careerLoading && <span className="text-sm text-muted">{seasons.length}</span>}
                        </header>
                        {careerLoading ? (
                            <LoadingSpinner text="Cargando temporadas..." />
                        ) : seasons.length > 0 ? (
                            <ul className="divide-y border-t">
                                {seasons.map((season) => <SeasonRow key={`${season.leagueId}-${season.seasonId}`} season={season} />)}
                            </ul>
                        ) : (
                            <p className="px-4 pb-6 text-muted">Todavía no juega en ninguna liga.</p>
                        )}
                    </section>

                    <div className="space-y-6">
                        <section className="card p-4">
                            <header className="flex items-center justify-between mb-3">
                                <h2 className="heading text-xl">Vitrina</h2>
                                {isOwnProfile && achievements.length > 0 && <span className="text-xs text-muted">Destaca hasta {MAX_PINNED}</span>}
                            </header>
                            {pinned.length > 0 && (
                                <div className="sub p-3 mb-4 grid grid-cols-3 gap-2">
                                    {pinned.map((trophy) => (
                                        <div key={pinKey(trophy)} className="flex flex-col items-center gap-1">
                                            <TrophyComponent achievement={trophy} onInfoClick={() => setSelectedTrophy({ ...trophy, wins: [trophy] })} />
                                            <p className="text-[11px] text-muted text-center leading-tight line-clamp-2">{trophy.leagueName} · {trophy.seasonName}</p>
                                        </div>
                                    ))}
                                </div>
                            )}
                            {careerLoading ? (
                                <LoadingSpinner text="Cargando trofeos..." />
                            ) : achievements.length > 0 ? (
                                <div className="grid grid-cols-3 gap-x-2 gap-y-4">
                                    {achievements.map((achievement) => {
                                        const isPinned = pinnedKeys.has(pinKey(achievement.wins[0]));
                                        return (
                                            <div key={achievement.trophyId} className="relative">
                                                <TrophyComponent achievement={achievement} onInfoClick={() => setSelectedTrophy(achievement)} />
                                                {achievement.wins.length > 1 && (
                                                    <span className="absolute top-9 right-2 pill pill-muted !px-1.5 !py-0 text-[10px]">x{achievement.wins.length}</span>
                                                )}
                                                {isOwnProfile && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handlePinTrophy(achievement.wins[0])}
                                                        aria-pressed={isPinned}
                                                        aria-label={isPinned ? `Quitar ${achievement.name} de destacados` : `Destacar ${achievement.name}`}
                                                        className={`absolute -top-1.5 left-1 w-6 h-6 grid place-items-center rounded-full z-10 ${isPinned ? 'bg-gold text-[#241700]' : 'bg-surface-3 text-muted hover:text-fg'}`}
                                                    >
                                                        <Pin size={12} />
                                                    </button>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <p className="text-sm text-muted">Aún no tiene trofeos. Se reparten al terminar cada temporada.</p>
                            )}
                        </section>

                        <section className="card p-4">
                            <h2 className="heading text-xl mb-3">Retos de jornada</h2>
                            {feats.length > 0 ? (
                                <div className="grid grid-cols-3 gap-x-2 gap-y-4">
                                    {feats.map((feat) => <FeatBadge key={feat.id} feat={feat} onInfoClick={() => setSelectedFeat(feat)} />)}
                                </div>
                            ) : (
                                <p className="text-sm text-muted flex items-center gap-2"><Flame size={18} className="text-subtle" /> Ningún reto conseguido todavía.</p>
                            )}
                        </section>
                    </div>
                </div>
            </div>
        </>
    );
}
