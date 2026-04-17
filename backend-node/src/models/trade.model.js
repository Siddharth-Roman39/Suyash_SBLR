import mongoose from 'mongoose';

const tradeSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
    sessionId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Session' },
    symbol: { type: String, required: true },
    type: { type: String, enum: ['BUY', 'SELL'], required: true },
    regimeTrend: { type: String, enum: ['bull', 'bear', 'unknown'], default: 'unknown' },
    regimeVolatility: { type: String, enum: ['high', 'low', 'unknown'], default: 'unknown' },
    orderType: { type: String, enum: ['MARKET', 'LIMIT'], default: 'MARKET' },
    limitPrice: { type: Number, default: null },
    stopLoss: { type: Number, default: null },
    takeProfit: { type: Number, default: null },
    riskPerTrade: { type: Number, default: null },
    entryIndex: { type: Number, required: true },
    exitIndex: { type: Number, default: null },
    entryPrice: { type: Number, required: true },
    exitPrice: { type: Number, default: null },
    quantity: { type: Number, required: true },
    status: { type: String, enum: ['PENDING', 'OPEN', 'CLOSED'], default: 'OPEN' },
    pnl: { type: Number, default: null },
    timestamp: { type: Date, default: Date.now }
});

const Trade = mongoose.model('Trade', tradeSchema);
export default Trade;
