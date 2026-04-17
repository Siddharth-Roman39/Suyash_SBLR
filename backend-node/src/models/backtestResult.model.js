import mongoose from 'mongoose';

const backtestResultSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
    strategyId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Strategy' },
    symbol: { type: String, required: true },
    timeframe: { type: String, required: true },
    results: {
        profit: { type: Number, required: true },
        drawdown: { type: Number, required: true },
        sharpeRatio: { type: Number, required: true }
    }
}, { timestamps: true });

const BacktestResult = mongoose.model('BacktestResult', backtestResultSchema);
export default BacktestResult;
