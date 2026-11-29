import React from 'react';
import { Award, DollarSign, TrendingUp, Shield, BarChart2, Star, Flame, ThumbsDown, UserCheck, Sofa, ShoppingCart, Info } from './icons';

// Icono y tono de cada trofeo (clases literales para Tailwind).
const TROPHY_STYLE = {
    CHAMPION: { icon: Award, tone: 'bg-[#F7B937]/20 text-[#B8860B] dark:text-[#F7B937]' },
    RUNNER_UP: { icon: Award, tone: 'bg-[#B5BFD3]/25 text-[#5E6B84] dark:text-[#B5BFD3]' },
    THIRD_PLACE: { icon: Award, tone: 'bg-[#DB9562]/20 text-[#9C5420] dark:text-[#DB9562]' },
    TOP_SCORER: { icon: Star, tone: 'bg-gold/15 text-gold' },
    MARKET_KING: { icon: DollarSign, tone: 'bg-up/15 text-up' },
    LEAGUE_SHARK: { icon: TrendingUp, tone: 'bg-cyan/15 text-cyan' },
    MOST_WINS: { icon: Award, tone: 'bg-brand-soft text-brand-text' },
    MOST_PODIUMS: { icon: Award, tone: 'bg-brand-soft text-brand-text' },
    MOST_REGULAR: { icon: Shield, tone: 'bg-cyan/15 text-cyan' },
    LANTERN_ROUGE: { icon: Award, tone: 'bg-down/15 text-down' },
    STONE_HAND: { icon: ThumbsDown, tone: 'bg-surface-3 text-muted' },
    CAPTAIN_FANTASTIC: { icon: UserCheck, tone: 'bg-gold/15 text-gold' },
    GOLDEN_BENCH: { icon: Sofa, tone: 'bg-gold/15 text-gold' },
    SPECULATOR: { icon: ShoppingCart, tone: 'bg-cyan/15 text-cyan' },
    GALACTIC_SIGNING: { icon: Star, tone: 'bg-brand-soft text-brand-text' },
    COMEBACK_KING: { icon: TrendingUp, tone: 'bg-up/15 text-up' },
    STREAK_MASTER: { icon: Flame, tone: 'bg-down/15 text-down' },
};

/** Insignia de un trofeo con su descripción al pasar el ratón. */
const Trophy = ({ achievement, onInfoClick, compact = false }) => {
    const { name, description, wins } = achievement;
    const style = TROPHY_STYLE[achievement.trophyId] || { icon: BarChart2, tone: 'bg-surface-3 text-muted' };

    return (
        <div className="relative group flex flex-col items-center text-center">
            {onInfoClick && (
                <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onInfoClick(); }}
                    className="absolute -top-1.5 -right-1.5 w-6 h-6 grid place-items-center rounded-full bg-surface-3 text-muted hover:text-fg z-10"
                    aria-label={`Detalles de ${name}`}
                >
                    <Info size={12} />
                </button>
            )}
            <span className={`grid place-items-center w-14 h-14 rounded-2xl ${style.tone}`} aria-hidden="true">
                {React.createElement(style.icon, { size: 28 })}
            </span>
            {!compact && <p className="text-xs font-bold mt-1.5 text-fg leading-tight">{name}</p>}

            <div role="tooltip" className="absolute bottom-full mb-2 w-56 p-2.5 rounded-xl bg-[#111729] text-white text-xs text-left shadow-xl border border-white/10 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-20">
                <p className="font-bold">{name}</p>
                {description && <p className="text-white/70 mt-0.5">{description}</p>}
                {wins && wins.length > 0 && (
                    <div className="mt-2 border-t border-white/10 pt-1.5 space-y-0.5">
                        {wins.map((win, index) => (
                            <p key={index} className="text-white/60">{win.leagueName} · {win.seasonName}</p>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

export default Trophy;
