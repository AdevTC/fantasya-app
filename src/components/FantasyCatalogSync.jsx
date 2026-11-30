import React, { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { fantasyCatalogEnabled } from '../config/capabilities';
import { isUsingEmulators } from '../config/firebase';
import { getFantasyCatalogStatus, syncFantasyCatalog } from '../services/admin-api';
import { invalidatePlayersCatalog } from '../services/players';
import { RefreshCw, SoccerBall, AlertTriangle, CheckCircle2 } from './icons';
import { fmt } from '../utils/format';

const formatDate = (millis) => (millis
    ? new Date(millis).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : 'nunca');

/** Panel del superadmin para traer el catálogo desde LaLiga Fantasy. */
export default function FantasyCatalogSync({ onSynced }) {
    const [status, setStatus] = useState(null);
    const [running, setRunning] = useState(false);

    const loadStatus = useCallback(async () => {
        if (!fantasyCatalogEnabled) return;
        try {
            setStatus(await getFantasyCatalogStatus());
        } catch (error) {
            console.error('Error leyendo el estado de la sincronización:', error);
        }
    }, []);

    useEffect(() => { loadStatus(); }, [loadStatus]);

    const run = async (source) => {
        setRunning(true);
        const loadingToast = toast.loading(source === 'live' ? 'Trayendo jugadores de LaLiga Fantasy…' : 'Cargando la muestra local…');
        try {
            const result = await syncFantasyCatalog(source);
            invalidatePlayersCatalog();
            toast.success(result.message, { id: loadingToast });
            onSynced?.();
        } catch (error) {
            console.error('Error sincronizando el catálogo:', error);
            toast.error(error.message || 'No se pudo sincronizar.', { id: loadingToast });
        } finally {
            setRunning(false);
            loadStatus();
        }
    };

    return (
        <section className="card p-5 space-y-4">
            <div className="flex flex-wrap items-start gap-3">
                <span className="grid place-items-center w-11 h-11 rounded-xl bg-brand-soft text-brand-text flex-none"><SoccerBall size={22} /></span>
                <div className="flex-1 min-w-[14rem]">
                    <h2 className="heading text-xl">Jugadores de LaLiga Fantasy</h2>
                    <p className="text-sm text-muted mt-0.5">
                        Trae todos los jugadores de la temporada con foto, equipo y escudo, estado (lesión, sanción, duda), valor de mercado y puntos.
                        Los jugadores que añadiste a mano se conservan y, si nombre, equipo y posición encajan sin dudas, se completan con estos datos.
                        Los que no se unan solos se pueden vincular desde Alta y edición.
                    </p>
                </div>
            </div>

            {!fantasyCatalogEnabled ? (
                <p className="sub p-3 text-sm text-muted">
                    Se activará cuando estén desplegadas las funciones del catálogo.
                </p>
            ) : (
                <>
                    {status && (
                        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                            <div className="sub p-3"><dt className="eyebrow">Última vez</dt><dd className="font-semibold text-fg mt-1">{formatDate(status.lastSync)}</dd></div>
                            <div className="sub p-3"><dt className="eyebrow">En el catálogo</dt><dd className="num text-lg text-fg mt-0.5">{fmt(status.catalogCount)}</dd></div>
                            <div className="sub p-3"><dt className="eyebrow">Nuevos</dt><dd className="num text-lg text-fg mt-0.5">{fmt(status.created)}</dd></div>
                            <div className="sub p-3"><dt className="eyebrow">Unidos a manuales</dt><dd className="num text-lg text-fg mt-0.5">{fmt((status.matchedByName || 0) + (status.mergedDuplicates || 0))}</dd></div>
                        </dl>
                    )}
                    {status?.status === 'error' && (
                        <p role="alert" className="flex items-start gap-2 text-sm text-down"><AlertTriangle size={18} className="flex-none mt-0.5" /> {status.lastError}</p>
                    )}
                    {status?.status === 'completed' && (
                        <p className="flex items-center gap-2 text-sm text-up"><CheckCircle2 size={18} /> Catálogo al día con la última sincronización.</p>
                    )}
                    <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => run('live')} disabled={running} className="btn-primary">
                            <RefreshCw size={18} className={running ? 'animate-spin' : ''} /> Sincronizar ahora
                        </button>
                        {isUsingEmulators && (
                            <button type="button" onClick={() => run('fixture')} disabled={running} className="btn-ghost">
                                Probar con datos de ejemplo
                            </button>
                        )}
                    </div>
                </>
            )}
        </section>
    );
}
