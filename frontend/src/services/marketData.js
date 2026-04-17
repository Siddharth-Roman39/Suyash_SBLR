// Market data service — Phase 7 will populate this
export const fetchMarketData = async (symbol, interval, limit) => {
  const API = import.meta.env.VITE_API_URL_NODE || 'http://localhost:5001';
  const res = await fetch(`${API}/api/market-data?symbol=${symbol}&interval=${interval}&limit=${limit}`);
  if (!res.ok) throw new Error(`Market data fetch failed: ${res.statusText}`);
  return res.json();
};
