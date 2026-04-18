// Simple in-memory cache: { cacheKey -> { data, fetchedAt } }
const cache = new Map();
const CACHE_TTL_MS = 60 * 1000; // 1 minute

/**
 * Fetch historical OHLCV candlestick data from Binance.
 * @param {string} symbol - e.g. 'BTCUSDT'
 * @param {string} interval - e.g. '1m', '5m', '1h', '1d'
 * @param {number} limit - number of candles (max 1000)
 * @returns {Array} formatted OHLCV objects
 */
export const fetchHistoricalData = async (symbol, interval, limit, startTime = null, endTime = null) => {
    let cacheKey = `${symbol}_${interval}_${limit}`;
    let url = `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`;

    if (startTime) {
        url += `&startTime=${startTime}`;
        cacheKey += `_s${startTime}`;
    }
    if (endTime) {
        url += `&endTime=${endTime}`;
        cacheKey += `_e${endTime}`;
    }

    // Return cached data if still fresh
    if (cache.has(cacheKey)) {
        const { data, fetchedAt } = cache.get(cacheKey);
        if (Date.now() - fetchedAt < CACHE_TTL_MS) {
            console.log(`[MarketData] Cache hit: ${cacheKey}`);
            return data;
        }
    }

    const response = await fetch(url);

    if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        const msg = errBody.msg || response.statusText;
        throw new Error(`Binance API error: ${msg}`);
    }

    const raw = await response.json();

    // Binance kline array format:
    // [openTime, open, high, low, close, volume, closeTime, ...]
    const formatted = raw.map((candle) => ({
        time:  Math.floor(candle[0] / 1000), // Unix seconds (Lightweight Charts expects seconds)
        open:  Number(candle[1]),
        high:  Number(candle[2]),
        low:   Number(candle[3]),
        close: Number(candle[4]),
        volume: Number(candle[5]),
    }));

    // Store in cache
    cache.set(cacheKey, { data: formatted, fetchedAt: Date.now() });
    console.log(`[MarketData] Fetched & cached ${formatted.length} candles for ${cacheKey}`);

    return formatted;
};
