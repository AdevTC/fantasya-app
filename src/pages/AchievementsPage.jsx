import React, { useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import { db } from '../config/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { CAREER_ACHIEVEMENTS } from '../config/achievements';
import LoadingSpinner from '../components/LoadingSpinner';
import toast from 'react-hot-toast';
import { RefreshCw } from '../components/icons';
import { refreshCareerAchievements } from '../services/league-api';

const AchievementCard = ({ achievement, progress }) => {
    const { name, description, icon, tiers } = achievement;
    const currentProgress = progress?.current || 0;
    const target = tiers[tiers.length - 1];
    const percentage = Math.min((currentProgress / target) * 100, 100);
    const isUnlocked = percentage === 100;

    return (
        <div className={`p-4 rounded-lg border ${isUnlocked ? 'bg-emerald-50 dark:bg-emerald-900/30 border-emerald-200 dark:border-emerald-700' : 'bg-surface dark:border-line'}`}>
            <div className="flex items-start gap-4">
                <div className={`text-3xl ${isUnlocked ? 'text-emerald-500' : 'text-subtle'}`}>{icon}</div>
                <div className="flex-1">
                    <h4 className="font-bold text-fg">{name}</h4>
                    <p className="text-sm text-muted">{description}</p>
                    <div className="mt-3">
                        <div className="flex justify-between text-xs text-muted mb-1">
                            <span>Progreso</span>
                            <span>{currentProgress.toLocaleString()} / {target.toLocaleString()}</span>
                        </div>
                        <div className="w-full bg-surface-3 rounded-full h-2.5">
                            <div className="bg-emerald-500 h-2.5 rounded-full" style={{ width: `${percentage}%` }}></div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default function AchievementsPage() {
    const { user } = useAuth();
    const [achievementsProgress, setAchievementsProgress] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchProgress = async () => {
            if (!user) return;
            setLoading(true);
            const progressRef = doc(db, 'career_achievements', user.uid);
            const docSnap = await getDoc(progressRef);
            if (docSnap.exists()) {
                setAchievementsProgress(docSnap.data());
            } else {
                setAchievementsProgress({}); // No progress yet
            }
            setLoading(false);
        };
        fetchProgress();
    }, [user]);

    const handleRecalculateStats = async () => {
        if (!window.confirm("Esta acción puede tardar un poco y consumirá lecturas de la base de datos. ¿Quieres continuar?")) return;

        const loadingToast = toast.loading('Recalculando estadísticas de carrera...');
        try {
            const newProgress = await refreshCareerAchievements();
            setAchievementsProgress(newProgress);
            
            toast.success('¡Estadísticas de carrera actualizadas!', { id: loadingToast });

        } catch (error) {
            console.error(error);
            toast.error('No se pudieron recalcular las estadísticas.', { id: loadingToast });
        }
    };


    return (
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            <div className="flex justify-between items-center mb-8">
                <h1 className="text-3xl font-bold text-fg">Logros de Carrera</h1>
                <button onClick={handleRecalculateStats} className="btn-secondary flex items-center gap-2">
                    <RefreshCw size={16}/> Actualizar
                </button>
            </div>

            {loading ? <LoadingSpinner text="Cargando progreso..." /> : (
                <div className="space-y-6">
                    {Object.values(CAREER_ACHIEVEMENTS).map(ach => (
                        <AchievementCard key={ach.id} achievement={ach} progress={achievementsProgress?.[ach.id]} />
                    ))}
                </div>
            )}
        </div>
    );
}
