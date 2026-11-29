import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { Trophy } from './icons';
import Modal from './Modal';

export default function MarkWinnerModal({ isOpen, onClose, challenge, season, onConfirm }) {
    const [selectedWinners, setSelectedWinners] = useState([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (isOpen && challenge) {
            const currentWinnerUids = challenge.winners?.map(w => w.uid) || [];
            setSelectedWinners(currentWinnerUids);
        }
    }, [isOpen, challenge]);

    const handleToggleWinner = (uid) => {
        setSelectedWinners(prev => 
            prev.includes(uid) ? prev.filter(id => id !== uid) : [...prev, uid]
        );
    };

    const handleConfirm = async () => {
        if (challenge.targetType === 'single' && selectedWinners.length > 1) {
            return toast.error('Este reto solo puede tener un ganador.');
        }
        setLoading(true);
        const winnersData = selectedWinners
            .filter((uid) => season.members[uid])
            .map((uid) => ({ uid, teamName: season.members[uid].teamName }));

        try {
            await onConfirm(challenge, winnersData);
            onClose();
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    const getTargetMembers = () => {
        if (!challenge || !season.members) return [];
        switch (challenge.targetType) {
            case 'single':
            case 'selection':
                return Object.entries(season.members).filter(([uid]) => (challenge.targetUsers || []).includes(uid));
            case 'all':
            default:
                return Object.entries(season.members);
        }
    };
    
    const targetMembers = getTargetMembers();

    return (
        <Modal
            isOpen={isOpen && Boolean(challenge)}
            onClose={onClose}
            title="Ganadores del reto"
            icon={<Trophy size={20} />}
            size="md"
            footer={(
                <>
                    <button type="button" onClick={onClose} className="btn-secondary">Cancelar</button>
                    <button type="button" onClick={handleConfirm} disabled={loading} className="btn-primary"><Trophy size={16} /> {loading ? 'Guardando...' : 'Confirmar'}</button>
                </>
            )}
        >
            <p className="text-muted mb-4">Marca quién ha cumplido <span className="font-bold text-fg">{challenge?.title}</span>.</p>
            <div className="space-y-1 max-h-72 overflow-y-auto border rounded-xl p-1.5">
                {targetMembers.map(([uid, member]) => (
                    <label key={uid} className={`flex items-center gap-3 px-3 py-2 rounded-lg cursor-pointer ${selectedWinners.includes(uid) ? 'bg-brand-soft' : 'hover:bg-surface-2'}`}>
                        <input
                            type={challenge?.targetType === 'single' ? 'radio' : 'checkbox'}
                            name="winner-selection"
                            checked={selectedWinners.includes(uid)}
                            onChange={() => {
                                if (challenge?.targetType === 'single') setSelectedWinners((prev) => (prev.includes(uid) ? [] : [uid]));
                                else handleToggleWinner(uid);
                            }}
                            className="w-4 h-4 accent-[rgb(var(--c-brand))]"
                        />
                        <span className="text-fg">{member.teamName}</span>
                    </label>
                ))}
            </div>
        </Modal>
    );
}
