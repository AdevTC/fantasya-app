import React, { useState, useEffect } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import toast from 'react-hot-toast';
import { useAuth } from '../hooks/useAuth';
import { db } from '../config/firebase';
import { CAREER_ACHIEVEMENTS } from '../config/achievements';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';
import { RefreshCw, Medal } from '../components/icons';
import { refreshCareerAchievements } from '../services/league-api';
import { usePageTitle } from '../hooks/usePageTitle';

const TIER_NAMES = ['Bronce', 'Plata', 'Oro'];
const TIER_TONES = ['bg-[#DB9562] text-[#220F02]', 'bg-[#B5BFD3] text-[#11161F]', 'bg-[#F7B937] text-[#241700]'];
const fmt = (n) => Number(n || 0).toLocaleString('es-ES');

function AchievementCard({ achievement, progress }) {
    const { name, description, icon, tiers } = achievement;
    const current = progress?.current || 0;
    const reached = tiers.filter((tier) => current >= tier).length;
    const next = tiers[reached];
    const previous = reached > 0 ? tiers[reached - 1] : 0;
    const completed = reached === tiers.length;
    const percent = completed ? 100 : Math.min(100, ((current - previous) / (next - previous)) * 100);
    // Con un solo nivel es "conseguido"; con tres, bronce/plata/oro.
    const names = tiers.length === 1 ? ['Conseguido'] : TIER_NAMES;
    const tones = tiers.length === 1 ? [TIER_TONES[2]] : TIER_TONES;

    return (
        <article className="card p-4 flex gap-4">
            <span className={`grid place-items-center w-12 h-12 flex-none rounded-2xl text-2xl ${reached > 0 ? 'bg-brand-soft text-brand-text' : 'bg-surface-3 text-subtle'}`} aria-hidden="true">
                {icon}
            </span>
            <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-bold text-fg">{name}</h2>
                    {reached > 0 && <span className={`pill !py-0 ${tones[reached - 1]}`}>{names[reached - 1]}</span>}
                </div>
                <p className="text-sm text-muted">{description}</p>
                <div className="mt-3 flex items-center justify-between text-xs text-muted mb-1">
                    <span>{completed ? 'Completado' : tiers.length === 1 ? 'En progreso' : `Siguiente: ${names[reached]}`}</span>
                    <span className="num text-fg">{fmt(current)} / {fmt(completed ? tiers[tiers.length - 1] : next)}</span>
                </div>
                <div className="h-2 rounded-full bg-surface-3 overflow-hidden">
                    <div className={`h-full rounded-full ${completed ? 'bg-gold' : 'bg-brand'}`} style={{ width: `${percent}%` }} />
                </div>
                {tiers.length > 1 && (
                    <ol className="mt-2 flex gap-3 text-[11px] text-muted">
                        {tiers.map((tier, index) => (
                            <li key={tier} className={index < reached ? 'font-bold text-fg' : ''}>{names[index]} · {fmt(tier)}</li>
                        ))}
                    </ol>
                )}
            </div>
        </article>
    );
}

export default function AchievementsPage() {
    usePageTitle('Logros');
    const { user } = useAuth();
    const uid = user?.uid;
    const [progress, setProgress] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    useEffect(() => {
        if (!uid) return undefined;
        let cancelled = false;
        setLoading(true);
        getDoc(doc(db, 'career_achievements', uid))
            .then((snapshot) => { if (!cancelled) setProgress(snapshot.exists() ? snapshot.data() : null); })
            .catch((error) => {
                console.error('Error cargando logros:', error);
                if (!cancelled) setProgress(null);
            })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [uid]);

    const handleRefresh = async () => {
        setRefreshing(true);
        const loadingToast = toast.loading('Calculando tu progreso...');
        try {
            setProgress(await refreshCareerAchievements());
            toast.success('Progreso actualizado', { id: loadingToast });
        } catch (error) {
            console.error('Error recalculando logros:', error);
            toast.error(error.message || 'No se pudo calcular el progreso.', { id: loadingToast });
        } finally {
            setRefreshing(false);
        }
    };

    const list = Object.values(CAREER_ACHIEVEMENTS);
    const unlocked = progress ? list.filter((a) => (progress[a.id]?.current || 0) >= a.tiers[0]).length : 0;

    return (
        <div className="max-w-3xl mx-auto px-4 py-6 md:py-8 space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <p className="eyebrow">Tu carrera</p>
                    <h1 className="heading text-3xl md:text-4xl">Logros</h1>
                    {progress && <p className="text-sm text-muted mt-1">{unlocked} de {list.length} desbloqueados</p>}
                </div>
                {progress && (
                    <button type="button" onClick={handleRefresh} disabled={refreshing} className="btn-secondary">
                        <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} /> Actualizar
                    </button>
                )}
            </div>

            {loading ? (
                <LoadingSpinner text="Cargando logros..." />
            ) : !progress ? (
                <EmptyState
                    icon={Medal}
                    title="Calcula tu progreso"
                    description="Repasamos tus temporadas, fichajes y publicaciones para ver qué logros llevas. Tarda unos segundos."
                    action={<button type="button" onClick={handleRefresh} disabled={refreshing} className="btn-primary"><RefreshCw size={16} /> Calcular ahora</button>}
                />
            ) : (
                <div className="grid gap-3">
                    {list.map((achievement) => (
                        <AchievementCard key={achievement.id} achievement={achievement} progress={progress[achievement.id]} />
                    ))}
                </div>
            )}
        </div>
    );
}
