import Trade from '../models/trade.model.js';

/**
 * Service to calculate Performance Analytics over Session Trades.
 */
export async function getSessionAnalytics(sessionId) {
  // We strictly analyze CLOSED trades containing active PnL logic
  const closedTrades = await Trade.find({ sessionId, status: 'CLOSED' }).sort({ exitIndex: 1 }).lean();

  if (closedTrades.length === 0) {
    return {
      totalTrades: 0,
      winRate: 0,
      totalPnL: 0,
      avgProfit: 0,
      avgLoss: 0,
      rrRatio: 0,
      maxDrawdown: 0,
      equityCurve: []
    };
  }

  const totalTrades = closedTrades.length;
  let winningTrades = 0;
  let losingTrades = 0;
  
  let grossProfit = 0;
  let grossLoss = 0;

  let peakEquity = 0;
  let maxDrawdown = 0;
  let currentEquity = 0;

  const equityCurve = []; // { exitIndex, equity }

  for (const t of closedTrades) {
    if (t.pnl > 0) {
      winningTrades++;
      grossProfit += t.pnl;
    } else if (t.pnl < 0) {
      losingTrades++;
      grossLoss += Math.abs(t.pnl);
    }
    
    currentEquity += t.pnl;
    
    if (currentEquity > peakEquity) {
      peakEquity = currentEquity;
    }
    
    const drawdown = peakEquity - currentEquity;
    if (drawdown > maxDrawdown) {
      maxDrawdown = drawdown;
    }

    equityCurve.push({
      time: t.exitIndex, 
      value: currentEquity
    });
  }

  const winRate = totalTrades > 0 ? (winningTrades / totalTrades) * 100 : 0;
  const avgProfit = winningTrades > 0 ? (grossProfit / winningTrades) : 0;
  const avgLoss = losingTrades > 0 ? (grossLoss / losingTrades) : 0;
  
  const rrRatio = avgLoss > 0 ? (avgProfit / avgLoss) : (avgProfit > 0 ? avgProfit : 0); // fallback

  return {
    totalTrades,
    winRate: Number(winRate.toFixed(2)),
    totalPnL: Number(currentEquity.toFixed(2)),
    avgProfit: Number(avgProfit.toFixed(2)),
    avgLoss: Number(avgLoss.toFixed(2)),
    rrRatio: Number(rrRatio.toFixed(2)),
    maxDrawdown: Number(maxDrawdown.toFixed(2)),
    equityCurve
  };
}
