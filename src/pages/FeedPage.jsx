import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { collection, query, orderBy, limit, getDocs, startAfter } from 'firebase/firestore';
import { db } from '../config/firebase';
import CreatePost from '../components/CreatePost';
import Post from '../components/Post';
import PostSkeleton from '../components/PostSkeleton';
import EmptyState from '../components/EmptyState';
import { Bookmark, Rss } from '../components/icons';
import { usePageTitle } from '../hooks/usePageTitle';

const POSTS_PER_PAGE = 8;

export default function FeedPage() {
    usePageTitle('Feed');
    const location = useLocation();
    const [posts, setPosts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState('');
    const [hasMore, setHasMore] = useState(true);
    const lastDocRef = useRef(null);
    const sentinelRef = useRef(null);

    const loadPage = useCallback(async (reset) => {
        const constraints = [orderBy('createdAt', 'desc')];
        if (!reset && lastDocRef.current) constraints.push(startAfter(lastDocRef.current));
        constraints.push(limit(POSTS_PER_PAGE));
        const snapshot = await getDocs(query(collection(db, 'posts'), ...constraints));
        const page = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        lastDocRef.current = snapshot.docs[snapshot.docs.length - 1] || lastDocRef.current;
        setHasMore(page.length === POSTS_PER_PAGE);
        setPosts((previous) => {
            if (reset) return page;
            const seen = new Set(previous.map((p) => p.id));
            return [...previous, ...page.filter((p) => !seen.has(p.id))];
        });
    }, []);

    const refresh = useCallback(async () => {
        setError('');
        lastDocRef.current = null;
        try {
            await loadPage(true);
        } catch (err) {
            console.error('Error cargando el feed:', err);
            setError('No se pudo cargar el feed.');
        } finally {
            setLoading(false);
        }
    }, [loadPage]);

    useEffect(() => {
        refresh();
    }, [refresh]);

    const loadMore = useCallback(async () => {
        if (loadingMore || !hasMore || loading) return;
        setLoadingMore(true);
        try {
            await loadPage(false);
        } catch (err) {
            console.error('Error cargando más publicaciones:', err);
            setHasMore(false);
        } finally {
            setLoadingMore(false);
        }
    }, [loadPage, loadingMore, hasMore, loading]);

    // Carga la siguiente página al acercarse al final.
    useEffect(() => {
        const node = sentinelRef.current;
        if (!node || !hasMore) return undefined;
        const observer = new IntersectionObserver((entries) => {
            if (entries[0].isIntersecting) loadMore();
        }, { rootMargin: '400px' });
        observer.observe(node);
        return () => observer.disconnect();
    }, [loadMore, hasMore, posts.length]);

    const removePost = useCallback((id) => setPosts((previous) => previous.filter((p) => p.id !== id)), []);

    return (
        <div className="max-w-2xl mx-auto px-4 py-6 md:py-8 space-y-5">
            <div className="flex items-end justify-between gap-3">
                <div>
                    <p className="eyebrow">Comunidad</p>
                    <h1 className="heading text-3xl md:text-4xl">Feed</h1>
                </div>
                <Link to="/saved-posts" className="btn-ghost !px-3"><Bookmark size={18} /> Guardadas</Link>
            </div>

            <CreatePost onCreated={refresh} autoFocus={Boolean(location.state?.compose)} />

            {loading ? (
                <div className="space-y-4">{[0, 1, 2].map((i) => <PostSkeleton key={i} />)}</div>
            ) : error ? (
                <EmptyState icon={Rss} title="Feed no disponible" description={error} action={<button type="button" onClick={refresh} className="btn-secondary">Reintentar</button>} />
            ) : posts.length === 0 ? (
                <EmptyState icon={Rss} title="Aún no hay publicaciones" description="Comparte la primera: una alineación, un fichaje o una pulla al líder." />
            ) : (
                <div className="space-y-4">
                    {posts.map((post) => <Post key={post.id} post={post} onDeleted={removePost} />)}
                    {loadingMore && <PostSkeleton />}
                    <div ref={sentinelRef} aria-hidden="true" />
                    {!hasMore && <p className="text-center text-sm text-muted py-4">No hay más publicaciones.</p>}
                </div>
            )}
        </div>
    );
}
