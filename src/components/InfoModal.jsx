import React from 'react';
import Modal from './Modal';
import { Info, Trophy, Users, Repeat, BarChart2, Flame, Rss, Award, UserCog } from './icons';

const ITEMS = [
    { icon: Trophy, title: 'Ligas y temporadas', text: 'Crea una liga privada, invita con el código y empieza una temporada nueva cada año sin perder el historial.' },
    { icon: Users, title: 'Mi equipo', text: 'Apunta tu once de cada jornada, el capitán (puntúa doble) y tus finanzas.' },
    { icon: Repeat, title: 'Mercado', text: 'Registra compras, ventas y cláusulas. Con eso salen los balances y quién gasta más.' },
    { icon: BarChart2, title: 'Estadísticas', text: 'Evolución de puntos y posiciones, cara a cara, regularidad, capitanes y más.' },
    { icon: Flame, title: 'Porras y retos', text: 'Predice el podio de cada jornada y compite en los retos que proponga el admin.' },
    { icon: Award, title: 'Palmarés', text: 'Al cerrar la temporada se reparten trofeos: campeón, pichichi, rey del mercado…' },
    { icon: Rss, title: 'Feed y chats', text: 'Publica, comenta y habla en privado con el resto de la liga.' },
    { icon: UserCog, title: 'Administración', text: 'El admin mete los puntos de cada jornada, gestiona miembros y ajusta la liga.' },
];

export default function InfoModal({ isOpen, onClose }) {
    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Cómo funciona"
            icon={<Info size={20} />}
            size="2xl"
            footer={<button type="button" onClick={onClose} className="btn-primary">Entendido</button>}
        >
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-5">
                {ITEMS.map(({ icon, title, text }) => (
                    <li key={title} className="flex gap-3">
                        <span className="grid place-items-center w-9 h-9 rounded-lg bg-surface-2 text-brand-text flex-none">
                            {React.createElement(icon, { size: 20 })}
                        </span>
                        <div>
                            <h3 className="font-bold text-fg">{title}</h3>
                            <p className="text-sm text-muted mt-0.5">{text}</p>
                        </div>
                    </li>
                ))}
            </ul>
        </Modal>
    );
}
