import React from 'react';
import Modal from './Modal';
import { Star, MessageSquare, Repeat, Award, BarChart2 } from './icons';

// Mismos valores que functions/lib/xp.js (el servidor es quien suma la XP).
const ACTIONS = [
    { icon: BarChart2, action: 'Cada 10 puntos en una jornada', points: 1 },
    { icon: Repeat, action: 'Cada fichaje que compras', points: 5 },
    { icon: MessageSquare, action: 'Publicar en el feed', points: 10 },
    { icon: MessageSquare, action: 'Publicar con imagen', points: 15 },
    { icon: Award, action: 'Cada trofeo de temporada', points: 100 },
];

export default function XPGuideModal({ isOpen, onClose }) {
    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Cómo se gana XP"
            icon={<Star size={20} />}
            size="md"
            footer={<button type="button" onClick={onClose} className="btn-primary">Entendido</button>}
        >
            <p className="text-muted mb-4">Cada 1.000 XP subes un nivel.</p>
            <ul className="divide-y border rounded-xl">
                {ACTIONS.map(({ icon, action, points }) => (
                    <li key={action} className="flex items-center gap-3 px-3 py-2.5">
                        <span className="text-brand-text">{React.createElement(icon, { size: 18 })}</span>
                        <span className="flex-1 text-fg">{action}</span>
                        <span className="num font-bold text-fg">+{points}</span>
                    </li>
                ))}
            </ul>
        </Modal>
    );
}
