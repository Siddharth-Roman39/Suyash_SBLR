import mongoose from 'mongoose';

const strategySchema = mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
    name: { type: String, required: true },
    type: { type: String, required: true }, // SMA, RSI, MACD, etc.
    parameters: { type: Object, default: {} },
    version: { type: Number, default: 1 },
    parentStrategyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Strategy', default: null },
    createdAt: { type: Date, default: Date.now },
});

const Strategy = mongoose.model('Strategy', strategySchema);
export default Strategy;
