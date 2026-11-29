import React from 'react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import Modal from './Modal';
import { Flame } from './icons';

const toMillis = (value) => (value?.toDate ? value.toDate().getTime() : 0);

export default function FeatDetailModal({ isOpen, onClose, feat }) {
    const instances = [...(feat?.instances || [])].sort((a, b) => toMillis(b.date) - toMillis(a.date));
    const first = instances[0];
    return (
        <Modal
            isOpen={isOpen && Boolean(first)}
            onClose={onClose}
            title={first?.challengeTitle || 'Reto'}
            icon={<Flame size={20} />}
            size="md"
            footer={<button type="button" onClick={onClose} className="btn-primary">Cerrar</button>}
        >
            {first?.description && <p className="text-muted">{first.description}</p>}
            <h4 className="eyebrow mt-5 mb-2">Conseguido {instances.length === 1 ? '1 vez' : `${instances.length} veces`}</h4>
            <ul className="space-y-2">
                {instances.map((instance, index) => (
                    <li key={index} className="sub px-3 py-2.5 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                            <p className="font-bold text-fg truncate">{instance.leagueName}</p>
                            <p className="text-sm text-muted truncate">{instance.seasonName}</p>
                        </div>
                        {instance.date?.toDate && (
                            <span className="text-xs text-muted whitespace-nowrap">{format(instance.date.toDate(), 'd MMM yyyy', { locale: es })}</span>
                        )}
                    </li>
                ))}
            </ul>
        </Modal>
    );
}
