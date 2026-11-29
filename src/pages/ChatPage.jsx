import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { doc, getDoc, collection, addDoc, serverTimestamp, query, orderBy, onSnapshot, updateDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { format, isSameDay } from 'date-fns';
import { es } from 'date-fns/locale';
import toast from 'react-hot-toast';
import { useAuth } from '../hooks/useAuth';
import { db, storage } from '../config/firebase';
import LoadingSpinner from '../components/LoadingSpinner';
import Avatar from '../components/Avatar';
import EmptyState from '../components/EmptyState';
import { Send, ArrowLeft, Image as ImageIcon, X, Check, XCircle, Loader2, MessageSquare } from '../components/icons';
import { reviewJoinRequest } from '../services/league-api';
import { usePageTitle } from '../hooks/usePageTitle';

const MAX_TEXT = 500; // Límite de las reglas de Firestore.
const toDate = (value) => (value?.toDate ? value.toDate() : null);

const STATUS_LABEL = {
    approved: { text: 'Solicitud aprobada', className: 'text-up' },
    rejected: { text: 'Solicitud rechazada', className: 'text-down' },
};

function Message({ message, isSender, canReview, isProcessing, onRequestAction }) {
    const status = message.requestStatus;
    const reviewed = status === 'approved' || status === 'rejected';
    const time = toDate(message.createdAt);

    return (
        <div className={`flex ${isSender ? 'justify-end' : 'justify-start'}`}>
            <div className={`flex flex-col max-w-[85%] sm:max-w-md ${isSender ? 'items-end' : 'items-start'}`}>
                <div className={`px-3.5 py-2 rounded-2xl ${
                    message.isJoinRequest
                        ? 'bg-surface border-2 border-brand/40 text-fg'
                        : isSender
                            ? 'bg-brand text-white rounded-br-md'
                            : 'bg-surface text-fg border rounded-bl-md'
                }`}>
                    {message.isJoinRequest && <p className="eyebrow !text-brand-text mb-1">Solicitud para unirse</p>}
                    {message.imageUrl && (
                        <a href={message.imageUrl} target="_blank" rel="noreferrer">
                            <img src={message.imageUrl} alt="Imagen enviada" loading="lazy" className="rounded-xl max-h-72 w-auto mb-1" />
                        </a>
                    )}
                    {message.text && <p className="whitespace-pre-wrap break-words">{message.text}</p>}

                    {message.isJoinRequest && canReview && !reviewed && (
                        <div className="mt-3 pt-3 border-t flex gap-2">
                            <button type="button" onClick={() => onRequestAction(message, 'approve')} disabled={isProcessing} className="btn-primary !py-1.5 !px-3 text-sm">
                                {isProcessing ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Aceptar
                            </button>
                            <button type="button" onClick={() => onRequestAction(message, 'reject')} disabled={isProcessing} className="btn-secondary !py-1.5 !px-3 text-sm">
                                <XCircle size={14} /> Rechazar
                            </button>
                        </div>
                    )}
                    {message.isJoinRequest && reviewed && (
                        <p className={`mt-2 pt-2 border-t text-xs font-bold ${STATUS_LABEL[status].className}`}>{STATUS_LABEL[status].text}</p>
                    )}
                </div>
                {time && <span className="text-[11px] text-subtle mt-0.5 px-1">{format(time, 'HH:mm')}</span>}
            </div>
        </div>
    );
}

export default function ChatPage() {
    usePageTitle('Chat');
    const { chatId } = useParams();
    const { user: currentUser, profile: currentUserProfile } = useAuth();
    const uid = currentUser?.uid;
    const [chatPartner, setChatPartner] = useState(null);
    const [messages, setMessages] = useState([]);
    const [newMessage, setNewMessage] = useState('');
    const [imageFile, setImageFile] = useState(null);
    const [imagePreview, setImagePreview] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [sending, setSending] = useState(false);
    const [processingRequestId, setProcessingRequestId] = useState(null);
    const [adminSeasons, setAdminSeasons] = useState({});
    const messagesEndRef = useRef(null);
    const fileInputRef = useRef(null);

    useEffect(() => () => { if (imagePreview) URL.revokeObjectURL(imagePreview); }, [imagePreview]);

    useEffect(() => {
        if (!chatId || !uid) return undefined;
        let cancelled = false;
        setLoading(true);
        setError('');

        (async () => {
            try {
                const chatSnap = await getDoc(doc(db, 'chats', chatId));
                if (!chatSnap.exists()) throw new Error('not-found');
                const partnerId = (chatSnap.data().participants || []).find((id) => id !== uid);
                if (partnerId) {
                    const userSnap = await getDoc(doc(db, 'users', partnerId));
                    if (!cancelled && userSnap.exists()) setChatPartner({ id: partnerId, ...userSnap.data() });
                }
            } catch (err) {
                console.error('Error abriendo el chat:', err);
                if (!cancelled) setError('Este chat no existe o no formas parte de él.');
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();

        const unsubscribe = onSnapshot(query(collection(db, 'chats', chatId, 'messages'), orderBy('createdAt', 'asc')), (snapshot) => {
            setMessages(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
        }, (err) => console.error('Error cargando mensajes:', err));

        return () => {
            cancelled = true;
            unsubscribe();
        };
    }, [chatId, uid]);

    // Solo se comprueba si eres admin de las temporadas con solicitudes pendientes en este chat
    // (antes se leían todas las ligas y temporadas de la app).
    const pendingSeasonKeys = useMemo(() => [...new Set(messages
        .filter((m) => m.isJoinRequest && m.leagueId && m.seasonId && m.requestStatus !== 'approved' && m.requestStatus !== 'rejected')
        .map((m) => `${m.leagueId}/${m.seasonId}`))].sort().join(','), [messages]);

    useEffect(() => {
        if (!pendingSeasonKeys || !uid) return undefined;
        let cancelled = false;
        const keys = pendingSeasonKeys.split(',');
        Promise.all(keys.map(async (key) => {
            const [leagueId, seasonId] = key.split('/');
            try {
                const seasonSnap = await getDoc(doc(db, 'leagues', leagueId, 'seasons', seasonId));
                return [key, seasonSnap.exists() && seasonSnap.data().members?.[uid]?.role === 'admin'];
            } catch {
                return [key, false];
            }
        })).then((entries) => { if (!cancelled) setAdminSeasons(Object.fromEntries(entries)); });
        return () => { cancelled = true; };
    }, [pendingSeasonKeys, uid]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, [messages.length]);

    const handleImageChange = (e) => {
        const file = e.target.files?.[0];
        if (file) {
            setImageFile(file);
            setImagePreview(URL.createObjectURL(file));
        }
        e.target.value = '';
    };

    const clearImage = () => {
        setImageFile(null);
        setImagePreview(null);
    };

    const handleSendMessage = async (e) => {
        e.preventDefault();
        const text = newMessage.trim();
        if ((!text && !imageFile) || sending) return;
        if (!uid || !currentUserProfile) {
            toast.error('Tu perfil aún no ha cargado.');
            return;
        }
        const file = imageFile;
        setSending(true);
        setNewMessage('');
        setImageFile(null);
        setImagePreview(null);

        try {
            let imageUrl = null;
            if (file) {
                const imageRef = ref(storage, `chats/${chatId}/${Date.now()}_${file.name}`);
                await uploadBytes(imageRef, file);
                imageUrl = await getDownloadURL(imageRef);
            }
            // Las reglas no admiten campos nulos: solo se envía lo que hay.
            const messageData = { senderId: uid, senderUsername: currentUserProfile.username, createdAt: serverTimestamp() };
            if (text) messageData.text = text;
            if (imageUrl) messageData.imageUrl = imageUrl;
            await addDoc(collection(db, 'chats', chatId, 'messages'), messageData);
            await updateDoc(doc(db, 'chats', chatId), {
                lastMessage: text || 'Imagen',
                lastMessageTimestamp: serverTimestamp(),
            });
        } catch (err) {
            console.error('Error al enviar el mensaje:', err);
            toast.error('No se pudo enviar el mensaje.');
            setNewMessage(text);
            if (file) {
                setImageFile(file);
                setImagePreview(URL.createObjectURL(file));
            }
        } finally {
            setSending(false);
        }
    };

    const handleRequestAction = async (message, action) => {
        if (!message.leagueId || !message.seasonId || !message.requestId) {
            toast.error('Faltan datos de la solicitud.');
            return;
        }
        setProcessingRequestId(message.requestId);
        const loadingToast = toast.loading(action === 'approve' ? 'Aceptando...' : 'Rechazando...');
        try {
            await reviewJoinRequest({
                leagueId: message.leagueId,
                seasonId: message.seasonId,
                requestId: message.requestId,
                action,
                messageId: message.id,
            });
            toast.success(action === 'approve' ? 'Solicitud aceptada' : 'Solicitud rechazada', { id: loadingToast });
        } catch (err) {
            console.error('Error al revisar la solicitud:', err);
            toast.error(err.message || 'No se pudo procesar la solicitud.', { id: loadingToast });
        } finally {
            setProcessingRequestId(null);
        }
    };

    if (loading) return <LoadingSpinner fullScreen />;
    if (error) {
        return (
            <div className="min-h-[100dvh] bg-canvas grid place-items-center px-4">
                <EmptyState icon={MessageSquare} title="Chat no disponible" description={error} action={<Link to="/chats" className="btn-primary">Ver mis chats</Link>} />
            </div>
        );
    }

    return (
        <div className="flex flex-col h-[100dvh] bg-canvas">
            <header className="flex-none bg-surface border-b">
                <div className="max-w-3xl mx-auto px-3 sm:px-4 h-16 flex items-center gap-2">
                    <Link to="/chats" className="icon-btn" aria-label="Volver a mis chats">
                        <ArrowLeft size={22} />
                    </Link>
                    {chatPartner && (
                        <Link to={`/profile/${chatPartner.username}`} className="flex items-center gap-3 min-w-0 rounded-xl pr-2 hover:bg-surface-2">
                            <Avatar src={chatPartner.photoURL} name={chatPartner.username} size="md" />
                            <span className="font-bold text-fg truncate">{chatPartner.username}</span>
                        </Link>
                    )}
                </div>
            </header>

            <main className="flex-1 overflow-y-auto px-3 sm:px-4 py-4">
                <div className="max-w-3xl mx-auto space-y-2">
                    {messages.length === 0 && (
                        <p className="text-center text-sm text-muted py-10">Escribe el primer mensaje.</p>
                    )}
                    {messages.map((msg, index) => {
                        const date = toDate(msg.createdAt);
                        const previous = toDate(messages[index - 1]?.createdAt);
                        const showDay = date && (!previous || !isSameDay(date, previous));
                        return (
                            <React.Fragment key={msg.id}>
                                {showDay && (
                                    <p className="text-center text-xs font-semibold text-muted py-2 first-letter:uppercase">
                                        {format(date, "EEEE d 'de' MMMM", { locale: es })}
                                    </p>
                                )}
                                <Message
                                    message={msg}
                                    isSender={msg.senderId === uid}
                                    canReview={Boolean(msg.isJoinRequest && adminSeasons[`${msg.leagueId}/${msg.seasonId}`])}
                                    isProcessing={processingRequestId === msg.requestId}
                                    onRequestAction={handleRequestAction}
                                />
                            </React.Fragment>
                        );
                    })}
                    <div ref={messagesEndRef} />
                </div>
            </main>

            <footer className="flex-none bg-surface border-t pb-safe">
                <div className="max-w-3xl mx-auto px-3 sm:px-4 py-2.5">
                    {imagePreview && (
                        <div className="relative w-20 h-20 mb-2">
                            <img src={imagePreview} alt="Vista previa" className="w-full h-full object-cover rounded-xl border" />
                            <button type="button" onClick={clearImage} className="absolute -top-2 -right-2 grid place-items-center w-6 h-6 rounded-full bg-fg text-canvas" aria-label="Quitar imagen">
                                <X size={14} />
                            </button>
                        </div>
                    )}
                    <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                        <input type="file" ref={fileInputRef} className="sr-only" accept="image/jpeg,image/png,image/webp,image/gif" onChange={handleImageChange} tabIndex={-1} />
                        <button type="button" onClick={() => fileInputRef.current?.click()} className="icon-btn" aria-label="Adjuntar imagen">
                            <ImageIcon size={22} />
                        </button>
                        <input
                            type="text"
                            value={newMessage}
                            onChange={(e) => setNewMessage(e.target.value)}
                            className="input flex-1 !rounded-full"
                            placeholder="Mensaje"
                            aria-label="Mensaje"
                            maxLength={MAX_TEXT}
                            autoComplete="off"
                        />
                        <button type="submit" disabled={sending || (!newMessage.trim() && !imageFile)} className="grid place-items-center w-11 h-11 rounded-full bg-brand text-white disabled:opacity-40" aria-label="Enviar">
                            {sending ? <Loader2 size={20} className="animate-spin" /> : <Send size={20} />}
                        </button>
                    </form>
                </div>
            </footer>
        </div>
    );
}
