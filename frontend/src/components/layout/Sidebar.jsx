import React from 'react';
import { NavLink } from 'react-router-dom';
import { Boxes, Cpu, Layers, PlayCircle, FlaskConical, Crosshair, BookOpen } from 'lucide-react';

const NAV_ITEMS = [
  { label: 'Control Hub', icon: <Boxes size={20} />, path: '/' },
  { label: 'Environment Arrays', icon: <Cpu size={20} />, path: '/sessions' },
  { label: 'Execution Replay',  icon: <PlayCircle size={20} />, path: '/replay' },
  { label: 'Strategy Lab', icon: <Layers size={20} />, path: '/strategies' },
  { label: 'Backtest Engine',  icon: <FlaskConical size={20} />, path: '/backtest' },
  { label: 'Live Simulation', icon: <Crosshair size={20} />, path: '/paper-trading' },
  { label: 'Intelligence Log', icon: <BookOpen size={20} />, path: '/journal' },
];

export default function Sidebar() {
  return (
    <aside className="w-64 bg-bgSecondary border-r border-borderDim flex flex-col h-full relative z-20 shrink-0">
      {/* Logo */}
      <div className="p-6 border-b border-borderDim flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-accentBlue to-accentCyan flex items-center justify-center font-extrabold text-white text-sm shadow-lg shadow-accentBlue/30">
          R
        </div>
        <div>
          <h1 className="font-bold text-sm tracking-wide">Regime Engine</h1>
          <p className="text-xs text-textMuted">Platform v1.0</p>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map(({ label, path, icon: Icon }) => (
          <NavLink
            key={label}
            to={path}
            end={path === '/'}
            className={({ isActive }) =>
              `flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all text-sm font-medium border ${
                isActive
                  ? 'bg-accentBlue/10 text-accentBlue border-accentBlue/20'
                  : 'text-textSecondary hover:text-textPrimary hover:bg-white/5 border-transparent'
              }`
            }
          >
            {Icon}
            {label}
          </NavLink>
        ))}
      </nav>

      {/* Status */}
      <div className="p-4 border-t border-borderDim">
        <div className="flex items-center gap-2 px-3 py-2 rounded-full bg-accentGreen/10 border border-accentGreen/20 w-max">
          <span className="w-2 h-2 rounded-full bg-accentGreen animate-pulse" />
          <span className="text-xs font-semibold text-accentGreen uppercase tracking-wider">System Online</span>
        </div>
      </div>
    </aside>
  );
}
