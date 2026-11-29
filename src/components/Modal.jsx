import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from './icons';

const WIDTHS = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    '3xl': 'max-w-3xl',
    '4xl': 'max-w-4xl',
};

/**
 * Ventana modal accesible: se cierra con Esc o tocando fuera, bloquea el scroll
 * del fondo, devuelve el foco al cerrar y en móvil sube desde abajo.
 */
export default function Modal({ isOpen, onClose, title, icon, children, footer, size = 'lg', closeOnBackdrop = true }) {
    const titleId = useId();
    const panelRef = useRef(null);
    // Ref para no reejecutar el efecto (y robar el foco) cada vez que el padre
    // pasa una función onClose nueva.
    const onCloseRef = useRef(onClose);
    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    useEffect(() => {
        if (!isOpen) return undefined;
        const previouslyFocused = document.activeElement;
        const onKey = (event) => {
            if (event.key === 'Escape') onCloseRef.current?.();
        };
        document.addEventListener('keydown', onKey);
        const { overflow } = document.body.style;
        document.body.style.overflow = 'hidden';
        // Foco en el panel para lectores de pantalla y teclado.
        requestAnimationFrame(() => panelRef.current?.focus());
        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = overflow;
            if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
        };
    }, [isOpen]);

    if (!isOpen) return null;

    return createPortal(
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4">
            <div
                className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
                aria-hidden="true"
                onClick={closeOnBackdrop ? onClose : undefined}
            />
            <div
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={title ? titleId : undefined}
                tabIndex={-1}
                className={`relative w-full ${WIDTHS[size] || WIDTHS.lg} bg-surface border border-line shadow-2xl rounded-t-3xl sm:rounded-2xl flex flex-col max-h-[92vh] sm:max-h-[88vh] focus:outline-none`}
            >
                {(title || onClose) && (
                    <div className="flex items-center gap-3 px-5 sm:px-6 pt-5 pb-4 border-b">
                        {icon && <span className="grid place-items-center w-10 h-10 rounded-xl bg-brand-soft text-brand-text flex-none">{icon}</span>}
                        {title && <h2 id={titleId} className="heading text-2xl flex-1 min-w-0 truncate">{title}</h2>}
                        {onClose && (
                            <button type="button" onClick={onClose} className="icon-btn -mr-2 ml-auto" aria-label="Cerrar">
                                <X size={22} />
                            </button>
                        )}
                    </div>
                )}
                <div className="overflow-y-auto px-5 sm:px-6 py-5 flex-1">{children}</div>
                {footer && <div className="px-5 sm:px-6 py-4 border-t flex flex-wrap justify-end gap-2">{footer}</div>}
            </div>
        </div>,
        document.body,
    );
}
