import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Play, Pause, SkipForward, SkipBack, RotateCcw,
  RefreshCw, AlertTriangle, ChevronRight, Clock,
  TrendingDown, TrendingUp
} from 'lucide-react';
import Chart from '../components/chart/Chart';
import { fetchMarketData, fetchRegimeData, updateSession, fetchSessionTrades, executeTrade as executeTradeApi, triggerTradeApi } from '../services/api';
import { useReplay } from '../hooks/useReplay';
import { useSelector } from 'react-redux';

const SPEED_OPTIONS = ['0.5×', '1×', '2×', '5×', '10×'];
const INTERVALS     = ['1m', '5m', '15m', '1h', '4h', '1D'];
const SYMBOLS       = ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT'];

export default function Replay() {
  const activeSession = useSelector(state => state.session.activeSession);
  const startIdx = activeSession?.currentIndex || 0;

  const [symbol,   setSymbol]   = useState(activeSession?.asset || 'BTCUSDT');
  const [interval, setIntervalV] = useState(activeSession?.timeframe || '1h');
  const [limit,    setLimit]    = useState(200);

  const [fullData,    setFullData]    = useState([]);
  const [loading,     setLoading]     = useState(false);
  const [error,       setError]       = useState(null);
  const [regimeData,  setRegimeData]  = useState([]);

  // Trades state
  const [trades, setTrades] = useState([]);
  const [tradeForm, setTradeForm] = useState({ 
     orderType: 'MARKET', // MARKET | LIMIT
     quantity: 0.01, 
     limitPrice: '',
     stopLoss: '',
     takeProfit: '',
     riskPerTrade: ''
  });
  const [tradeLoading, setTradeLoading] = useState(false);
  const [tabFilter, setTabFilter] = useState('ALL'); // ALL, PENDING, OPEN, CLOSED

  const {
    replayData, currentIndex, totalCandles,
    isPlaying, speed,
    play, pause, reset, stepForward, stepBackward, seek, changeSpeed,
    progress,
  } = useReplay(fullData, startIdx);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    setRegimeData([]);
    try {
      const data = await fetchMarketData({ symbol, interval, limit });
      setFullData(data);
      fetchRegimeData(data)
        .then(setRegimeData)
        .catch(e => console.warn('[Regime] Detection failed (non-fatal):', e.message));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [symbol, interval, limit]);

  useEffect(() => { loadData(); }, [loadData]);

  const loadTrades = useCallback(async () => {
    if (!activeSession) return;
    try {
      const data = await fetchSessionTrades(activeSession._id);
      setTrades(data);
    } catch (e) {
      console.error(e);
    }
  }, [activeSession]);

  useEffect(() => { loadTrades(); }, [loadTrades]);

  // Sync state upward to DB periodically
  useEffect(() => {
    if (activeSession && currentIndex > activeSession.currentIndex) {
       const timer = setTimeout(() => {
           updateSession(activeSession._id, { currentIndex }).catch(console.error);
       }, 2000);
       return () => clearTimeout(timer);
    }
  }, [currentIndex, activeSession]);

  const chartData = replayData.length > 0 ? replayData : fullData;
  const activeIdx = Math.max(0, currentIndex - 1);
  const currentRegime = regimeData[activeIdx] ?? null;
  const activeCandle = chartData[activeIdx];
  const activeClose = activeCandle?.close || null;

  // === LOCAL INTERSECTION ENGINE (SL / TP / LIMIT) ===
  useEffect(() => {
     if (!activeCandle || !activeSession || !trades.length) return;

     const throttleTriggers = async () => {
        let mutated = false;
        for (const t of trades) {
           if (t.entryIndex > currentIndex || t.status === 'CLOSED') continue; // Block future/dead

           if (t.status === 'PENDING') {
              // Mathematical bounds filling Limits seamlessly tracking highs/lows mathematically catching the wicks
              if (t.type === 'BUY' && activeCandle.low <= t.entryPrice) {
                 await triggerTradeApi({ tradeId: t._id, triggerPrice: t.entryPrice, currentIndex, triggerType: 'LIMIT_FILL', regimeTrend: currentRegime?.trend, regimeVolatility: currentRegime?.volatility });
                 mutated = true;
              } else if (t.type === 'SELL' && activeCandle.high >= t.entryPrice) {
                 await triggerTradeApi({ tradeId: t._id, triggerPrice: t.entryPrice, currentIndex, triggerType: 'LIMIT_FILL', regimeTrend: currentRegime?.trend, regimeVolatility: currentRegime?.volatility });
                 mutated = true;
              }
           } else if (t.status === 'OPEN') {
              if (t.type === 'BUY') {
                 if (t.stopLoss && activeCandle.low <= t.stopLoss) {
                    await triggerTradeApi({ tradeId: t._id, triggerPrice: t.stopLoss, currentIndex, triggerType: 'SL_HIT' });
                    mutated = true;
                 } else if (t.takeProfit && activeCandle.high >= t.takeProfit) {
                    await triggerTradeApi({ tradeId: t._id, triggerPrice: t.takeProfit, currentIndex, triggerType: 'TP_HIT' });
                    mutated = true;
                 }
              } else if (t.type === 'SELL') {
                 if (t.stopLoss && activeCandle.high >= t.stopLoss) {
                    await triggerTradeApi({ tradeId: t._id, triggerPrice: t.stopLoss, currentIndex, triggerType: 'SL_HIT' });
                    mutated = true;
                 } else if (t.takeProfit && activeCandle.low <= t.takeProfit) {
                    await triggerTradeApi({ tradeId: t._id, triggerPrice: t.takeProfit, currentIndex, triggerType: 'TP_HIT' });
                    mutated = true;
                 }
              }
           }
        }
        if (mutated) loadTrades();
     };
     
     throttleTriggers();
     // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentIndex]); // Solely fires exactly tracking native index updates!

  const handleExecute = async (type) => {
    if (!activeClose || !activeSession) return;
    setTradeLoading(true);

    const price = tradeForm.orderType === 'LIMIT' ? Number(tradeForm.limitPrice) : activeClose;
    if (tradeForm.orderType === 'LIMIT' && !tradeForm.limitPrice) {
       alert("Limit price required for Limit Orders");
       setTradeLoading(false);
       return;
    }

    let resolvedQty = Number(tradeForm.quantity);
    if (tradeForm.riskPerTrade && tradeForm.stopLoss) {
       // Risk calculation: Loss Distance scaled natively
       const riskAmt = (activeSession.currentBalance * Number(tradeForm.riskPerTrade)) / 100;
       const slDistance = Math.abs(price - Number(tradeForm.stopLoss));
       if (slDistance > 0) {
          resolvedQty = riskAmt / slDistance;
       }
    }

    try {
      await executeTradeApi({
        type,
        symbol,
        price,
        quantity: resolvedQty,
        sessionId: activeSession._id,
        currentIndex,
        orderType: tradeForm.orderType,
        limitPrice: tradeForm.limitPrice ? Number(tradeForm.limitPrice) : null,
        stopLoss: tradeForm.stopLoss ? Number(tradeForm.stopLoss) : null,
        takeProfit: tradeForm.takeProfit ? Number(tradeForm.takeProfit) : null,
        riskPerTrade: tradeForm.riskPerTrade ? Number(tradeForm.riskPerTrade) : null,
        regimeTrend: currentRegime?.trend || 'unknown',
        regimeVolatility: currentRegime?.volatility || 'unknown'
      });
      await loadTrades(); 
    } catch (e) {
      alert(`Trade Rejected: ${e.message}`);
    } finally {
      setTradeLoading(false);
    }
  };

  const tradeMarkers = useMemo(() => {
    const markers = [];
    trades.forEach(t => {
       if ((t.status === 'OPEN' || t.status === 'CLOSED') && t.entryIndex <= currentIndex) {
          const entryCandle = fullData[t.entryIndex - 1];
          if (entryCandle) {
             markers.push({
                time: entryCandle.time,
                position: t.type === 'BUY' ? 'belowBar' : 'aboveBar',
                color: t.type === 'BUY' ? '#10b981' : '#ef4444',
                shape: t.type === 'BUY' ? 'arrowUp' : 'arrowDown',
                text: `${t.type}`
             });
          }
       }
       if (t.status === 'CLOSED' && t.exitIndex <= currentIndex) {
          const exitCandle = fullData[t.exitIndex - 1];
          if (exitCandle) {
             markers.push({
                time: exitCandle.time,
                position: t.type === 'BUY' ? 'aboveBar' : 'belowBar', 
                color: t.type === 'BUY' ? '#ef4444' : '#10b981',
                shape: t.type === 'BUY' ? 'arrowDown' : 'arrowUp',
                text: `CLOSE`
             });
          }
       }
    });
    return markers.sort((a,b) => a.time - b.time);
  }, [trades, currentIndex, fullData]);

  const priceLines = useMemo(() => {
    const lines = [];
    trades.forEach(t => {
       if (t.entryIndex > currentIndex) return;
       if (t.status === 'PENDING') {
          lines.push({ price: t.entryPrice, color: '#f59e0b', title: `LMT ${t.type}` });
       }
       if (t.status === 'OPEN' || t.status === 'PENDING') {
          if (t.takeProfit) lines.push({ price: t.takeProfit, color: '#10b981', title: 'TP' });
          if (t.stopLoss)   lines.push({ price: t.stopLoss, color: '#ef4444', title: 'SL' });
       }
    });
    return lines;
  }, [trades, currentIndex]);

  const floatingPnL = trades.reduce((acc, t) => {
    if (t.entryIndex > currentIndex || t.status === 'PENDING') return acc; 
    
    if (t.status === 'OPEN') {
       if (activeClose) return acc + (t.type === 'BUY' ? (activeClose - t.entryPrice)*t.quantity : (t.entryPrice - activeClose)*t.quantity);
    } else {
       if (t.exitIndex <= currentIndex) {
          return acc + t.pnl;
       } else if (activeClose) {
          return acc + (t.type === 'BUY' ? (activeClose - t.entryPrice)*t.quantity : (t.entryPrice - activeClose)*t.quantity);
       }
    }
    return acc;
  }, 0);


  return (
    <div className="p-6 space-y-4">
      {/* Header bar */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-2xl font-bold text-textPrimary">Market Replay</h2>
          <p className="text-textSecondary text-sm mt-0.5">Advanced Conditional Execution Simulator</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!activeSession && SYMBOLS.map(s => (
            <button key={s} onClick={() => { setSymbol(s); reset(); }} className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border transition-all ${symbol === s ? 'bg-accentCyan/10 border-accentCyan/30 text-accentCyan' : 'bg-white/5 border-borderDim text-textMuted hover:text-textPrimary'}`}>
              {s}
            </button>
          ))}
          <button onClick={loadData} disabled={loading} className="p-2 rounded-lg border border-borderDim bg-white/5 text-textMuted hover:text-textPrimary hover:border-borderGlow transition-all disabled:opacity-40">
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Symbol', value: symbol },
          { label: 'Progress', value: totalCandles ? `${currentIndex} / ${totalCandles}` : '—' },
          { label: 'Asset Price', value: activeClose ? `$${activeClose.toLocaleString()}` : '—', color: 'text-textPrimary' },
          { label: 'Session PnL', value: floatingPnL !== null ? (floatingPnL >= 0 ? `+$${floatingPnL.toFixed(2)}` : `-$${Math.abs(floatingPnL).toFixed(2)}`) : '—', color: floatingPnL >= 0 ? 'text-accentGreen' : 'text-accentRed' }
        ].map(({ label, value, color }) => (
          <div key={label} className="glass-card p-3">
            <p className="text-xs text-textMuted uppercase tracking-widest mb-1">{label}</p>
            <p className={`text-base font-bold ${color || 'text-textPrimary'}`}>{value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-4">
        {/* Left main pane */}
        <div className="xl:col-span-3 space-y-4">
          <div className="glass-card p-4 min-h-[460px] flex flex-col justify-center relative">
            {loading ? (
              <div className="flex flex-col items-center justify-center gap-3 py-16 text-textMuted">
                <RefreshCw size={28} className="animate-spin text-accentBlue" />
                <span className="text-sm">Fetching Grid…</span>
              </div>
            ) : error ? (
              <div className="flex flex-col items-center justify-center gap-4 py-16">
                <AlertTriangle size={28} className="text-accentAmber" />
                <p className="text-sm text-textSecondary text-center">{error}</p>
              </div>
            ) : (
              <Chart
                data={chartData}
                height={420}
                regimeData={regimeData}
                currentIndex={currentIndex}
                tradeMarkers={tradeMarkers}
                priceLines={priceLines}
              />
            )}
          </div>

          <div className="glass-card p-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <button onClick={reset} className="p-2.5 rounded-xl bg-white/5 border border-borderDim text-textMuted hover:text-textPrimary transition-all"><RotateCcw size={16} /></button>
                <button onClick={isPlaying ? pause : play} disabled={loading || totalCandles === 0} className={`flex items-center gap-1.5 px-5 py-2 rounded-xl text-sm font-semibold border transition-all ${isPlaying ? 'bg-accentRed/10 border-accentRed/30 text-accentRed hover:bg-accentRed/20' : 'bg-accentGreen/10 border-accentGreen/30 text-accentGreen hover:bg-accentGreen/20'}`}>
                  {isPlaying ? <Pause size={16} /> : <Play size={16} />} {isPlaying ? 'Pause' : 'Play'}
                </button>
                <button onClick={stepBackward} disabled={loading || currentIndex <= 0} className="p-2.5 rounded-xl bg-white/5 border border-borderDim text-textMuted hover:text-textPrimary transition-all"><SkipBack size={16} /></button>
                <button onClick={stepForward} disabled={loading || currentIndex >= totalCandles} className="p-2.5 rounded-xl bg-white/5 border border-borderDim text-textMuted hover:text-textPrimary transition-all"><SkipForward size={16} /></button>
              </div>

              <div className="h-8 w-px bg-borderDim" />
              <div className="flex items-center gap-2">
                <Clock size={14} className="text-textMuted" />
                {SPEED_OPTIONS.map(s => (
                  <button key={s} onClick={() => changeSpeed(s)} className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${speed === s ? 'bg-accentCyan/10 border-accentCyan/30 text-accentCyan' : 'bg-white/5 border-borderDim text-textMuted hover:text-textPrimary'}`}>{s}</button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right sidebar trading pane */}
        <div className="space-y-4 flex flex-col">
          <div className="glass-card p-4">
             <h3 className="font-semibold text-textPrimary text-sm uppercase tracking-wide mb-3 border-b border-borderDim pb-2">Simulator Box</h3>
             {!activeSession ? (
                <div className="text-center text-xs text-textMuted p-2">Must lock into Session Manager to trade!</div>
             ) : (
                <div className="space-y-3">
                   {/* Tabs */}
                   <div className="flex bg-white/5 rounded-lg p-1 border border-borderDim">
                      {['MARKET', 'LIMIT'].map(t => (
                         <button key={t} onClick={() => setTradeForm(p => ({...p, orderType: t}))} className={`w-1/2 py-1.5 rounded-md text-xs font-bold transition-all ${tradeForm.orderType === t ? 'bg-accentBlue/20 text-accentBlue' : 'text-textMuted'}`}>{t}</button>
                      ))}
                   </div>
                   
                   {tradeForm.orderType === 'LIMIT' && (
                     <div>
                       <label className="text-[10px] text-textMuted uppercase tracking-wider block mb-1">Limit Price</label>
                       <input type="number" value={tradeForm.limitPrice} onChange={(e) => setTradeForm(p => ({ ...p, limitPrice: e.target.value }))} className="w-full bg-bgSecondary border border-borderDim rounded-lg p-2 text-textPrimary focus:outline-none text-sm" placeholder="Trigger price..." />
                     </div>
                   )}

                   <div className="grid grid-cols-2 gap-2">
                     <div>
                       <label className="text-[10px] text-textMuted uppercase tracking-wider block mb-1">Risk % <span className="opacity-50">(Auto Qty)</span></label>
                       <input type="number" step="0.1" value={tradeForm.riskPerTrade} onChange={(e) => setTradeForm(p => ({ ...p, riskPerTrade: e.target.value }))} className="w-full bg-bgSecondary border border-borderDim rounded-lg p-2 text-textPrimary focus:outline-none text-sm" placeholder="1%" />
                     </div>
                     <div>
                       <label className="text-[10px] text-textMuted uppercase tracking-wider block mb-1">Quantity</label>
                       <input type="number" step="0.001" value={tradeForm.quantity} onChange={(e) => setTradeForm(p => ({ ...p, quantity: e.target.value }))} className="w-full bg-bgSecondary border border-borderDim rounded-lg p-2 text-textPrimary focus:outline-none text-sm disabled:opacity-50" disabled={!!tradeForm.riskPerTrade && !!tradeForm.stopLoss} />
                     </div>
                   </div>

                   <div className="grid grid-cols-2 gap-2">
                     <div>
                       <label className="text-[10px] text-accentRed uppercase tracking-wider block mb-1">Stop Loss</label>
                       <input type="number" value={tradeForm.stopLoss} onChange={(e) => setTradeForm(p => ({ ...p, stopLoss: e.target.value }))} className="w-full bg-bgSecondary border border-borderDim rounded-lg p-2 text-textPrimary focus:outline-none focus:border-accentRed/50 text-sm" />
                     </div>
                     <div>
                       <label className="text-[10px] text-accentGreen uppercase tracking-wider block mb-1">Take Profit</label>
                       <input type="number" value={tradeForm.takeProfit} onChange={(e) => setTradeForm(p => ({ ...p, takeProfit: e.target.value }))} className="w-full bg-bgSecondary border border-borderDim rounded-lg p-2 text-textPrimary focus:outline-none focus:border-accentGreen/50 text-sm" />
                     </div>
                   </div>

                   <div className="grid grid-cols-2 gap-2 mt-2 pt-2 border-t border-borderDim">
                      <button onClick={() => handleExecute('BUY')} disabled={tradeLoading || !activeClose} className="flex justify-center gap-1.5 py-2.5 bg-accentGreen/10 border border-accentGreen/30 text-accentGreen hover:bg-accentGreen hover:text-black rounded-lg text-xs font-bold disabled:opacity-50"><TrendingUp size={14} /> BUY</button>
                      <button onClick={() => handleExecute('SELL')} disabled={tradeLoading || !activeClose} className="flex justify-center gap-1.5 py-2.5 bg-accentRed/10 border border-accentRed/30 text-accentRed hover:bg-accentRed hover:text-white rounded-lg text-xs font-bold disabled:opacity-50"><TrendingDown size={14} /> SELL</button>
                   </div>
                </div>
             )}
          </div>

          <div className="glass-card flex-1 relative overflow-hidden flex flex-col max-h-[300px]">
             <div className="flex gap-2 p-3 border-b border-borderDim">
                 {['ALL', 'PENDING', 'OPEN', 'CLOSED'].map(t => (
                    <button key={t} onClick={() => setTabFilter(t)} className={`text-[10px] font-bold px-2 py-1 rounded ${tabFilter === t ? 'bg-accentBlue/20 text-accentBlue' : 'text-textMuted bg-white/5'}`}>{t}</button>
                 ))}
             </div>
             <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {trades.length === 0 ? (
                   <p className="text-[10px] text-textMuted text-center">No trace records here.</p>
                ) : (
                   trades
                    .filter(t => t.entryIndex <= currentIndex)
                    .filter(t => tabFilter === 'ALL' || t.status === tabFilter)
                    .sort((a, b) => b.entryIndex - a.entryIndex)
                    .map(t => {
                      const isActiveTimeline = t.status === 'PENDING' || t.status === 'OPEN' || (t.status === 'CLOSED' && t.exitIndex > currentIndex);
                      const displayStatus = isActiveTimeline ? t.status : 'CLOSED';
                      if (tabFilter !== 'ALL' && displayStatus !== tabFilter) return null;

                      return (
                         <div key={t._id} className="bg-white/5 border border-white/5 p-2 rounded-lg text-xs">
                            <div className="flex justify-between items-center mb-1">
                               <div className="flex items-center gap-1.5">
                                  <span className={`text-[10px] px-1 rounded font-bold ${t.type === 'BUY' ? 'bg-accentGreen/20 text-accentGreen' : 'bg-accentRed/20 text-accentRed'}`}>{t.type}</span>
                                  <span className={`text-[10px] font-bold ${displayStatus === 'OPEN' ? 'text-accentBlue' : displayStatus === 'PENDING' ? 'text-accentAmber' : 'text-textMuted'}`}>{displayStatus}</span>
                               </div>
                               <span className="text-[10px] font-mono text-textMuted/50">ix:{t.entryIndex}</span>
                            </div>
                            <div className="text-[10px] text-textMuted font-mono">
                               <span>EN: ${t.entryPrice?.toLocaleString() || '---'} {t.quantity}U</span>
                            </div>
                            {(t.stopLoss || t.takeProfit) && (
                               <div className="flex gap-2 mt-1 text-[9px] font-mono">
                                  {t.stopLoss && <span className="text-accentRed border border-accentRed/20 px-1 rounded">SL ${t.stopLoss}</span>}
                                  {t.takeProfit && <span className="text-accentGreen border border-accentGreen/20 px-1 rounded">TP ${t.takeProfit}</span>}
                               </div>
                            )}
                            {displayStatus === 'CLOSED' && t.exitPrice && (
                               <div className="flex justify-between items-center text-[10px] text-textMuted font-mono mt-1 pt-1 border-t border-white/5">
                                  <span>EX: ${t.exitPrice.toLocaleString()}</span>
                                  <span className={t.pnl >= 0 ? 'text-accentGreen' : 'text-accentRed'}>{t.pnl >= 0 ? '+' : ''}${t.pnl?.toFixed(2)}</span>
                               </div>
                            )}
                         </div>
                      );
                   })
                )}
             </div>
          </div>
        </div>
      </div>
    </div>
  );
}
