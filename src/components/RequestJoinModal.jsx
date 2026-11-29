import React, { useState, useEffect } from 'react';
import { auth } from '../config/firebase';
import { Send, Loader2 } from './icons';
import Modal from './Modal';
import Avatar from './Avatar';
import { fetchUsersByIds } from '../services/users';
import LoadingSpinner from './LoadingSpinner';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { submitJoinRequest } from '../services/league-api';

export default function RequestJoinModal({ isOpen, onClose, league }) {
    const [admins, setAdmins] = useState([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [step, setStep] = useState('select-admin'); // 'select-admin' | 'form'
    const [selectedAdmin, setSelectedAdmin] = useState(null);
    const [teamName, setTeamName] = useState('');
    const [message, setMessage] = useState('');
    const navigate = useNavigate();
    const currentUser = auth.currentUser;

    useEffect(() => {
        if (isOpen && league?.members) {
            const fetchAdmins = async () => {
                setLoading(true);
                const adminIds = Object.keys(league.members).filter(
                    uid => league.members[uid].role === 'admin'
                );

                try {
                    const profiles = await fetchUsersByIds(adminIds);
                    setAdmins(Object.entries(profiles).map(([id, data]) => ({ id, ...data })));
                } catch (error) {
                    console.error('Error cargando administradores:', error);
                    setAdmins([]);
                } finally {
                    setLoading(false);
                }
            };
            fetchAdmins();
            setStep('select-admin');
            setSelectedAdmin(null);
            setTeamName('');
            setMessage('');
        }
    }, [isOpen, league]);

    const handleSelectAdmin = (admin) => {
        setSelectedAdmin(admin);
        setStep('form');
    };

    const handleBack = () => {
        setStep('select-admin');
        setSelectedAdmin(null);
    };

    const handleSubmitJoinRequest = async (e) => {
        e.preventDefault();

        if (!teamName.trim()) {
            toast.error("El nombre del equipo es obligatorio");
            return;
        }

        if (!currentUser || !selectedAdmin || !league?.activeSeason) {
            toast.error("Faltan datos para crear la solicitud");
            return;
        }

        setSubmitting(true);
        const loadingToast = toast.loading('Enviando solicitud...');

        try {
            const result = await submitJoinRequest({
                leagueId: league.id,
                seasonId: league.activeSeason,
                adminId: selectedAdmin.id,
                teamName,
                message,
            });

            toast.success(result.alreadyPending
                ? 'La solicitud ya estaba enviada.'
                : 'Solicitud enviada', { id: loadingToast });
            navigate(`/chat/${result.chatId}`);
            onClose();
        } catch (error) {
            console.error("Error al enviar la solicitud:", error);
            toast.error(error.message || "Error al enviar la solicitud.", { id: loadingToast });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={step === 'select-admin' ? 'Pedir unirse' : 'Tu solicitud'}
            icon={<Send size={20} />}
            size="md"
        >
            {loading ? (
                <LoadingSpinner text="Cargando..." />
            ) : admins.length === 0 ? (
                <p className="text-center text-muted py-4">Esta liga no tiene administradores a los que escribir.</p>
            ) : step === 'select-admin' ? (
                <div className="space-y-4">
                    <p className="text-muted">
                        Elige a qué administrador de <span className="font-bold text-fg">{league.name}</span> le llega tu petición. Se abrirá un chat con él.
                    </p>
                    <ul className="space-y-2">
                        {admins.map((admin) => (
                            <li key={admin.id}>
                                <button
                                    type="button"
                                    onClick={() => handleSelectAdmin(admin)}
                                    className="w-full flex items-center gap-3 p-3 rounded-xl border hover:bg-surface-2 transition-colors text-left"
                                >
                                    <Avatar src={admin.photoURL} name={admin.username} size="md" />
                                    <span className="font-bold text-fg flex-1">{admin.username}</span>
                                    <Send size={16} className="text-brand-text" />
                                </button>
                            </li>
                        ))}
                    </ul>
                    <div className="flex justify-end pt-2">
                        <button type="button" onClick={onClose} className="btn-secondary">Cancelar</button>
                    </div>
                </div>
            ) : (
                <form onSubmit={handleSubmitJoinRequest} className="space-y-4">
                    <div className="sub flex items-center gap-3 px-3 py-2.5">
                        <Avatar src={selectedAdmin.photoURL} name={selectedAdmin.username} size="sm" />
                        <span className="text-sm text-fg">Para <span className="font-bold">{selectedAdmin.username}</span></span>
                    </div>
                    <div>
                        <label className="label" htmlFor="request-team">Nombre de tu equipo</label>
                        <input
                            id="request-team"
                            type="text"
                            autoFocus
                            value={teamName}
                            onChange={(e) => setTeamName(e.target.value)}
                            placeholder="Ej.: Los Invencibles FC"
                            className="input"
                            maxLength={24}
                            required
                        />
                    </div>
                    <div>
                        <label className="label" htmlFor="request-message">Mensaje (opcional)</label>
                        <textarea
                            id="request-message"
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            placeholder="Cuéntale quién eres..."
                            className="input min-h-[88px] resize-none"
                            maxLength={200}
                        />
                        <p className="text-xs text-muted mt-1 text-right">{message.length}/200</p>
                    </div>
                    <div className="flex gap-2 pt-2">
                        <button type="button" onClick={handleBack} disabled={submitting} className="btn-secondary flex-1">Atrás</button>
                        <button type="submit" disabled={submitting || !teamName.trim()} className="btn-primary flex-1">
                            {submitting ? <><Loader2 size={18} className="animate-spin" /> Enviando...</> : <><Send size={18} /> Enviar</>}
                        </button>
                    </div>
                </form>
            )}
        </Modal>
    );
}
