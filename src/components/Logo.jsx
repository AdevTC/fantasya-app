import React from 'react';
import { Link } from 'react-router-dom';
import BrandMark from './BrandMark';

/** Marca de Fantasya: símbolo + nombre, enlazada al inicio. */
export default function Logo({ to = '/dashboard', compact = false, className = '' }) {
    return (
        <Link to={to} className={`inline-flex items-center gap-2.5 text-fg ${className}`} aria-label="Fantasya, ir al inicio">
            <BrandMark size={36} />
            {!compact && (
                <span className="font-display font-bold uppercase text-2xl tracking-wide leading-none">Fantasya</span>
            )}
        </Link>
    );
}
