import { useEffect } from 'react';

const APP_NAME = 'Fantasya';

/**
 * Título de la pestaña del navegador ("Clasificación · Liga X · Fantasya").
 * Ayuda a distinguir pestañas y entradas del historial. Las partes vacías se omiten.
 */
export function usePageTitle(...parts) {
    const title = [...parts.filter(Boolean), APP_NAME].join(' · ');
    useEffect(() => {
        document.title = title;
    }, [title]);
}
