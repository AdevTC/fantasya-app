import { useEffect, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../config/firebase';

/**
 * Alineaciones guardadas de una temporada, por id ("jornada-uid").
 * Devuelve { lineups, loading, error }; si la lectura falla, `lineups` queda vacío.
 */
export function useSeasonLineups(leagueId, seasonId) {
    const [state, setState] = useState({ lineups: {}, loading: true, error: null });

    useEffect(() => {
        if (!leagueId || !seasonId) return undefined;
        let cancelled = false;
        setState({ lineups: {}, loading: true, error: null });
        getDocs(collection(db, 'leagues', leagueId, 'seasons', seasonId, 'lineups'))
            .then((snapshot) => {
                if (cancelled) return;
                const lineups = {};
                snapshot.forEach((d) => { lineups[d.id] = d.data(); });
                setState({ lineups, loading: false, error: null });
            })
            .catch((error) => {
                console.error('Error cargando alineaciones:', error);
                if (!cancelled) setState({ lineups: {}, loading: false, error });
            });
        return () => { cancelled = true; };
    }, [leagueId, seasonId]);

    return state;
}
