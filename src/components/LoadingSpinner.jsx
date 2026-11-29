import React from 'react';
import { LoaderCircle } from './icons';
import BrandMark from './BrandMark';

export default function LoadingSpinner({ text = 'Cargando...', fullScreen = false }) {
    if (fullScreen) {
        return (
            <div className="min-h-[100dvh] grid place-items-center bg-canvas" role="status" aria-live="polite">
                <div className="flex flex-col items-center gap-4">
                    <BrandMark size={48} className="animate-pulse" />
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
