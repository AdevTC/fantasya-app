import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { doc, updateDoc, arrayUnion, arrayRemove, collection, query, orderBy, onSnapshot, addDoc, serverTimestamp } from 'firebase/firestore';
import toast from 'react-hot-toast';
import { useAuth } from '../hooks/useAuth';
import { db } from '../config/firebase';
import { Heart, Send } from './icons';
import Avatar from './Avatar';
import Reply from './Reply';

const timeAgo = (value) => (value?.toDate ? formatDistanceToNow(value.toDate(), { addSuffix: true, locale: es }) : '');

export default function Comment({ comment, postId }) {
    const { user, profile } = useAuth();
    const { id, authorUsername, authorPhotoURL, content, createdAt } = comment;
    const likes = comment.likes || [];
    const [showReplyInput, setShowReplyInput] = useState(false);
    const [replyContent, setReplyContent] = useState('');
    const [replies, setReplies] = useState([]);
    const isLiked = Boolean(user && likes.includes(user.uid));

    // Los me gusta llegan ya actualizados desde la lista de comentarios del padre.
    useEffect(() => {
        const q = query(collection(db, 'posts', postId, 'comments', id, 'replies'), orderBy('createdAt', 'asc'));
        return onSnapshot(q, (snapshot) => {
            setReplies(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
        }, (error) => console.error('Error cargando respuestas:', error));
    }, [postId, id]);

    const handleLikeComment = async () => {
        if (!user) { toast.error('Inicia sesión para dar me gusta.'); return; }
        try {
            await updateDoc(doc(db, 'posts', postId, 'comments', id), {
                likes: isLiked ? arrayRemove(user.uid) : arrayUnion(user.uid),
            });
        } catch (error) {
            console.error('Error al dar me gusta al comentario:', error);
            toast.error('No se pudo guardar el me gusta.');
        }
    };

    const handleReply = async (e) => {
        e.preventDefault();
        const text = replyContent.trim();
        if (!text || !user || !profile) return;
        try {
            await addDoc(collection(db, 'posts', postId, 'comments', id, 'replies'), {
                content: text,
                authorId: user.uid,
                authorUsername: profile.username,
                authorPhotoURL: profile.photoURL || null,
                createdAt: serverTimestamp(),
            });
            setReplyContent('');
            setShowReplyInput(false);
        } catch (error) {
            console.error('Error al responder:', error);
            toast.error('No se pudo enviar la respuesta.');
        }
    };

    return (
        <div className="flex items-start gap-2.5">
            <Link to={`/profile/${authorUsername}`} aria-label={`Perfil de ${authorUsername}`}>
                <Avatar src={authorPhotoURL} name={authorUsername} size="sm" />
            </Link>
            <div className="flex-1 min-w-0">
                <div className="sub px-3 py-2">
                    <div className="flex items-baseline gap-2">
                        <Link to={`/profile/${authorUsername}`} className="font-bold text-sm text-fg hover:underline">{authorUsername}</Link>
                        <span className="text-xs text-muted">{timeAgo(createdAt)}</span>
                    </div>
                    <p className="mt-0.5 text-sm text-fg whitespace-pre-wrap break-words">{content}</p>
                </div>
                <div className="flex items-center gap-3 mt-1 px-1">
                    <button
                        type="button"
                        onClick={handleLikeComment}
                        aria-pressed={isLiked}
                        className={`flex items-center gap-1 text-xs font-semibold ${isLiked ? 'text-brand-text' : 'text-muted hover:text-fg'}`}
                    >
                        <Heart size={13} fill={isLiked ? 'currentColor' : 'none'} /> {likes.length}
                    </button>
                    {user && (
                        <button type="button" onClick={() => setShowReplyInput((open) => !open)} className="text-xs font-semibold text-muted hover:text-fg">
                            Responder
                        </button>
                    )}
                </div>

                {replies.length > 0 && (
                    <div className="mt-3 space-y-3 pl-3 border-l-2">
                        {replies.map((reply) => <Reply key={reply.id} reply={reply} />)}
                    </div>
                )}

                {showReplyInput && (
                    <form onSubmit={handleReply} className="flex items-center gap-2 mt-2">
                        <input
                            type="text"
                            value={replyContent}
                            onChange={(e) => setReplyContent(e.target.value)}
                            className="input flex-1 !py-1.5 text-sm"
                            placeholder={`Responder a ${authorUsername}`}
                            aria-label={`Responder a ${authorUsername}`}
                            maxLength={1000}
                            autoFocus
                        />
                        <button type="submit" disabled={!replyContent.trim()} className="icon-btn !text-brand-text disabled:opacity-40" aria-label="Enviar respuesta">
                            <Send size={18} />
                        </button>
                    </form>
                )}
            </div>
        </div>
    );
}
