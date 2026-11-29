// Formato de números y listas para la interfaz (es-ES).

/** Número con separador de miles y los decimales pedidos; "—" si no hay valor. */
export const fmt = (value, decimals = 0) => (value === null || value === undefined || Number.isNaN(value)
    ? '—'
    : Number(value).toLocaleString('es-ES', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }));

/** "Ana, Bea y Carla". */
export function joinNames(names) {
    if (!names?.length) return '—';
    if (names.length === 1) return names[0];
    return `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
}
