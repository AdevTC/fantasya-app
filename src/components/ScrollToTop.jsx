import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/** Vuelve arriba al cambiar de pantalla (no al cambiar solo la query). */
export default function ScrollToTop() {
    const { pathname } = useLocation();
    useEffect(() => {
        window.scrollTo(0, 0);
    }, [pathname]);
    return null;
}
