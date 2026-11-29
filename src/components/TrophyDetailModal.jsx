import React from 'react';
import Modal from './Modal';
import { Trophy as TrophyIcon } from './icons';

export default function TrophyDetailModal({ isOpen, onClose, achievement }) {
    const wins = achievement?.wins || [];
    return (
        <Modal
            isOpen={isOpen && Boolean(achievement)}
            onClose={onClose}
            title={achievement?.name || 'Trofeo'}
            icon={<TrophyIcon size={20} />}
            size="md"
            footer={<button type="button" onClick={onClose} className="btn-primary">Cerrar</button>}
        >
            {achievement?.description && <p className="text-muted">{achievement.description}</p>}
            <h4 className="eyebrow mt-5 mb-2">Conseguido {wins.length === 1 ? '1 vez' : `${wins.length} veces`}</h4>
            <ul className="space-y-2">
                {wins.map((win, index) => (
                    <li key={index} className="sub px-3 py-2.5">
                        <p className="font-bold text-fg">{win.leagueName}</p>
                        <p className="text-sm text-muted">{win.seasonName}</p>
                    </li>
                ))}
            </ul>
        </Modal>
    );
}
