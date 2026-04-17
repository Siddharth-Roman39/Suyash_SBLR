import React, { useState } from 'react';
import { Save, Play } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { setBacktestConfig } from '../store/strategySlice';

export default function StrategyBuilder() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  
  const [symbol, setSymbol] = useState('BTCUSDT');
  const [strategy, setStrategy] = useState('SMA');
  const [params, setParams] = useState({ short_window: 50, long_window: 200 });

  const handleRun = () => {
    dispatch(setBacktestConfig({ symbol, strategy, params }));
    navigate('/backtest');
  };

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <header className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight mb-2">Strategy Builder</h1>
        <p className="text-textSecondary">Configure your strategy parameters before running backtest validation.</p>
      </header>

      <div className="glass-card p-8">
        <div className="space-y-6">
          
          <div className="grid grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-xs font-bold text-textMuted uppercase tracking-wider">Asset Symbol</label>
              <select 
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                className="w-full bg-bgSecondary border border-borderDim rounded-lg p-3 text-sm focus:border-accentBlue focus:ring-1 focus:ring-accentBlue outline-none font-mono"
              >
                <option value="BTCUSDT">BTCUSDT</option>
                <option value="ETHUSDT">ETHUSDT</option>
                <option value="BNBUSDT">BNBUSDT</option>
                <option value="SOLUSDT">SOLUSDT</option>
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-textMuted uppercase tracking-wider">Strategy Type</label>
              <select
                value={strategy}
                onChange={(e) => setStrategy(e.target.value)}
                className="w-full bg-bgSecondary border border-borderDim rounded-lg p-3 text-sm focus:border-accentBlue focus:ring-1 focus:ring-accentBlue outline-none"
              >
                <option value="SMA">Simple Moving Average (SMA) Crossover</option>
                <option value="RSI">Relative Strength Index (RSI)</option>
                <option value="MACD">MACD Trend Following</option>
              </select>
            </div>
          </div>

          <div className="border-t border-borderDim my-8"></div>

          {strategy === 'SMA' && (
            <div className="grid grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-xs font-bold text-textMuted uppercase tracking-wider">Fast SMA Window</label>
                <input 
                  type="number" value={params.short_window || ''} onChange={(e)=>setParams({...params, short_window: parseInt(e.target.value)})}
                  className="w-full bg-bgSecondary border border-borderDim rounded-lg p-3 text-sm font-mono" />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-textMuted uppercase tracking-wider">Slow SMA Window</label>
                <input 
                  type="number" value={params.long_window || ''} onChange={(e)=>setParams({...params, long_window: parseInt(e.target.value)})}
                  className="w-full bg-bgSecondary border border-borderDim rounded-lg p-3 text-sm font-mono" />
              </div>
            </div>
          )}

          {strategy === 'RSI' && (
            <div className="grid grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-xs font-bold text-textMuted uppercase tracking-wider">RSI Window</label>
                <input 
                  type="number" value={params.window || 14} onChange={(e)=>setParams({...params, window: parseInt(e.target.value)})}
                  className="w-full bg-bgSecondary border border-borderDim rounded-lg p-3 text-sm font-mono" />
              </div>
            </div>
          )}

          <div className="pt-8 flex items-center justify-end gap-4">
            <button className="px-6 py-3 rounded-lg font-medium text-sm border border-borderDim hover:bg-white/5 transition-colors">
              Save Preset
            </button>
            <button onClick={handleRun} className="px-6 py-3 rounded-lg font-medium text-sm bg-accentBlue hover:bg-blue-600 transition-colors flex items-center gap-2 shadow-lg shadow-blue-500/20 text-white">
              <Play size={16} /> Run Backtest Engine
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
