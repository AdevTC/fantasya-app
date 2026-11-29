import React from 'react';
import { Link } from 'react-router-dom';

/** Marca de Fantasya: monograma + nombre. */
export default function Logo({ to = '/dashboard', compact = false, className = '' }) {
    return (
        <Link to={to} className={`inline-flex items-center gap-2.5 text-fg ${className}`} aria-label="Fantasya, ir al inicio">
            <span className="grid place-items-center w-9 h-9 rounded-[10px] bg-brand text-white font-display font-bold text-[22px] leading-none">
                F
            </span>
            {!compact && (
                <span className="font-display font-bold uppercase text-2xl tracking-wide leading-none">Fantasya</span>
            )}
        </Link>
    );
}
