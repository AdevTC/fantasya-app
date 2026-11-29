import React, { useState, useEffect, useMemo } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';
import Trophy from './Trophy';
import LoadingSpinner from './LoadingSpinner';
import { TROPHY_DEFINITIONS } from '../constants/trophies';
import { fetchUsersByIds } from '../services/users';
import { Trophy as TrophyIcon } from './icons';

export default function HallOfFameTab({ league, seasons, season }) {
    // Por defecto, la temporada que se está viendo en la liga.
    const [selectedSeasonId, setSelectedSeasonId] = useState(season?.id || seasons[seasons.length - 1]?.id || null);
    const selectedSeason = seasons.find((s) => s.id === selectedSeasonId) || null;
    const [docs, setDocs] = useState(null);
    const [usernames, setUsernames] = useState({});

    useEffect(() => {
        if (season?.id) setSelectedSeasonId(season.id);
    }, [season?.id]);

    useEffect(() => {
        setDocs(null);
        if (!selectedSeasonId) return undefined;
        const ref = collection(db, 'leagues', league.id, 'seasons', selectedSeasonId, 'achievements');
        return onSnapshot(ref, (snapshot) => {
            setDocs(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
        }, (error) => {
            console.error('Error cargando el palmarés:', error);
            setDocs([]);
        });
    }, [league.id, selectedSeasonId]);

    // Nombres de los ganadores en una sola lectura por lotes (antes, uno a uno).
    useEffect(() => {
        if (!docs) return;
        const ids = docs.filter((d) => !d.isPlaceholder).map((d) => d.id);
        let cancelled = false;
        fetchUsersByIds(ids)
            .then((profiles) => {
                if (cancelled) return;
                setUsernames(Object.fromEntries(Object.entries(profiles).map(([uid, p]) => [uid, p.username])));
            })
            .catch((error) => console.error('Error cargando ganadores:', error));
        return () => { cancelled = true; };
    }, [docs]);

    const trophies = useMemo(() => {
        const list = Object.entries(TROPHY_DEFINITIONS).map(([trophyId, def]) => ({ trophyId, ...def, winners: [] }));
        (docs || []).forEach((achievementDoc) => {
            const name = achievementDoc.isPlaceholder
                ? achievementDoc.teamName
                : usernames[achievementDoc.id] || selectedSeason?.members?.[achievementDoc.id]?.username || 'Usuario';
            (achievementDoc.trophies || []).forEach((trophy) => {
                const entry = list.find((t) => t.trophyId === trophy.trophyId);
                if (entry) entry.winners.push({ username: name, isPlaceholder: achievementDoc.isPlaceholder });
            });
        });
        return list;
    }, [docs, usernames, selectedSeason]);

    if (!selectedSeason) {
        return <p className="card p-8 text-center text-muted">Esta liga todavía no tiene temporadas.</p>;
    }

    const champion = trophies.find((t) => t.trophyId === 'CHAMPION');
    const others = trophies.filter((t) => t.trophyId !== 'CHAMPION');
    const decided = trophies.some((t) => t.winners.length > 0);

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap justify-between items-center gap-3">
                <h2 className="heading text-2xl">Salón de la fama</h2>
                <label className="flex items-center gap-2 text-sm font-semibold text-muted">
                    Temporada
                    <select value={selectedSeasonId} onChange={(e) => setSelectedSeasonId(e.target.value)} className="input !w-auto !py-1.5">
                        {seasons.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                </label>
            </div>

            {docs === null ? (
                <LoadingSpinner text="Cargando trofeos..." />
            ) : (
                <>
                    {champion && (
                        <section className="card p-6 sm:p-8 text-center flex flex-col items-center gap-2 bg-gradient-to-b from-gold/15 to-transparent">
                            <span className="grid place-items-center w-20 h-20 rounded-full bg-[#F7B937] text-[#241700]">
                                <TrophyIcon size={40} />
                            </span>
                            <p className="eyebrow !text-gold mt-2">{champion.name} · {selectedSeason.name}</p>
                            <p className="heading text-4xl sm:text-5xl">
                                {champion.winners.length ? champion.winners.map((w) => w.username).join(' y ') : 'Por decidir'}
                            </p>
                            {!decided && <p className="text-sm text-muted">Los trofeos se reparten cuando el admin da la temporada por finalizada.</p>}
                        </section>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                        {others.map((trophy) => (
                            <article key={trophy.trophyId} className="card p-4 flex items-center gap-4">
                                <div className="flex-none w-16">
                                    <Trophy achievement={{ ...trophy, seasonName: selectedSeason.name, leagueName: league.name }} compact />
                                </div>
                                <div className="min-w-0">
                                    <p className="font-bold text-fg">{trophy.name}</p>
                                    {trophy.winners.length > 0 ? (
                                        trophy.winners.map((winner, index) => (
                                            <p key={index} className="text-sm text-fg truncate">
                                                {winner.username}{winner.isPlaceholder && <span className="text-muted"> · sin cuenta</span>}
                                            </p>
                                        ))
                                    ) : (
                                        <p className="text-sm text-muted">Por decidir</p>
                                    )}
                                </div>
                            </article>
                        ))}
                    </div>
                </>
            )}
        </div>
    );
}
