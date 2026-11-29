import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Modal from './Modal';
import Avatar from './Avatar';
import LoadingSpinner from './LoadingSpinner';
import { Search, Users } from './icons';
import { fetchUsersByIds } from '../services/users';

const normalize = (value = '') => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function FollowListModal({ isOpen, onClose, title, userIds = [] }) {
    const [searchTerm, setSearchTerm] = useState('');
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(false);
    const idsKey = userIds.join(',');

    useEffect(() => {
        if (!isOpen) return undefined;
        setSearchTerm('');
        const ids = idsKey ? idsKey.split(',') : [];
        if (ids.length === 0) {
            setUsers([]);
            return undefined;
        }
        let cancelled = false;
        setLoading(true);
        fetchUsersByIds(ids)
            .then((profiles) => {
                if (cancelled) return;
                const list = Object.entries(profiles).map(([id, data]) => ({ id, ...data }));
                list.sort((a, b) => (a.username || '').localeCompare(b.username || ''));
                setUsers(list);
            })
            .catch((error) => console.error('Error cargando usuarios:', error))
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [isOpen, idsKey]);

    const filtered = useMemo(() => {
        const term = normalize(searchTerm.trim());
        return term ? users.filter((user) => normalize(user.username).includes(term)) : users;
    }, [searchTerm, users]);

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`${title} · ${userIds.length}`} icon={<Users size={20} />} size="md">
            {userIds.length > 6 && (
                <div className="relative mb-3">
                    <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-subtle" />
                    <input
                        type="search"
                        placeholder="Buscar usuario"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="input !pl-10"
                        aria-label="Buscar usuario"
                    />
                </div>
            )}
            {loading ? (
                <LoadingSpinner text="Cargando..." />
            ) : filtered.length > 0 ? (
                <ul className="-mx-2">
                    {filtered.map((user) => (
                        <li key={user.id}>
                            <Link to={`/profile/${user.username}`} onClick={onClose} className="flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-surface-2">
                                <Avatar src={user.photoURL} name={user.username} size="md" />
                                <span className="font-semibold text-fg truncate">{user.username}</span>
                            </Link>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="text-center text-muted py-8">{searchTerm ? 'Nadie con ese nombre.' : 'Todavía no hay nadie aquí.'}</p>
            )}
        </Modal>
    );
}
