import React from 'react';

/**
 * Símbolo de Fantasya: una F hecha con las barras de una clasificación
 * (la última acaba en balón). La loseta usa el color de marca del tema activo.
 * Misma geometría que public/favicon.svg y los iconos de la app.
 */
export default function BrandMark({ size = 36, className = '', title }) {
    return (
        <svg
            viewBox="0 0 48 48"
            width={size}
            height={size}
            className={`flex-none text-brand ${className}`}
            role={title ? 'img' : undefined}
            aria-label={title}
            aria-hidden={title ? undefined : 'true'}
        >
            <rect width="48" height="48" rx="12" fill="currentColor" />
            <g fill="#fff">
                <rect x="11.5" y="11" width="7" height="26" rx="3.5" />
                <rect x="21.5" y="11" width="15" height="7" rx="3.5" />
                <rect x="21.5" y="20.5" width="10" height="7" rx="3.5" />
                <circle cx="25" cy="33.5" r="3.5" />
            </g>
        </svg>
    );
}
