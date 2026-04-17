import { useState, useEffect, useRef } from 'react';
import socket from '../services/socket';

/**
 * useMarketStream — subscribes to real-time candle updates from the backend.
 *
 * Keeps the live candles SEPARATE from the replay data intentionally.
 * The Trading/Live page uses this; Replay uses useReplay.
 *
 * @param {string} symbol    - e.g. 'BTCUSDT'
 * @param {string} interval  - e.g. '1m'
 * @param {Array}  seedData  - initial historical candles to pre-populate the chart
 * @returns {{ liveCandles, latestCandle, isConnected }}
 */
export function useMarketStream(symbol, interval, seedData = []) {
  const [liveCandles,   setLiveCandles]   = useState(seedData);
  const [latestCandle,  setLatestCandle]  = useState(null);
  const [isConnected,   setIsConnected]   = useState(socket.connected);

  const symbolRef   = useRef(symbol);
  const intervalRef = useRef(interval);

  // Seed candles when provided
  useEffect(() => {
    if (seedData.length) setLiveCandles(seedData);
  }, [seedData]);

  useEffect(() => {
    const prevSymbol   = symbolRef.current;
    const prevInterval = intervalRef.current;
    symbolRef.current   = symbol;
    intervalRef.current = interval;

    // Unsubscribe from old pair
    socket.emit('unsubscribe', { symbol: prevSymbol, interval: prevInterval });

    // Subscribe to new pair
    socket.emit('subscribe', { symbol, interval });

    const onMarketData = ({ candle }) => {
      setLatestCandle(candle);
      setLiveCandles(prev => {
        if (!prev.length) return [candle];
        const last = prev[prev.length - 1];
        // Same time slot → update last candle (live tick); new slot → append
        if (last.time === candle.time) {
          return [...prev.slice(0, -1), candle];
        }
        return [...prev, candle];
      });
    };

    const onConnect    = () => setIsConnected(true);
    const onDisconnect = () => setIsConnected(false);

    socket.on('marketData', onMarketData);
    socket.on('connect',    onConnect);
    socket.on('disconnect', onDisconnect);

    return () => {
      socket.emit('unsubscribe', { symbol, interval });
      socket.off('marketData', onMarketData);
      socket.off('connect',    onConnect);
      socket.off('disconnect', onDisconnect);
    };
  }, [symbol, interval]);

  return { liveCandles, latestCandle, isConnected };
}
