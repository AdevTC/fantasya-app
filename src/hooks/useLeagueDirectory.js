import { useEffect, useState } from 'react';
import { subscribeLeagueDirectory } from '../services/leagueDirectory';

const IDLE = { entries: [], loading: false, error: null };

/**
 * Ligas y temporadas de toda la app ({ entries, loading, error }).
 * Con `enabled = false` no lee nada (p. ej. el buscador mientras está cerrado).
 */
export function useLeagueDirectory(enabled = true) {
    const [state, setState] = useState(enabled ? { ...IDLE, loading: true } : IDLE);

    useEffect(() => {
        if (!enabled) return undefined;
        return subscribeLeagueDirectory(setState);
    }, [enabled]);

    return enabled ? state : IDLE;
}
