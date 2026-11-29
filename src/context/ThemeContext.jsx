import React, { createContext, useState, useEffect, useContext, useCallback } from 'react';

const ThemeContext = createContext();

// eslint-disable-next-line react-refresh/only-export-components -- hook del propio contexto
export const useTheme = () => useContext(ThemeContext);

const STORAGE_KEY = 'theme';

function readStoredTheme() {
    try {
        const value = localStorage.getItem(STORAGE_KEY);
        return value === 'light' || value === 'dark' ? value : null;
    } catch {
        return null;
    }
}

function systemTheme() {
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/**
 * Tema de la app. Si el usuario no ha elegido, sigue al sistema operativo y
 * cambia en vivo cuando el sistema cambia. Al pulsar el botón, la elección
 * se guarda y pasa a mandar sobre la del sistema.
 * La API ({ theme, toggleTheme }) es la misma que antes.
 */
export const ThemeProvider = ({ children }) => {
    const [preference, setPreference] = useState(readStoredTheme);
    const [system, setSystem] = useState(systemTheme);
    const theme = preference ?? system;

    useEffect(() => {
        const media = window.matchMedia?.('(prefers-color-scheme: dark)');
        if (!media) return undefined;
        const onChange = (event) => setSystem(event.matches ? 'dark' : 'light');
        media.addEventListener('change', onChange);
        return () => media.removeEventListener('change', onChange);
    }, []);

    useEffect(() => {
        const root = window.document.documentElement;
        root.classList.toggle('dark', theme === 'dark');
        root.classList.remove('light');
    }, [theme]);

    const toggleTheme = useCallback(() => {
        const next = theme === 'light' ? 'dark' : 'light';
        setPreference(next);
        try {
            localStorage.setItem(STORAGE_KEY, next);
        } catch {
            // Sin almacenamiento: el cambio dura hasta recargar.
        }
    }, [theme]);

    return (
        <ThemeContext.Provider value={{ theme, toggleTheme }}>
            {children}
        </ThemeContext.Provider>
    );
};
