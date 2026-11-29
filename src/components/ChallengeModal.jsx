import React, { useState, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { Send, User, Users, UserCheck, Flame } from './icons';
import Modal from './Modal';
import { v4 as uuidv4 } from 'uuid';
import { saveSeasonChallenge } from '../services/league-api';

export default function ChallengeModal({ isOpen, onClose, league, season, existingChallenge }) {
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [targetType, setTargetType] = useState('all'); // all, selection, single
    const [targetUsers, setTargetUsers] = useState([]);
    const [loading, setLoading] = useState(false);
    const createChallengeId = useRef(uuidv4());

    useEffect(() => {
        if (isOpen) {
            if (existingChallenge) {
                setTitle(existingChallenge.title);
                setDescription(existingChallenge.description);
                setTargetType(existingChallenge.targetType || 'all');
                setTargetUsers(existingChallenge.targetUsers || []);
            } else {
                createChallengeId.current = uuidv4();
                setTitle('');
                setDescription('');
                setTargetType('all');
                setTargetUsers([]);
            }
        }
    }, [isOpen, existingChallenge]);

    const handleToggleUser = (uid) => {
        setTargetUsers(prev =>
            prev.includes(uid) ? prev.filter(id => id !== uid) : [...prev, uid]
        );
    };

    const handleSaveChallenge = async (e) => {
        e.preventDefault();
        if (!title.trim() || !description.trim()) {
            return toast.error('El título y la descripción son obligatorios.');
        }
        if (targetType === 'single' && targetUsers.length !== 1) {
            return toast.error('Debes seleccionar un único usuario para un reto individual.');
        }
        if (targetType === 'selection' && targetUsers.length < 2) {
            return toast.error('Debes seleccionar al menos dos usuarios para un reto de selección.');
        }

        setLoading(true);
        const loadingToast = toast.loading(existingChallenge ? 'Guardando cambios...' : 'Creando reto...');
        
        try {
            const challengeData = {
                title,
                description,
                targetType,
                targetUsers,
            };

            await saveSeasonChallenge({
                leagueId: league.id,
                seasonId: season.id,
                mode: existingChallenge ? 'update' : 'create',
                challengeId: existingChallenge?.id || createChallengeId.current,
                challenge: challengeData,
            });
            toast.success(
                existingChallenge ? 'Reto actualizado' : 'Reto creado',
                { id: loadingToast },
            );
            onClose();
        } catch (error) {
            console.error("Error al guardar el reto:", error);
            toast.error('No se pudo guardar el reto.', { id: loadingToast });
        } finally {
            setLoading(false);
        }
    };

    const targetOption = (value, icon, label) => (
        <button
            type="button"
            onClick={() => { setTargetType(value); if (value === 'all') setTargetUsers([]); }}
            aria-pressed={targetType === value}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border font-bold text-sm transition-colors ${targetType === value ? 'border-brand bg-brand-soft text-brand-text' : 'hover:bg-surface-2 text-muted'}`}
        >
            {icon} {label}
        </button>
    );

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={existingChallenge ? 'Editar reto' : 'Nuevo reto'} icon={<Flame size={20} />} size="lg">
            <form onSubmit={handleSaveChallenge} className="space-y-4">
                <div>
                    <label className="label" htmlFor="challenge-title">Título</label>
                    <input id="challenge-title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="input" placeholder="Ej.: El muro defensivo" maxLength={80} />
                </div>
                <div>
                    <label className="label" htmlFor="challenge-description">Qué hay que conseguir</label>
                    <textarea id="challenge-description" value={description} onChange={(e) => setDescription(e.target.value)} className="input h-24 resize-none" placeholder="Ej.: Más de 40 puntos solo con tus defensas en una jornada." />
                </div>
                <div>
                    <p className="label">Para quién</p>
                    <div className="grid grid-cols-3 gap-2">
                        {targetOption('all', <Users size={16} />, 'Todos')}
                        {targetOption('selection', <UserCheck size={16} />, 'Varios')}
                        {targetOption('single', <User size={16} />, 'Uno')}
                    </div>
                </div>
                {(targetType === 'selection' || targetType === 'single') && (
                    <fieldset>
                        <legend className="label">Participantes</legend>
                        <div className="space-y-1 max-h-48 overflow-y-auto border rounded-xl p-1.5">
                            {Object.entries(season.members).map(([uid, member]) => (
                                <label key={uid} className={`flex items-center gap-3 px-3 py-2 rounded-lg cursor-pointer ${targetUsers.includes(uid) ? 'bg-brand-soft' : 'hover:bg-surface-2'}`}>
                                    <input
                                        type={targetType === 'single' ? 'radio' : 'checkbox'}
                                        name="user-selection"
                                        checked={targetUsers.includes(uid)}
                                        onChange={() => (targetType === 'single' ? setTargetUsers([uid]) : handleToggleUser(uid))}
                                        className="w-4 h-4 accent-[rgb(var(--c-brand))]"
                                    />
                                    <span className="text-fg">{member.teamName}</span>
                                </label>
                            ))}
                        </div>
                    </fieldset>
                )}
                <div className="flex justify-end gap-2 pt-2">
                    <button type="button" onClick={onClose} className="btn-secondary">Cancelar</button>
                    <button type="submit" disabled={loading} className="btn-primary"><Send size={16} /> {loading ? 'Guardando...' : 'Guardar reto'}</button>
                </div>
            </form>
        </Modal>
    );
}
