import { useState, useEffect, useRef, useCallback } from 'react';

// Speed map: multiplier label → interval delay in ms
const SPEED_MAP = {
  '0.5×': 2000,
  '1×':   1000,
  '2×':    500,
  '5×':    200,
  '10×':   100,
};

/**
 * useReplay — encapsulates all replay state and logic.
 *
 * Usage:
 *   const { replayData, isPlaying, currentIndex, speed, ... } = useReplay(fullData);
 *
 * @param {Array} fullData — full OHLCV dataset fetched from backend
 * @returns {Object}       — state + control functions
 */
export function useReplay(fullData = [], startIdx = 0) {
  const [replayData,    setReplayData]    = useState([]);
  const [currentIndex,  setCurrentIndex]  = useState(startIdx);
  const [isPlaying,     setIsPlaying]     = useState(false);
  const [speed,         setSpeed]         = useState('1×');

  const intervalRef    = useRef(null);
  const indexRef       = useRef(0);     // mutable ref keeps interval closure in sync
  const fullDataRef    = useRef([]);

  // Keep refs fresh
  useEffect(() => { fullDataRef.current = fullData; }, [fullData]);

  // ── Whenever fullData changes (new symbol/interval), reset ──────────────
  useEffect(() => {
    stop();
    indexRef.current = startIdx;
    setCurrentIndex(startIdx);
    setReplayData(fullDataRef.current.slice(0, startIdx));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullData, startIdx]);

  // ── Helpers ─────────────────────────────────────────────────────────────

  const clearTick = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  const startTick = useCallback((delayMs) => {
    clearTick();
    intervalRef.current = setInterval(() => {
      const next = indexRef.current + 1;
      if (next > fullDataRef.current.length) {
        // Reached end — stop automatically
        clearTick();
        setIsPlaying(false);
        return;
      }
      indexRef.current = next;
      setCurrentIndex(next);
      // Slice a NEW array (never mutate original)
      setReplayData(fullDataRef.current.slice(0, next));
    }, delayMs);
  }, []);

  // ── Public controls ──────────────────────────────────────────────────────

  const play = useCallback(() => {
    if (indexRef.current >= fullDataRef.current.length) {
      // Already at end → reset first
      indexRef.current = startIdx;
      setCurrentIndex(startIdx);
      setReplayData(fullDataRef.current.slice(0, startIdx));
    }
    setIsPlaying(true);
    startTick(SPEED_MAP[speed]);
  }, [speed, startTick]);

  const pause = useCallback(() => {
    clearTick();
    setIsPlaying(false);
  }, []);

  const stop = useCallback(() => {
    clearTick();
    setIsPlaying(false);
  }, []);

  const reset = useCallback(() => {
    clearTick();
    setIsPlaying(false);
    indexRef.current = startIdx;
    setCurrentIndex(startIdx);
    setReplayData(fullDataRef.current.slice(0, startIdx));
  }, [startIdx]);

  const stepForward = useCallback(() => {
    const next = Math.min(indexRef.current + 1, fullDataRef.current.length);
    indexRef.current = next;
    setCurrentIndex(next);
    setReplayData(fullDataRef.current.slice(0, next));
  }, []);

  const stepBackward = useCallback(() => {
    const next = Math.max(indexRef.current - 1, 0);
    indexRef.current = next;
    setCurrentIndex(next);
    setReplayData(fullDataRef.current.slice(0, next));
  }, []);

  const seek = useCallback((targetIndex) => {
    const next = Math.max(0, Math.min(targetIndex, fullDataRef.current.length));
    indexRef.current = next;
    setCurrentIndex(next);
    setReplayData(fullDataRef.current.slice(0, next));
  }, []);

  // ── Speed change while playing → restart interval with new delay ─────────
  const changeSpeed = useCallback((newSpeed) => {
    setSpeed(newSpeed);
    if (intervalRef.current) {
      // Already playing: restart at new speed
      startTick(SPEED_MAP[newSpeed]);
    }
  }, [startTick]);

  // ── Cleanup on unmount ───────────────────────────────────────────────────
  useEffect(() => () => clearTick(), []);

  return {
    replayData,
    currentIndex,
    totalCandles: fullData.length,
    isPlaying,
    speed,
    play,
    pause,
    reset,
    stepForward,
    stepBackward,
    seek,
    changeSpeed,
    progress: fullData.length ? (currentIndex / fullData.length) * 100 : 0,
  };
}
