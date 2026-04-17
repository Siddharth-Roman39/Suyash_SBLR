const PYTHON_API_URL = process.env.PYTHON_API_URL || 'http://localhost:8000';

/**
 * Send OHLCV candle data to the Python engine and retrieve regime labels.
 *
 * @param {Array<{time, open, high, low, close, volume?}>} candles
 * @returns {Promise<Array<{time, trend, volatility}>>}
 */
export const analyzeRegimes = async (candles) => {
    const url = `${PYTHON_API_URL}/regime/analyze`;

    const response = await fetch(url, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ data: candles }),
    });

    if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.detail || `Python regime API error: ${response.status}`);
    }

    const json = await response.json();
    // Python returns { regimes: [...] }
    return json.regimes ?? json;
};
