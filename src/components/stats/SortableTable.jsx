import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronsUpDown } from '../icons';

const ALIGN = { left: 'text-left', center: 'text-center', right: 'text-right' };
const JUSTIFY = { left: 'justify-start', center: 'justify-center', right: 'justify-end' };

function compare(a, b) {
    const emptyA = a === null || a === undefined || Number.isNaN(a);
    const emptyB = b === null || b === undefined || Number.isNaN(b);
    if (emptyA || emptyB) return emptyA === emptyB ? 0 : emptyA ? 1 : -1;
    if (typeof a === 'string' || typeof b === 'string') return String(a).localeCompare(String(b), 'es', { sensitivity: 'base' });
    return a - b;
}

/**
 * Tabla con columnas ordenables. Cada columna:
 * { key, label, title?, align?, value?(row), render?(row), sortable?, firstDir?, className? }
 * - `value` da el valor para ordenar (por defecto row[key]).
 * - Los vacíos (null/undefined) siempre van al final.
 * - `firstDir` es el orden del primer clic ('desc' por defecto; 'asc' donde
 *   menos es mejor, como la posición media).
 */
export default function SortableTable({ columns, rows, rowKey = (row) => row.uid, initialSort, caption, stickyFirst = true }) {
    const [sort, setSort] = useState(initialSort || { key: columns[1]?.key, dir: 'desc' });

    const sorted = useMemo(() => {
        const column = columns.find((c) => c.key === sort.key);
        if (!column) return rows;
        const valueOf = column.value || ((row) => row[column.key]);
        const factor = sort.dir === 'asc' ? 1 : -1;
        return [...rows].sort((a, b) => {
            const va = valueOf(a);
            const vb = valueOf(b);
            const emptyA = va === null || va === undefined;
            const emptyB = vb === null || vb === undefined;
            if (emptyA || emptyB) return compare(va, vb);
            return compare(va, vb) * factor;
        });
    }, [rows, columns, sort]);

    const toggle = (column) => {
        if (column.sortable === false) return;
        setSort((current) => (current.key === column.key
            ? { key: column.key, dir: current.dir === 'asc' ? 'desc' : 'asc' }
            : { key: column.key, dir: column.firstDir || 'desc' }));
    };

    return (
        <div className="overflow-x-auto">
            <table className="w-full text-sm">
                {caption && <caption className="sr-only">{caption}</caption>}
                <thead>
                    <tr className="border-b bg-surface-2/60">
                        {columns.map((column, index) => {
                            const align = column.align || (index === 0 ? 'left' : 'center');
                            const active = sort.key === column.key;
                            const sticky = stickyFirst && index === 0 ? 'sticky left-0 z-10 bg-surface-2' : '';
                            return (
                                <th
                                    key={column.key}
                                    scope="col"
                                    aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                                    className={`px-3 py-2.5 eyebrow whitespace-nowrap ${ALIGN[align]} ${sticky}`}
                                    title={column.title}
                                >
                                    {column.sortable === false ? column.label : (
                                        <button type="button" onClick={() => toggle(column)} className={`inline-flex items-center gap-1 w-full ${JUSTIFY[align]} hover:text-fg ${active ? 'text-fg' : ''}`}>
                                            {column.label}
                                            {active
                                                ? (sort.dir === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />)
                                                : <ChevronsUpDown size={13} className="text-subtle" />}
                                        </button>
                                    )}
                                </th>
                            );
                        })}
                    </tr>
                </thead>
                <tbody className="divide-y">
                    {sorted.map((row) => (
                        <tr key={rowKey(row)} className="group hover:bg-surface-2/70">
                            {columns.map((column, index) => {
                                const align = column.align || (index === 0 ? 'left' : 'center');
                                const sticky = stickyFirst && index === 0 ? 'sticky left-0 z-10 bg-surface group-hover:bg-surface-2' : '';
                                return (
                                    <td key={column.key} className={`px-3 py-2.5 whitespace-nowrap ${ALIGN[align]} ${index > 0 ? 'num' : ''} ${sticky} ${column.className || ''}`}>
                                        {column.render ? column.render(row) : (row[column.key] ?? '—')}
                                    </td>
                                );
                            })}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
