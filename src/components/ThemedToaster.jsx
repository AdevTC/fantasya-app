import React from 'react';
import { Toaster } from 'react-hot-toast';

// Los colores salen de los tokens CSS, así que siguen al tema sin re-renderizar.
export default function ThemedToaster() {
    return (
        <Toaster
            position="top-center"
            reverseOrder={false}
            toastOptions={{
                success: {
                    duration: 3000,
                    iconTheme: {
                        primary: 'rgb(var(--c-up))',
                        secondary: 'rgb(var(--c-surface))',
                    },
                },
                error: {
                    duration: 5000,
                    iconTheme: {
                        primary: 'rgb(var(--c-down))',
                        secondary: 'rgb(var(--c-surface))',
                    },
                },
                style: {
                    background: 'rgb(var(--c-surface))',
                    color: 'rgb(var(--c-fg))',
                    border: '1px solid rgb(var(--c-line))',
                    borderRadius: '14px',
                    fontWeight: 600,
                },
            }}
        />
    );
}
