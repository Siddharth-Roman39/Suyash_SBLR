import mongoose from 'mongoose';

const positionSchema = mongoose.Schema({
    symbol: { type: String, required: true },
    quantity: { type: Number, required: true },
    avgPrice: { type: Number, required: true }
}, { _id: false });

const portfolioSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
    balance: { type: Number, required: true, default: 0 },
    positions: [positionSchema]
});

const Portfolio = mongoose.model('Portfolio', portfolioSchema);
export default Portfolio;
