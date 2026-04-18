import Trade from '../models/trade.model.js';
import Session from '../models/session.model.js';

const round = (n) => Math.round(n * 1e8) / 1e8;

export async function triggerCloseOrder(tradeId, currentPrice, currentIndex) {
   const trade = await Trade.findById(tradeId);
   if (!trade || trade.status !== 'OPEN') throw new Error('Trade is not OPEN');
   
   const session = await Session.findById(trade.sessionId);

   let realizedPnl = 0;
   if (trade.type === 'BUY') {
      realizedPnl = round((currentPrice - trade.entryPrice) * trade.quantity);
      const proceeds = round(currentPrice * trade.quantity);
      session.currentBalance = round(session.currentBalance + proceeds);
   } else if (trade.type === 'SELL') {
      realizedPnl = round((trade.entryPrice - currentPrice) * trade.quantity);
      const costToClose = round(currentPrice * trade.quantity);
      session.currentBalance = round(session.currentBalance - costToClose);
   }

   const posIdx = session.positions.findIndex(p => p.symbol === trade.symbol);
   if (posIdx > -1) {
      let currentNetQty = session.positions[posIdx].quantity;
      let adjustment = trade.type === 'BUY' ? -trade.quantity : trade.quantity;
      let newQty = round(currentNetQty + adjustment);
      
      if (Math.abs(newQty) <= 0.00000001) {
         session.positions.splice(posIdx, 1);
      } else {
         session.positions[posIdx].quantity = newQty;
      }
      session.markModified('positions');
   }
   
   await session.save();

   trade.status = 'CLOSED';
   trade.exitIndex = currentIndex;
   trade.exitPrice = currentPrice;
   trade.pnl = realizedPnl;
   await trade.save();

   return { trade, session };
}

export async function triggerLimitOrder(tradeId, currentPrice, currentIndex, regimeTrend, regimeVolatility) {
   const trade = await Trade.findById(tradeId);
   if (!trade || trade.status !== 'PENDING') throw new Error('Trade is not PENDING');
   
   const session = await Session.findById(trade.sessionId);

   if (trade.type === 'BUY') {
       const cost = round(trade.entryPrice * trade.quantity);
       if (session.currentBalance < cost) {
           trade.status = 'CLOSED';
           trade.exitIndex = currentIndex; 
           trade.pnl = 0;
           await trade.save();
           throw new Error(`Insufficient funds triggered limits dropping execution!`);
       }
       session.currentBalance = round(session.currentBalance - cost);
   } else if (trade.type === 'SELL') {
       const proceeds = round(trade.entryPrice * trade.quantity);
       session.currentBalance = round(session.currentBalance + proceeds);
   }

   const existingIdx = session.positions.findIndex(p => p.symbol === trade.symbol);
   let adjustment = trade.type === 'BUY' ? trade.quantity : -trade.quantity;

   if (existingIdx > -1) {
      const existing = session.positions[existingIdx];
      const totalQty = round(existing.quantity + adjustment);
      // For dashboard mapping, calculate loosely positive average price
      const avgPrice = totalQty === 0 ? 0 : round((existing.quantity * Math.abs(existing.avgPrice) + trade.quantity * currentPrice) / totalQty);
      if (Math.abs(totalQty) <= 0.00000001) {
          session.positions.splice(existingIdx, 1);
      } else {
          session.positions[existingIdx] = { symbol: trade.symbol, quantity: totalQty, avgPrice: Math.abs(avgPrice) };
      }
   } else {
      session.positions.push({ symbol: trade.symbol, quantity: adjustment, avgPrice: currentPrice });
   }

   session.markModified('positions');
   await session.save();

   trade.status = 'OPEN';
   trade.entryIndex = currentIndex; 
   trade.entryPrice = currentPrice; 
   if (regimeTrend !== 'unknown') trade.regimeTrend = regimeTrend;
   if (regimeVolatility !== 'unknown') trade.regimeVolatility = regimeVolatility;
   await trade.save();

   return { trade, session };
}
