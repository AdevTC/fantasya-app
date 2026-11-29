import React from 'react';
import { isUsingEmulators } from '../config/firebase';

export default function EnvironmentBanner() {
  if (!isUsingEmulators) return null;

  return (
    <div
      role="status"
      className="pointer-events-none fixed top-1 left-1/2 -translate-x-1/2 z-[100] rounded-full bg-gold px-2.5 py-0.5 text-[10px] font-bold text-[#241700] opacity-90 shadow"
    >
      Firebase local · demo-fantasya
    </div>
  );
}
