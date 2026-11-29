import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import PlayerAutocomplete from './PlayerAutocomplete';
import Modal from './Modal';
import { SoccerBall } from './icons';

const LA_LIGA_TEAMS = [
    'Alavés', 'Athletic Club', 'Barcelona', 'Celta', 'Club Atlético de Madrid',
    'Deportivo La Coruña', 'Elche', 'Espanyol', 'Getafe', 'Levante', 'Málaga CF', 'Osasuna',
    'Rayo Vallecano', 'Racing de Santander', 'Real Betis', 'Real Madrid', 'Real Sociedad',
    'Sevilla', 'Valencia', 'Villarreal'
];

const POSITIONS = ['Portero', 'Defensa', 'Centrocampista', 'Delantero', 'Entrenador'];

export default function EditSlotModal({ isOpen, onClose, onSave, initialData }) {
    const [selectedPlayer, setSelectedPlayer] = useState(null);
    const [selectedTeam, setSelectedTeam] = useState('');
    const [selectedPosition, setSelectedPosition] = useState('');
    const [points, setPoints] = useState('');
    const [status, setStatus] = useState('por_definir');
    
    useEffect(() => {
        if (isOpen) {
            if (initialData?.playerId) {
                const playerWithHistory = { 
                    id: initialData.playerId, 
                    name: initialData.name, 
                    teamHistory: initialData.teamHistory || [], 
                    positionHistory: initialData.positionHistory || []
                };
                setSelectedPlayer(playerWithHistory);
                setSelectedTeam(initialData.teamAtTheTime || '');
                setSelectedPosition(initialData.positionAtTheTime || '');
                setPoints(initialData.points || '');
                setStatus(initialData.status || 'por_definir');
            } else {
                setSelectedPlayer(null); setPoints(''); setStatus('por_definir'); setSelectedTeam(''); setSelectedPosition('');
            }
        }
    }, [isOpen, initialData]);

    const handlePlayerSelected = (player) => {
        setSelectedPlayer(player);
        // Pre-fill from player history if available, otherwise leave empty for manual selection
        const currentTeam = player.teamHistory?.find(h => h.endDate === null)?.teamName || player.teamHistory?.[0]?.teamName || '';
        const currentPosition = player.positionHistory?.find(h => h.endDate === null)?.position || player.positionHistory?.[0]?.position || '';
        setSelectedTeam(currentTeam);
        setSelectedPosition(currentPosition);
    };

    const handleSave = () => {
        if (!selectedPlayer) { toast.error("Debes seleccionar un jugador de la lista."); return; }
        if (!selectedTeam || !selectedPosition) { toast.error("Debes seleccionar el equipo y la posición del jugador."); return; }
        
        onSave({
            playerId: selectedPlayer.id, name: selectedPlayer.name,
            ...(selectedPlayer.photoUrl ? { photoUrl: selectedPlayer.photoUrl } : {}),
            teamHistory: selectedPlayer.teamHistory || [], positionHistory: selectedPlayer.positionHistory || [],
            teamAtTheTime: selectedTeam, positionAtTheTime: selectedPosition,
            points: Number(points) || 0,
            status: status,
            active: initialData?.active || false,
        });
        onClose();
    };

    const handleRemove = () => { onSave(null); onClose(); };

    // Si el equipo del jugador no está en la lista (nombres distintos en el catálogo), se añade.
    const teamOptions = selectedTeam && !LA_LIGA_TEAMS.includes(selectedTeam) ? [selectedTeam, ...LA_LIGA_TEAMS] : LA_LIGA_TEAMS;

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={initialData?.playerId ? 'Editar jugador' : 'Añadir jugador'}
            icon={<SoccerBall size={20} />}
            size="lg"
            footer={(
                <>
                    {initialData?.playerId && (
                        <button type="button" onClick={handleRemove} className="btn-secondary !text-down mr-auto">Quitar del hueco</button>
                    )}
                    <button type="button" onClick={onClose} className="btn-secondary">Cancelar</button>
                    <button type="button" onClick={handleSave} className="btn-primary" disabled={!selectedPlayer}>Guardar</button>
                </>
            )}
        >
            <div className="space-y-4">
                <div>
                    <label className="label">Jugador</label>
                    <PlayerAutocomplete onPlayerSelect={handlePlayerSelected} initialValue={initialData?.name} />
                </div>
                {selectedPlayer && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="label" htmlFor="slot-team">Equipo esta jornada</label>
                            <select id="slot-team" value={selectedTeam} onChange={e => setSelectedTeam(e.target.value)} className="input">
                                <option value="" disabled>Elige un equipo…</option>
                                {teamOptions.map(team => <option key={team} value={team}>{team}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="label" htmlFor="slot-position">Posición</label>
                            <select id="slot-position" value={selectedPosition} onChange={e => setSelectedPosition(e.target.value)} className="input">
                                <option value="" disabled>Elige una posición…</option>
                                {POSITIONS.map(pos => <option key={pos} value={pos}>{pos}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="label" htmlFor="slot-points">Puntos</label>
                            <input id="slot-points" type="number" inputMode="numeric" value={points} onChange={e => setPoints(e.target.value)} className="input" placeholder="0" />
                        </div>
                        <div>
                            <label className="label" htmlFor="slot-status">Estado</label>
                            <select id="slot-status" value={status} onChange={e => setStatus(e.target.value)} className="input">
                                <option value="por_definir">Por definir</option>
                                <option value="playing">Jugó</option>
                                <option value="did_not_play">No jugó</option>
                                <option value="not_called_up">No convocado</option>
                            </select>
                        </div>
                    </div>
                )}
            </div>
        </Modal>
    );
}
