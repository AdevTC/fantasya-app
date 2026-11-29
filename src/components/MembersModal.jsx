import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import Modal from './Modal';
import Avatar from './Avatar';
import { Users, Shield } from './icons';

export default function MembersModal({ isOpen, onClose, members }) {
    // El hook va antes de cualquier return para no romper el orden de hooks.
    const sortedMembers = useMemo(() => {
        const list = Object.entries(members || {}).map(([uid, data]) => ({ uid, ...data }));
        const claimed = list.filter((m) => !m.isPlaceholder && m.username)
            .sort((a, b) => a.username.localeCompare(b.username, 'es'));
        const unclaimed = list.filter((m) => m.isPlaceholder || !m.username)
            .sort((a, b) => (a.teamName || '').localeCompare(b.teamName || '', 'es'));
        return [...claimed, ...unclaimed];
    }, [members]);

    return (
        <Modal
            isOpen={isOpen && Boolean(members)}
            onClose={onClose}
            title="Participantes"
            icon={<Users size={20} />}
            size="md"
            footer={<p className="text-sm text-muted mr-auto">{sortedMembers.length} {sortedMembers.length === 1 ? 'equipo' : 'equipos'}</p>}
        >
            <ul className="space-y-1 -mx-2">
                {sortedMembers.map((member) => {
                    const isGhost = !member.username || member.isPlaceholder;
                    const content = (
                        <>
                            <Avatar src={member.photoURL} name={isGhost ? member.teamName : member.username} size="md" />
                            <div className="flex-1 min-w-0">
                                <p className="font-bold text-fg truncate">{member.teamName || 'Sin nombre de equipo'}</p>
                                <p className="text-sm text-muted flex items-center gap-1.5">
                                    {isGhost ? 'Sin cuenta vinculada' : `@${member.username}`}
                                    {member.role === 'admin' && (
                                        <span className="pill pill-gold !py-0"><Shield size={11} /> Admin</span>
                                    )}
                                </p>
                            </div>
                        </>
                    );
                    return (
                        <li key={member.uid}>
                            {isGhost ? (
                                <div className="flex items-center gap-3 p-2 rounded-xl opacity-80">{content}</div>
                            ) : (
                                <Link to={`/profile/${member.username}`} onClick={onClose} className="flex items-center gap-3 p-2 rounded-xl hover:bg-surface-2">
                                    {content}
                                </Link>
                            )}
                        </li>
                    );
                })}
            </ul>
        </Modal>
    );
}
