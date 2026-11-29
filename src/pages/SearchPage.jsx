import React, { useState, useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { collection, query, where, getDocs, limit, orderBy } from 'firebase/firestore';
import { db } from '../config/firebase';
import Avatar from '../components/Avatar';
import Post from '../components/Post';
import PostSkeleton from '../components/PostSkeleton';
import { Search, Trophy, SoccerBall, Users, Hash, ChevronRight } from '../components/icons';
import { loadPlayersCatalog } from '../services/players';
import { currentEntry, positionClass, positionCode } from '../utils/players';
import { normalizeText } from '../utils/text';

let leaguesPromise = null;
function loadLeagues() {
    if (!leaguesPromise) {
        leaguesPromise = getDocs(collection(db, 'leagues'))
            .then((snapshot) => snapshot.docs.map((d) => ({ id: d.id, name: d.data().name || '' })))
            .catch((error) => { leaguesPromise = null; throw error; });
    }
    return leaguesPromise;
}

async function searchAll(term) {
    if (term.startsWith('#')) {
        const tag = normalizeText(term.slice(1)).replace(/[^a-z0-9]/g, '');
        if (!tag) return { posts: [] };
        const snapshot = await getDocs(query(collection(db, 'posts'), where('tags', 'array-contains', tag), orderBy('createdAt', 'desc'), limit(20)));
        return { tag, posts: snapshot.docs.map((d) => ({ id: d.id, ...d.data() })) };
    }

    const needle = normalizeText(term.replace(/^@/, '').trim());
    const prefix = term.replace(/^@/, '').trim().toLowerCase(); // Los nombres de usuario se guardan en minúsculas.
    const [users, leagues, players] = await Promise.all([
        getDocs(query(collection(db, 'users'), where('username', '>=', prefix), where('username', '<=', `${prefix}`), limit(10)))
            .then((snapshot) => snapshot.docs.map((d) => ({ id: d.id, username: d.data().username, photoURL: d.data().photoURL })))
            .catch(() => []),
        loadLeagues()
            .then((list) => list.filter((league) => normalizeText(league.name).includes(needle)).slice(0, 8))
            .catch(() => []),
        loadPlayersCatalog()
            .then((list) => list
                .filter((player) => normalizeText(player.name).includes(needle))
                .slice(0, 8)
                .map((player) => {
                    const pos = currentEntry(player.positionHistory)?.position;
                    return { id: player.id, name: player.name, team: currentEntry(player.teamHistory)?.teamName || 'Sin equipo', code: positionCode(pos) };
                }))
            .catch(() => []),
    ]);
    return { users, leagues, players };
}

function Section({ icon, title, children }) {
    return (
        <section className="card overflow-hidden">
            <h2 className="flex items-center gap-2 px-4 pt-3 pb-2 eyebrow">{React.createElement(icon, { size: 14 })} {title}</h2>
            <ul className="divide-y border-t">{children}</ul>
        </section>
    );
}

const rowClass = 'flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2 transition-colors';

export default function SearchPage() {
    const [params, setParams] = useSearchParams();
    const tagParam = params.get('tag');
    const urlTerm = tagParam ? `#${tagParam}` : (params.get('q') || '');
    const [input, setInput] = useState(urlTerm);
    const [results, setResults] = useState(null);
    const [loading, setLoading] = useState(false);
    const inputRef = useRef(null);

    useEffect(() => {
        setInput(urlTerm);
        if (!urlTerm.trim()) {
            setResults(null);
            return undefined;
        }
        let cancelled = false;
        setLoading(true);
        searchAll(urlTerm.trim())
            .then((found) => { if (!cancelled) setResults(found); })
            .catch((error) => {
                console.error('Error buscando:', error);
                if (!cancelled) setResults({ error: true });
            })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [urlTerm]);

    useEffect(() => {
        if (!urlTerm) inputRef.current?.focus();
    }, [urlTerm]);

    const handleSubmit = (e) => {
        e.preventDefault();
        const term = input.trim();
        if (!term) return;
        if (term.startsWith('#')) setParams({ tag: term.slice(1) });
        else setParams({ q: term });
    };

    const empty = results && !results.error
        && !(results.users?.length || results.leagues?.length || results.players?.length || results.posts?.length);

    return (
        <div className="max-w-2xl mx-auto px-4 py-6 md:py-8 space-y-5">
            <h1 className="heading text-3xl md:text-4xl">Buscar</h1>

            <form onSubmit={handleSubmit} role="search" className="relative">
                <Search size={20} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-subtle" />
                <input
                    ref={inputRef}
                    type="search"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    className="input !pl-11 !py-3 text-base"
                    placeholder="Mánagers, ligas, jugadores o #etiquetas"
                    aria-label="Buscar"
                    enterKeyHint="search"
                />
            </form>

            {loading ? (
                <div className="space-y-3">{[0, 1].map((i) => <PostSkeleton key={i} />)}</div>
            ) : !results ? (
                <p className="text-sm text-muted">Escribe y pulsa Intro. Empieza por # para buscar publicaciones por etiqueta.</p>
            ) : results.error ? (
                <p className="text-sm text-down">No se pudo buscar. Inténtalo de nuevo.</p>
            ) : empty ? (
                <p className="text-muted">Nada para «{urlTerm}».</p>
            ) : (
                <div className="space-y-4">
                    {results.users?.length > 0 && (
                        <Section icon={Users} title="Mánagers">
                            {results.users.map((user) => (
                                <li key={user.id}>
                                    <Link to={`/profile/${user.username}`} className={rowClass}>
                                        <Avatar src={user.photoURL} name={user.username} size="md" />
                                        <span className="flex-1 font-bold text-fg truncate">{user.username}</span>
                                        <ChevronRight size={18} className="text-subtle" />
                                    </Link>
                                </li>
                            ))}
                        </Section>
                    )}
                    {results.leagues?.length > 0 && (
                        <Section icon={Trophy} title="Ligas">
                            {results.leagues.map((league) => (
                                <li key={league.id}>
                                    <Link to={`/league/${league.id}`} className={rowClass}>
                                        <span className="grid place-items-center w-10 h-10 rounded-xl bg-brand text-white font-display font-bold">{league.name.slice(0, 2).toUpperCase()}</span>
                                        <span className="flex-1 font-bold text-fg truncate">{league.name}</span>
                                        <ChevronRight size={18} className="text-subtle" />
                                    </Link>
                                </li>
                            ))}
                        </Section>
                    )}
                    {results.players?.length > 0 && (
                        <Section icon={SoccerBall} title="Jugadores">
                            {results.players.map((player) => (
                                <li key={player.id}>
                                    <Link to={`/jugadores?q=${encodeURIComponent(player.name)}`} className={rowClass}>
                                        {player.code ? <span className={`pos ${positionClass(player.code)}`}>{player.code}</span> : <span className="w-9" />}
                                        <span className="flex-1 min-w-0">
                                            <span className="block font-bold text-fg truncate">{player.name}</span>
                                            <span className="block text-xs text-muted truncate">{player.team}</span>
                                        </span>
                                    </Link>
                                </li>
                            ))}
                        </Section>
                    )}
                    {results.posts && (
                        <section className="space-y-3">
                            <h2 className="flex items-center gap-2 eyebrow"><Hash size={14} /> {results.tag ? `#${results.tag}` : 'Publicaciones'}</h2>
                            {results.posts.length > 0
                                ? results.posts.map((post) => <Post key={post.id} post={post} />)
                                : <p className="text-muted">No hay publicaciones con esa etiqueta.</p>}
                        </section>
                    )}
                </div>
            )}
        </div>
    );
}
