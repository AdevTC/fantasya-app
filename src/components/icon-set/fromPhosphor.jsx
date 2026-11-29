import { forwardRef } from 'react';

/**
 * Adapta un icono de Phosphor a las props que usaba la app con lucide-react:
 *   - size: 24 px por defecto.
 *   - fill="currentColor" (o una clase fill-*): icono relleno (weight="fill").
 *   - strokeWidth >= 2.5: trazo grueso (weight="bold").
 */
const FILL_CLASS = /(^|\s)fill-(?!none\b)/;

export function fromPhosphor(PhosphorIcon, name) {
    const Wrapped = forwardRef(function FantasyaIcon(
        // eslint-disable-next-line no-unused-vars -- props de lucide que Phosphor no acepta
        { size = 24, fill, strokeWidth, absoluteStrokeWidth, weight, className, ...rest },
        ref,
    ) {
        const filled = (fill && fill !== 'none') || FILL_CLASS.test(className || '');
        const resolvedWeight = weight
            ?? (filled ? 'fill' : Number(strokeWidth) >= 2.5 ? 'bold' : 'regular');
        return (
            <PhosphorIcon
                ref={ref}
                size={size}
                weight={resolvedWeight}
                className={className}
                aria-hidden={rest['aria-label'] ? undefined : true}
                {...rest}
            />
        );
    });
    Wrapped.displayName = name;
    return Wrapped;
}
