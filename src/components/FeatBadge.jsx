import React from 'react';
import { Flame, ArrowUp, Zap, Crown, Gem, Shield } from './icons';

const FEAT_STYLE = {
    RACHA_IMPARABLE: { icon: Flame, tone: 'bg-down/15 text-down' },
    REY_DE_LA_REMONTADA: { icon: ArrowUp, tone: 'bg-up/15 text-up' },
    DOMINIO_ABSOLUTO: { icon: Crown, tone: 'bg-gold/15 text-gold' },
    FICHAJE_GALACTICO: { icon: Gem, tone: 'bg-cyan/15 text-cyan' },
    OJO_DE_HALCON: { icon: Zap, tone: 'bg-brand-soft text-brand-text' },
};

/** Insignia de un reto de jornada conseguido; al pulsarla abre el detalle. */
export default function FeatBadge({ feat, onInfoClick }) {
    if (!feat.instances || feat.instances.length === 0) return null;

    const first = feat.instances[0];
    const style = FEAT_STYLE[feat.id] || { icon: Shield, tone: 'bg-surface-3 text-muted' };
    const count = feat.instances.length;

    return (
        <button
            type="button"
            onClick={onInfoClick}
            className="relative flex flex-col items-center text-center gap-1.5 rounded-xl p-1 hover:bg-surface-2 transition-colors"
            title={first.description || first.challengeTitle}
        >
            <span className={`grid place-items-center w-14 h-14 rounded-2xl ${style.tone}`} aria-hidden="true">
                {React.createElement(style.icon, { size: 28 })}
            </span>
            {count > 1 && (
                <span className="absolute top-0 right-1 pill pill-muted !px-1.5 !py-0 text-[10px]">x{count}</span>
            )}
            <span className="text-xs font-bold text-fg leading-tight line-clamp-2">{first.challengeTitle}</span>
        </button>
    );
}
