import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { doc, updateDoc, deleteDoc, arrayUnion, arrayRemove, collection, getCountFromServer } from 'firebase/firestore';
import { ref, deleteObject } from 'firebase/storage';
import toast from 'react-hot-toast';
import { Heart, MessageCircle, Trash2, Bookmark } from './icons';
import { useAuth } from '../hooks/useAuth';
import { db, storage } from '../config/firebase';
import CommentSection from './CommentSection';
import Avatar from './Avatar';

const timeAgo = (value) => (value?.toDate ? formatDistanceToNow(value.toDate(), { addSuffix: true, locale: es }) : 'ahora');

export default function Post({ post, onDeleted }) {
    const { user, profile } = useAuth();
    const [likes, setLikes] = useState(post.likes || []);
    const [showComments, setShowComments] = useState(false);
    const [commentCount, setCommentCount] = useState(null);
    const [deleted, setDeleted] = useState(false);
    const { id, authorId, authorUsername, authorPhotoURL, content, imageURL, createdAt, tags } = post;

    const isLiked = Boolean(user && likes.includes(user.uid));
    const isSaved = Boolean(profile?.savedPosts?.includes(id));
    const canDelete = user?.uid === authorId || profile?.appRole === 'superadmin';

    useEffect(() => {
        setLikes(post.likes || []);
    }, [post.likes]);

    // Un recuento en servidor en vez de escuchar todos los comentarios de cada publicación.
    useEffect(() => {
        let cancelled = false;
        getCountFromServer(collection(db, 'posts', id, 'comments'))
            .then((snapshot) => { if (!cancelled) setCommentCount(snapshot.data().count); })
            .catch(() => { if (!cancelled) setCommentCount(null); });
        return () => { cancelled = true; };
    }, [id]);

    const handleLike = async () => {
        if (!user) { toast.error('Inicia sesión para dar me gusta.'); return; }
        const previous = likes;
        setLikes(isLiked ? likes.filter((uid) => uid !== user.uid) : [...likes, user.uid]);
        try {
            await updateDoc(doc(db, 'posts', id), { likes: isLiked ? arrayRemove(user.uid) : arrayUnion(user.uid) });
        } catch (error) {
            console.error('Error al dar me gusta:', error);
            setLikes(previous);
            toast.error('No se pudo guardar el me gusta.');
        }
    };

    const handleSave = async () => {
        if (!user) { toast.error('Inicia sesión para guardar publicaciones.'); return; }
        try {
            await updateDoc(doc(db, 'users', user.uid), { savedPosts: isSaved ? arrayRemove(id) : arrayUnion(id) });
            toast.success(isSaved ? 'Quitada de guardadas' : 'Guardada');
        } catch (error) {
            console.error('Error al guardar la publicación:', error);
            toast.error('No se pudo guardar.');
        }
    };

    const handleDelete = async () => {
        if (!window.confirm('¿Borrar esta publicación?')) return;
        const loadingToast = toast.loading('Borrando...');
        try {
            await deleteDoc(doc(db, 'posts', id));
            // La imagen se borra después: si falla, la publicación ya no se ve igualmente.
            if (imageURL) {
                deleteObject(ref(storage, imageURL)).catch((error) => console.warn('No se pudo borrar la imagen:', error));
            }
            toast.success('Publicación borrada', { id: loadingToast });
            setDeleted(true);
            onDeleted?.(id);
        } catch (error) {
            console.error('Error al borrar la publicación:', error);
            toast.error('No se pudo borrar la publicación.', { id: loadingToast });
        }
    };

    if (deleted) return null;

    return (
        <article className="card p-4 sm:p-5">
            <header className="flex items-start gap-3">
                <Link to={`/profile/${authorUsername}`} aria-label={`Perfil de ${authorUsername}`}>
                    <Avatar src={authorPhotoURL} name={authorUsername} size="md" />
                </Link>
                <div className="flex-1 min-w-0">
                    <Link to={`/profile/${authorUsername}`} className="font-bold text-fg hover:underline">{authorUsername}</Link>
                    <p className="text-xs text-muted">{timeAgo(createdAt)}</p>
                </div>
                {canDelete && (
                    <button type="button" onClick={handleDelete} className="icon-btn hover:!text-down" aria-label="Borrar publicación">
                        <Trash2 size={18} />
                    </button>
                )}
            </header>

            <div className="mt-3 space-y-3 sm:pl-[3.25rem]">
                {content && <p className="text-fg whitespace-pre-wrap break-words">{content}</p>}
                {imageURL && (
                    <img src={imageURL} alt="" loading="lazy" className="rounded-xl max-h-[520px] w-full object-cover border" />
                )}
                {tags?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                        {tags.map((tag) => (
                            <Link key={tag} to={`/search?tag=${encodeURIComponent(tag)}`} className="pill pill-brand hover:opacity-80">#{tag}</Link>
                        ))}
                    </div>
                )}
            </div>

            <footer className="mt-3 pt-2 border-t flex items-center justify-between sm:ml-[3.25rem]">
                <div className="flex items-center gap-1 -ml-2">
                    <button
                        type="button"
                        onClick={handleLike}
                        aria-pressed={isLiked}
                        aria-label={isLiked ? 'Quitar me gusta' : 'Me gusta'}
                        className={`btn-ghost !px-2.5 !py-1.5 ${isLiked ? '!text-brand-text' : ''}`}
                    >
                        <Heart size={20} fill={isLiked ? 'currentColor' : 'none'} />
                        <span className="text-sm font-semibold">{likes.length}</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setShowComments((open) => !open)}
                        aria-expanded={showComments}
                        className="btn-ghost !px-2.5 !py-1.5"
                    >
                        <MessageCircle size={20} />
                        <span className="text-sm font-semibold">{commentCount ?? ''}</span>
                        <span className="sr-only">comentarios</span>
                    </button>
                </div>
                <button
                    type="button"
                    onClick={handleSave}
                    aria-pressed={isSaved}
                    aria-label={isSaved ? 'Quitar de guardadas' : 'Guardar'}
                    className={`icon-btn ${isSaved ? '!text-gold' : ''}`}
                >
                    <Bookmark size={20} fill={isSaved ? 'currentColor' : 'none'} />
                </button>
            </footer>

            {showComments && <CommentSection postId={id} onCountChange={setCommentCount} />}
        </article>
    );
}
