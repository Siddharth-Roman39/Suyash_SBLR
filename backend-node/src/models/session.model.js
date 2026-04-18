import mongoose from 'mongoose';

const positionSchema = mongoose.Schema({
    symbol:   { type: String, required: true },
    quantity: { type: Number, required: true },
    avgPrice: { type: Number, required: true }
}, { _id: false });

const sessionSchema = mongoose.Schema({
    userId:         { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
    name:           { type: String, required: true },
    asset:          { type: String, required: true },
    timeframe:      { type: String, required: true },
    startDate:      { type: Date, required: true },
    endDate:        { type: Date, required: true },
    currentIndex:   { type: Number, default: 0 },
    status:         { type: String, enum: ['active', 'completed'], default: 'active' },
    initialBalance: { type: Number, default: 100000 },
    currentBalance: { type: Number, default: 100000 },
    totalEquity:    { type: Number, default: 100000 },
    positions:      [positionSchema],
    createdAt:      { type: Date, default: Date.now }
});

const Session = mongoose.model('Session', sessionSchema);
export default Session;
