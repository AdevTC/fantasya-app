import React, { useState, useEffect } from 'react';
import { collection, query, orderBy, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';
import ChallengeModal from './ChallengeModal';
import MarkWinnerModal from './MarkWinnerModal';
import { Plus, Edit, Trash2, Award, Flame, Crown } from './icons';
import EmptyState from './EmptyState';
import LoadingSpinner from './LoadingSpinner';
import toast from 'react-hot-toast';
import {
    deleteSeasonChallenge,
    setChallengeWinners,
} from '../services/league-api';

const ChallengeCard = ({ challenge, onMarkWinner, onEdit, onDelete, userRole }) => {
    const completed = challenge.status === 'completed';
    return (
        <article className="card p-4 sm:p-5 flex flex-col gap-3">
            <div className="flex items-start gap-3">
                <span className={`grid place-items-center w-10 h-10 rounded-xl flex-none ${completed ? 'bg-gold/15 text-gold' : 'bg-brand-soft text-brand-text'}`}>
                    {completed ? <Award size={20} /> : <Flame size={20} />}
                </span>
                <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-fg">{challenge.title}</h3>
                        <span className={`pill ${completed ? 'pill-gold' : 'pill-up'}`}>{completed ? 'Resuelto' : 'En juego'}</span>
                    </div>
                    {challenge.description && <p className="text-sm text-muted mt-1 whitespace-pre-wrap">{challenge.description}</p>}
                </div>
                {userRole === 'admin' && (
                    <div className="flex gap-1 flex-none">
                        <button type="button" onClick={() => onEdit(challenge)} className="icon-btn" aria-label={`Editar el reto ${challenge.title}`}><Edit size={18} /></button>
                        <button type="button" onClick={() => onDelete(challenge)} className="icon-btn hover:!text-down" aria-label={`Borrar el reto ${challenge.title}`}><Trash2 size={18} /></button>
                    </div>
                )}
            </div>
            {completed && challenge.winners?.length > 0 && (
                <div className="sub px-3 py-2.5 flex flex-wrap items-center gap-2 text-sm">
                    <Crown size={16} className="text-gold" />
                    <span className="text-muted">{challenge.winners.length > 1 ? 'Ganadores:' : 'Ganador:'}</span>
                    {challenge.winners.map((winner) => <span key={winner.uid} className="font-bold text-fg">{winner.teamName}</span>)}
                </div>
            )}
            {userRole === 'admin' && (
                <button type="button" onClick={() => onMarkWinner(challenge)} className="btn-secondary !py-1.5 text-sm self-start">
                    {completed ? 'Cambiar ganadores' : 'Elegir ganador'}
                </button>
            )}
        </article>
    );
};


export default function ChallengesTab({ league, season, userRole }) {
    const [challenges, setChallenges] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isChallengeModalOpen, setIsChallengeModalOpen] = useState(false);
    const [isWinnerModalOpen, setIsWinnerModalOpen] = useState(false);
    const [selectedChallenge, setSelectedChallenge] = useState(null);
    const [editingChallenge, setEditingChallenge] = useState(null);

    useEffect(() => {
        if (!league || !season) return;
        setLoading(true);
        const challengesRef = collection(db, 'leagues', league.id, 'seasons', season.id, 'challenges');
        const q = query(challengesRef, orderBy('createdAt', 'desc'));

        const unsubscribe = onSnapshot(q, (snapshot) => {
            setChallenges(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
            setLoading(false);
        }, (error) => {
            console.error('Error cargando retos:', error);
            setLoading(false);
        });

        return () => unsubscribe();
    }, [league?.id, season?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    const handleOpenWinnerModal = (challenge) => {
        setSelectedChallenge(challenge);
        setIsWinnerModalOpen(true);
    };

    const handleOpenEditModal = (challenge) => {
        setEditingChallenge(challenge);
        setIsChallengeModalOpen(true);
    };

    const handleOpenCreateModal = () => {
        setEditingChallenge(null);
        setIsChallengeModalOpen(true);
    };
    
    const handleDeleteChallenge = async (challenge) => {
        if (!window.confirm(`¿Estás seguro de que quieres eliminar el reto "${challenge.title}"? Esta acción no se puede deshacer.`)) return;
        const loadingToast = toast.loading('Eliminando reto...');
        try {
            await deleteSeasonChallenge({
                leagueId: league.id,
                seasonId: season.id,
                challengeId: challenge.id,
            });

            toast.success('Reto eliminado.', { id: loadingToast });
        } catch (error) {
            console.error("Error al eliminar el reto:", error);
            toast.error('No se pudo eliminar el reto.', { id: loadingToast });
        }
    };

    const handleMarkAsWinner = async (challenge, newWinners) => {
        const loadingToast = toast.loading('Actualizando ganadores...');
    
        try {
            await setChallengeWinners({
                leagueId: league.id,
                seasonId: season.id,
                challengeId: challenge.id,
                winners: newWinners,
            });
            toast.success('Ganadores actualizados.', { id: loadingToast });
        } catch (error) {
            console.error("Error al marcar ganador:", error);
            toast.error('No se pudo actualizar la información.', { id: loadingToast });
        }
    };


    if(loading) return <LoadingSpinner text="Cargando retos..."/>

    return (
        <>
            <ChallengeModal 
                isOpen={isChallengeModalOpen} 
                onClose={() => setIsChallengeModalOpen(false)}
                league={league}
                season={season}
                existingChallenge={editingChallenge}
            />
            <MarkWinnerModal
                isOpen={isWinnerModalOpen}
                onClose={() => setIsWinnerModalOpen(false)}
                challenge={selectedChallenge}
                season={season}
                onConfirm={handleMarkAsWinner}
            />

            <div className="space-y-4">
                <div className="flex flex-wrap justify-between items-center gap-3">
                    <h2 className="heading text-2xl">Retos de la temporada</h2>
                    {userRole === 'admin' && (
                        <button type="button" onClick={handleOpenCreateModal} className="btn-primary"><Plus size={18} /> Nuevo reto</button>
                    )}
                </div>
                {challenges.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {challenges.map(challenge => (
                            <ChallengeCard
                                key={challenge.id}
                                challenge={challenge}
                                onMarkWinner={handleOpenWinnerModal}
                                onEdit={handleOpenEditModal}
                                onDelete={() => handleDeleteChallenge(challenge)}
                                userRole={userRole}
                            />
                        ))}
                    </div>
                ) : (
                    <EmptyState
                        icon={Flame}
                        title="Sin retos todavía"
                        description={userRole === 'admin' ? 'Crea retos para darle vidilla a la temporada: mejor capitán, mayor remontada, mejor negocio…' : 'Cuando el admin proponga retos aparecerán aquí.'}
                    />
                )}
            </div>
        </>
    );
}
