import React from 'react';

/** Estado vacío: icono, título, texto y acción opcional. */
export default function EmptyState({ icon, title, description, action, className = '' }) {
    return (
        <div className={`card px-6 py-12 text-center flex flex-col items-center gap-3 ${className}`}>
            {icon && (
                <span className="grid place-items-center w-14 h-14 rounded-2xl bg-surface-2 text-muted">
                    {React.createElement(icon, { size: 28 })}
                </span>
            )}
            {title && <h3 className="heading text-2xl">{title}</h3>}
            {description && <p className="text-muted max-w-md">{description}</p>}
            {action && <div className="mt-2">{action}</div>}
        </div>
    );
}
