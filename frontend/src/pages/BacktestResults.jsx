import React, { useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { createChart } from 'lightweight-charts';
import { Loader2, Maximize2, Play, CheckCircle, AlertTriangle } from 'lucide-react';
import { fetchMarketData, runBacktest, runPipeline } from '../services/api';

const SYMBOLS = ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT'];
const STRATEGIES = ['SMA', 'RSI', 'MACD'];

export default function BacktestResults() {
  const chartContainerRef = useRef(null);
  const chartInstanceRef = useRef(null);
  
  // Controls
  const [symbol, setSymbol] = useState('BTCUSDT');
  const [strategy, setStrategy] = useState('SMA');
  const [mode, setMode] = useState('BACKTEST'); // 'BACKTEST' | 'PIPELINE'
  
  // State
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [pipelineData, setPipelineData] = useState(null);
  const [error, setError] = useState(null);

  // Grab global config if user came from Strategy Builder
  const config = useSelector((state) => state.strategy?.config);

  useEffect(() => {
    if (config) {
      // Only accept known valid Binance crypto symbols
      const validSymbol = SYMBOLS.includes(config.symbol) ? config.symbol : 'BTCUSDT';
      const validStrategy = STRATEGIES.includes(config.strategy?.toUpperCase?.())
        ? config.strategy.toUpperCase()
        : 'SMA';

      if (config.symbol) setSymbol(validSymbol);
      if (config.strategy) setStrategy(validStrategy);

      // Auto-run exactly once on load if config exists
      if (!data && !loading && !error) {
         executeEngine(validSymbol, validStrategy);
      }
    }
    // We only want to trigger this on initial mount logic via config change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config]);

  const executeEngine = async (overrideSymbol = null, overrideStrategy = null) => {
    setLoading(true);
    setError(null);
    setData(null);
    setPipelineData(null);
    
    const activeSymbol = overrideSymbol || symbol;
    const activeStrategy = overrideStrategy || strategy;
    
    try {
      // 1. Fetch Data payload to pass to engine
      const marketData = await fetchMarketData({ symbol: activeSymbol, interval: '1d', limit: 365 });
      
      const payload = {
        strategy: activeStrategy,
        data: marketData,
        parameters: { 
            // Default fallbacks
            shortWindow: 10, longWindow: 50, window: 14, fast: 12, slow: 26, signal: 9,
            // Override with Redux config mapping
            ...(config && config.params && {
                shortWindow: config.params.short_window || config.params.shortWindow,
                longWindow: config.params.long_window || config.params.longWindow,
                window: config.params.window
            })
        }
      };

      // 2. Route appropriately based on mode
      if (mode === 'BACKTEST') {
        const res = await runBacktest(payload);
        setData(res);
      } else {
        const res = await runPipeline(payload);
        setPipelineData(res);
        // Stage 1 output natively houses the curve and trades for viz
        setData(res.stage1); 
      }
      
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!data || !data.equityCurve || !chartContainerRef.current) return;
    
    // Clear old chart
    if (chartInstanceRef.current) {
        chartInstanceRef.current.remove();
    }
    
    const chart = createChart(chartContainerRef.current, {
      width: chartContainerRef.current.clientWidth,
      height: 400,
      layout: { background: { type: 'solid', color: 'transparent' }, textColor: '#94a3b8' },
      grid: { vertLines: { color: 'rgba(255,255,255,0.05)' }, horzLines: { color: 'rgba(255,255,255,0.05)' } },
      rightPriceScale: { borderColor: 'rgba(255,255,255,0.1)' },
      timeScale: { borderColor: 'rgba(255,255,255,0.1)' }
    });
    
    chartInstanceRef.current = chart;

    const series = chart.addAreaSeries({
      lineColor: '#3b82f6',
      topColor: 'rgba(59, 130, 246, 0.4)',
      bottomColor: 'rgba(59, 130, 246, 0.0)',
      lineWidth: 2,
    });

    // Map strict indices to the equity curve since it correlates perfectly with the raw data fetch size
    // For visual simplicity, we just use a generic index or assume daily ticks
    const chartData = data.equityCurve.map((value, i) => {
        // Pseudo-calendar mapping for charting (offset from today backwards)
        const d = new Date();
        d.setDate(d.getDate() - (data.equityCurve.length - i));
        return {
            time: d.toISOString().split('T')[0],
            value: Number(value.toFixed(2))
        };
    });
    
    series.setData(chartData);

    const handleResize = () => {
        if(chartContainerRef.current) {
            chart.applyOptions({ width: chartContainerRef.current.clientWidth });
        }
    };
    window.addEventListener('resize', handleResize);
    
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, [data]);

  return (
    <div className="p-6 space-y-6">
      
      {/* ── Control Header ── */}
      <div className="glass-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">Strategy Verification Engine</h1>
          <p className="text-textSecondary text-sm">Calculate Historical Equity and strict OOS robustness</p>
        </div>
        
        <div className="flex items-center gap-3 bg-bgSecondary p-2 rounded-xl">
            <select className="bg-transparent text-textPrimary text-sm font-bold focus:outline-none px-2" value={symbol} onChange={e=>setSymbol(e.target.value)}>
                {SYMBOLS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            <div className="w-px h-6 bg-borderDim" />
            <select className="bg-transparent text-accentPurple text-sm font-bold focus:outline-none px-2" value={strategy} onChange={e=>setStrategy(e.target.value)}>
                {STRATEGIES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            <div className="w-px h-6 bg-borderDim" />
            <button 
                onClick={() => setMode(m => m === 'BACKTEST' ? 'PIPELINE' : 'BACKTEST')}
                className={`text-xs font-bold px-3 py-1.5 rounded-lg border transition-all ${mode === 'PIPELINE' ? 'bg-accentAmber/10 border-accentAmber/30 text-accentAmber' : 'bg-white/5 border-borderDim text-textMuted'}`}
            >
                {mode === 'PIPELINE' ? 'MODE: 5-STAGE PIPELINE' : 'MODE: STANDARD BACKTEST'}
            </button>
            <button 
                onClick={() => executeEngine()}
                disabled={loading}
                className="ml-2 bg-accentBlue text-bgPrimary hover:bg-accentBlue/90 px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 transition-all disabled:opacity-50"
            >
                {loading ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}
                Run Engine
            </button>
        </div>
      </div>

      {error && (
        <div className="bg-accentRed/10 border border-accentRed/20 text-accentRed p-4 rounded-xl flex items-center gap-3">
            <AlertTriangle size={20} />
            <p className="text-sm font-medium">{error}</p>
        </div>
      )}

      {/* ── Pipeline Diagnostic Mode ── */}
      {pipelineData && (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
              <StageCard num={1} title="Historical Pass" pass={pipelineData.stage1.passed} info={pipelineData.stage1.info} />
              <StageCard num={2} title="Walk-Forward" pass={pipelineData.stage2.passed} info={pipelineData.stage2.info} />
              <StageCard num={3} title="Regime Stress" pass={pipelineData.stage3.passed} info={pipelineData.stage3.info} />
              <StageCard num={4} title="Monte Carlo" pass={pipelineData.stage4.passed} info={pipelineData.stage4.info} />
              <StageCard num={5} title="OOS Forward" pass={pipelineData.stage5.passed} info={pipelineData.stage5.info} />
              
              <div className={`lg:col-span-5 p-4 rounded-xl border flex items-center justify-between ${pipelineData.finalVerdict === 'PASS' ? 'bg-accentGreen/10 border-accentGreen/30' : 'bg-accentRed/10 border-accentRed/30'}`}>
                  <div>
                    <h3 className={`text-lg font-bold ${pipelineData.finalVerdict === 'PASS' ? 'text-accentGreen' : 'text-accentRed'}`}>
                        {pipelineData.finalVerdict === 'PASS' ? 'STRATEGY VALIDATED' : 'STRATEGY FAILED PIPELINE'}
                    </h3>
                    <p className="text-sm text-textSecondary">Passed {pipelineData.totalPassedStages} out of 5 required statistical thresholds.</p>
                  </div>
                  <CheckCircle size={32} className={pipelineData.finalVerdict === 'PASS' ? 'text-accentGreen' : 'text-accentRed'} />
              </div>
          </div>
      )}

      {/* ── Standard Output ── */}
      {data && data.metrics && (
          <>
            {/* Metrics Row */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <MetricCard title="Total Net Profit" value={`$${data.metrics.profit}`} good={data.metrics.profit > 0} />
                <MetricCard title="CAGR" value={`${data.metrics.cagr}%`} good={data.metrics.cagr > 0} />
                <MetricCard title="Max Drawdown" value={`${data.metrics.drawdown}%`} good={data.metrics.drawdown > -20} />
                <MetricCard title="Sharpe Ratio" value={data.metrics.sharpe} good={data.metrics.sharpe > 1} />
            </div>

            <div className="glass-card p-6">
                <div className="flex justify-between items-center mb-6">
                <h2 className="text-lg font-bold flex items-center gap-2">
                    <Maximize2 size={16} className="text-accentBlue" />
                    Simulated Equity Curve ($100,000 Base)
                </h2>
                <div className="flex gap-2">
                    <span className="px-3 py-1 bg-white/5 border border-borderDim rounded text-xs font-mono">
                         Trades Executed: {data.trades.length}
                    </span>
                </div>
                </div>
                <div ref={chartContainerRef} className="w-full h-[350px]" />
            </div>
            
            {/* Mini Trade Log */}
            {data.trades.length > 0 && (
                <div className="glass-card p-5 max-h-[300px] overflow-auto">
                    <h2 className="text-sm uppercase tracking-wider text-textMuted font-bold mb-4">Trade Execution Log</h2>
                    <ul className="space-y-2">
                        {data.trades.slice().reverse().map((t, idx) => (
                            <li key={idx} className="flex justify-between items-center bg-bgSecondary p-3 rounded-lg border border-borderDim">
                                <span className="font-mono text-xs text-textSecondary">{t.time || 'N/A'}</span>
                                <span className={`text-xs font-bold px-2 py-1 rounded ${t.type === 'BUY' ? 'bg-accentGreen/10 text-accentGreen' : 'bg-accentRed/10 text-accentRed'}`}>{t.type}</span>
                                <span className="font-mono text-sm">${t.price.toFixed(2)}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
          </>
      )}
    </div>
  );
}

function MetricCard({ title, value, good }) {
  const color = good === null ? 'text-textPrimary' : good ? 'text-accentGreen' : 'text-accentRed';
  return (
    <div className="glass-card p-5 flex flex-col justify-center">
      <h3 className="text-xs font-bold text-textMuted uppercase tracking-wider mb-2">{title}</h3>
      <div className={`text-2xl font-mono font-bold ${color}`}>{value}</div>
    </div>
  );
}

function StageCard({ num, title, pass, info }) {
    const isPass = pass === true;
    return (
        <div className={`p-4 rounded-xl border ${isPass ? 'bg-accentGreen/5 border-accentGreen/20' : 'bg-accentRed/5 border-accentRed/20'} relative overflow-hidden`}>
            <div className={`absolute top-0 left-0 w-1 h-full ${isPass ? 'bg-accentGreen' : 'bg-accentRed'}`} />
            <h4 className="text-xs text-textMuted mb-1 font-mono">STAGE {num}</h4>
            <div className="flex items-center gap-2 mb-2">
                <span className={`text-sm font-bold ${isPass ? 'text-accentGreen' : 'text-accentRed'}`}>{title}</span>
                {isPass ? <CheckCircle size={14} className="text-accentGreen" /> : <AlertTriangle size={14} className="text-accentRed" />}
            </div>
            <p className="text-xs text-textSecondary leading-relaxed">{info}</p>
        </div>
    )
}
