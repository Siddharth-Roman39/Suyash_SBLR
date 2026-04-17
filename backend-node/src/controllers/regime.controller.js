import asyncHandler from 'express-async-handler';
import { analyzeRegimes } from '../services/regime.service.js';

/**
 * POST /api/regime
 * Body: { data: [ { time, open, high, low, close, volume? } ] }
 * Returns: { regimes: [ { time, trend, volatility } ] }
 */
export const getRegimeData = asyncHandler(async (req, res) => {
    const { data } = req.body;

    if (!Array.isArray(data) || data.length === 0) {
        res.status(400);
        throw new Error('Request body must contain a non-empty "data" array of OHLCV candles.');
    }

    // Basic shape validation on first item
    const sample = data[0];
    if (sample.close === undefined || sample.time === undefined) {
        res.status(400);
        throw new Error('Each candle must have at least "time" and "close" fields.');
    }

    const regimes = await analyzeRegimes(data);

    res.json({ regimes, count: regimes.length });
});
