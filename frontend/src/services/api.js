const BASE_URL = import.meta.env.VITE_API_URL_NODE || '';

/**
 * Fetch OHLCV candlestick data from the Node.js backend.
 *
 * @param {string} symbol   - e.g. 'BTCUSDT'
 * @param {string} interval - e.g. '1m', '1h', '1d'
 * @param {number} limit    - number of candles (max 1000)
 * @returns {Promise<Array<{time,open,high,low,close,volume}>>}
 */
export const fetchMarketData = async ({ symbol = 'BTCUSDT', interval = '1h', limit = 100, startTime, endTime } = {}) => {
  let url = `${BASE_URL}/api/market-data?symbol=${symbol}&interval=${interval}&limit=${limit}`;
  if (startTime) url += `&startTime=${startTime}`;
  if (endTime) url += `&endTime=${endTime}`;

  const response = await fetch(url);

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || `API Error ${response.status}`);
  }

  const json = await response.json();

  // Backend returns { symbol, interval, limit, count, data: [...] }
  const candles = Array.isArray(json) ? json : json.data;

  // Ensure every field is a proper Number (lightweight-charts requirement)
  return candles.map(c => ({
    time:   Number(c.time),   // Unix seconds — already correct from backend
    open:   Number(c.open),
    high:   Number(c.high),
    low:    Number(c.low),
    close:  Number(c.close),
    volume: Number(c.volume ?? 0),
  }));
};

/**
 * Execute a simulated trade order on the backend.
 *
 * @param {Object} data - { type: 'BUY'|'SELL', symbol: 'BTCUSDT', price: number, quantity: number }
 * @returns {Promise<Object>}
 */
export const executeTrade = async (data) => {
  const url = `${BASE_URL}/api/trade/execute`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || `Trade Execution Failed (${response.status})`);
  }

  return response.json();
};

export const triggerTradeApi = async (data) => {
  const url = `${BASE_URL}/api/trade/trigger`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || `Trade Trigger Failed (${response.status})`);
  }

  return response.json();
};

export const fetchSessionTrades = async (sessionId) => {
  const url = `${BASE_URL}/api/trade/session/${sessionId}`;
  const response = await fetch(url);
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || `Failed to fetch session trades (${response.status})`);
  }
  return response.json();
};

export const fetchSessionAnalytics = async (sessionId) => {
  const url = `${BASE_URL}/api/analytics/session/${sessionId}`;
  const response = await fetch(url);
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || `Failed to fetch session analytics (${response.status})`);
  }
  return response.json();
};

export const fetchRegimeAnalytics = async (sessionId) => {
  const url = `${BASE_URL}/api/analytics/regime/${sessionId}`;
  const response = await fetch(url);
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || `Failed to fetch regime analytics (${response.status})`);
  }
  return response.json();
};

/**
 * Fetch a session.
 */
export const getSession = async (sessionId) => {
  const url = `${BASE_URL}/api/session/${sessionId}`;
  const response = await fetch(url);
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || `Failed to fetch session (${response.status})`);
  }
  return response.json();
};

export const createSession = async (data) => {
  const url = `${BASE_URL}/api/session/create`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || `Failed to create session (${response.status})`);
  }
  return response.json();
};

export const listSessions = async (userId) => {
  const url = `${BASE_URL}/api/session/user/${userId}`;
  const response = await fetch(url);
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || `Failed to fetch sessions (${response.status})`);
  }
  return response.json();
};

export const updateSession = async (sessionId, updates) => {
  const url = `${BASE_URL}/api/session/${sessionId}/update`;
  const response = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || `Failed to update session (${response.status})`);
  }
  return response.json();
};

export const deleteSession = async (sessionId) => {
  const url = `${BASE_URL}/api/session/${sessionId}`;
  const response = await fetch(url, { method: 'DELETE' });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || `Failed to delete session (${response.status})`);
  }
  return response.json();
};

export const resetSessionTrades = async (sessionId) => {
  const url = `${BASE_URL}/api/session/${sessionId}/reset`;
  const response = await fetch(url, { method: 'POST' });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || `Failed to reset session (${response.status})`);
  }
  return response.json();
};

/**
 * Execute standard Historical Backtest.
 * @param {Object} payload - { strategy: "SMA", data: [...], parameters: {} }
 */
export const runBacktest = async (payload) => {
  const url = `${BASE_URL}/api/strategy/backtest`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || `Backtest Failed (${response.status})`);
  }
  return response.json();
};

/**
 * Execute full 5-Stage Validation Pipeline.
 * @param {Object} payload - { strategy: "SMA", data: [...], parameters: {} }
 */
export const runPipeline = async (payload) => {
  const url = `${BASE_URL}/api/strategy/pipeline`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || `Validation Pipeline Failed (${response.status})`);
  }
  return response.json();
};

// === STRATEGY LIFECYCLE ===

export const createStrategy = async (data) => {
  const response = await fetch(`${BASE_URL}/api/strategy/create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Failed to create Strategy bound');
  return response.json();
};

export const fetchStrategies = async (userId) => {
  const response = await fetch(`${BASE_URL}/api/strategy/user/${userId}`);
  if (!response.ok) throw new Error('Failed to list strategies');
  return response.json();
};

export const createStrategyVersion = async (data) => {
  const response = await fetch(`${BASE_URL}/api/strategy/version`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Failed to branch strategy iteration');
  return response.json();
};

export const fetchStrategyById = async (id) => {
  const response = await fetch(`${BASE_URL}/api/strategy/${id}`);
  if (!response.ok) throw new Error('Failed to locate strategy structure');
  return response.json();
};

/**
 * Fetch regime labels (trend + volatility) for an array of OHLCV candles.
 *
 * @param {Array<{time, open, high, low, close, volume?}>} candles
 * @returns {Promise<Array<{time, trend: 'bull'|'bear', volatility: 'high'|'low'}>>}
 */
export const fetchRegimeData = async (candles) => {
  const url = `${BASE_URL}/api/regime`;
  const response = await fetch(url, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ data: candles }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || `Regime API Error ${response.status}`);
  }

  const json = await response.json();
  // Backend returns { regimes: [...], count: N }
  return Array.isArray(json) ? json : (json.regimes ?? []);
};
