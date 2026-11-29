import React from 'react';
import Modal from './Modal';
import { BookOpen } from './icons';

export default function RulesModal({ isOpen, onClose, leagueName, rules }) {
    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={`Reglas · ${leagueName || 'Liga'}`}
            icon={<BookOpen size={20} />}
            size="2xl"
            footer={<button type="button" onClick={onClose} className="btn-primary">Cerrar</button>}
        >
            <p className="whitespace-pre-wrap text-fg leading-relaxed">
                {rules || 'El administrador todavía no ha escrito las reglas de esta liga.'}
            </p>
        </Modal>
    );
}
