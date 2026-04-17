import Trade from '../models/trade.model.js';

export async function getRegimeAnalytics(sessionId) {
  const trades = await Trade.find({ sessionId, status: 'CLOSED' }).lean();

  const metrics = {
    bull_low: { trades: 0, wins: 0, pnl: 0, totalProfit: 0, totalLoss: 0 },
    bull_high: { trades: 0, wins: 0, pnl: 0, totalProfit: 0, totalLoss: 0 },
    bear_low: { trades: 0, wins: 0, pnl: 0, totalProfit: 0, totalLoss: 0 },
    bear_high: { trades: 0, wins: 0, pnl: 0, totalProfit: 0, totalLoss: 0 },
    unknown: { trades: 0, wins: 0, pnl: 0, totalProfit: 0, totalLoss: 0 },
  };

  trades.forEach(t => {
    const trend = t.regimeTrend || 'unknown';
    const vol = t.regimeVolatility || 'unknown';
    const key = trend === 'unknown' || vol === 'unknown' ? 'unknown' : `${trend}_${vol}`;
    
    if (!metrics[key]) return;

    metrics[key].trades += 1;
    metrics[key].pnl += t.pnl || 0;
    
    if ((t.pnl || 0) > 0) {
      metrics[key].wins += 1;
      metrics[key].totalProfit += t.pnl;
    } else {
      metrics[key].totalLoss += Math.abs(t.pnl || 0);
    }
  });

  const formatOutput = (m) => {
     const winRate = m.trades > 0 ? Math.round((m.wins / m.trades) * 100) : 0;
     const avgProfit = m.wins > 0 ? Number((m.totalProfit / m.wins).toFixed(2)) : 0;
     const losses = m.trades - m.wins;
     const avgLoss = losses > 0 ? Number((m.totalLoss / losses).toFixed(2)) : 0;
     return {
        trades: m.trades,
        winRate,
        pnl: Number(m.pnl.toFixed(2)),
        avgProfit,
        avgLoss
     };
  };

  return {
    bull_low: formatOutput(metrics.bull_low),
    bull_high: formatOutput(metrics.bull_high),
    bear_low: formatOutput(metrics.bear_low),
    bear_high: formatOutput(metrics.bear_high),
    unknown: formatOutput(metrics.unknown)
  };
}
