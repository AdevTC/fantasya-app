import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { collection, addDoc, query, orderBy, onSnapshot, serverTimestamp } from 'firebase/firestore';
import toast from 'react-hot-toast';
import { db } from '../config/firebase';
import { useAuth } from '../hooks/useAuth';
import Comment from './Comment';
import Avatar from './Avatar';
import { Send } from './icons';

export default function CommentSection({ postId, onCountChange }) {
    const { user, profile } = useAuth();
    const [comments, setComments] = useState(null);
    const [newComment, setNewComment] = useState('');
    const [sending, setSending] = useState(false);

    useEffect(() => {
        const q = query(collection(db, 'posts', postId, 'comments'), orderBy('createdAt', 'asc'));
        return onSnapshot(q, (snapshot) => {
            setComments(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
            onCountChange?.(snapshot.size);
        }, (error) => {
            console.error('Error cargando comentarios:', error);
            setComments([]);
        });
        // onCountChange es un setState estable del padre.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [postId]);

    const handleAddComment = async (e) => {
        e.preventDefault();
        const text = newComment.trim();
        if (!text || !user || !profile) return;
        setSending(true);
        try {
            await addDoc(collection(db, 'posts', postId, 'comments'), {
                content: text,
                authorId: user.uid,
                authorUsername: profile.username,
                authorPhotoURL: profile.photoURL || null,
                createdAt: serverTimestamp(),
                likes: [],
            });
            setNewComment('');
        } catch (error) {
            console.error('Error al comentar:', error);
            toast.error('No se pudo publicar el comentario.');
        } finally {
            setSending(false);
        }
    };

    return (
        <div className="mt-3 pt-4 border-t space-y-4">
            {comments === null ? (
                <p className="text-sm text-muted">Cargando comentarios...</p>
            ) : comments.length === 0 ? (
                <p className="text-sm text-muted">Sin comentarios todavía.</p>
            ) : (
                <div className="space-y-4">
                    {comments.map((comment) => <Comment key={comment.id} comment={comment} postId={postId} />)}
                </div>
            )}

            {user && profile ? (
                <form onSubmit={handleAddComment} className="flex items-end gap-2">
                    <Avatar src={profile.photoURL} name={profile.username} size="sm" />
                    <textarea
                        value={newComment}
                        onChange={(e) => setNewComment(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) handleAddComment(e); }}
                        className="input flex-1 !py-2 text-sm resize-none"
                        placeholder="Escribe un comentario"
                        aria-label="Escribe un comentario"
                        rows={1}
                        maxLength={1000}
                    />
                    <button type="submit" disabled={sending || !newComment.trim()} className="icon-btn !text-brand-text disabled:opacity-40" aria-label="Enviar comentario">
                        <Send size={20} />
                    </button>
                </form>
            ) : (
                <p className="text-sm text-muted"><Link to="/login" className="font-semibold text-brand-text hover:underline">Inicia sesión</Link> para comentar.</p>
            )}
        </div>
    );
}
