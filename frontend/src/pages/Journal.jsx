import React, { useState, useEffect, useRef } from 'react';
import { useSelector } from 'react-redux';
import { fetchSessionAnalytics, fetchSessionTrades, fetchRegimeAnalytics } from '../services/api';
import { Info, RefreshCw, BarChart2, Hash, DollarSign, Crosshair, AlertTriangle, TrendingUp, Award } from 'lucide-react';
import { createChart } from 'lightweight-charts';

const FILTER_OPTIONS = ['ALL', 'WIN', 'LOSS', 'BULL', 'BEAR', 'HIGH_VOL', 'LOW_VOL'];

export default function Journal() {
  const activeSession = useSelector((state) => state.session.activeSession);

  const [analytics, setAnalytics] = useState(null);
  const [regimeAnalytics, setRegimeAnalytics] = useState(null);
  const [trades, setTrades] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  
  // Filtering 
  const [filter, setFilter] = useState('ALL'); 

  const chartContainerRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    async function load() {
      if (!activeSession) return;
      setLoading(true);
      setError(null);
      try {
        const [anData, regAnData, trData] = await Promise.all([
          fetchSessionAnalytics(activeSession._id),
          fetchRegimeAnalytics(activeSession._id),
          fetchSessionTrades(activeSession._id)
        ]);
        setAnalytics(anData);
        setRegimeAnalytics(regAnData);
        setTrades(trData);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [activeSession]);

  // Equity Curve Chart mounting
  useEffect(() => {
    if (!analytics?.equityCurve?.length || !chartContainerRef.current) return;

    if (!chartRef.current) {
       chartRef.current = createChart(chartContainerRef.current, {
          width: chartContainerRef.current.clientWidth,
          height: 250,
          layout: { background: { type: 'solid', color: '#111825' }, textColor: '#94a3b8' },
          grid: { vertLines: { visible: false }, horzLines: { color: 'rgba(255,255,255,0.04)' } },
          timeScale: { 
             timeVisible: true, 
             borderColor: 'rgba(255,255,255,0.08)',
             fixLeftEdge: true,
             fixRightEdge: true
          },
          rightPriceScale: { borderColor: 'rgba(255,255,255,0.08)' }
       });
       
       const lineSeries = chartRef.current.addLineSeries({
          color: '#10b981', 
          lineWidth: 2,
          crosshairMarkerVisible: true
       });

       const uniqueDataMap = new Map();
       analytics.equityCurve.forEach(point => {
          uniqueDataMap.set(Number(point.time), Number(point.value));
       });

       const normalizedData = Array.from(uniqueDataMap.entries())
          .map(([time, value]) => ({ time, value }))
          .sort((a,b) => a.time - b.time);

       lineSeries.setData(normalizedData);
       chartRef.current.timeScale().fitContent();
    }

    const ro = new ResizeObserver(() => {
       if (chartRef.current && chartContainerRef.current) {
          chartRef.current.applyOptions({ width: chartContainerRef.current.clientWidth });
       }
    });
    ro.observe(chartContainerRef.current);

    return () => {
       ro.disconnect();
       if (chartRef.current) {
          chartRef.current.remove();
          chartRef.current = null;
       }
    };
  }, [analytics]);

  // Derived View logic
  const visibleTrades = trades.filter(t => {
     if (filter === 'WIN') return t.pnl > 0;
     if (filter === 'LOSS') return t.pnl < 0;
     if (filter === 'BULL') return t.regimeTrend === 'bull';
     if (filter === 'BEAR') return t.regimeTrend === 'bear';
     if (filter === 'HIGH_VOL') return t.regimeVolatility === 'high';
     if (filter === 'LOW_VOL') return t.regimeVolatility === 'low';
     return true;
  });

  const bestRegime = regimeAnalytics 
     ? Object.entries(regimeAnalytics).filter(([k]) => k !== 'unknown').sort((a,b) => b[1].pnl - a[1].pnl)[0]
     : null;

  if (!activeSession) {
    return (
       <div className="p-6 h-full flex flex-col items-center justify-center space-y-4">
          <Info size={40} className="text-accentBlue" />
          <h2 className="text-2xl font-bold">No Active Session</h2>
          <p className="text-textMuted">Hook a replay environment from the specific Session Manager to view generated Analytics.</p>
       </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center bg-bgSecondary border border-borderDim p-5 rounded-2xl">
        <div>
           <h2 className="text-2xl font-bold text-textPrimary flex items-center gap-2">
             <BarChart2 className="text-accentBlue" /> Performance Analytics
           </h2>
           <p className="text-textSecondary text-sm mt-1">
             Analyzing Session: <span className="text-accentBlue font-bold">{activeSession.name}</span>
           </p>
        </div>
        <div>
           {loading && <RefreshCw size={20} className="animate-spin text-textMuted" />}
        </div>
      </div>

      {error ? (
        <div className="p-6 bg-accentRed/10 border border-accentRed/30 rounded-xl text-center text-accentRed flex items-center justify-center gap-2">
           <AlertTriangle size={20} /> {error}
        </div>
      ) : !analytics ? (
        null
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
             <MetricCard title="Total Trades" icon={<Hash size={14}/>} value={analytics.totalTrades} />
             <MetricCard title="Win Rate" icon={<Crosshair size={14}/>} value={`${analytics.winRate}%`} color={analytics.winRate > 50 ? 'text-accentGreen' : 'text-accentAmber'} />
             <MetricCard title="Total PnL" icon={<DollarSign size={14}/>} value={`$${analytics.totalPnL}`} color={analytics.totalPnL >= 0 ? 'text-accentGreen' : 'text-accentRed'} />
             <MetricCard title="Avg Profit" value={`$${analytics.avgProfit}`} color="text-accentGreen" />
             <MetricCard title="Avg Loss" value={`$${analytics.avgLoss}`} color="text-accentRed" />
             <MetricCard title="Max Drawdown" value={`-$${analytics.maxDrawdown}`} color="text-accentAmber" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
             {/* Left Block -> Chart + Regime HUD */}
             <div className="lg:col-span-2 space-y-4">
                <div className="glass-card p-5 h-[300px] flex flex-col justify-center">
                   <h3 className="font-semibold uppercase tracking-wider text-xs text-textSecondary mb-4">Equity Curve Tracing</h3>
                   {analytics.totalTrades === 0 ? (
                      <div className="flex-1 flex flex-col items-center justify-center text-textMuted">
                         No records logged yet to map Equity metrics.
                      </div>
                   ) : (
                      <div ref={chartContainerRef} className="flex-1 w-full relative" />
                   )}
                </div>

                {/* Regime HUD */}
                {regimeAnalytics && (
                  <div className="glass-card p-5">
                    <h3 className="font-semibold uppercase tracking-wider text-xs text-textSecondary mb-4 flex items-center gap-2">
                       <TrendingUp size={14} className="text-accentPurple" /> Regime Intelligence HUD
                    </h3>
                    
                    {bestRegime && bestRegime[1].trades > 0 && (
                       <div className="flex items-center gap-3 bg-accentPurple/10 border border-accentPurple/30 p-3 rounded-xl mb-5">
                          <Award size={24} className="text-accentPurple" />
                          <div>
                            <p className="text-[10px] uppercase font-bold text-accentPurple/70">Highest Edge Detected</p>
                            <p className="font-bold text-sm text-textPrimary capitalize">{bestRegime[0].replace('_', ' + ')} Volatility</p>
                          </div>
                          <div className="ml-auto text-right">
                             <p className="text-xs font-mono font-bold text-accentGreen">+${bestRegime[1].pnl}</p>
                             <p className="text-[10px] text-textMuted">{bestRegime[1].winRate}% Win Rate</p>
                          </div>
                       </div>
                    )}

                    <div className="space-y-3">
                       {['bull_low', 'bull_high', 'bear_low', 'bear_high'].map(key => {
                          const data = regimeAnalytics[key];
                          if (!data || data.trades === 0) return null;
                          const name = key.replace('_', ' + ');
                          const progressWidth = Math.max(5, (data.winRate));
                          const pnlColor = data.pnl >= 0 ? 'text-accentGreen' : 'text-accentRed';
                          return (
                             <div key={key} className="bg-bgSecondary border border-white/5 p-3 rounded-xl">
                                <div className="flex justify-between items-end mb-2">
                                   <div>
                                      <p className="text-xs font-bold text-textPrimary capitalize">{name}</p>
                                      <p className="text-[10px] text-textMuted mt-0.5">{data.trades} Trades Logged</p>
                                   </div>
                                   <div className="text-right">
                                      <p className={`text-sm font-bold font-mono ${pnlColor}`}>{data.pnl >= 0 ? '+' : ''}${data.pnl}</p>
                                   </div>
                                </div>
                                <div className="flex items-center gap-2">
                                   <div className="flex-1 h-1.5 bg-black/50 rounded-full overflow-hidden">
                                      <div className={`h-full ${data.winRate > 50 ? 'bg-accentGreen' : 'bg-accentAmber'}`} style={{ width: `${progressWidth}%` }} />
                                   </div>
                                   <span className="text-[10px] font-mono text-textMuted w-8 text-right">{data.winRate}%</span>
                                </div>
                             </div>
                          );
                       })}
                    </div>
                  </div>
                )}
             </div>
             
             {/* Right Block -> Trade History */}
             <div className="space-y-4 flex flex-col">
                <div className="glass-card p-4 flex flex-col h-[550px] relative overflow-hidden">
                   <div className="flex justify-between items-center shrink-0 mb-4 pb-2 border-b border-borderDim">
                      <h3 className="font-bold text-sm uppercase tracking-wide">Execution Log</h3>
                   </div>
                   
                   <div className="flex flex-wrap gap-1.5 mb-3">
                      {FILTER_OPTIONS.map(f => (
                         <FilterBtn key={f} current={filter} filter={f} setFilter={setFilter} />
                      ))}
                   </div>

                   <div className="flex-1 overflow-y-auto space-y-2 pb-2">
                       {visibleTrades.length === 0 ? (
                          <div className="text-center text-xs text-textMuted p-4">No matching trades.</div>
                       ) : (
                          visibleTrades.map(t => (
                             <div key={t._id} className="bg-bgSecondary border border-white/5 rounded-xl p-3 shadow-inner">
                                <div className="flex justify-between items-center mb-1">
                                   <div className="flex items-center gap-1.5">
                                      <span className="text-[10px] font-bold text-textPrimary px-1.5 py-0.5 border border-white/10 bg-white/5 rounded">
                                         {t.symbol}
                                      </span>
                                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${t.type === 'BUY' ? 'text-accentGreen bg-accentGreen/10' : 'text-accentRed bg-accentRed/10'}`}>
                                         {t.type}
                                      </span>
                                   </div>
                                   <span className={`text-xs font-bold font-mono ${t.pnl > 0 ? 'text-accentGreen' : t.pnl < 0 ? 'text-accentRed' : 'text-textMuted'}`}>
                                      {t.pnl ? (t.pnl > 0 ? `+$${t.pnl.toFixed(2)}` : `-$${Math.abs(t.pnl).toFixed(2)}`) : 'OPEN'}
                                   </span>
                                </div>

                                <div className="mt-2 flex gap-1.5">
                                   {t.regimeTrend && t.regimeTrend !== 'unknown' && (
                                     <span className={`text-[9px] uppercase px-1.5 py-0.5 rounded border ${t.regimeTrend === 'bull' ? 'border-accentGreen/30 text-accentGreen' : 'border-accentRed/30 text-accentRed'}`}>
                                        {t.regimeTrend}
                                     </span>
                                   )}
                                   {t.regimeVolatility && t.regimeVolatility !== 'unknown' && (
                                     <span className={`text-[9px] uppercase px-1.5 py-0.5 rounded border ${t.regimeVolatility === 'high' ? 'border-accentAmber/30 text-accentAmber' : 'border-borderDim text-textMuted'}`}>
                                        {t.regimeVolatility} Vol
                                     </span>
                                   )}
                                </div>

                                <div className="flex justify-between items-center text-xs text-textMuted mt-1.5 pt-1.5 border-t border-white/5">
                                   <div className="flex flex-col gap-0.5">
                                      <span className="text-[10px] tracking-wide font-mono">EN: ${t.entryPrice?.toLocaleString()} <span className="opacity-50">ix:{t.entryIndex}</span></span>
                                      {t.exitPrice && <span className="text-[10px] tracking-wide font-mono">EX: ${t.exitPrice.toLocaleString()} <span className="opacity-50">ix:{t.exitIndex}</span></span>}
                                   </div>
                                </div>
                             </div>
                          ))
                       )}
                   </div>
                </div>
             </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MetricCard({ title, value, icon, color = 'text-textPrimary' }) {
  return (
    <div className="bg-bgSecondary border border-borderDim p-4 rounded-xl flex flex-col justify-center">
       <span className="flex items-center gap-1.5 text-textSecondary text-[10px] uppercase font-bold tracking-wider mb-2">
         {icon} {title}
       </span>
       <span className={`text-2xl font-bold font-mono ${color}`}>
         {value}
       </span>
    </div>
  );
}

function FilterBtn({ filter, current, setFilter }) {
  const active = current === filter;
  return (
     <button
        onClick={() => setFilter(filter)}
        className={`px-1.5 py-0.5 text-[9px] font-bold rounded transition-all ${active ? 'bg-accentBlue/20 text-accentBlue border border-accentBlue/50' : 'bg-white/5 text-textMuted border border-transparent hover:text-textPrimary'}`}
     >
        {filter}
     </button>
  );
}
