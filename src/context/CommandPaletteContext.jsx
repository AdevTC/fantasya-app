import React, { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

// El buscador va en su propio archivo; se precarga cuando el navegador está
// ocioso para que al pulsar Ctrl+K no se pierdan las primeras letras.
const loadPalette = () => import('../components/CommandPalette');
const CommandPalette = lazy(loadPalette);

const CommandPaletteContext = createContext({ open: () => {}, available: false });

// eslint-disable-next-line react-refresh/only-export-components -- hook del propio contexto
export const useCommandPalette = () => useContext(CommandPaletteContext);

function isTypingTarget(target) {
    if (!(target instanceof HTMLElement)) return false;
    return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/** Atajo de teclado que muestra la interfaz: ⌘K en Mac, Ctrl K en el resto. */
// eslint-disable-next-line react-refresh/only-export-components -- utilidad pequeña del mismo módulo
export const paletteShortcut = typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.userAgentData?.platform || navigator.platform || '')
    ? '⌘K'
    : 'Ctrl K';

/**
 * Buscador rápido para toda la app. Se abre con Ctrl+K / ⌘K, con "/" o desde
 * los botones de búsqueda de la navegación.
 */
export function CommandPaletteProvider({ children }) {
    const { user, profile } = useAuth();
    const available = Boolean(user && profile);
    const [isOpen, setIsOpen] = useState(false);
    const location = useLocation();

    // Si se cambia de página (atrás/adelante del navegador), el buscador se cierra.
    useEffect(() => { setIsOpen(false); }, [location.key]);

    useEffect(() => {
        if (!available) return undefined;
        const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500));
        const cancel = window.cancelIdleCallback || clearTimeout;
        const handle = idle(() => { loadPalette().catch(() => {}); });
        return () => cancel(handle);
    }, [available]);

    useEffect(() => {
        if (!available) {
            setIsOpen(false);
            return undefined;
        }
        const onKey = (event) => {
            if ((event.key === 'k' || event.key === 'K') && (event.metaKey || event.ctrlKey) && !event.altKey) {
                event.preventDefault();
                setIsOpen((value) => !value);
            } else if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey && !isTypingTarget(event.target)) {
                event.preventDefault();
                setIsOpen(true);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [available]);

    const open = useCallback(() => setIsOpen(true), []);
    const close = useCallback(() => setIsOpen(false), []);
    const value = useMemo(() => ({ open, available }), [open, available]);

    return (
        <CommandPaletteContext.Provider value={value}>
            {children}
            {available && isOpen && (
                <Suspense fallback={null}>
                    <CommandPalette onClose={close} />
                </Suspense>
            )}
        </CommandPaletteContext.Provider>
    );
}
