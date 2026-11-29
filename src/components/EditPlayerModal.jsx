import React, { useEffect, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import toast from 'react-hot-toast';
import { format } from 'date-fns';
import { db } from '../config/firebase';
import Modal from './Modal';
import { Edit } from './icons';

const positions = ['Portero', 'Defensa', 'Centrocampista', 'Delantero', 'Entrenador'];
const teams = ['Athletic Club', 'Atlético de Madrid', 'CA Osasuna', 'Deportivo Alavés', 'Deportivo La Coruña', 'Elche CF', 'FC Barcelona', 'Getafe CF', 'Levante UD', 'Málaga CF', 'Rayo Vallecano', 'RC Celta de Vigo', 'RCD Espanyol', 'Racing de Santander', 'Real Betis Balompié', 'Real Madrid', 'Real Sociedad', 'Sevilla FC', 'Valencia CF', 'Villarreal CF'].sort();

const toDate = (value) => (value?.toDate ? value.toDate() : value ? new Date(value) : null);
const formatDate = (value) => {
    const date = toDate(value);
    return date && !Number.isNaN(date.getTime()) ? format(date, 'dd/MM/yyyy') : '—';
};

function History({ title, entries, label }) {
    return (
        <div>
            <h3 className="font-bold text-fg mb-2">{title}</h3>
            <ol className="border rounded-xl divide-y max-h-44 overflow-y-auto text-sm">
                {(entries || []).length === 0 && <li className="px-3 py-2 text-muted">Sin historial.</li>}
                {(entries || []).map((entry, index) => (
                    <li key={index} className="px-3 py-2 flex justify-between gap-3">
                        <span className={`font-semibold ${entry.endDate ? 'text-muted' : 'text-fg'}`}>{label(entry)}</span>
                        <span className="text-muted whitespace-nowrap">{formatDate(entry.startDate)}{entry.endDate ? ` – ${formatDate(entry.endDate)}` : ' – hoy'}</span>
                    </li>
                ))}
            </ol>
        </div>
    );
}

export default function EditPlayerModal({ isOpen, onClose, player, onPlayerUpdated }) {
    const [newTeam, setNewTeam] = useState(teams[0]);
    const [newPosition, setNewPosition] = useState(positions[0]);
    const [loading, setLoading] = useState(false);
    // Copia local: así dos cambios seguidos parten del historial ya actualizado.
    const [current, setCurrent] = useState(player);

    useEffect(() => {
        if (isOpen) setCurrent(player);
    }, [isOpen, player]);

    const handleUpdateHistory = async (historyType, newValue) => {
        const safePlayerId = String(current?.id ?? '').trim();
        if (!safePlayerId) {
            toast.error('No se pudo identificar el jugador.');
            return;
        }
        const historyField = historyType === 'team' ? 'teamHistory' : 'positionHistory';
        const now = new Date();
        const updatedHistory = (Array.isArray(current[historyField]) ? current[historyField] : [])
            .map((entry) => (entry.endDate === null || entry.endDate === undefined ? { ...entry, endDate: now } : entry));
        updatedHistory.push(historyType === 'team'
            ? { teamName: newValue, startDate: now, endDate: null }
            : { position: newValue, startDate: now, endDate: null });

        setLoading(true);
        const loadingToast = toast.loading('Actualizando historial...');
        try {
            await updateDoc(doc(db, 'players', safePlayerId), { [historyField]: updatedHistory });
            setCurrent((previous) => ({ ...previous, [historyField]: updatedHistory }));
            toast.success('Historial actualizado', { id: loadingToast });
            onPlayerUpdated();
        } catch (error) {
            console.error('Error al actualizar historial:', error);
            toast.error('No se pudo actualizar el historial.', { id: loadingToast });
        } finally {
            setLoading(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen && Boolean(player)}
            onClose={onClose}
            title={current?.name || 'Jugador'}
            icon={<Edit size={20} />}
            size="2xl"
            footer={<button type="button" onClick={onClose} className="btn-primary">Hecho</button>}
        >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-3">
                    <History title="Equipos" entries={current?.teamHistory} label={(e) => e.teamName} />
                    <div className="flex gap-2">
                        <select value={newTeam} onChange={(e) => setNewTeam(e.target.value)} className="input" aria-label="Nuevo equipo">
                            {teams.map((t) => <option key={t} value={t}>{t}</option>)}
                        </select>
                        <button type="button" onClick={() => handleUpdateHistory('team', newTeam)} disabled={loading} className="btn-secondary whitespace-nowrap">Cambiar</button>
                    </div>
                </div>
                <div className="space-y-3">
                    <History title="Posiciones" entries={current?.positionHistory} label={(e) => e.position} />
                    <div className="flex gap-2">
                        <select value={newPosition} onChange={(e) => setNewPosition(e.target.value)} className="input" aria-label="Nueva posición">
                            {positions.map((p) => <option key={p} value={p}>{p}</option>)}
                        </select>
                        <button type="button" onClick={() => handleUpdateHistory('position', newPosition)} disabled={loading} className="btn-secondary whitespace-nowrap">Cambiar</button>
                    </div>
                </div>
            </div>
        </Modal>
    );
}
