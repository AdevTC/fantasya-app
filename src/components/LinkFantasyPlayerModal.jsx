import React, { useEffect, useMemo, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import toast from 'react-hot-toast';
import { db } from '../config/firebase';
import Modal from './Modal';
import PlayerPhoto from './PlayerPhoto';
import { Link2, Search } from './icons';
import { linkCandidates, teamOf } from '../utils/playerLinks';
import { currentEntry, positionClass, positionCode } from '../utils/players';

/**
 * Vincula un jugador añadido a mano con su ficha de LaLiga Fantasy. Solo guarda
 * el `fantasyId`; la unión (fotos, equipo, estado) la hace la sincronización.
 */
export default function LinkFantasyPlayerModal({ isOpen, onClose, player, players, onLinked }) {
    const [search, setSearch] = useState('');
    const [saving, setSaving] = useState(null);

    useEffect(() => { if (isOpen) setSearch(''); }, [isOpen, player?.id]);

    const candidates = useMemo(
        () => (player ? linkCandidates(player, players, search) : []),
        [player, players, search],
    );

    const link = async (candidate) => {
        setSaving(candidate.id);
        try {
            await updateDoc(doc(db, 'players', player.id), { fantasyId: String(candidate.fantasyId) });
            toast.success(`${player.name} vinculado con ${candidate.name}.`);
            onLinked?.();
            onClose();
        } catch (error) {
            console.error('Error vinculando jugador:', error);
            toast.error('No se pudo vincular el jugador.');
        } finally {
            setSaving(null);
        }
    };

    if (!player) return null;
    const position = player.position || currentEntry(player.positionHistory)?.position;

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Vincular con LaLiga Fantasy" icon={<Link2 size={20} />} size="lg">
            <div className="space-y-4">
                <p className="text-sm text-muted">
                    Elige la ficha de LaLiga Fantasy de <strong className="text-fg">{player.name}</strong>
                    {teamOf(player) ? ` (${teamOf(player)}${position ? `, ${position.toLowerCase()}` : ''})` : ''}.
                    En la próxima sincronización tomará su foto, equipo y estado, y la ficha duplicada desaparecerá del catálogo.
                    Conserva su nombre y las alineaciones guardadas siguen apuntando a él.
                </p>
                <label className="relative block">
                    <span className="sr-only">Buscar ficha</span>
                    <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
                    <input
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Buscar por nombre…"
                        className="input pl-10"
                        autoFocus
                    />
                </label>
                <ul className="border rounded-xl divide-y max-h-80 overflow-y-auto">
                    {candidates.length === 0 && (
                        <li className="px-4 py-6 text-center text-sm text-muted">No hay fichas sin vincular con ese nombre.</li>
                    )}
                    {candidates.map((candidate) => {
                        const code = positionCode(candidate.position || currentEntry(candidate.positionHistory)?.position);
                        return (
                            <li key={candidate.id} className="flex items-center gap-3 px-3 py-2">
                                <PlayerPhoto player={candidate} size={40} />
                                <div className="min-w-0 flex-1">
                                    <p className="font-semibold text-fg truncate">{candidate.name}</p>
                                    <p className="text-xs text-muted truncate">{teamOf(candidate) || 'Sin equipo'}</p>
                                </div>
                                {code && <span className={positionClass(code)}>{code}</span>}
                                <button
                                    type="button"
                                    onClick={() => link(candidate)}
                                    disabled={saving !== null}
                                    className="btn-secondary !px-3 !py-1.5 text-sm"
                                >
                                    {saving === candidate.id ? 'Guardando…' : 'Vincular'}
                                </button>
                            </li>
                        );
                    })}
                </ul>
            </div>
        </Modal>
    );
}
