import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, query, where, documentId } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from '../hooks/useAuth';
import Post from '../components/Post';
import PostSkeleton from '../components/PostSkeleton';
import EmptyState from '../components/EmptyState';
import { Bookmark } from '../components/icons';
import { usePageTitle } from '../hooks/usePageTitle';

const CHUNK = 30; // Máximo de valores por consulta "in" en Firestore.

export default function SavedPostsPage() {
    usePageTitle('Guardados');
    const { profile } = useAuth();
    const [posts, setPosts] = useState(null);
    const savedIds = profile?.savedPosts || [];
    const savedKey = savedIds.join(',');

    // Al quitar una guardada se oculta al momento; la lista se vuelve a leer en segundo plano.
    useEffect(() => {
        const ids = savedKey ? savedKey.split(',').reverse() : [];
        if (ids.length === 0) {
            setPosts([]);
            return undefined;
        }
        let cancelled = false;
        (async () => {
            try {
                const chunks = [];
                for (let i = 0; i < ids.length; i += CHUNK) chunks.push(ids.slice(i, i + CHUNK));
                const snapshots = await Promise.all(chunks.map((chunk) => getDocs(query(collection(db, 'posts'), where(documentId(), 'in', chunk)))));
                const found = snapshots.flatMap((snapshot) => snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
                found.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
                if (!cancelled) setPosts(found);
            } catch (error) {
                console.error('Error cargando guardadas:', error);
                if (!cancelled) setPosts([]);
            }
        })();
        return () => { cancelled = true; };
    }, [savedKey]);

    const visible = (posts || []).filter((post) => savedIds.includes(post.id));

    return (
        <div className="max-w-2xl mx-auto px-4 py-6 md:py-8 space-y-5">
            <div>
                <p className="eyebrow">Feed</p>
                <h1 className="heading text-3xl md:text-4xl">Guardadas</h1>
            </div>
            {posts === null ? (
                <div className="space-y-4">{[0, 1].map((i) => <PostSkeleton key={i} />)}</div>
            ) : visible.length > 0 ? (
                <div className="space-y-4">
                    {visible.map((post) => <Post key={post.id} post={post} />)}
                </div>
            ) : (
                <EmptyState
                    icon={Bookmark}
                    title="Nada guardado"
                    description="Pulsa el marcador de una publicación para tenerla a mano aquí."
                    action={<Link to="/feed" className="btn-secondary">Ir al feed</Link>}
                />
            )}
        </div>
    );
}
