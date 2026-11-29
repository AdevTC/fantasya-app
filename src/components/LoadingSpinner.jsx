import React from 'react';
import { LoaderCircle } from './icons';

export default function LoadingSpinner({ text = 'Cargando...', fullScreen = false }) {
    if (fullScreen) {
        return (
            <div className="min-h-[100dvh] grid place-items-center bg-canvas" role="status" aria-live="polite">
                <div className="flex flex-col items-center gap-4">
                    <span className="grid place-items-center w-12 h-12 rounded-xl bg-brand text-white font-display font-bold text-3xl leading-none animate-pulse" aria-hidden="true">F</span>
                    <span className="sr-only">{text}</span>
                </div>
            </div>
        );
    }

    return (
        <div className="flex items-center justify-center gap-2.5 p-8 text-muted" role="status" aria-live="polite">
            <LoaderCircle className="animate-spin text-brand" size={22} />
            <span className="text-sm">{text}</span>
        </div>
    );
}
