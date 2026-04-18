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
       const avgPrice = totalQty === 0 ? 0 : round((existing.quantity * Math.abs(existing.avgPrice) + quantity * price) / totalQty);
       
       if (totalQty === 0) {
           session.positions.splice(existingIdx, 1);
       } else {
           session.positions[existingIdx] = { symbol, quantity: totalQty, avgPrice };
       }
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

  const proceeds = round((orderType === 'LIMIT' ? limitPrice : price) * quantity);
  const session = await fetchSession(sessionId);

  if (session.status === 'completed') {
    throw new Error('Cannot place trades in a completed session');
  }

  if (orderType === 'MARKET') {
     session.currentBalance = round(session.currentBalance + proceeds);
     
     const existingIdx = session.positions.findIndex(p => p.symbol === symbol);
     if (existingIdx > -1) {
       const existing = session.positions[existingIdx];
       const totalQty = round(existing.quantity - quantity);
       const avgPrice = totalQty === 0 ? 0 : round((existing.quantity * Math.abs(existing.avgPrice) - quantity * price) / totalQty);
       
       if (totalQty === 0) {
           session.positions.splice(existingIdx, 1);
       } else {
           session.positions[existingIdx] = { symbol, quantity: totalQty, avgPrice: Math.abs(avgPrice) };
       }
     } else {
       session.positions.push({ symbol, quantity: -quantity, avgPrice: price });
     }
     
     session.markModified('positions');
     await session.save();
  }

  const trade = await Trade.create({
    userId, sessionId, symbol, type: 'SELL',
    quantity,
    entryPrice: orderType === 'LIMIT' ? limitPrice : price,
    entryIndex: currentIndex,
    status: orderType === 'LIMIT' ? 'PENDING' : 'OPEN',
    orderType, limitPrice, stopLoss, takeProfit, riskPerTrade,
    regimeTrend, regimeVolatility
  });

  return { trade, session };
}

export async function getTradeHistory(userId, sessionId) {
  const query = {};
  if (userId) query.userId = userId;
  if (sessionId) query.sessionId = sessionId;
  return Trade.find(query).sort({ timestamp: -1 }).lean();
}
