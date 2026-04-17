import mongoose from 'mongoose';

const strategyRunSchema = mongoose.Schema({
    strategyId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Strategy' },
    sessionId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Session' },
    metrics: {
        total_return: { type: Number, default: 0 },
        sharpe_ratio: { type: Number, default: 0 },
        max_drawdown: { type: Number, default: 0 },
        win_rate: { type: Number, default: 0 }
    },
    createdAt: { type: Date, default: Date.now },
});

const StrategyRun = mongoose.model('StrategyRun', strategyRunSchema);
export default StrategyRun;
