import React from 'react';
import { ArrowRight, Activity, TrendingUp, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function Dashboard() {
  return (
    <div className="p-8 max-w-6xl mx-auto space-y-8">
      <header className="mb-10">
        <div className="inline-flex items-center gap-2 px-3 py-1 bg-accentBlue/10 border border-accentBlue/20 text-accentBlue rounded-full text-xs font-bold uppercase tracking-wider mb-4">
          <Activity size={14} /> System Ready
        </div>
        <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4 gradient-text">
          Systematic Regime-Aware<br/>Backtesting Environment
        </h1>
        <p className="text-textSecondary max-w-2xl text-lg leading-relaxed">
          Design, test, and analyze quantitative trading strategies across multiple market regimes with institutional-grade tools.
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="glass-card p-6 flex flex-col items-start glass-card-hover group">
          <div className="w-12 h-12 bg-accentPurple/10 border border-accentPurple/20 text-accentPurple rounded-xl flex items-center justify-center mb-6">
            <SettingsIcon />
          </div>
          <h2 className="text-xl font-bold mb-2">Build Strategy</h2>
          <p className="text-sm text-textSecondary mb-6 flex-1">Configure moving averages, RSI, or MACD parameters to construct your quantitative logic.</p>
          <Link to="/strategy" className="flex items-center gap-2 text-sm font-semibold text-accentPurple hover:text-white transition-colors">
            Get Started <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
          </Link>
        </div>

        <div className="glass-card p-6 flex flex-col items-start glass-card-hover group">
          <div className="w-12 h-12 bg-accentBlue/10 border border-accentBlue/20 text-accentBlue rounded-xl flex items-center justify-center mb-6">
            <TrendingUp />
          </div>
          <h2 className="text-xl font-bold mb-2">Run Backtest</h2>
          <p className="text-sm text-textSecondary mb-6 flex-1">Execute vectorized historical analysis with regime detection overlay.</p>
          <Link to="/backtest" className="flex items-center gap-2 text-sm font-semibold text-accentBlue hover:text-white transition-colors">
            View Analytics <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
          </Link>
        </div>

        <div className="glass-card p-6 flex flex-col items-start glass-card-hover group">
          <div className="w-12 h-12 bg-accentGreen/10 border border-accentGreen/20 text-accentGreen rounded-xl flex items-center justify-center mb-6">
            <Activity />
          </div>
          <h2 className="text-xl font-bold mb-2">Paper Trading</h2>
          <p className="text-sm text-textSecondary mb-6 flex-1">Simulate live market orders and track real-time portfolio P&L streams via WebSockets.</p>
          <Link to="/paper-trading" className="flex items-center gap-2 text-sm font-semibold text-accentGreen hover:text-white transition-colors">
            Launch Terminal <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
          </Link>
        </div>
      </div>
    </div>
  );
}

function SettingsIcon() {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>;
}
