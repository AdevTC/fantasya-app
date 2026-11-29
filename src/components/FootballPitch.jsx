import React from 'react';
import PlayerSlot from './PlayerSlot';

/** Campo horizontal con las fichas colocadas según la formación. */
export default function FootballPitch({ formationLayout, lineup, onSlotClick, onSetCaptain, captainSlot, isEditable }) {
    const slots = [];
    if (formationLayout) {
        Object.keys(formationLayout).forEach((posType) => {
            formationLayout[posType].forEach((position, index) => {
                const slotId = `players-${posType}-${index}`;
                slots.push(
                    <PlayerSlot
                        key={slotId}
                        position={position}
                        player={lineup[slotId] || null}
                        onClick={() => onSlotClick(slotId)}
                        onSetCaptain={() => onSetCaptain(slotId)}
                        isCaptain={captainSlot === slotId}
                        isEditable={isEditable}
                    />,
                );
            });
        });
    }

    return (
        <div
            className="relative h-[600px] min-w-[680px] rounded-2xl overflow-hidden shadow-inner"
            style={{ background: 'repeating-linear-gradient(90deg, #0E3B2A 0 64px, #114431 64px 128px)' }}
        >
            <div aria-hidden="true" className="absolute inset-3 border-2 border-white/20 rounded-lg" />
            <div aria-hidden="true" className="absolute top-3 bottom-3 left-1/2 w-0.5 bg-white/20" />
            <div aria-hidden="true" className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-36 h-36 border-2 border-white/20 rounded-full" />
            <div aria-hidden="true" className="absolute top-1/2 left-3 -translate-y-1/2 w-20 h-44 border-2 border-l-0 border-white/20" />
            <div aria-hidden="true" className="absolute top-1/2 right-3 -translate-y-1/2 w-20 h-44 border-2 border-r-0 border-white/20" />
            {slots}
        </div>
    );
}
