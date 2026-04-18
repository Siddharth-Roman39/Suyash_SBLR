import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Play, Pause, SkipForward, SkipBack, RotateCcw,
  RefreshCw, AlertTriangle, ChevronRight, Clock,
  TrendingDown, TrendingUp, X, Trash2
} from 'lucide-react';
import Chart from '../components/chart/Chart';
import { fetchMarketData, fetchRegimeData, updateSession, fetchSessionTrades, executeTrade as executeTradeApi, triggerTradeApi, resetSessionTrades } from '../services/api';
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
  const [limit,    setLimit]    = useState(1000);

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
      const payload = { symbol, interval, limit };
      if (activeSession) {
         if (activeSession.startDate) payload.startTime = new Date(activeSession.startDate).getTime();
         if (activeSession.endDate) payload.endTime = new Date(activeSession.endDate).getTime() + (24 * 60 * 60 * 1000) - 1;
      }
      const data = await fetchMarketData(payload);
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

  const activeIdx = Math.max(0, currentIndex - 1);
  const currentRegime = regimeData[activeIdx] ?? null;
  const activeCandle = fullData[activeIdx];
  const activeClose = activeCandle?.close || null;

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

  const liveBalance = activeSession ? (activeSession.initialBalance + floatingPnL) : 0;

  // Sync state upward to DB periodically
  useEffect(() => {
    if (activeSession && currentIndex > activeSession.currentIndex) {
       const timer = setTimeout(() => {
           updateSession(activeSession._id, { currentIndex, totalEquity: liveBalance }).catch(console.error);
       }, 2000);
       return () => clearTimeout(timer);
    }
  }, [currentIndex, activeSession, liveBalance]);

  const chartData = useMemo(() => {
    if (replayData.length === 0) return fullData;
    const filled = [...replayData];
    for (let i = replayData.length; i < fullData.length; i++) {
        filled.push({ time: fullData[i].time });
    }
    return filled;
  }, [replayData, fullData]);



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

  const handleManualClose = async (tradeId) => {
    if (!activeClose || tradeLoading) return;
    setTradeLoading(true);
    try {
      await triggerTradeApi({
        tradeId,
        triggerPrice: activeClose,
        currentIndex,
        triggerType: 'MANUAL_CLOSE'
      });
      await loadTrades();
    } catch (e) {
      alert(`Manual close failed: ${e.message}`);
    } finally {
      setTradeLoading(false);
    }
  };

  const handleResetSession = async () => {
    if (!activeSession) return;
    if (!window.confirm("Are you sure you want to delete all trades and reset the simulation?")) return;
    
    try {
      setLoading(true);
      await resetSessionTrades(activeSession._id);
      window.location.reload(); 
    } catch (e) {
      alert(e.message);
      setLoading(false);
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



  return (
    <div className="p-6 space-y-4">
      {/* Header bar */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold text-textPrimary">
              {activeSession ? activeSession.name : 'Market Replay'}
            </h2>
            {activeSession && (
              <span className={`px-3 py-1 rounded-xl text-sm font-bold font-mono transition-colors ${liveBalance >= activeSession.initialBalance ? 'bg-accentGreen/10 border border-accentGreen/20 text-accentGreen shadow-[0_0_10px_rgba(16,185,129,0.1)]' : 'bg-accentRed/10 border border-accentRed/20 text-accentRed shadow-[0_0_10px_rgba(239,68,68,0.1)]'}`}>
                Balance: ${liveBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            )}
          </div>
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
          {activeSession && (
             <button onClick={handleResetSession} disabled={loading} title="Wipe Session Trades & Reset" className="p-2 rounded-lg border border-accentRed/20 bg-accentRed/5 text-accentRed hover:bg-accentRed hover:text-white transition-all disabled:opacity-40 ml-2">
               <Trash2 size={15} />
             </button>
          )}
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

                   <div className="grid grid-cols-2 gap-3 mt-4 pt-4 border-t border-borderDim">
                      <button onClick={() => handleExecute('BUY')} disabled={tradeLoading || !activeClose} className="flex flex-col items-center justify-center py-4 bg-accentGreen/10 border border-accentGreen/30 text-accentGreen hover:bg-accentGreen hover:text-black rounded-xl font-bold disabled:opacity-50 transition-all duration-300 ease-out hover:-translate-y-1 hover:scale-[1.02] active:scale-95 active:translate-y-0 shadow-[0_0_15px_rgba(16,185,129,0.1)] hover:shadow-[0_0_30px_rgba(16,185,129,0.4)] relative overflow-hidden group">
                         <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                         <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider mb-1 opacity-80 relative z-10"><TrendingUp size={14} /> Buy / Long</span>
                         <span className="font-mono text-lg relative z-10">{activeClose ? `$${activeClose.toLocaleString(undefined, {minimumFractionDigits: 2})}` : '---'}</span>
                      </button>
                      <button onClick={() => handleExecute('SELL')} disabled={tradeLoading || !activeClose} className="flex flex-col items-center justify-center py-4 bg-accentRed/10 border border-accentRed/30 text-accentRed hover:bg-accentRed hover:text-white rounded-xl font-bold disabled:opacity-50 transition-all duration-300 ease-out hover:-translate-y-1 hover:scale-[1.02] active:scale-95 active:translate-y-0 shadow-[0_0_15px_rgba(239,68,68,0.1)] hover:shadow-[0_0_30px_rgba(239,68,68,0.4)] relative overflow-hidden group">
                         <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                         <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider mb-1 opacity-80 relative z-10"><TrendingDown size={14} /> Sell / Short</span>
                         <span className="font-mono text-lg relative z-10">{activeClose ? `$${activeClose.toLocaleString(undefined, {minimumFractionDigits: 2})}` : '---'}</span>
                      </button>
                   </div>
                </div>
             )}
          </div>
        </div>
      </div>

      {/* Bottom Terminal (MetaTrader 4 Style) */}
      <div className="glass-card mt-4 p-0 overflow-hidden flex flex-col h-[280px]">
        <div className="flex bg-[#111115] border-b border-borderDim text-xs font-semibold">
           {['Trade', 'Exposure', 'History', 'Toolbox'].map(t => (
             <button key={t} onClick={() => setTabFilter(t === 'History' ? 'CLOSED' : t === 'Trade' ? 'OPEN' : t)} 
                     className={`px-6 py-2 border-r border-borderDim transition-all ${
                         (t === 'Trade' && tabFilter === 'OPEN') || (t === 'History' && tabFilter === 'CLOSED') || (tabFilter === t)
                         ? 'bg-bgSecondary text-accentBlue shadow-[inset_0_2px_0_theme(colors.accentBlue)]' 
                         : 'text-textMuted hover:bg-white/5'
                     }`}>
                {t}
             </button>
           ))}
        </div>

        <div className="flex-1 overflow-auto p-0 bg-[#08080a]">
           <table className="w-full text-left text-xs whitespace-nowrap">
             <thead className="sticky top-0 bg-[#16161a] text-textMuted border-b border-borderDim z-10">
               <tr>
                 <th className="px-4 py-2 font-medium">Ticket</th>
                 <th className="px-4 py-2 font-medium">Time (ix)</th>
                 <th className="px-4 py-2 font-medium">Type</th>
                 <th className="px-4 py-2 font-medium">Volume</th>
                 <th className="px-4 py-2 font-medium">Entry Price</th>
                 <th className="px-4 py-2 font-medium">S / L</th>
                 <th className="px-4 py-2 font-medium">T / P</th>
                 <th className="px-4 py-2 font-medium text-right">Current Price</th>
                 <th className="px-4 py-2 font-medium text-right">Profit</th>
                 <th className="px-4 py-2 text-center w-10"></th>
               </tr>
             </thead>
             <tbody className="divide-y divide-borderDim/50 font-mono text-[11px]">
                {trades
                  .filter(t => t.entryIndex <= currentIndex)
                  .filter(t => tabFilter === 'ALL' || (tabFilter === 'OPEN' ? (t.status === 'OPEN' || t.status === 'PENDING') : t.status === tabFilter))
                  .sort((a, b) => b.entryIndex - a.entryIndex)
                  .map(t => {
                     const isClosed = t.status === 'CLOSED' && t.exitIndex <= currentIndex;
                     
                     let currentPnl = t.pnl || 0;
                     if (!isClosed && activeClose) {
                        currentPnl = t.type === 'BUY' ? (activeClose - t.entryPrice) * t.quantity : (t.entryPrice - activeClose) * t.quantity;
                     }
                     
                     return (
                        <tr key={t._id} className="hover:bg-white/5 transition-colors group">
                          <td className="px-4 py-1.5 text-textSecondary">{t._id.slice(-6)}</td>
                          <td className="px-4 py-1.5">{t.entryIndex}</td>
                          <td className={`px-4 py-1.5 font-bold ${t.type === 'BUY' ? 'text-accentBlue' : 'text-accentRed'}`}>{t.type.toLowerCase()}</td>
                          <td className="px-4 py-1.5">{t.quantity.toFixed(3)}</td>
                          <td className="px-4 py-1.5">{t.entryPrice.toFixed(2)}</td>
                          <td className="px-4 py-1.5 text-textMuted">{t.stopLoss ? t.stopLoss.toFixed(2) : '0.00'}</td>
                          <td className="px-4 py-1.5 text-textMuted">{t.takeProfit ? t.takeProfit.toFixed(2) : '0.00'}</td>
                          <td className="px-4 py-1.5 text-right">{isClosed ? t.exitPrice?.toFixed(2) : activeClose?.toFixed(2) || '---'}</td>
                          <td className={`px-4 py-1.5 text-right font-bold ${currentPnl > 0 ? 'text-accentGreen' : currentPnl < 0 ? 'text-accentRed' : 'text-textPrimary'}`}>
                             {currentPnl > 0 ? '+' : ''}{currentPnl.toFixed(2)}
                          </td>
                          <td className="px-4 py-1.5 text-center">
                             {!isClosed && (
                               <button 
                                 onClick={() => handleManualClose(t._id)}
                                 className="text-textMuted hover:text-accentRed transition-colors opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-accentRed/10">
                                 <X size={14} />
                               </button>
                             )}
                          </td>
                        </tr>
                     );
                  })}
             </tbody>
           </table>
           
           <div className="sticky bottom-0 bg-[#16161a] border-t border-borderDim px-4 py-1.5 flex justify-between text-[11px] font-mono text-textMuted shadow-[0_-5px_15px_rgba(0,0,0,0.5)]">
               <div className="flex gap-4">
                  <span>Balance: <strong className="text-textPrimary">${activeSession?.currentBalance?.toFixed(2) || '0.00'}</strong></span>
                  <span>Equity: <strong className="text-textPrimary">${activeSession ? liveBalance.toLocaleString(undefined, {minimumFractionDigits: 2}) : '0.00'}</strong></span>
                  <span>Free Margin: <strong className="text-textPrimary">${activeSession?.currentBalance?.toFixed(2) || '0.00'}</strong></span>
               </div>
               <div className="font-bold">
                  Total Floating PnL: <span className={floatingPnL > 0 ? 'text-accentGreen' : floatingPnL < 0 ? 'text-accentRed' : 'text-textPrimary'}>
                    {floatingPnL > 0 ? '+' : ''}{floatingPnL?.toFixed(2) || '0.00'}
                  </span>
               </div>
           </div>
        </div>
      </div>
    </div>
  );
}
