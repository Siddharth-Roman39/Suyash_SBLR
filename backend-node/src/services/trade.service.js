/**
 * trade.service.js
 *
 * Simulated paper-trading engine mapped to Sessions.
 * All monetary values are in USD.
 */

import Trade   from '../models/trade.model.js';
import Session from '../models/session.model.js';

/**
 * Fetch a session.
 */
async function fetchSession(sessionId) {
  const session = await Session.findById(sessionId);
  if (!session) throw new Error(`Session ${sessionId} not found`);
  return session;
}

const round = (n) => Math.round(n * 1e8) / 1e8;

export async function placeBuyOrder(userId, sessionId, symbol, price, quantity, currentIndex, options = {}) {
  const { orderType = 'MARKET', limitPrice, stopLoss, takeProfit, riskPerTrade, regimeTrend = 'unknown', regimeVolatility = 'unknown' } = options;

  const cost = round((orderType === 'LIMIT' ? limitPrice : price) * quantity);
  const session = await fetchSession(sessionId);

  if (session.status === 'completed') {
    throw new Error('Cannot place trades in a completed session');
  }

  // LIMIT orders only require balance blocks when triggered? Actually let's reserve funds natively
  if (session.currentBalance < cost) {
    throw new Error(`Insufficient balance. Required: $${cost.toFixed(2)}, Available: $${session.currentBalance.toFixed(2)}`);
  }

  // Deduct balance reserved if it's MARKET
  if (orderType === 'MARKET') {
     session.currentBalance = round(session.currentBalance - cost);
     
     const existingIdx = session.positions.findIndex(p => p.symbol === symbol);
     if (existingIdx > -1) {
       const existing = session.positions[existingIdx];
       const totalQty = round(existing.quantity + quantity);
       const avgPrice = round((existing.quantity * existing.avgPrice + quantity * price) / totalQty);
       session.positions[existingIdx] = { symbol, quantity: totalQty, avgPrice };
     } else {
       session.positions.push({ symbol, quantity, avgPrice: price });
     }
     
     session.markModified('positions');
     await session.save();
  }

  const trade = await Trade.create({
    userId, sessionId, symbol, type: 'BUY',
    quantity,
    entryPrice: orderType === 'LIMIT' ? limitPrice : price,
    entryIndex: currentIndex,
    status: orderType === 'LIMIT' ? 'PENDING' : 'OPEN',
    orderType, limitPrice, stopLoss, takeProfit, riskPerTrade,
    regimeTrend, regimeVolatility
  });
  return { trade, session };
}

export async function placeSellOrder(userId, sessionId, symbol, price, quantity, currentIndex, options = {}) {
  const { orderType = 'MARKET', limitPrice, stopLoss, takeProfit, riskPerTrade, regimeTrend = 'unknown', regimeVolatility = 'unknown' } = options;

  const session = await fetchSession(sessionId);

  if (session.status === 'completed') {
    throw new Error('Cannot place trades in a completed session');
  }

  const posIdx = session.positions.findIndex(p => p.symbol === symbol);
  if (posIdx === -1) {
    throw new Error(`No position found for ${symbol} in this session`);
  }

  const position = session.positions[posIdx];
  if (position.quantity < quantity) {
    throw new Error(`Insufficient quantity. Requested: ${quantity}, Held: ${position.quantity}`);
  }

  const realizedPnl = round((price - position.avgPrice) * quantity);
  const proceeds    = round(price * quantity);

  session.currentBalance = round(session.currentBalance + proceeds);

  const remainingQty = round(position.quantity - quantity);
  if (remainingQty <= 0.00000001) { // Floating point safety
    session.positions.splice(posIdx, 1);
  } else {
    session.positions[posIdx] = {
      symbol,
      quantity: remainingQty,
      avgPrice: position.avgPrice,
    };
  }

  session.markModified('positions');
  await session.save();

  // Find OPEN trade explicitly mapped for this session+symbol
  const openTrade = await Trade.findOne({
    sessionId, symbol, status: 'OPEN'
  }).sort({ timestamp: 1 });

  if (openTrade) {
    openTrade.status = 'CLOSED';
    openTrade.exitIndex = currentIndex;
    openTrade.exitPrice = price;
    openTrade.pnl = realizedPnl;
    await openTrade.save();
  } else {
    // Failsafe in case of weird manual triggers but generally shouldn't trigger natively
    await Trade.create({
      userId, sessionId, symbol, type: 'SELL',
      entryPrice: price, exitPrice: price,
      entryIndex: currentIndex, exitIndex: currentIndex,
      quantity, pnl: 0, status: 'CLOSED',
      regimeTrend, regimeVolatility
    });
  }

  return { session, realizedPnl };
}

export async function getTradeHistory(userId, sessionId) {
  const query = {};
  if (userId) query.userId = userId;
  if (sessionId) query.sessionId = sessionId;
  return Trade.find(query).sort({ timestamp: -1 }).lean();
}
