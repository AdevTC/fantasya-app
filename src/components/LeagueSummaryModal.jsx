import React from 'react';
import Modal from './Modal';
import { BookOpen, Trophy, Info, Calendar, Shield } from './icons';

function toDate(value) {
    if (!value) return null;
    if (typeof value.toDate === 'function') return value.toDate();
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

const Section = ({ icon, title, children }) => (
    <section>
        <h3 className="flex items-center gap-2 font-bold text-fg mb-1.5">{icon}{title}</h3>
        <p className="text-muted whitespace-pre-wrap leading-relaxed">{children}</p>
    </section>
);

export default function LeagueSummaryModal({ isOpen, onClose, league, season }) {
    if (!league || !season) return null;

    // Se usa desde la liga (season.name) y desde el inicio (season.seasonName).
    const seasonName = season.seasonName || season.name;
    const owner = season.members?.[league.ownerId];
    const created = toDate(league.createdAt);

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={league.name}
            size="2xl"
            footer={<button type="button" onClick={onClose} className="btn-primary">Cerrar</button>}
        >
            {season.seasonPhotoURL && (
                <img src={season.seasonPhotoURL} alt="" className="w-full h-44 object-cover rounded-xl mb-5" />
            )}
            <p className="eyebrow">{seasonName}</p>
            <div className="flex flex-wrap gap-2 mt-3 mb-6">
                {created && (
                    <span className="pill pill-muted !py-1"><Calendar size={14} /> Creada el {created.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                )}
                {owner?.username && <span className="pill pill-muted !py-1"><Shield size={14} /> Creador: {owner.username}</span>}
            </div>
            <div className="space-y-5">
                <Section icon={<Info size={18} />} title="Descripción">
                    {season.description || 'Sin descripción para esta temporada.'}
                </Section>
                <Section icon={<Trophy size={18} />} title="Premios">
                    {season.prizes || 'Sin premios definidos para esta temporada.'}
                </Section>
                <Section icon={<BookOpen size={18} />} title="Reglas">
                    {league.rules || 'El administrador todavía no ha escrito las reglas de esta liga.'}
                </Section>
            </div>
        </Modal>
    );
}
