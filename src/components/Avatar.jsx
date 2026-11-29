import React, { useState } from 'react';

const SIZES = {
    xs: 'w-6 h-6 text-[10px]',
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-14 h-14 text-lg',
    xl: 'w-24 h-24 text-3xl',
    '2xl': 'w-28 h-28 text-4xl',
};

// Colores de equipo para avatares sin foto: siempre el mismo para el mismo nombre.
const PALETTE = ['#E23A4E', '#3B6FE0', '#0FA37F', '#C8771A', '#8A5CF6', '#0E8FA3', '#D9467A', '#5B7A1E', '#B4502B', '#4F5D75'];

function colorFor(name = '') {
    let hash = 0;
    for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
    return PALETTE[hash % PALETTE.length];
}

function initialsOf(name = '') {
    const words = String(name).trim().split(/[\s._-]+/).filter(Boolean);
    if (words.length === 0) return '?';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
}

/**
 * Avatar con foto o, si no hay (o falla), iniciales sobre un color estable.
 * Sustituye al servicio externo ui-avatars.com: no envía nombres a terceros.
 */
export default function Avatar({ src, name = '', size = 'md', className = '', ring }) {
    const [failed, setFailed] = useState(false);
    const sizeClass = SIZES[size] || SIZES.md;
    const ringStyle = ring ? { boxShadow: `0 0 0 3px ${ring}` } : undefined;

    if (src && !failed) {
        return (
            <img
                src={src}
                alt=""
                loading="lazy"
                onError={() => setFailed(true)}
                className={`${sizeClass} rounded-full object-cover flex-none bg-surface-3 ${className}`}
                style={ringStyle}
            />
        );
    }

    return (
        <span
            aria-hidden="true"
            className={`${sizeClass} rounded-full flex-none inline-flex items-center justify-center font-bold text-white select-none ${className}`}
            style={{ backgroundColor: colorFor(name), ...ringStyle }}
        >
            {initialsOf(name)}
        </span>
    );
}
