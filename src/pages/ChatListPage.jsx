import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { formatDistanceToNowStrict } from 'date-fns';
import { es } from 'date-fns/locale';
import { useAuth } from '../hooks/useAuth';
import { db } from '../config/firebase';
import Avatar from '../components/Avatar';
import EmptyState from '../components/EmptyState';
import { MessageSquare } from '../components/icons';
import { fetchUsersByIds } from '../services/users';
import { usePageTitle } from '../hooks/usePageTitle';

const toMillis = (value) => (value?.toDate ? value.toDate().getTime() : 0);

export default function ChatListPage() {
    usePageTitle('Chats');
    const { user } = useAuth();
    const uid = user?.uid;
    const [chats, setChats] = useState(null);
    const [partners, setPartners] = useState({});

    useEffect(() => {
        if (!uid) return undefined;
        const q = query(collection(db, 'chats'), where('participants', 'array-contains', uid));
        return onSnapshot(q, (snapshot) => {
            const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
            list.sort((a, b) => toMillis(b.lastMessageTimestamp) - toMillis(a.lastMessageTimestamp));
            setChats(list);
        }, (error) => {
            console.error('Error cargando chats:', error);
            setChats([]);
        });
    }, [uid]);

    // Perfiles de todos los interlocutores en una lectura por lotes (antes, una escucha por chat).
    const partnerKey = (chats || []).map((chat) => (chat.participants || []).find((p) => p !== uid)).filter(Boolean).sort().join(',');
    useEffect(() => {
        if (!partnerKey) return undefined;
        let cancelled = false;
        fetchUsersByIds(partnerKey.split(','))
            .then((profiles) => { if (!cancelled) setPartners(profiles); })
            .catch((error) => console.error('Error cargando perfiles:', error));
        return () => { cancelled = true; };
    }, [partnerKey]);

    return (
        <div className="max-w-2xl mx-auto px-4 py-6 md:py-8 space-y-5">
            <h1 className="heading text-3xl md:text-4xl">Chats</h1>
            {chats === null ? (
                <div className="card divide-y" aria-busy="true">
                    {[0, 1, 2].map((i) => (
                        <div key={i} className="flex items-center gap-3 p-4 animate-pulse">
                            <div className="w-12 h-12 rounded-full bg-surface-3" />
                            <div className="flex-1 space-y-2"><div className="h-3.5 w-1/3 bg-surface-3 rounded" /><div className="h-3 w-2/3 bg-surface-3 rounded" /></div>
                        </div>
                    ))}
                </div>
            ) : chats.length === 0 ? (
                <EmptyState
                    icon={MessageSquare}
                    title="Sin conversaciones"
                    description="Entra en el perfil de otro mánager y pulsa «Mensaje» para escribirle."
                    action={<Link to="/search" className="btn-secondary">Buscar mánagers</Link>}
                />
            ) : (
                <ul className="card divide-y overflow-hidden">
                    {chats.map((chat) => {
                        const partnerId = (chat.participants || []).find((p) => p !== uid);
                        const partner = partners[partnerId];
                        const name = partner?.username || 'Usuario';
                        const when = chat.lastMessageTimestamp?.toDate ? formatDistanceToNowStrict(chat.lastMessageTimestamp.toDate(), { locale: es }) : '';
                        return (
                            <li key={chat.id}>
                                <Link to={`/chat/${chat.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2 transition-colors">
                                    <Avatar src={partner?.photoURL} name={name} size="lg" />
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-baseline justify-between gap-3">
                                            <p className="font-bold text-fg truncate">{partner ? name : <span className="inline-block h-3.5 w-24 bg-surface-3 rounded animate-pulse align-middle" />}</p>
                                            {when && <span className="text-xs text-muted whitespace-nowrap">{when}</span>}
                                        </div>
                                        <p className="text-sm text-muted truncate">{chat.lastMessage || 'Sin mensajes todavía'}</p>
                                    </div>
                                </Link>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}
