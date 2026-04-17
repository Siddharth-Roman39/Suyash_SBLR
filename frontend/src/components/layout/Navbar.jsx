import React from 'react';
import { Bell, User } from 'lucide-react';

export default function Navbar() {
  return (
    <header className="h-14 px-6 border-b border-borderDim bg-bgSecondary/60 backdrop-blur-md flex items-center justify-between shrink-0 z-10">
      {/* App name */}
      <span className="text-sm font-semibold tracking-wide text-textSecondary">
        Systematic Regime-Aware Backtesting &amp; Live-Simulation
      </span>

      {/* Right controls */}
      <div className="flex items-center gap-3">
        <button className="p-2 rounded-lg text-textMuted hover:text-textPrimary hover:bg-white/5 transition-colors">
          <Bell size={18} />
        </button>
        <button className="w-8 h-8 rounded-full bg-accentBlue/20 border border-accentBlue/30 flex items-center justify-center text-accentBlue hover:bg-accentBlue/30 transition-colors">
          <User size={16} />
        </button>
      </div>
    </header>
  );
}
