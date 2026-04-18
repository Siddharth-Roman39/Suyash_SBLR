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
  const [activeTab, setActiveTab] = useState('METRICS'); // 'METRICS' | 'TRADES' | 'ANALYSIS'
  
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
    if (!data || !data.equityCurve || !chartContainerRef.current || activeTab !== 'METRICS') return;
    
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
      if (chartInstanceRef.current) {
        chartInstanceRef.current.remove();
        chartInstanceRef.current = null;
      }
    };
  }, [data, activeTab]);

  const calcTradeStats = (trades) => {
    if (!trades || trades.length === 0) return { netProfit: 0, grossProfit: 0, grossLoss: 0, total: 0, wins: 0, losses: 0, winRate: 0, profitFactor: 0 };
    let grossProfit = 0;
    let grossLoss = 0;
    let wins = 0;
    let losses = 0;
    trades.forEach(t => {
        if (t.netPnl > 0) { grossProfit += t.netPnl; wins++; }
        else { grossLoss += Math.abs(t.netPnl); losses++; } // netPnl could be 0, we can count it as loss or separate
    });
    const netProfit = grossProfit - grossLoss;
    const winRate = (wins / trades.length) * 100;
    const profitFactor = grossLoss === 0 ? (grossProfit > 0 ? 99.9 : 0) : grossProfit / grossLoss;
    return { netProfit, grossProfit, grossLoss, total: trades.length, wins, losses, winRate, profitFactor };
  };

  const allStats = data?.pairedTrades ? calcTradeStats(data.pairedTrades) : null;
  const longStats = data?.pairedTrades ? calcTradeStats(data.pairedTrades.filter(t => t.type === 'LONG')) : null;
  const shortStats = data?.pairedTrades ? calcTradeStats(data.pairedTrades.filter(t => t.type === 'SHORT')) : null;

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
          <div className="flex flex-col gap-6">
            {/* Tabs Header */}
            <div className="flex items-center gap-6 border-b border-borderDim pb-2">
                <button
                    onClick={() => setActiveTab('METRICS')}
                    className={`pb-2 text-sm font-bold transition-all border-b-2 ${activeTab === 'METRICS' ? 'border-accentBlue text-accentBlue' : 'border-transparent text-textSecondary hover:text-textPrimary'}`}
                >
                    Metrics & Equity
                </button>
                <button
                    onClick={() => setActiveTab('TRADES')}
                    className={`pb-2 text-sm font-bold transition-all border-b-2 ${activeTab === 'TRADES' ? 'border-accentBlue text-accentBlue' : 'border-transparent text-textSecondary hover:text-textPrimary'}`}
                >
                    List of Trades
                </button>
                <button
                    onClick={() => setActiveTab('ANALYSIS')}
                    className={`pb-2 text-sm font-bold transition-all border-b-2 ${activeTab === 'ANALYSIS' ? 'border-accentBlue text-accentBlue' : 'border-transparent text-textSecondary hover:text-textPrimary'}`}
                >
                    Trades Analysis
                </button>
            </div>

            {activeTab === 'METRICS' && (
                <div className="space-y-6">
                    {/* Extended Metrics Grid - TradingView Style */}
                    <div className="glass-card p-6">
                        <h2 className="text-sm uppercase tracking-wider text-textMuted font-bold mb-4">Performance Summary</h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-2">
                            <DetailedMetric title="Net Profit" value={`$${data.metrics.profit}`} good={data.metrics.profit > 0} />
                            <DetailedMetric title="Gross Profit" value={`$${data.metrics.grossProfit}`} good={true} />
                            <DetailedMetric title="Gross Loss" value={`$${data.metrics.grossLoss}`} good={false} />
                            <DetailedMetric title="Max Drawdown" value={`${data.metrics.drawdown}%`} good={data.metrics.drawdown > -20} />
                            
                            <DetailedMetric title="Buy & Hold Return" value={`${data.metrics.buyHoldReturn}%`} good={data.metrics.buyHoldReturn > 0} />
                            <DetailedMetric title="CAGR" value={`${data.metrics.cagr}%`} good={data.metrics.cagr > 0} />
                            <DetailedMetric title="Sharpe Ratio" value={data.metrics.sharpe} good={data.metrics.sharpe > 1} />
                            <DetailedMetric title="Sortino Ratio" value={data.metrics.sortino} good={data.metrics.sortino > 1} />
                            
                            <DetailedMetric title="Total Trades" value={data.metrics.totalTrades} neutral />
                            <DetailedMetric title="Win Rate" value={`${data.metrics.winRate}%`} good={data.metrics.winRate > 50} />
                            <DetailedMetric title="Profit Factor" value={data.metrics.profitFactor} good={data.metrics.profitFactor > 1} />
                            <DetailedMetric title="Expected Payoff" value={`$${data.metrics.expectedPayoff}`} good={data.metrics.expectedPayoff > 0} />
                            
                            <DetailedMetric title="Commissions Paid" value={`$${data.metrics.commission}`} neutral />
                            <DetailedMetric title="Initial Capital" value={`$${data.metrics.initialCapital}`} neutral />
                        </div>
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
                </div>
            )}
            
            {activeTab === 'TRADES' && (
                <div className="glass-card p-5 max-h-[600px] overflow-auto">
                    <h2 className="text-sm uppercase tracking-wider text-textMuted font-bold mb-4">Trade Execution Log</h2>
                    {data.pairedTrades && data.pairedTrades.length > 0 ? (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse min-w-[800px]">
                                <thead>
                                    <tr className="border-b border-white/10 text-xs text-textMuted">
                                        <th className="py-3 px-4 font-semibold uppercase tracking-wider bg-white/5 whitespace-nowrap">Entry Time</th>
                                        <th className="py-3 px-4 font-semibold uppercase tracking-wider bg-white/5 whitespace-nowrap">Exit Time</th>
                                        <th className="py-3 px-4 font-semibold uppercase tracking-wider bg-white/5 whitespace-nowrap">Type</th>
                                        <th className="py-3 px-4 font-semibold uppercase tracking-wider bg-white/5 whitespace-nowrap text-right">Entry Price</th>
                                        <th className="py-3 px-4 font-semibold uppercase tracking-wider bg-white/5 whitespace-nowrap text-right">Exit Price</th>
                                        <th className="py-3 px-4 font-semibold uppercase tracking-wider bg-white/5 whitespace-nowrap text-right">P&L</th>
                                        <th className="py-3 px-4 font-semibold uppercase tracking-wider bg-white/5 whitespace-nowrap text-right">Return %</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {[...data.pairedTrades].reverse().map((t, idx) => (
                                        <tr key={idx} className="border-b border-white/5 hover:bg-white/5 text-sm transition-colors">
                                            <td className="py-3 px-4 font-mono text-textSecondary whitespace-nowrap">{t.entryTime || t.time || '-'}</td>
                                            <td className="py-3 px-4 font-mono text-textSecondary whitespace-nowrap">{t.exitTime || '-'}</td>
                                            <td className="py-3 px-4 whitespace-nowrap">
                                                <span className={`text-xs font-bold px-2 py-1 rounded ${t.type === 'LONG' || t.type === 'BUY' ? 'bg-accentGreen/10 text-accentGreen' : 'bg-accentRed/10 text-accentRed'}`}>
                                                    {t.type}
                                                </span>
                                            </td>
                                            <td className="py-3 px-4 text-right font-mono whitespace-nowrap">${t.entryPrice?.toFixed(2) || t.price?.toFixed(2) || '0.00'}</td>
                                            <td className="py-3 px-4 text-right font-mono whitespace-nowrap">${t.exitPrice?.toFixed(2) || '0.00'}</td>
                                            <td className={`py-3 px-4 text-right font-mono font-bold whitespace-nowrap ${t.netPnl >= 0 ? 'text-accentGreen' : 'text-accentRed'}`}>
                                                {t.netPnl >= 0 ? '+' : ''}{t.netPnl?.toFixed(2) || '0.00'}
                                            </td>
                                            <td className={`py-3 px-4 text-right font-mono whitespace-nowrap ${t.returnPct >= 0 ? 'text-accentGreen' : 'text-accentRed'}`}>
                                                {t.returnPct > 0 ? '+' : ''}{t.returnPct?.toFixed(2) || '0.00'}%
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="flex flex-col items-center justify-center py-12 text-textSecondary">
                            <p className="text-sm">No valid trades paired or executed.</p>
                        </div>
                    )}
                </div>
            )}

            {activeTab === 'ANALYSIS' && allStats && (
                <div className="space-y-6">
                    <div className="glass-card p-6">
                        <h2 className="text-sm uppercase tracking-wider text-textMuted font-bold mb-4">Trade Statistics (All / Long / Short)</h2>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-white/10 text-xs text-textMuted bg-white/5">
                                        <th className="py-3 px-4 font-semibold uppercase tracking-wider">Metric</th>
                                        <th className="py-3 px-4 font-semibold uppercase tracking-wider text-right">All Trades</th>
                                        <th className="py-3 px-4 font-semibold uppercase tracking-wider text-right">Long Trades</th>
                                        <th className="py-3 px-4 font-semibold uppercase tracking-wider text-right">Short Trades</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr className="border-b border-white/5">
                                        <td className="py-3 px-4 text-textSecondary font-medium">Net Profit</td>
                                        <td className={`py-3 px-4 text-right font-mono font-bold ${allStats.netProfit >= 0 ? 'text-accentGreen' : 'text-accentRed'}`}>${allStats.netProfit.toFixed(2)}</td>
                                        <td className={`py-3 px-4 text-right font-mono font-bold ${longStats.netProfit >= 0 ? 'text-accentGreen' : 'text-accentRed'}`}>${longStats.netProfit.toFixed(2)}</td>
                                        <td className={`py-3 px-4 text-right font-mono font-bold ${shortStats.netProfit >= 0 ? 'text-accentGreen' : 'text-accentRed'}`}>${shortStats.netProfit.toFixed(2)}</td>
                                    </tr>
                                    <tr className="border-b border-white/5">
                                        <td className="py-3 px-4 text-textSecondary font-medium">Gross Profit</td>
                                        <td className="py-3 px-4 text-right font-mono text-accentGreen">${allStats.grossProfit.toFixed(2)}</td>
                                        <td className="py-3 px-4 text-right font-mono text-accentGreen">${longStats.grossProfit.toFixed(2)}</td>
                                        <td className="py-3 px-4 text-right font-mono text-accentGreen">${shortStats.grossProfit.toFixed(2)}</td>
                                    </tr>
                                    <tr className="border-b border-white/5">
                                        <td className="py-3 px-4 text-textSecondary font-medium">Gross Loss</td>
                                        <td className="py-3 px-4 text-right font-mono text-accentRed">-${allStats.grossLoss.toFixed(2)}</td>
                                        <td className="py-3 px-4 text-right font-mono text-accentRed">-${longStats.grossLoss.toFixed(2)}</td>
                                        <td className="py-3 px-4 text-right font-mono text-accentRed">-${shortStats.grossLoss.toFixed(2)}</td>
                                    </tr>
                                    <tr className="border-b border-white/5">
                                        <td className="py-3 px-4 text-textSecondary font-medium">Total Trades</td>
                                        <td className="py-3 px-4 text-right font-mono">{allStats.total}</td>
                                        <td className="py-3 px-4 text-right font-mono">{longStats.total}</td>
                                        <td className="py-3 px-4 text-right font-mono">{shortStats.total}</td>
                                    </tr>
                                    <tr className="border-b border-white/5">
                                        <td className="py-3 px-4 text-textSecondary font-medium">Win Rate</td>
                                        <td className="py-3 px-4 text-right font-mono">{allStats.winRate.toFixed(2)}%</td>
                                        <td className="py-3 px-4 text-right font-mono">{longStats.winRate.toFixed(2)}%</td>
                                        <td className="py-3 px-4 text-right font-mono">{shortStats.winRate.toFixed(2)}%</td>
                                    </tr>
                                    <tr>
                                        <td className="py-3 px-4 text-textSecondary font-medium">Profit Factor</td>
                                        <td className="py-3 px-4 text-right font-mono">{allStats.profitFactor.toFixed(2)}</td>
                                        <td className="py-3 px-4 text-right font-mono">{longStats.profitFactor.toFixed(2)}</td>
                                        <td className="py-3 px-4 text-right font-mono">{shortStats.profitFactor.toFixed(2)}</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="glass-card p-6">
                            <h2 className="text-sm uppercase tracking-wider text-textMuted font-bold mb-6">Win/Loss Distribution</h2>
                            <div className="flex flex-col gap-4">
                                <div className="flex items-center justify-between text-sm">
                                    <span className="text-accentGreen font-bold flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-accentGreen"></div> Wins ({allStats.wins})</span>
                                    <span className="text-accentRed font-bold flex items-center gap-2">Losses ({allStats.losses}) <div className="w-3 h-3 rounded-full bg-accentRed"></div></span>
                                </div>
                                <div className="h-4 w-full rounded-full overflow-hidden flex bg-white/5">
                                    {allStats.total > 0 && (
                                        <>
                                            <div style={{width: `${allStats.winRate}%`}} className="h-full bg-accentGreen transition-all"></div>
                                            <div style={{width: `${100 - allStats.winRate}%`}} className="h-full bg-accentRed transition-all"></div>
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="glass-card p-6">
                            <h2 className="text-sm uppercase tracking-wider text-textMuted font-bold mb-6">Profit Structure</h2>
                            <div className="space-y-4 text-sm font-mono">
                                <div className="flex justify-between items-center">
                                    <span className="text-textSecondary">Gross Profit</span>
                                    <span className="text-accentGreen font-bold">${allStats.grossProfit.toFixed(2)}</span>
                                </div>
                                <div className="flex justify-between items-center">
                                    <span className="text-textSecondary">Gross Loss</span>
                                    <span className="text-accentRed font-bold">-${allStats.grossLoss.toFixed(2)}</span>
                                </div>
                                <div className="w-full h-px bg-white/10 my-2"></div>
                                <div className="flex justify-between items-center text-lg">
                                    <span className="text-textPrimary font-bold">Net Profit</span>
                                    <span className={`font-bold ${allStats.netProfit >= 0 ? 'text-accentGreen' : 'text-accentRed'}`}>
                                        ${allStats.netProfit.toFixed(2)}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Benchmarking */}
                        <div className="glass-card p-6 md:col-span-2">
                            <h2 className="text-sm uppercase tracking-wider text-textMuted font-bold mb-6">Benchmarking (Strategy vs Buy & Hold)</h2>
                            <div className="flex items-end gap-12 h-40 max-w-md mx-auto">
                                <div className="flex-1 flex flex-col justify-end gap-2 text-center h-full relative group">
                                    <span className={`font-mono font-bold text-xl ${data.metrics.profit > 0 ? 'text-accentBlue' : 'text-accentRed'}`}>
                                        {((data.metrics.profit / data.metrics.initialCapital) * 100).toFixed(2)}%
                                    </span>
                                    <div className={`w-full rounded-t-xl transition-all ${data.metrics.profit > 0 ? 'bg-accentBlue' : 'bg-accentRed/80'}`} style={{ height: `${Math.max(10, Math.min(100, Math.abs((data.metrics.profit / data.metrics.initialCapital) * 100)))}%` }}></div>
                                    <span className="text-xs font-bold text-textSecondary uppercase tracking-widest mt-2">{strategy} Strategy</span>
                                </div>
                                <div className="flex-1 flex flex-col justify-end gap-2 text-center h-full relative group">
                                    <span className={`font-mono font-bold text-xl ${data.metrics.buyHoldReturn > 0 ? 'text-textPrimary' : 'text-accentRed'}`}>
                                        {data.metrics.buyHoldReturn.toFixed(2)}%
                                    </span>
                                    <div className={`w-full rounded-t-xl transition-all ${data.metrics.buyHoldReturn > 0 ? 'bg-white/20' : 'bg-accentRed/50'}`} style={{ height: `${Math.max(10, Math.min(100, Math.abs(data.metrics.buyHoldReturn)))}%` }}></div>
                                    <span className="text-xs font-bold text-textSecondary uppercase tracking-widest mt-2">Buy & Hold</span>
                                </div>
                            </div>
                            <div className="mt-8 text-center">
                                <p className="text-sm text-textSecondary">
                                    The strategy {data.metrics.profit / data.metrics.initialCapital * 100 > data.metrics.buyHoldReturn ? <span className="text-accentGreen font-bold">outperformed</span> : <span className="text-accentRed font-bold">underperformed</span>} the market by {Math.abs(((data.metrics.profit / data.metrics.initialCapital) * 100) - data.metrics.buyHoldReturn).toFixed(2)}%.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            )}
          </div>
      )}
    </div>
  );
}

function DetailedMetric({ title, value, good, neutral }) {
  const color = neutral ? 'text-textPrimary' : good ? 'text-accentGreen' : 'text-accentRed';
  return (
    <div className="flex justify-between items-center py-2 border-b border-white/5 last:border-0">
      <span className="text-sm tracking-wide text-textSecondary">{title}</span>
      <span className={`font-mono text-sm font-bold ${color}`}>{value}</span>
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
