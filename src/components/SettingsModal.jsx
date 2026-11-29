import React, { useState, useEffect } from 'react';
import { doc, updateDoc, writeBatch, collection, getDocs, deleteDoc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth, storage } from '../config/firebase';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2, Copy, Star, Edit, X, Check, Upload, Save, Settings } from './icons';
import Modal from './Modal';
import { calculateAndAwardTrophies, revokeTrophiesForSeason } from '../utils/trophyUtils';


// Subcolecciones que el creador puede borrar desde la app. Trofeos, retos y
// solicitudes solo los escribe el servidor: quedan huérfanos pero inaccesibles.
const CLIENT_DELETABLE = ['rounds', 'lineups', 'transfers'];
const BATCH_LIMIT = 400; // Firestore admite como máximo 500 escrituras por lote.

async function seasonDocRefs(leagueId, seasonId) {
    const refs = [];
    for (const sub of CLIENT_DELETABLE) {
        const snapshot = await getDocs(collection(db, 'leagues', leagueId, 'seasons', seasonId, sub));
        snapshot.docs.forEach((d) => refs.push(d.ref));
    }
    const porras = await getDocs(collection(db, 'leagues', leagueId, 'seasons', seasonId, 'porra'));
    for (const porraDoc of porras.docs) {
        const predictions = await getDocs(collection(porraDoc.ref, 'predictions'));
        predictions.docs.forEach((d) => refs.push(d.ref));
        refs.push(porraDoc.ref);
    }
    return refs;
}

async function deleteInChunks(refs) {
    for (let i = 0; i < refs.length; i += BATCH_LIMIT) {
        const batch = writeBatch(db);
        refs.slice(i, i + BATCH_LIMIT).forEach((ref) => batch.delete(ref));
        await batch.commit();
    }
}

export default function SettingsModal({ isOpen, onClose, league, seasons }) {
    const navigate = useNavigate();
    const [leagueName, setLeagueName] = useState('');
    const [rules, setRules] = useState('');
    const [loading, setLoading] = useState(false);
    const [newSeasonName, setNewSeasonName] = useState('');
    const [editingSeason, setEditingSeason] = useState({ id: null, name: '' });
    const [newSeasonTeamName, setNewSeasonTeamName] = useState('');
    const [seasonDetails, setSeasonDetails] = useState({});

    useEffect(() => {
        if (isOpen) {
            setLeagueName(league.name);
            setRules(league.rules || '');
            setNewSeasonName(`Temporada ${seasons.length + 1}`);
            setEditingSeason({ id: null, name: '' });
            setNewSeasonTeamName('');

            const details = {};
            seasons.forEach(s => {
                details[s.id] = {
                    description: s.description || '',
                    prizes: s.prizes || ''
                };
            });
            setSeasonDetails(details);
        }
    }, [isOpen, league, seasons]);

    const handleSaveLeagueSettings = async (e) => {
        e.preventDefault();
        if (!leagueName.trim()) {
            toast.error("El nombre de la liga no puede estar vacío.");
            return;
        }
        setLoading(true);
        const loadingToast = toast.loading('Guardando cambios de la liga...');
        try {
            const leagueRef = doc(db, 'leagues', league.id);
            await updateDoc(leagueRef, { 
                name: leagueName.trim(),
                rules: rules.trim(),
            });
            toast.success('Ajustes de la liga actualizados', { id: loadingToast });
        } catch (error) {
            console.error(error);
            toast.error('No se pudieron guardar los cambios.', { id: loadingToast });
        } finally {
            setLoading(false);
        }
    };
    
    const handleSaveSeasonDetails = async (seasonId) => {
        setLoading(true);
        const loadingToast = toast.loading('Guardando detalles de la temporada...');
        try {
            const seasonRef = doc(db, 'leagues', league.id, 'seasons', seasonId);
            await updateDoc(seasonRef, {
                description: seasonDetails[seasonId].description.trim(),
                prizes: seasonDetails[seasonId].prizes.trim(),
            });
            toast.success('Detalles de la temporada actualizados.', {id: loadingToast});
        } catch (error) {
             console.error(error);
             toast.error('No se pudieron guardar los detalles.', {id: loadingToast});
        } finally {
            setLoading(false);
        }
    };
    
    const handleSeasonDetailChange = (seasonId, field, value) => {
        setSeasonDetails(prev => ({
            ...prev,
            [seasonId]: {
                ...prev[seasonId],
                [field]: value
            }
        }));
    };

    const handleCreateNewSeason = async () => {
        if (!newSeasonName.trim() || !newSeasonTeamName.trim()) {
            toast.error("Debes rellenar el nombre de la temporada y el de tu equipo.");
            return;
        }
        setLoading(true);
        const loadingToast = toast.loading(`Creando "${newSeasonName}"...`);
        const user = auth.currentUser;
        if (!user) {
            toast.error("No estás autenticado.", { id: loadingToast });
            setLoading(false);
            return;
        }

        try {
            const userProfileRef = doc(db, 'users', user.uid);
            const userProfileSnap = await getDoc(userProfileRef);
            if (!userProfileSnap.exists()) throw new Error("No se encontró el perfil del usuario.");
            const username = userProfileSnap.data().username;
            
            const newSeasonNumber = seasons.length > 0 ? Math.max(...seasons.map(s => s.seasonNumber)) + 1 : 1;
            const newSeasonId = `season_${Date.now()}`;
            const seasonRef = doc(db, 'leagues', league.id, 'seasons', newSeasonId);

            await setDoc(seasonRef, {
                name: newSeasonName.trim(),
                seasonNumber: newSeasonNumber,
                createdAt: serverTimestamp(),
                status: 'Activa',
                members: {
                    [user.uid]: {
                        username: username,
                        teamName: newSeasonTeamName.trim(),
                        role: 'admin',
                        isPlaceholder: false,
                        totalPoints: 0,
                        finances: { budget: 200, teamValue: 0 }
                    }
                },
                inviteCode: Math.random().toString(36).substring(2, 8).toUpperCase(),
                currentRound: 1,
            });
            
            toast.success(`Temporada "${newSeasonName.trim()}" creada.`, { id: loadingToast });
            setNewSeasonName('');
            setNewSeasonTeamName('');
        } catch (error) {
            console.error(error);
            toast.error("No se pudo crear la temporada.", { id: loadingToast });
        } finally {
            setLoading(false);
        }
    };
    
    const handleUpdateSeasonName = async () => {
        if (!editingSeason.name.trim()) {
            toast.error("El nombre de la temporada no puede estar vacío.");
            return;
        }
        setLoading(true);
        const seasonRef = doc(db, 'leagues', league.id, 'seasons', editingSeason.id);
        try {
            await updateDoc(seasonRef, { name: editingSeason.name.trim() });
            toast.success("Nombre de la temporada actualizado.");
            setEditingSeason({ id: null, name: '' });
        } catch (error) {
            console.error(error);
            toast.error("No se pudo actualizar el nombre.");
        } finally {
            setLoading(false);
        }
    };
    
    const handleCopyCode = async (code) => {
        try {
            await navigator.clipboard.writeText(code);
            toast.success('Código copiado');
        } catch {
            toast.error('No se pudo copiar el código');
        }
    };
    
    const handleSetActiveSeason = async (seasonId) => {
        if (league.activeSeason === seasonId) return;
        setLoading(true);
        const leagueRef = doc(db, 'leagues', league.id);
        try {
            await updateDoc(leagueRef, { activeSeason: seasonId });
            toast.success("Temporada activa actualizada.");
        } catch (error) {
            console.error(error);
            toast.error("No se pudo actualizar la temporada activa.");
        } finally {
            setLoading(false);
        }
    };

    const handleSetSeasonStatus = async (seasonId, newStatus) => {
        const seasonToUpdate = seasons.find(s => s.id === seasonId);
        const oldStatus = seasonToUpdate.status;

        if(oldStatus === newStatus) return;

        setLoading(true);
        let loadingToast;

        try {
            if (newStatus === 'Finalizada') {
                loadingToast = toast.loading('Finalizando temporada y calculando trofeos...');
                await calculateAndAwardTrophies(league, seasonToUpdate); // <-- CORRECCIÓN AQUÍ
                toast.success('¡Trofeos calculados y asignados!', { id: loadingToast });
            } else if (newStatus === 'Activa' && oldStatus === 'Finalizada') {
                loadingToast = toast.loading('Reactivando temporada y eliminando trofeos...');
                await revokeTrophiesForSeason(league.id, seasonToUpdate);
                toast.success('Trofeos de la temporada revocados.', { id: loadingToast });
            } else {
                 loadingToast = toast.loading('Actualizando estado...');
            }

            const seasonRef = doc(db, 'leagues', league.id, 'seasons', seasonId);
            await updateDoc(seasonRef, { status: newStatus });
            toast.success("Estado de la temporada actualizado.", { id: loadingToast });

        } catch (error) {
            console.error("Error al cambiar el estado o gestionar trofeos:", error);
            toast.error("No se pudo completar la operación.", { id: loadingToast });
        } finally {
            setLoading(false);
        }
    };


    const handleDeleteSeason = async (seasonId, seasonName) => {
        if (seasons.length <= 1) {
            toast.error("No puedes eliminar la única temporada de la liga.");
            return;
        }
        if(league.activeSeason === seasonId) {
            toast.error("No puedes eliminar la temporada que está activa.");
            return;
        }
        
        const confirmationText = prompt(`Esta acción borrará la temporada "${seasonName}" y todos sus datos (jornadas, fichajes, etc.).\n\nPara confirmar, escribe el nombre de la temporada: "${seasonName}"`);
        if (confirmationText !== seasonName) {
            toast.error("La confirmación no coincide. Eliminación cancelada.");
            return;
        }

        setLoading(true);
        const loadingToast = toast.loading(`Eliminando ${seasonName}...`);
        try {
            // Primero el contenido y al final la temporada (las reglas comprueban que eres admin de ella).
            await deleteInChunks(await seasonDocRefs(league.id, seasonId));
            await deleteDoc(doc(db, 'leagues', league.id, 'seasons', seasonId));
            toast.success(`Temporada "${seasonName}" eliminada.`, { id: loadingToast });
        } catch (error) {
            console.error("Error al eliminar la temporada:", error);
            toast.error(`No se pudo eliminar "${seasonName}".`, { id: loadingToast });
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteLeague = async () => {
        const confirmationText = prompt(`Esta acción es IRREVERSIBLE y borrará la liga "${league.name}" y TODAS sus temporadas. Para confirmar, escribe el nombre de la liga: "${league.name}"`);
        if (confirmationText !== league.name) {
            toast.error("La confirmación no coincide. Eliminación cancelada.");
            return;
        }

        setLoading(true);
        const loadingToast = toast.loading('Eliminando liga y todos sus datos...');
        try {
            for (const season of seasons) {
                await deleteInChunks(await seasonDocRefs(league.id, season.id));
            }
            await deleteInChunks(seasons.map((season) => doc(db, 'leagues', league.id, 'seasons', season.id)));
            await deleteDoc(doc(db, 'leagues', league.id));

            toast.success('Liga eliminada', { id: loadingToast });
            navigate('/dashboard');
        } catch (error) {
            console.error("Error al eliminar la liga:", error);
            toast.error("No se pudo eliminar la liga.", { id: loadingToast });
            setLoading(false);
        }
    };

    const handleSeasonImageUpload = async (e, seasonId) => {
        const file = e.target.files[0];
        if (!file) return;

        const loadingToast = toast.loading('Subiendo imagen...');
        setLoading(true);
        try {
            const imageRef = ref(storage, `season-pictures/${league.id}/${seasonId}`);
            await uploadBytes(imageRef, file);
            const photoURL = await getDownloadURL(imageRef);

            const seasonRef = doc(db, 'leagues', league.id, 'seasons', seasonId);
            await updateDoc(seasonRef, { seasonPhotoURL: photoURL });
            
            toast.success('Imagen de la temporada actualizada', { id: loadingToast });
        } catch (error) {
            console.error("Error subiendo imagen:", error);
            toast.error('No se pudo subir la imagen.', { id: loadingToast });
        } finally {
            setLoading(false);
        }
    };


    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Ajustes de la liga" icon={<Settings size={20} />} size="3xl">
            <div className="space-y-8">
                <form onSubmit={handleSaveLeagueSettings} className="space-y-4">
                    <div>
                        <label className="label" htmlFor="settings-league-name">Nombre de la liga</label>
                        <input id="settings-league-name" type="text" value={leagueName} onChange={(e) => setLeagueName(e.target.value)} className="input" maxLength={60} />
                    </div>
                    <div>
                        <label className="label" htmlFor="settings-rules">Reglas (para todas las temporadas)</label>
                        <textarea id="settings-rules" value={rules} onChange={(e) => setRules(e.target.value)} className="input h-40" placeholder="Puntuación, fichajes, premios, castigos…" />
                    </div>
                    <div className="flex justify-end">
                        <button type="submit" disabled={loading} className="btn-primary">{loading ? 'Guardando...' : 'Guardar liga'}</button>
                    </div>
                </form>

                <section className="space-y-4">
                    <h3 className="heading text-xl">Temporadas</h3>
                    {seasons.map((season) => (
                        <article key={season.id} className="sub p-4 space-y-4">
                            <div className="flex flex-wrap items-center gap-2">
                                <input type="file" id={`file-${season.id}`} className="sr-only" accept="image/*" onChange={(e) => handleSeasonImageUpload(e, season.id)} />
                                <label htmlFor={`file-${season.id}`} className="icon-btn cursor-pointer bg-surface" title="Cambiar imagen de la temporada" aria-label={`Cambiar imagen de ${season.name}`}>
                                    <Upload size={18} />
                                </label>
                                <div className="flex-1 min-w-[10rem] flex items-center gap-2">
                                    {editingSeason.id === season.id ? (
                                        <input type="text" value={editingSeason.name} onChange={(e) => setEditingSeason({ ...editingSeason, name: e.target.value })} className="input !py-1.5 font-bold" aria-label="Nombre de la temporada" autoFocus />
                                    ) : (
                                        <span className="font-bold text-lg text-fg">{season.name}</span>
                                    )}
                                    {league.activeSeason === season.id && <span className="pill pill-gold"><Star size={12} /> Actual</span>}
                                    {season.status === 'Finalizada' && <span className="pill pill-muted">Finalizada</span>}
                                </div>
                                <div className="flex items-center gap-1">
                                    {editingSeason.id === season.id ? (
                                        <>
                                            <button type="button" onClick={() => setEditingSeason({ id: null, name: '' })} className="icon-btn" aria-label="Cancelar"><X size={18} /></button>
                                            <button type="button" onClick={handleUpdateSeasonName} disabled={loading} className="icon-btn text-up" aria-label="Guardar nombre"><Check size={18} /></button>
                                        </>
                                    ) : (
                                        <button type="button" onClick={() => setEditingSeason({ id: season.id, name: season.name })} disabled={loading} className="icon-btn" aria-label={`Renombrar ${season.name}`}><Edit size={18} /></button>
                                    )}
                                    <button type="button" onClick={() => handleCopyCode(season.inviteCode)} disabled={loading} className="btn-ghost !px-2.5 !py-1.5 text-sm" title="Copiar código de invitación">
                                        <Copy size={16} /> <span className="font-mono">{season.inviteCode}</span>
                                    </button>
                                    {league.activeSeason !== season.id && (
                                        <button type="button" onClick={() => handleSetActiveSeason(season.id)} disabled={loading} className="icon-btn" aria-label="Hacer temporada actual" title="Hacer temporada actual"><Star size={18} /></button>
                                    )}
                                    <button type="button" onClick={() => handleDeleteSeason(season.id, season.name)} disabled={loading} className="icon-btn hover:!text-down" aria-label={`Borrar ${season.name}`}><Trash2 size={18} /></button>
                                </div>
                            </div>
                            <div className="grid sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="label" htmlFor={`desc-${season.id}`}>Descripción</label>
                                    <textarea id={`desc-${season.id}`} value={seasonDetails[season.id]?.description || ''} onChange={(e) => handleSeasonDetailChange(season.id, 'description', e.target.value)} className="input h-24 text-sm" />
                                </div>
                                <div>
                                    <label className="label" htmlFor={`prizes-${season.id}`}>Premios</label>
                                    <textarea id={`prizes-${season.id}`} value={seasonDetails[season.id]?.prizes || ''} onChange={(e) => handleSeasonDetailChange(season.id, 'prizes', e.target.value)} className="input h-24 text-sm" placeholder="1º, 2º, 3º, pichichi…" />
                                </div>
                            </div>
                            <div className="flex flex-wrap items-end justify-between gap-3">
                                <label className="text-sm font-bold text-muted flex items-center gap-2">
                                    Estado
                                    <select value={season.status || 'Activa'} onChange={(e) => handleSetSeasonStatus(season.id, e.target.value)} className="input !w-auto !py-1.5" disabled={loading}>
                                        <option value="Activa">En juego</option>
                                        <option value="Finalizada">Finalizada (reparte trofeos)</option>
                                    </select>
                                </label>
                                <button type="button" onClick={() => handleSaveSeasonDetails(season.id)} className="btn-secondary !py-1.5 text-sm"><Save size={14} /> Guardar temporada</button>
                            </div>
                        </article>
                    ))}

                    <div className="border rounded-2xl p-4 space-y-3">
                        <p className="font-bold text-fg">Nueva temporada</p>
                        <div className="grid sm:grid-cols-2 gap-3">
                            <input type="text" value={newSeasonName} onChange={(e) => setNewSeasonName(e.target.value)} className="input" placeholder="Nombre de la temporada" aria-label="Nombre de la nueva temporada" />
                            <input type="text" value={newSeasonTeamName} onChange={(e) => setNewSeasonTeamName(e.target.value)} className="input" placeholder="Tu equipo en esta temporada" aria-label="Tu equipo en la nueva temporada" maxLength={24} />
                        </div>
                        <button type="button" onClick={handleCreateNewSeason} disabled={loading} className="btn-primary w-full"><Plus size={18} /> Crear temporada y unirme</button>
                    </div>
                </section>

                <section className="rounded-2xl border border-down/40 p-4 space-y-3">
                    <h3 className="heading text-xl text-down">Zona peligrosa</h3>
                    <p className="text-sm text-muted">Borra la liga, todas sus temporadas, jornadas, alineaciones y fichajes. No se puede deshacer.</p>
                    <button type="button" onClick={handleDeleteLeague} disabled={loading} className="btn-secondary !text-down !border-down/40">
                        <Trash2 size={16} /> {loading ? 'Borrando...' : 'Borrar la liga'}
                    </button>
                </section>
            </div>
        </Modal>
    );
}
