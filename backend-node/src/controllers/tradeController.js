import asyncHandler from 'express-async-handler';
import {
  placeBuyOrder,
  placeSellOrder,
  getTradeHistory,
} from '../services/trade.service.js';
import { triggerLimitOrder, triggerCloseOrder } from '../services/orderExecution.service.js';

const PAPER_USER_ID = '000000000000000000000001';

/**
 * POST /api/trade/execute
 */
export const executeTrade = asyncHandler(async (req, res) => {
  const {
    type,
    symbol,
    price,
    quantity,
    userId = PAPER_USER_ID,
    sessionId, // REQUIRED NOW
    currentIndex,
    orderType = 'MARKET',
    limitPrice,
    stopLoss,
    takeProfit,
    riskPerTrade,
    regimeTrend = 'unknown',
    regimeVolatility = 'unknown'
  } = req.body;

  if (!sessionId) {
    res.status(400);
    throw new Error('sessionId is required');
  }
  if (!type || !symbol || price == null || quantity == null || currentIndex == null) {
    res.status(400);
    throw new Error('Missing required fields: type, symbol, price, quantity, currentIndex');
  }
  if (!['BUY', 'SELL'].includes(type.toUpperCase())) {
    res.status(400);
    throw new Error('type must be BUY or SELL');
  }
  if (Number(price) <= 0 || Number(quantity) <= 0) {
    res.status(400);
    throw new Error('price and quantity must be positive numbers');
  }

  const fn = type.toUpperCase() === 'BUY' ? placeBuyOrder : placeSellOrder;
  const result = await fn(userId, sessionId, symbol.toUpperCase(), Number(price), Number(quantity), Number(currentIndex), {
     orderType: orderType.toUpperCase(),
     limitPrice: limitPrice ? Number(limitPrice) : null,
     stopLoss: stopLoss ? Number(stopLoss) : null,
     takeProfit: takeProfit ? Number(takeProfit) : null,
     riskPerTrade: riskPerTrade ? Number(riskPerTrade) : null,
     regimeTrend,
     regimeVolatility
  });

  res.status(201).json({
    success: true,
    trade:     result.trade,
    session:   result.session,
    ...(result.realizedPnl !== undefined && { realizedPnl: result.realizedPnl }),
  });
});

/**
 * GET /api/trade/history/:userId
 */
export const getHistory = asyncHandler(async (req, res) => {
  const userId = req.params.userId || PAPER_USER_ID;
  const { sessionId } = req.query; // optional filter
  const trades = await getTradeHistory(userId, sessionId);
  res.json(trades);
});

/**
 * GET /api/trade/session/:sessionId
 */
export const getSessionTrades = asyncHandler(async (req, res) => {
  const { sessionId } = req.params;
  const trades = await getTradeHistory(null, sessionId);
  res.json(trades);
});

/**
 * POST /api/trade/trigger
 */
export const triggerOrder = asyncHandler(async (req, res) => {
  const { tradeId, triggerPrice, currentIndex, triggerType, regimeTrend = 'unknown', regimeVolatility = 'unknown' } = req.body;
  if (!tradeId || !triggerPrice || !currentIndex || !triggerType) {
     res.status(400);
     throw new Error('tradeId, triggerPrice, currentIndex, triggerType are required');
  }

  let result;
  if (triggerType === 'LIMIT_FILL') {
     result = await triggerLimitOrder(tradeId, Number(triggerPrice), Number(currentIndex), regimeTrend, regimeVolatility);
  } else {
     result = await triggerCloseOrder(tradeId, Number(triggerPrice), Number(currentIndex));
  }
  
  res.json({ success: true, ...result });
});
