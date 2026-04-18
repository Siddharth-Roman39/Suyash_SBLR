import asyncHandler from 'express-async-handler';
import { fetchHistoricalData } from '../services/marketData.service.js';

// Valid Binance intervals
const VALID_INTERVALS = ['1m', '3m', '5m', '15m', '30m', '1h', '2h', '4h', '6h', '8h', '12h', '1d', '3d', '1w', '1M'];

/**
 * GET /api/market-data
 * Query params: symbol, interval, limit
 */
export const getHistoricalData = asyncHandler(async (req, res) => {
    const symbol   = (req.query.symbol   || 'BTCUSDT').toUpperCase();
    const interval = req.query.interval  || '1m';
    const limit    = Math.min(parseInt(req.query.limit) || 100, 1000); // cap at 1000
    const startTime = req.query.startTime ? parseInt(req.query.startTime) : null;
    const endTime   = req.query.endTime ? parseInt(req.query.endTime) : null;

    // Validate interval
    if (!VALID_INTERVALS.includes(interval)) {
        res.status(400);
        throw new Error(`Invalid interval '${interval}'. Must be one of: ${VALID_INTERVALS.join(', ')}`);
    }

    // Validate symbol format (basic check)
    if (!/^[A-Z0-9]{3,20}$/.test(symbol)) {
        res.status(400);
        throw new Error(`Invalid symbol '${symbol}'.`);
    }

    const data = await fetchHistoricalData(symbol, interval, limit, startTime, endTime);
    res.json({ symbol, interval, limit, count: data.length, data });
});
