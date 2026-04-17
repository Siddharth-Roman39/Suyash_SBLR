import React, { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { TrendingUp, ArrowUpRight, ArrowDownRight, Wifi, WifiOff, RefreshCw, Wallet, LayoutGrid, Info } from 'lucide-react';
import Chart from '../components/chart/Chart';
import { fetchMarketData, executeTrade, getSession } from '../services/api';
import { useMarketStream } from '../hooks/useMarketStream';

const SYMBOLS   = ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT'];
const INTERVALS = ['1m', '5m', '15m', '1h'];
const MOCK_USER = '000000000000000000000001';

export default function Trading() {
  const activeSession = useSelector(state => state.session.activeSession);
  const navigate = useNavigate();

  const [symbol,   setSymbol]   = useState(activeSession?.asset || 'BTCUSDT');
  const [interval, setInterval_] = useState(activeSession?.timeframe || '1m');
  const [seedData, setSeedData] = useState([]);
  const [loading,  setLoading]  = useState(false);

  // Session state acts as portfolio
  const [sessionData, setSessionData] = useState(null);
  const [tradeForm, setTradeForm] = useState({ type: 'BUY', quantity: 1 });
  const [tradeLoading, setTradeLoading] = useState(false);
  const [tradeError, setTradeError] = useState(null);

  // Load historical seed data
  const loadSeed = async (sym, intv) => {
    setLoading(true);
    try {
      const data = await fetchMarketData({ symbol: sym, interval: intv, limit: 100 });
      setSeedData(data);
    } catch (_) {
      setSeedData([]);
    } finally {
      setLoading(false);
    }
  };

  // Load Session instead of global Portfolio
  const loadSessionTracking = async () => {
    if (!activeSession) return;
    try {
      const data = await getSession(activeSession._id);
      setSessionData(data);
    } catch (err) {
      console.error("Failed to load session tracking", err);
    }
  };

  useEffect(() => { 
    loadSeed(symbol, interval); 
    loadSessionTracking();
  }, [symbol, interval, activeSession]);

  const { liveCandles, latestCandle, isConnected } = useMarketStream(symbol, interval, seedData);

  const first = liveCandles[0];
  const last  = latestCandle || liveCandles.at(-1);
  const pct   = first && last
    ? (((last.close - first.open) / first.open) * 100).toFixed(2)
    : null;

  // Execute Trade Handler
  const handleTrade = async (e) => {
    e.preventDefault();
    if (!last || !activeSession) return;
    setTradeLoading(true);
    setTradeError(null);
    try {
      await executeTrade({
        type: tradeForm.type,
        symbol: symbol,
        price: last.close, // Execute at latest market stream price
        quantity: tradeForm.quantity,
        userId: MOCK_USER,
        sessionId: activeSession._id
      });
      await loadSessionTracking(); // Refresh portfolio visually
    } catch (err) {
      setTradeError(err.message);
    } finally {
      setTradeLoading(false);
    }
  };

  if (!activeSession) {
     return (
        <div className="p-6 h-full flex flex-col items-center justify-center space-y-4">
           <Info size={40} className="text-accentBlue" />
           <h2 className="text-2xl font-bold">No Active Session</h2>
           <p className="text-textMuted">You must start a session to engage in Paper Trading.</p>
           <button onClick={() => navigate('/sessions')} className="px-6 py-2 bg-accentBlue text-white rounded-lg font-bold">Manage Sessions</button>
        </div>
     );
  }

  return (
    <div className="p-6 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-2xl font-bold text-textPrimary">Live Trading</h2>
          <p className="text-textSecondary text-sm mt-0.5">Session: <span className="text-accentBlue font-bold">{activeSession.name}</span></p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {/* Connection badge */}
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-semibold ${
            isConnected
              ? 'bg-accentGreen/10 border-accentGreen/20 text-accentGreen'
              : 'bg-accentRed/10 border-accentRed/20 text-accentRed'
          }`}>
            {isConnected ? <Wifi size={13} /> : <WifiOff size={13} />}
            {isConnected ? 'Connected' : 'Disconnected'}
          </div>
          {/* Symbol switcher */}
          {!activeSession && SYMBOLS.map(s => (
            <button
              key={s}
              onClick={() => setSymbol(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border transition-all ${
                symbol === s
                  ? 'bg-accentCyan/10 border-accentCyan/30 text-accentCyan'
                  : 'bg-white/5 border-borderDim text-textMuted hover:text-textPrimary'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Real-time Market Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Market Price', value: last?.close?.toLocaleString() ?? '—' },
          { label: 'High',       value: last?.high?.toLocaleString()  ?? '—' },
          { label: 'Low',        value: last?.low?.toLocaleString()   ?? '—' },
          {
            label: 'Change',
            value: pct !== null ? `${pct}%` : '—',
            color: pct !== null ? (Number(pct) >= 0 ? 'text-accentGreen' : 'text-accentRed') : '',
          },
        ].map(({ label, value, color }) => (
          <div key={label} className="glass-card p-3">
            <p className="text-xs text-textMuted uppercase tracking-widest mb-1">{label}</p>
            <p className={`text-base font-bold ${color || 'text-textPrimary'}`}>{value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left Column: Chart (Takes 2/3 space) */}
        <div className="col-span-2 space-y-4">
          <div className="flex items-center gap-2">
            {!activeSession && INTERVALS.map(iv => (
              <button
                key={iv}
                onClick={() => setInterval_(iv)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                  interval === iv
                    ? 'bg-accentPurple/10 border-accentPurple/30 text-accentPurple'
                    : 'bg-white/5 border-borderDim text-textMuted hover:text-textPrimary'
                }`}
              >
                {iv}
              </button>
            ))}
          </div>

          <div className="glass-card p-4 min-h-[460px] flex flex-col justify-center relative">
            {loading ? (
              <div className="flex flex-col items-center gap-3 py-16 text-textMuted">
                <RefreshCw size={28} className="animate-spin text-accentBlue" />
                <span className="text-sm">Syncing Stream…</span>
              </div>
            ) : (
              <Chart data={liveCandles} height={420} />
            )}
          </div>
        </div>

        {/* Right Column: Trading & Portfolio Array */}
        <div className="space-y-4 flex flex-col">
          {/* Execution Box */}
          <div className="glass-card p-5">
            <h3 className="font-semibold text-textPrimary mb-4 flex items-center gap-2 text-sm uppercase tracking-wide">
              <TrendingUp size={16} className="text-accentBlue" /> Execute Trade
            </h3>
            <form onSubmit={handleTrade} className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTradeForm(p => ({ ...p, type: 'BUY' }))}
                  className={`py-2 rounded-lg text-sm font-bold border transition-all ${tradeForm.type === 'BUY' ? 'bg-accentGreen/20 text-accentGreen border-accentGreen/50' : 'bg-white/5 text-textMuted border-borderDim hover:text-textPrimary'}`}
                >
                  BUY
                </button>
                <button
                  type="button"
                  onClick={() => setTradeForm(p => ({ ...p, type: 'SELL' }))}
                  className={`py-2 rounded-lg text-sm font-bold border transition-all ${tradeForm.type === 'SELL' ? 'bg-accentRed/20 text-accentRed border-accentRed/50' : 'bg-white/5 text-textMuted border-borderDim hover:text-textPrimary'}`}
                >
                  SELL
                </button>
              </div>

              <div>
                <label className="text-xs text-textMuted uppercase tracking-wider block mb-1">Execution Price (Live)</label>
                <div className="w-full bg-white/5 border border-borderDim rounded-lg p-2.5 text-textPrimary font-mono">
                  ${last?.close?.toLocaleString() || '---'}
                </div>
              </div>

              <div>
                <label className="text-xs text-textMuted uppercase tracking-wider block mb-1">Quantity</label>
                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  value={tradeForm.quantity}
                  onChange={(e) => setTradeForm(p => ({ ...p, quantity: e.target.value }))}
                  className="w-full bg-bgSecondary border border-borderDim rounded-lg p-2.5 text-textPrimary focus:outline-none focus:border-accentBlue/50"
                  required
                />
              </div>

              {tradeError && <p className="text-xs text-accentRed bg-accentRed/10 p-2 rounded">{tradeError}</p>}

              <button
                type="submit"
                disabled={tradeLoading || !last}
                className={`w-full py-2.5 rounded-lg font-bold text-sm transition-all disabled:opacity-50 ${tradeForm.type === 'BUY' ? 'bg-accentGreen hover:bg-accentGreen/90 text-bgPrimary' : 'bg-accentRed hover:bg-accentRed/90 text-white'}`}
              >
                {tradeLoading ? <RefreshCw size={16} className="animate-spin mx-auto" /> : `Execute ${tradeForm.type} Order`}
              </button>
            </form>
          </div>

          {/* Portfolio Status Box */}
          <div className="glass-card p-5 flex-1 relative overflow-auto max-h-[300px]">
            <h3 className="font-semibold text-textPrimary mb-4 flex items-center gap-2 text-sm uppercase tracking-wide">
              <Wallet size={16} className="text-accentBlue" /> Session Portfolio
            </h3>
            {sessionData ? (
              <div className="space-y-4">
                <div className="bg-white/5 rounded-xl p-4 border border-borderDim">
                  <p className="text-xs text-textMuted tracking-wider uppercase mb-1">Available USD</p>
                  <p className="text-2xl font-bold text-textPrimary">${sessionData.currentBalance.toLocaleString()}</p>
                </div>

                <div>
                  <p className="text-xs text-textMuted tracking-wider uppercase mb-2">Open Positions</p>
                  {sessionData.positions?.length === 0 ? (
                    <p className="text-sm text-textMuted italic bg-white/5 p-3 rounded-lg text-center">No open positions.</p>
                  ) : (
                    <ul className="space-y-2">
                      {sessionData.positions?.map((pos) => {
                        const isCurrentSymbol = pos.symbol === symbol;
                        const floatingPnl = (isCurrentSymbol && last) ? ((last.close - pos.avgPrice) * pos.quantity).toFixed(2) : null;
                        return (
                          <li key={pos.symbol} className="bg-bgSecondary border border-borderDim rounded-lg p-3">
                            <div className="flex justify-between items-center mb-1">
                              <span className="font-mono font-bold text-sm">{pos.symbol}</span>
                              <span className="text-sm font-semibold">{pos.quantity} units</span>
                            </div>
                            <div className="flex justify-between items-center text-xs text-textMuted">
                              <span>Entry: ${pos.avgPrice.toLocaleString()}</span>
                              {floatingPnl !== null && (
                                <span className={floatingPnl >= 0 ? 'text-accentGreen flex items-center' : 'text-accentRed flex items-center'}>
                                  {floatingPnl >= 0 ? '+' : ''}${floatingPnl}
                                </span>
                              )}
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex justify-center items-center h-full text-textMuted">
                {loading ? <RefreshCw className="animate-spin" /> : "Booting Session Tracker..."}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
