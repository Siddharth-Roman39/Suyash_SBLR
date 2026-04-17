/**
 * stream.service.js
 *
 * Fetches the latest candle from Binance and emits it to all subscribed
 * Socket.io clients. Each socket can subscribe to a specific symbol +
 * interval pair; the server maintains one server-side interval per pair
 * to avoid duplicating Binance API calls.
 *
 * Events emitted to clients:
 *   "marketData"          → { time, open, high, low, close, volume }
 *   "streamError"         → { message }
 */

const BINANCE_BASE = 'https://api.binance.com/api/v3/klines';

// Active stream registries
// key: "BTCUSDT_1m"  →  { interval: NodeJS.Interval, count: number }
const activeStreams = new Map();

// Per-socket subscription map
// socketId → Set<"BTCUSDT_1m">
const socketSubs = new Map();

// ── Fetch a single latest candle ──────────────────────────────────────────
async function fetchLatestCandle(symbol, interval) {
  const url = `${BINANCE_BASE}?symbol=${symbol}&interval=${interval}&limit=1`;
  const res  = await fetch(url);
  if (!res.ok) throw new Error(`Binance ${res.status}: ${res.statusText}`);
  const [raw] = await res.json();
  return {
    time:   Math.floor(raw[0] / 1000),
    open:   Number(raw[1]),
    high:   Number(raw[2]),
    low:    Number(raw[3]),
    close:  Number(raw[4]),
    volume: Number(raw[5]),
  };
}

// ── Build stream key ──────────────────────────────────────────────────────
const key = (symbol, interval) => `${symbol.toUpperCase()}_${interval}`;

// ── Ensure a shared server-side polling interval exists ───────────────────
function ensureStream(io, symbol, interval) {
  const streamKey = key(symbol, interval);
  if (activeStreams.has(streamKey)) {
    activeStreams.get(streamKey).count += 1;
    return;
  }

  console.log(`[Stream] Starting stream: ${streamKey}`);

  const handle = setInterval(async () => {
    try {
      const candle = await fetchLatestCandle(symbol, interval);
      // Emit only to the room for this stream key
      io.to(streamKey).emit('marketData', { symbol, interval, candle });
    } catch (err) {
      io.to(streamKey).emit('streamError', { message: err.message });
    }
  }, 5000); // every 5 seconds

  activeStreams.set(streamKey, { handle, count: 1 });
}

// ── Release a stream when no sockets are subscribed ──────────────────────
function releaseStream(streamKey) {
  if (!activeStreams.has(streamKey)) return;
  const entry = activeStreams.get(streamKey);
  entry.count -= 1;
  if (entry.count <= 0) {
    clearInterval(entry.handle);
    activeStreams.delete(streamKey);
    console.log(`[Stream] Stopped stream: ${streamKey}`);
  }
}

// ── Register all socket handlers ──────────────────────────────────────────
export function registerStreamHandlers(io, socket) {
  socketSubs.set(socket.id, new Set());
  console.log(`[WS] Client connected: ${socket.id}`);

  // Client sends: { symbol: 'BTCUSDT', interval: '1m' }
  socket.on('subscribe', ({ symbol, interval } = {}) => {
    if (!symbol || !interval) return;
    const streamKey = key(symbol, interval);

    if (socketSubs.get(socket.id)?.has(streamKey)) return; // already subscribed

    socket.join(streamKey);
    socketSubs.get(socket.id).add(streamKey);
    ensureStream(io, symbol, interval);

    console.log(`[WS] ${socket.id} subscribed to ${streamKey}`);
    socket.emit('subscribed', { symbol, interval });
  });

  // Client sends: { symbol: 'BTCUSDT', interval: '1m' }
  socket.on('unsubscribe', ({ symbol, interval } = {}) => {
    const streamKey = key(symbol, interval);
    socket.leave(streamKey);
    socketSubs.get(socket.id)?.delete(streamKey);
    releaseStream(streamKey);
    console.log(`[WS] ${socket.id} unsubscribed from ${streamKey}`);
  });

  socket.on('disconnect', () => {
    const subs = socketSubs.get(socket.id) || new Set();
    subs.forEach(streamKey => releaseStream(streamKey));
    socketSubs.delete(socket.id);
    console.log(`[WS] Client disconnected: ${socket.id}`);
  });
}
