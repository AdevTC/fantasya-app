import React, { useState, useEffect, useCallback } from 'react';
import { collection, addDoc, getDocs, orderBy, query, deleteDoc, doc } from 'firebase/firestore';
import { db } from '../config/firebase';
import toast from 'react-hot-toast';
import { ShieldPlus, UserPlus, Edit, Trash2, RefreshCw } from '../components/icons';
import EditPlayerModal from '../components/EditPlayerModal';
import PlayersSyncTab from '../components/PlayersSyncTab';
import FantasyCatalogSync from '../components/FantasyCatalogSync';
import { fantasyCatalogEnabled } from '../config/capabilities';
import { rebuildPlayersCatalog } from '../services/admin-api';
import { invalidatePlayersCatalog } from '../services/players';

const positions = ['Portero', 'Defensa', 'Centrocampista', 'Delantero', 'Entrenador'];
const teams = ['Athletic Club', 'Atlético de Madrid', 'CA Osasuna', 'Deportivo Alavés', 'Deportivo La Coruña', 'Elche CF', 'FC Barcelona', 'Getafe CF', 'Levante UD', 'Málaga CF', 'Rayo Vallecano', 'RC Celta de Vigo', 'RCD Espanyol', 'Racing de Santander', 'Real Betis Balompié', 'Real Madrid', 'Real Sociedad', 'Sevilla FC', 'Valencia CF', 'Villarreal CF'].sort();

export default function PlayersDatabasePage({ embedded = false }) {
    const [players, setPlayers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [name, setName] = useState('');
    const [position, setPosition] = useState(positions[0]);
    const [team, setTeam] = useState(teams[0]);
    const [activeTab, setActiveTab] = useState('manual'); // 'manual' or 'sync'

    // Modal de edición
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [playerToEdit, setPlayerToEdit] = useState(null);

    const fetchPlayers = useCallback(async () => {
        invalidatePlayersCatalog();
        setLoading(true);
        const playersRef = collection(db, "players");
        const q = query(playersRef, orderBy("name"));
        const querySnapshot = await getDocs(q);
        setPlayers(querySnapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })));
        setLoading(false);
    }, []);

    useEffect(() => { fetchPlayers(); }, [fetchPlayers]);

    // Tras un cambio manual se recarga la lista y se vuelve a publicar la copia compacta del catálogo.
    const afterChange = useCallback(() => {
        fetchPlayers();
        if (fantasyCatalogEnabled) {
            rebuildPlayersCatalog().catch((error) => console.error('No se pudo publicar el catálogo:', error));
        }
    }, [fetchPlayers]);

    const handleAddPlayer = async (e) => {
        e.preventDefault();
        if (!name.trim()) { toast.error("El nombre es obligatorio."); return; }
        const loadingToast = toast.loading('Añadiendo jugador...');
        try {
            await addDoc(collection(db, "players"), {
                name: name.trim(),
                teamHistory: [{ teamName: team, startDate: new Date(), endDate: null }],
                positionHistory: [{ position: position, startDate: new Date(), endDate: null }]
            });
            toast.success('Jugador añadido', { id: loadingToast });
            setName(''); setPosition(positions[0]); setTeam(teams[0]);
            afterChange();
        } catch (error) { toast.error('No se pudo añadir el jugador.', { id: loadingToast }); console.error("Error al añadir jugador: ", error); }
    };

    const handleDeletePlayer = async (playerId, playerName) => {
        const safePlayerId = String(playerId ?? '').trim();
        if (!safePlayerId) {
            toast.error('No se pudo identificar el jugador a eliminar.');
            return;
        }

        if (!window.confirm(`¿Estás seguro de que quieres eliminar a ${playerName}? Esta acción no se puede deshacer.`)) return;
        
        const loadingToast = toast.loading('Eliminando jugador...');
        try {
            await deleteDoc(doc(db, "players", safePlayerId));
            toast.success('Jugador eliminado.', { id: loadingToast });
            afterChange();
        } catch (error) {
            toast.error('No se pudo eliminar el jugador.', { id: loadingToast });
            console.error("Error al eliminar jugador: ", error);
        }
    };
    
    const handleOpenEditModal = (player) => {
        setPlayerToEdit(player);
        setIsEditModalOpen(true);
    };

    const getCurrentInfo = (historyArray, key) => {
        if (!historyArray || historyArray.length === 0) return 'N/A';
        const current = historyArray.find(h => h.endDate === null);
        return current ? current[key] : 'Histórico';
    };

    const tabClass = (tab) => `tab-link ${activeTab === tab ? 'tab-link-active' : ''}`;

    return (
        <>
            <EditPlayerModal isOpen={isEditModalOpen} onClose={() => setIsEditModalOpen(false)} player={playerToEdit} onPlayerUpdated={afterChange} />
            <div className={embedded ? 'space-y-6' : 'max-w-6xl mx-auto px-4 md:px-6 py-8 space-y-6'}>
                {!embedded && <h1 className="heading text-4xl">Gestión de jugadores</h1>}

                <nav className="flex gap-2 border-b overflow-x-auto scrollbar-none" aria-label="Herramientas">
                    <button type="button" onClick={() => setActiveTab('manual')} className={tabClass('manual')}>
                        <UserPlus size={18} /> Alta y edición
                    </button>
                    <button type="button" onClick={() => setActiveTab('sync')} className={tabClass('sync')}>
                        <RefreshCw size={18} /> Sincronizar con LaLiga Fantasy
                    </button>
                </nav>

                {activeTab === 'sync' ? (
                    <div className="space-y-6">
                        <FantasyCatalogSync onSynced={fetchPlayers} />
                        <details className="card">
                            <summary className="px-5 py-4 cursor-pointer font-semibold text-fg">Sincronización anterior (sin fotos)</summary>
                            <div className="px-5 pb-5"><PlayersSyncTab /></div>
                        </details>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                        <form onSubmit={handleAddPlayer} className="card p-5 space-y-4 lg:sticky lg:top-24">
                            <h2 className="heading text-xl flex items-center gap-2"><UserPlus size={20} />Nuevo jugador</h2>
                            <div><label className="label" htmlFor="new-player-name">Nombre completo</label><input id="new-player-name" type="text" value={name} onChange={e => setName(e.target.value)} className="input" placeholder="Ej.: Pedri González" /></div>
                            <div><label className="label" htmlFor="new-player-position">Posición</label><select id="new-player-position" value={position} onChange={e => setPosition(e.target.value)} className="input">{positions.map(p => <option key={p} value={p}>{p}</option>)}</select></div>
                            <div><label className="label" htmlFor="new-player-team">Equipo</label><select id="new-player-team" value={team} onChange={e => setTeam(e.target.value)} className="input">{teams.map(t => <option key={t} value={t}>{t}</option>)}</select></div>
                            <button type="submit" className="btn-primary w-full"><ShieldPlus size={18} /> Añadir jugador</button>
                        </form>
                        <div className="lg:col-span-2 card overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead className="bg-surface-2 text-left">
                                        <tr>
                                            <th className="px-4 py-3 eyebrow">Nombre</th>
                                            <th className="px-4 py-3 eyebrow">Posición</th>
                                            <th className="px-4 py-3 eyebrow">Equipo</th>
                                            <th className="px-4 py-3 eyebrow text-right">Acciones</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                        {loading ? (
                                            <tr><td colSpan="4" className="p-6 text-center text-muted">Cargando jugadores...</td></tr>
                                        ) : players.length === 0 ? (
                                            <tr><td colSpan="4" className="p-6 text-center text-muted">Todavía no hay jugadores.</td></tr>
                                        ) : (
                                            players.map(player => (
                                                <tr key={player.id} className="hover:bg-surface-2">
                                                    <td className="px-4 py-3 font-bold text-fg">{player.name}</td>
                                                    <td className="px-4 py-3 text-muted">{getCurrentInfo(player.positionHistory, 'position')}</td>
                                                    <td className="px-4 py-3 text-muted">{getCurrentInfo(player.teamHistory, 'teamName')}</td>
                                                    <td className="px-4 py-3">
                                                        <div className="flex justify-end gap-1">
                                                            <button type="button" onClick={() => handleOpenEditModal(player)} className="icon-btn" aria-label={`Editar ${player.name}`}><Edit size={18} /></button>
                                                            <button type="button" onClick={() => handleDeletePlayer(player.id, player.name)} className="icon-btn hover:!text-down" aria-label={`Eliminar ${player.name}`}><Trash2 size={18} /></button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </>
    );
}
