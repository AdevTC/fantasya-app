import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { auth } from '../config/firebase';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../context/ThemeContext';
import { useLeagueDirectory } from '../hooks/useLeagueDirectory';
import { searchLeagues, searchPlayers, searchUsers } from '../services/search';
import { LEAGUE_TABS, JORNADAS_VIEWS, PALMARES_VIEWS, leagueHref } from '../config/leagueTabs';
import { normalizeText } from '../utils/text';
import { positionClass } from '../utils/players';
import Avatar from './Avatar';
import PlayerPhoto from './PlayerPhoto';
import {
    Search, Trophy, Rss, SoccerBall, MessageCircle, User, Edit, Medal, Bookmark, Shield, UserCog,
    Sun, Moon, Plus, KeyRound, Pencil, LogOut, ArrowRight, LoaderCircle, Users,
} from './icons';

const MAX_PER_GROUP = 6;

function leagueInitials(name = '') {
    const words = name.replace(/^(liga|la liga)\s+(de\s+)?(los|las|la|el)?\s*/i, '').split(/\s+/).filter(Boolean);
    return (words.slice(0, 2).map((w) => w[0]).join('') || name.slice(0, 2)).toUpperCase();
}

const IconTile = ({ icon }) => (
    <span className="grid place-items-center w-9 h-9 rounded-lg bg-surface-2 text-muted flex-none">
        {React.createElement(icon, { size: 18 })}
    </span>
);

const LeagueTile = ({ league }) => (league.seasonPhotoURL ? (
    <img src={league.seasonPhotoURL} alt="" className="w-9 h-9 rounded-lg object-cover flex-none" />
) : (
    <span className="grid place-items-center w-9 h-9 rounded-lg bg-brand text-white font-display font-bold text-sm flex-none">
        {leagueInitials(league.name)}
    </span>
));

/** Una temporada por liga: la activa si juegas en ella, si no la más reciente. */
function myLeagues(entries, uid) {
    const byLeague = new Map();
    entries
        .filter((e) => e.members[uid] && !e.archived)
        .forEach((e) => {
            const current = byLeague.get(e.id);
            const isActive = e.activeSeason === e.seasonId;
            if (!current || (isActive && !current.isActive) || (isActive === current.isActive && e.seasonNumber > current.seasonNumber)) {
                byLeague.set(e.id, { ...e, isActive });
            }
        });
    return [...byLeague.values()].sort((a, b) => b.isActive - a.isActive || a.name.localeCompare(b.name, 'es'));
}

// Cada palabra escrita debe ser el comienzo de alguna palabra del resultado:
// "merca" encuentra "Mercado", pero "ju" no encuentra "ajustes".
function matcher(term) {
    const tokens = normalizeText(term).split(/[^a-z0-9@]+/).filter(Boolean);
    return (item) => tokens.every((token) => item.words.some((word) => word.startsWith(token)));
}

const withHaystack = (item, extra = '') => ({
    ...item,
    words: normalizeText(`${item.label} ${item.hint || ''} ${extra}`).split(/[^a-z0-9@]+/).filter(Boolean),
});

/**
 * Buscador rápido (Ctrl+K o /): salta a cualquier liga, pestaña, página,
 * jugador o usuario, y lanza acciones como crear liga o cambiar el tema.
 */
export default function CommandPalette({ onClose }) {
    const navigate = useNavigate();
    const { user, profile } = useAuth();
    const { theme, toggleTheme } = useTheme();
    const { entries, loading: leaguesLoading } = useLeagueDirectory(true);
    const [term, setTerm] = useState('');
    const [remote, setRemote] = useState({ term: '', users: [], players: [], leagues: [] });
    const [searching, setSearching] = useState(false);
    const [active, setActive] = useState(0);
    const listRef = useRef(null);
    const inputRef = useRef(null);
    const listId = useId();
    const uid = user?.uid;
    const isSuperAdmin = profile?.appRole === 'superadmin';
    const trimmed = term.trim();

    // Bloquea el scroll del fondo y devuelve el foco al cerrar.
    useEffect(() => {
        const previouslyFocused = document.activeElement;
        const { overflow } = document.body.style;
        document.body.style.overflow = 'hidden';
        inputRef.current?.focus();
        return () => {
            document.body.style.overflow = overflow;
            if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
        };
    }, []);

    // Búsqueda en la base de datos, con una pequeña espera mientras se escribe.
    useEffect(() => {
        if (trimmed.length < 2) {
            setSearching(false);
            return undefined;
        }
        let cancelled = false;
        setSearching(true);
        const timer = setTimeout(async () => {
            const [users, players, leagues] = await Promise.all([
                searchUsers(trimmed, 5).catch(() => []),
                searchPlayers(trimmed, 5).catch(() => []),
                searchLeagues(trimmed, 5).catch(() => []),
            ]);
            if (cancelled) return;
            setRemote({ term: trimmed, users, players, leagues });
            setSearching(false);
        }, 180);
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [trimmed]);

    const go = (to, options) => () => navigate(to, options);

    const leagues = useMemo(() => myLeagues(entries, uid), [entries, uid]);

    const staticGroups = useMemo(() => {
        const pages = [
            { id: 'p-ligas', label: 'Mis ligas', hint: 'Inicio', icon: Trophy, perform: go('/dashboard'), extra: 'inicio dashboard home' },
            { id: 'p-feed', label: 'Feed', hint: 'Publicaciones de la comunidad', icon: Rss, perform: go('/feed'), extra: 'noticias posts' },
            { id: 'p-jugadores', label: 'Jugadores', hint: 'Catálogo de LaLiga', icon: SoccerBall, perform: go('/jugadores'), extra: 'futbolistas base de datos catalogo' },
            { id: 'p-chats', label: 'Chats', hint: 'Mensajes', icon: MessageCircle, perform: go('/chats'), extra: 'mensajes conversaciones' },
            profile?.username && { id: 'p-perfil', label: 'Mi perfil', hint: `@${profile.username}`, icon: User, perform: go(`/profile/${profile.username}`), extra: 'cuenta' },
            { id: 'p-editar', label: 'Editar perfil', hint: 'Foto, nombre y bio', icon: Edit, perform: go('/edit-profile'), extra: 'ajustes cuenta' },
            { id: 'p-logros', label: 'Logros', hint: 'Bronce, plata y oro', icon: Medal, perform: go('/achievements'), extra: 'medallas' },
            { id: 'p-guardados', label: 'Guardados', hint: 'Publicaciones guardadas', icon: Bookmark, perform: go('/saved-posts'), extra: '' },
            isSuperAdmin && { id: 'p-gestion', label: 'Gestionar jugadores', hint: 'Superadmin', icon: Shield, perform: go('/jugadores?vista=gestion'), extra: 'sincronizar editar catalogo' },
            isSuperAdmin && { id: 'p-usuarios', label: 'Usuarios', hint: 'Superadmin', icon: UserCog, perform: go('/super-admin'), extra: 'roles administrar' },
        ].filter(Boolean).map((item) => withHaystack(item, item.extra));

        const actions = [
            { id: 'a-tema', label: theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro', hint: 'Tema', icon: theme === 'dark' ? Sun : Moon, perform: toggleTheme, extra: 'tema oscuro claro apariencia', keepOpen: false },
            { id: 'a-crear', label: 'Crear liga', hint: 'Nueva liga y temporada', icon: Plus, perform: go('/dashboard', { state: { open: 'create' } }), extra: 'nueva' },
            { id: 'a-unirse', label: 'Unirse con código', hint: 'Código de invitación', icon: KeyRound, perform: go('/dashboard', { state: { open: 'join' } }), extra: 'invitacion entrar' },
            { id: 'a-publicar', label: 'Nueva publicación', hint: 'Feed', icon: Pencil, perform: go('/feed', { state: { compose: true } }), extra: 'publicar escribir post' },
            { id: 'a-salir', label: 'Cerrar sesión', hint: profile?.username ? `@${profile.username}` : '', icon: LogOut, perform: async () => { await signOut(auth); navigate('/'); }, extra: 'salir logout' },
        ].map((item) => withHaystack(item, item.extra));

        return { pages, actions };
    }, [theme, toggleTheme, profile?.username, isSuperAdmin]); // eslint-disable-line react-hooks/exhaustive-deps

    const leagueItems = useMemo(() => leagues.flatMap((league) => {
        const isAdmin = league.members[uid]?.role === 'admin';
        const tile = <LeagueTile league={league} />;
        const root = withHaystack({
            id: `l-${league.id}`,
            label: league.name,
            hint: league.seasonName,
            visual: tile,
            perform: go(leagueHref(league.id, league.seasonId)),
            isRoot: true,
        }, 'liga');
        const tabs = LEAGUE_TABS
            .filter((tab) => !tab.adminOnly || isAdmin)
            .map((tab) => withHaystack({
                id: `l-${league.id}-${tab.id}`,
                label: `${league.name} · ${tab.label}`,
                hint: league.seasonName,
                visual: tile,
                perform: go(leagueHref(league.id, league.seasonId, tab.id)),
            }, tab.keywords));
        const views = [
            ...JORNADAS_VIEWS.filter((v) => v.id !== 'resultados').map((v) => ({ ...v, tab: 'jornadas' })),
            ...PALMARES_VIEWS.map((v) => ({ ...v, tab: 'palmares' })),
        ].map((v) => withHaystack({
            id: `l-${league.id}-${v.tab}-${v.id}`,
            label: `${league.name} · ${v.label}`,
            hint: league.seasonName,
            visual: tile,
            perform: go(leagueHref(league.id, league.seasonId, v.tab, v.id)),
        }, v.keywords || ''));
        return [root, ...tabs, ...views];
    }), [leagues, uid]); // eslint-disable-line react-hooks/exhaustive-deps

    const groups = useMemo(() => {
        if (!trimmed) {
            return [
                { title: 'Tus ligas', items: leagueItems.filter((item) => item.isRoot).slice(0, 5) },
                { title: 'Ir a', items: staticGroups.pages },
                { title: 'Acciones', items: staticGroups.actions },
            ].filter((g) => g.items.length > 0);
        }

        const match = matcher(trimmed);
        const fresh = remote.term === trimmed;
        const myLeagueIds = new Set(leagues.map((l) => l.id));
        const result = [
            { title: 'Tus ligas', items: leagueItems.filter(match).slice(0, MAX_PER_GROUP) },
            { title: 'Ir a', items: staticGroups.pages.filter(match) },
            { title: 'Acciones', items: staticGroups.actions.filter(match) },
            {
                title: 'Jugadores',
                items: fresh ? remote.players.map((player) => ({
                    id: `j-${player.id}`,
                    label: player.name,
                    hint: player.team,
                    visual: <PlayerPhoto player={player} size={36} />,
                    badge: player.code ? <span className={positionClass(player.code)}>{player.code}</span> : null,
                    perform: go(`/jugadores?q=${encodeURIComponent(player.name)}`),
                })) : [],
            },
            {
                title: 'Usuarios',
                items: fresh ? remote.users.map((u) => ({
                    id: `u-${u.id}`,
                    label: `@${u.username}`,
                    hint: 'Ver perfil',
                    visual: <Avatar src={u.photoURL} name={u.username} size="md" className="!w-9 !h-9" />,
                    perform: go(`/profile/${u.username}`),
                })) : [],
            },
            {
                title: 'Otras ligas',
                items: fresh ? remote.leagues.filter((l) => !myLeagueIds.has(l.id)).map((l) => ({
                    id: `o-${l.id}`,
                    label: l.name,
                    hint: 'Ver liga',
                    visual: <LeagueTile league={l} />,
                    perform: go(`/league/${l.id}`),
                })) : [],
            },
            {
                title: 'Buscar',
                items: [{
                    id: 'buscar-todo',
                    label: `Buscar «${trimmed}» en todo Fantasya`,
                    hint: 'Usuarios, ligas, jugadores y #etiquetas',
                    icon: Search,
                    perform: go(`/search?q=${encodeURIComponent(trimmed)}`),
                }],
            },
        ];
        return result.filter((g) => g.items.length > 0);
    }, [trimmed, leagueItems, staticGroups, remote, leagues]); // eslint-disable-line react-hooks/exhaustive-deps

    const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);

    useEffect(() => { setActive(0); }, [trimmed]);
    useEffect(() => {
        if (active >= flat.length) setActive(Math.max(0, flat.length - 1));
    }, [flat.length, active]);
    useEffect(() => {
        listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
    }, [active]);

    const run = (item) => {
        if (!item) return;
        onClose();
        item.perform();
    };

    const onKeyDown = (event) => {
        if (event.key === 'ArrowDown') {
            event.preventDefault();
            setActive((i) => (flat.length ? (i + 1) % flat.length : 0));
        } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setActive((i) => (flat.length ? (i - 1 + flat.length) % flat.length : 0));
        } else if (event.key === 'Home') {
            event.preventDefault();
            setActive(0);
        } else if (event.key === 'End') {
            event.preventDefault();
            setActive(Math.max(0, flat.length - 1));
        } else if (event.key === 'Enter') {
            event.preventDefault();
            run(flat[active]);
        } else if (event.key === 'Escape') {
            event.preventDefault();
            onClose();
        }
    };

    let index = -1;
    const busy = searching || (leaguesLoading && !trimmed);

    return createPortal(
        <div className="fixed inset-0 z-[70] flex items-start justify-center p-3 pt-[8vh] sm:p-6 sm:pt-[12vh]">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" aria-hidden="true" onClick={onClose} />
            <div role="dialog" aria-modal="true" aria-label="Buscador rápido" className="relative w-full max-w-xl bg-surface border border-line rounded-2xl shadow-2xl flex flex-col max-h-[78vh] overflow-hidden">
                <div className="flex items-center gap-3 px-4 border-b">
                    <Search size={20} className="text-muted flex-none" />
                    <input
                        ref={inputRef}
                        value={term}
                        onChange={(e) => setTerm(e.target.value)}
                        onKeyDown={onKeyDown}
                        role="combobox"
                        aria-expanded="true"
                        aria-controls={listId}
                        aria-activedescendant={flat[active] ? `${listId}-${active}` : undefined}
                        aria-autocomplete="list"
                        placeholder="Busca ligas, pestañas, jugadores, usuarios…"
                        className="flex-1 min-w-0 h-14 bg-transparent border-0 p-0 focus:ring-0 focus-visible:outline-none text-base text-fg placeholder:text-subtle"
                        autoComplete="off"
                        spellCheck="false"
                    />
                    {busy && <LoaderCircle size={18} className="animate-spin text-muted flex-none" aria-label="Buscando" />}
                    <button type="button" onClick={onClose} className="kbd hover:text-fg" aria-label="Cerrar buscador">Esc</button>
                </div>

                <div ref={listRef} id={listId} role="listbox" aria-label="Resultados" className="overflow-y-auto overscroll-contain py-1.5">
                    {groups.map((group) => (
                        <div key={group.title} role="group" aria-label={group.title}>
                            <p className="px-4 pt-3 pb-1.5 eyebrow">{group.title}</p>
                            {group.items.map((item) => {
                                index += 1;
                                const i = index;
                                const isActive = i === active;
                                return (
                                    <div
                                        key={item.id}
                                        id={`${listId}-${i}`}
                                        role="option"
                                        aria-selected={isActive}
                                        data-active={isActive}
                                        onMouseMove={() => { if (!isActive) setActive(i); }}
                                        onClick={() => run(item)}
                                        className={`mx-1.5 flex items-center gap-3 px-2.5 py-2 rounded-xl cursor-pointer ${isActive ? 'bg-surface-2' : ''}`}
                                    >
                                        {item.visual || <IconTile icon={item.icon || Users} />}
                                        <span className="flex-1 min-w-0">
                                            <span className="block font-semibold text-fg truncate">{item.label}</span>
                                            {item.hint && <span className="block text-xs text-muted truncate">{item.hint}</span>}
                                        </span>
                                        {item.badge}
                                        {isActive && <ArrowRight size={16} className="text-brand-text flex-none" />}
                                    </div>
                                );
                            })}
                        </div>
                    ))}
                    {flat.length === 0 && (
                        <p className="px-4 py-10 text-center text-muted text-sm">{searching ? 'Buscando…' : `Nada encontrado con «${trimmed}».`}</p>
                    )}
                </div>

                <div className="hidden sm:flex items-center gap-4 px-4 py-2.5 border-t text-xs text-muted">
                    <span className="inline-flex items-center gap-1"><kbd className="kbd">↑</kbd><kbd className="kbd">↓</kbd> moverte</span>
                    <span className="inline-flex items-center gap-1"><kbd className="kbd">↵</kbd> abrir</span>
                    <span className="inline-flex items-center gap-1"><kbd className="kbd">Esc</kbd> cerrar</span>
                </div>
            </div>
        </div>,
        document.body,
    );
}
