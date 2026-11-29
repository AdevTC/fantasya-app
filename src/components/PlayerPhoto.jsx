import React, { useState } from 'react';

function initialsOf(name = '') {
    const words = name.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return '?';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

/**
 * Foto de un jugador (`photoUrl` del catálogo). Si no tiene o la imagen falla,
 * muestra sus iniciales, así las listas no cambian de forma con o sin fotos.
 */
export default function PlayerPhoto({ player, size = 40, className = '' }) {
    const [failedSrc, setFailedSrc] = useState(null);
    const src = player?.photoUrl;
    const box = { width: size, height: size };

    if (src && failedSrc !== src) {
        return (
            <img
                src={src}
                alt=""
                loading="lazy"
                decoding="async"
                onError={() => setFailedSrc(src)}
                style={box}
                className={`rounded-full object-cover object-top bg-surface-3 flex-none ${className}`}
            />
        );
    }

    return (
        <span
            aria-hidden="true"
            style={{ ...box, fontSize: Math.max(10, Math.round(size * 0.36)) }}
            className={`rounded-full grid place-items-center bg-surface-3 text-muted font-bold flex-none select-none ${className}`}
        >
            {initialsOf(player?.name)}
        </span>
    );
}
