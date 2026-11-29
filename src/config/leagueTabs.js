// Pestañas de una liga y sus vistas internas. Las usan la página de la liga y
// el buscador rápido, así que los enlaces de los dos siempre coinciden.

export const LEAGUE_TABS = [
    { id: 'clasificacion', label: 'Clasificación', keywords: 'tabla puntos posiciones ranking' },
    { id: 'jornadas', label: 'Jornadas', keywords: 'resultados puntuaciones semana' },
    { id: 'mi-equipo', label: 'Mi equipo', memberOnly: true, keywords: 'alineacion plantilla once' },
    { id: 'mercado', label: 'Mercado', memberOnly: true, keywords: 'fichajes compras ventas traspasos' },
    { id: 'estadisticas', label: 'Estadísticas', keywords: 'graficas datos records' },
    { id: 'palmares', label: 'Palmarés', keywords: 'trofeos titulos historial' },
    { id: 'admin', label: 'Admin', adminOnly: true, keywords: 'administrar ajustes gestionar' },
];

// Nombres antiguos de pestañas que pueden venir en enlaces guardados.
export const LEAGUE_TAB_ALIASES = { fichajes: 'mercado', retos: 'palmares', 'salon-de-la-fama': 'palmares' };

export const JORNADAS_VIEWS = [
    { id: 'resultados', label: 'Resultados' },
    { id: 'porra', label: 'Hacer porra', keywords: 'pronosticos apuestas quiniela' },
    { id: 'porras', label: 'Porras enviadas' },
    { id: 'historial', label: 'Historial' },
];

export const PALMARES_VIEWS = [
    { id: 'retos', label: 'Retos', keywords: 'desafios' },
    { id: 'fama', label: 'Salón de la fama', keywords: 'hall of fame campeones' },
];

/** Enlace a una pestaña (y vista) de una temporada concreta. */
export function leagueHref(leagueId, seasonId, tab, view) {
    const params = new URLSearchParams();
    if (seasonId) params.set('season', seasonId);
    if (tab && tab !== 'clasificacion') params.set('tab', tab);
    if (view) params.set('vista', view);
    const qs = params.toString();
    return `/league/${leagueId}${qs ? `?${qs}` : ''}`;
}
