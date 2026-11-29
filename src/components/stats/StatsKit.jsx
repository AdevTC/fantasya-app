import React from 'react';
import { Link } from 'react-router-dom';

// Piezas comunes de las pantallas de estadísticas.

/** Tarjeta con título, un control opcional a la derecha y el contenido. */
export function StatCard({ title, icon, action, description, children, flush = false }) {
    return (
        <section className="card overflow-hidden">
            <header className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 sm:px-5 pt-4 pb-3">
                <h3 className="heading text-lg flex items-center gap-2 flex-1 min-w-0">
                    {icon && <span className="text-brand-text flex-none">{React.createElement(icon, { size: 18 })}</span>}
                    <span className="truncate">{title}</span>
                </h3>
                {action}
                {description && <p className="basis-full text-sm text-muted -mt-1">{description}</p>}
            </header>
            <div className={flush ? '' : 'px-4 sm:px-5 pb-5'}>{children}</div>
        </section>
    );
}

/** Desplegable para elegir un equipo de la temporada. */
export function TeamSelect({ members, value, onChange, label, exclude, includeAll, className = 'max-w-[12rem]' }) {
    return (
        <select
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className={`input !w-auto !py-1.5 !pl-3 !pr-8 text-sm ${className}`}
            aria-label={label}
        >
            {includeAll && <option value="general">{includeAll}</option>}
            {Object.entries(members)
                .filter(([uid]) => uid !== exclude)
                .sort(([, a], [, b]) => (a.teamName || '').localeCompare(b.teamName || '', 'es'))
                .map(([uid, member]) => <option key={uid} value={uid}>{member.teamName || member.username}</option>)}
        </select>
    );
}

/** Nombre de equipo enlazado al perfil de su dueño. */
export function TeamLink({ row }) {
    if (!row.username) return <span className="font-semibold text-fg">{row.name}</span>;
    return <Link to={`/profile/${row.username}`} className="font-semibold text-fg hover:text-brand-text">{row.name}</Link>;
}

export function Empty({ children }) {
    return <p className="py-10 text-center text-sm text-muted">{children}</p>;
}
