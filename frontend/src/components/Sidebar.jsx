import React from 'react';
import { NavLink } from 'react-router-dom';
import { Home, Settings, LineChart, Activity } from 'lucide-react';

export default function Sidebar() {
  const links = [
    { name: 'Dashboard', path: '/', icon: <Home size={20} /> },
    { name: 'Strategy Builder', path: '/strategy', icon: <Settings size={20} /> },
    { name: 'Backtest Results', path: '/backtest', icon: <LineChart size={20} /> },
    { name: 'Paper Trading', path: '/paper-trading', icon: <Activity size={20} /> },
  ];

  return (
    <aside className="w-64 bg-bgSecondary border-r border-borderDim flex flex-col h-full relative z-20">
      <div className="p-6 border-b border-borderDim flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-accentBlue to-accentCyan flex items-center justify-center font-bold">
          R
        </div>
        <div>
          <h1 className="font-bold text-sm tracking-wide">Regime Engine</h1>
          <p className="text-xs text-textMuted">Platform v1.0</p>
        </div>
      </div>
      <nav className="flex-1 p-4 space-y-2">
        {links.map((link) => (
          <NavLink
            key={link.name}
            to={link.path}
            className={({ isActive }) =>
              `flex items-center gap-3 px-4 py-3 rounded-xl transition-all font-medium text-sm ${
                isActive
                  ? 'bg-accentBlue/10 text-accentBlue border border-accentBlue/20'
                  : 'text-textSecondary hover:text-textPrimary hover:bg-white/5 border border-transparent'
              }`
            }
          >
            {link.icon}
            {link.name}
          </NavLink>
        ))}
      </nav>
      <div className="p-4 border-t border-borderDim">
        <div className="flex items-center gap-2 p-2 px-3 rounded-full bg-accentGreen/10 border border-accentGreen/20 w-max cursor-pointer">
          <div className="w-2 h-2 rounded-full bg-accentGreen animate-pulse" />
          <span className="text-xs font-semibold text-accentGreen uppercase tracking-wider">System Online</span>
        </div>
      </div>
    </aside>
  );
}
