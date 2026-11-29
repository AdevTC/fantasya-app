import React from 'react';
import { LoaderCircle } from './icons';

export default function LoadingSpinner({ text = 'Cargando...', fullScreen = false }) {
    if (fullScreen) {
        return (
            <div className="flex items-center justify-center min-h-screen bg-canvas">
                <div className="flex flex-col items-center gap-4">
                    <LoaderCircle className="animate-spin text-brand" size={48} />
                    <p className="text-lg text-muted font-semibold">{text}</p>
                </div>
            </div>
        );
    }

    return (
        <div className="flex items-center justify-center p-8">
            <div className="flex items-center gap-3">
                <LoaderCircle className="animate-spin text-brand" size={24} />
                <p className="text-md text-muted">{text}</p>
            </div>
        </div>
    );
}