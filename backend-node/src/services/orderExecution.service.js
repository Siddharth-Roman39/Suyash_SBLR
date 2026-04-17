import Trade from '../models/trade.model.js';
import Session from '../models/session.model.js';

const round = (n) => Math.round(n * 1e8) / 1e8;

export async function triggerCloseOrder(tradeId, currentPrice, currentIndex) {
   const trade = await Trade.findById(tradeId);
   if (!trade || trade.status !== 'OPEN') throw new Error('Trade is not OPEN');
   
   const session = await Session.findById(trade.sessionId);

   const posIdx = session.positions.findIndex(p => p.symbol === trade.symbol);
   if (posIdx > -1) {
      const position = session.positions[posIdx];
      const realizedPnl = round((currentPrice - position.avgPrice) * trade.quantity);
      const proceeds = round(currentPrice * trade.quantity);
      
      session.currentBalance = round(session.currentBalance + proceeds);
      
      const remainingQty = round(position.quantity - trade.quantity);
      if (remainingQty <= 0.00000001) {
         session.positions.splice(posIdx, 1);
      } else {
         session.positions[posIdx] = { symbol: trade.symbol, quantity: remainingQty, avgPrice: position.avgPrice };
      }
      
      session.markModified('positions');
      await session.save();

      trade.status = 'CLOSED';
      trade.exitIndex = currentIndex;
      trade.exitPrice = currentPrice;
      trade.pnl = realizedPnl;
      await trade.save();
   }
   return { trade, session };
}

export async function triggerLimitOrder(tradeId, currentPrice, currentIndex, regimeTrend, regimeVolatility) {
   const trade = await Trade.findById(tradeId);
   if (!trade || trade.status !== 'PENDING') throw new Error('Trade is not PENDING');
   
   const session = await Session.findById(trade.sessionId);
   const cost = round(trade.entryPrice * trade.quantity);

   if (session.currentBalance < cost) {
       trade.status = 'CLOSED';
       trade.exitIndex = currentIndex; 
       trade.pnl = 0;
       await trade.save();
       throw new Error(`Insufficient funds triggered limits dropping execution!`);
   }

   session.currentBalance = round(session.currentBalance - cost);

   const existingIdx = session.positions.findIndex(p => p.symbol === trade.symbol);
   if (existingIdx > -1) {
      const existing = session.positions[existingIdx];
      const totalQty = round(existing.quantity + trade.quantity);
      const avgPrice = round((existing.quantity * existing.avgPrice + trade.quantity * currentPrice) / totalQty);
      session.positions[existingIdx] = { symbol: trade.symbol, quantity: totalQty, avgPrice };
   } else {
      session.positions.push({ symbol: trade.symbol, quantity: trade.quantity, avgPrice: currentPrice });
   }

   session.markModified('positions');
   await session.save();

   trade.status = 'OPEN';
   trade.entryIndex = currentIndex; // Official execution index
   trade.entryPrice = currentPrice; 
   if (regimeTrend !== 'unknown') trade.regimeTrend = regimeTrend;
   if (regimeVolatility !== 'unknown') trade.regimeVolatility = regimeVolatility;
   await trade.save();

   return { trade, session };
}
