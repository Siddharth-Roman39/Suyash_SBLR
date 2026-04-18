import { detectRegimes } from './engine.service.js';

/**
 * Execute regime detection locally via Javascript Engine.
 *
 * @param {Array<{time, open, high, low, close, volume?}>} candles
 * @returns {Promise<Array<{time, trend, volatility}>>}
 */
export const analyzeRegimes = async (candles) => {
    return detectRegimes(candles);
};
