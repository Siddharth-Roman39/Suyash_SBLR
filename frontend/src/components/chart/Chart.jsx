import React, { useEffect, useRef, useCallback } from 'react';
import { createChart } from 'lightweight-charts';

/**
 * Candlestick Chart with regime overlay.
 *
 * Props:
 *  - data:         Array<{ time, open, high, low, close }>     (required)
 *  - height:       number (default 420)
 *  - upColor:      string (default #10b981)
 *  - downColor:    string (default #ef4444)
 *  - regimeData:   Array<{ time, trend, volatility }>          (optional)
 *  - currentIndex: number – 1-based index of current replay candle (optional)
 *  - tradeMarkers: Array<{ time, position, color, shape, text }> (optional)
 *  - priceLines:   Array<{ price, color, title }>                (optional)
 */
export default function Chart({
  data = [],
  height = 420,
  upColor   = '#10b981',
  downColor = '#ef4444',
  regimeData    = [],
  currentIndex  = 0,
  tradeMarkers  = [],
  priceLines    = [],
}) {
  const containerRef  = useRef(null);
  const chartRef      = useRef(null);
  const seriesRef     = useRef(null);
  const overlayRef    = useRef(null);  // canvas overlay for regime bands
  const priceLinesRef = useRef([]);

  // ── Build time→regime lookup once when regimeData changes ────────────────
  const regimeMapRef = useRef(new Map());
  useEffect(() => {
    const map = new Map();
    regimeData.forEach(r => { if (r?.time != null) map.set(Number(r.time), r); });
    regimeMapRef.current = map;
  }, [regimeData]);

  // ── Draw regime bands onto the canvas overlay ─────────────────────────────
  const drawOverlay = useCallback(() => {
    const chart     = chartRef.current;
    const overlay   = overlayRef.current;
    const candles   = data;
    const regimeMap = regimeMapRef.current;

    if (!chart || !overlay || !candles.length || !regimeMap.size) return;

    const ctx = overlay.getContext('2d');
    ctx.clearRect(0, 0, overlay.width, overlay.height);

    const timeScale = chart.timeScale();
    // Determine how many candles are visible (cap at currentIndex if replaying)
    const visibleCount = currentIndex > 0 ? currentIndex : candles.length;
    const visible = candles.slice(0, visibleCount);

    visible.forEach(candle => {
      const regime = regimeMap.get(Number(candle.time));
      if (!regime) return;

      // Convert candle time to x pixel coordinate
      const x = timeScale.timeToCoordinate(candle.time);
      if (x == null) return;

      // Determine band color
      const isBull     = regime.trend      === 'bull';
      const isHighVol  = regime.volatility === 'high';

      // Bull = greenish, Bear = reddish; High vol = stronger alpha
      const alpha = isHighVol ? 0.18 : 0.08;
      ctx.fillStyle = isBull
        ? `rgba(16, 185, 129, ${alpha})`   // emerald
        : `rgba(239, 68, 68, ${alpha})`;   // red

      // Draw a narrow vertical band for this candle
      // We approximate candle width by spacing to next candle (or 8px min)
      const nextCandle = visible[visible.indexOf(candle) + 1];
      const xNext = nextCandle ? timeScale.timeToCoordinate(nextCandle.time) : x + 8;
      const bandWidth = Math.abs((xNext ?? x + 8) - x);

      ctx.fillRect(x - bandWidth / 2, 0, bandWidth, overlay.height);
    });
  }, [data, currentIndex]);

  // ── Initialise chart once ─────────────────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current) return;

    // Create lightweight-chart
    chartRef.current = createChart(containerRef.current, {
      width:  containerRef.current.clientWidth,
      height,
      layout: {
        background: { type: 'solid', color: '#111825' },
        textColor:  '#94a3b8',
      },
      grid: {
        vertLines: { color: 'rgba(255,255,255,0.04)' },
        horzLines: { color: 'rgba(255,255,255,0.04)' },
      },
      crosshair: {
        vertLine: { color: 'rgba(99,179,237,0.4)' },
        horzLine: { color: 'rgba(99,179,237,0.4)' },
      },
      rightPriceScale: { borderColor: 'rgba(255,255,255,0.08)' },
      timeScale:       { borderColor: 'rgba(255,255,255,0.08)', timeVisible: true },
    });

    seriesRef.current = chartRef.current.addCandlestickSeries({
      upColor,
      downColor,
      borderUpColor:   upColor,
      borderDownColor: downColor,
      wickUpColor:     upColor,
      wickDownColor:   downColor,
    });

    // ── Create canvas overlay (sits on top of the chart) ─────────────────
    const canvas = document.createElement('canvas');
    canvas.width  = containerRef.current.clientWidth;
    canvas.height = height;
    canvas.style.cssText = [
      'position:absolute',
      'top:0',
      'left:0',
      'pointer-events:none',
      'z-index:1',
    ].join(';');
    containerRef.current.style.position = 'relative';
    containerRef.current.appendChild(canvas);
    overlayRef.current = canvas;

    // Redraw on time-scale changes (pan / zoom)
    chartRef.current.timeScale().subscribeVisibleLogicalRangeChange(() => {
      drawOverlay();
    });

    // ── Resize observer ───────────────────────────────────────────────────
    const ro = new ResizeObserver(() => {
      if (chartRef.current && containerRef.current) {
        const w = containerRef.current.clientWidth;
        chartRef.current.applyOptions({ width: w });
        if (overlayRef.current) {
          overlayRef.current.width = w;
          drawOverlay();
        }
      }
    });
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      chartRef.current?.remove();
      chartRef.current  = null;
      seriesRef.current = null;
      if (overlayRef.current) {
        overlayRef.current.remove();
        overlayRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [height, upColor, downColor]);

  // ── Update candle data ────────────────────────────────────────────────────
  const lengthRef = useRef(0);
  useEffect(() => {
    if (seriesRef.current && data.length) {
      seriesRef.current.setData(data);
      if (lengthRef.current !== data.length) {
         chartRef.current?.timeScale().fitContent();
         lengthRef.current = data.length;
      }
      drawOverlay();
    }
  }, [data, drawOverlay]);

  // ── Apply Trade Markers ────────────────────────────────────────────────────
  useEffect(() => {
    if (seriesRef.current) {
      seriesRef.current.setMarkers(tradeMarkers);
    }
  }, [tradeMarkers]);

  // ── Apply Conditional Price Lines ──────────────────────────────────────────
  useEffect(() => {
    if (!seriesRef.current) return;
    
    // Clear old tracked native rendering traces natively mapping memory cleanup
    priceLinesRef.current.forEach(line => {
       try { seriesRef.current.removePriceLine(line); } catch (e) {}
    });
    priceLinesRef.current = [];

    // Construct fresh bounds overlays
    priceLines.forEach(pl => {
       const line = seriesRef.current.createPriceLine({
          price: pl.price,
          color: pl.color,
          lineWidth: 2,
          lineStyle: 2, // Dashed
          axisLabelVisible: true,
          title: pl.title,
       });
       priceLinesRef.current.push(line);
    });
  }, [priceLines]);

  // ── Apply Conditional Price Lines ──────────────────────────────────────────
  useEffect(() => {
    if (!seriesRef.current) return;
    
    // Clear old tracked native rendering traces natively mapping memory cleanup
    priceLinesRef.current.forEach(line => {
       try { seriesRef.current.removePriceLine(line); } catch (e) {}
    });
    priceLinesRef.current = [];

    // Construct fresh bounds overlays
    priceLines.forEach(pl => {
       const line = seriesRef.current.createPriceLine({
          price: pl.price,
          color: pl.color,
          lineWidth: 2,
          lineStyle: 2, // Dashed
          axisLabelVisible: true,
          title: pl.title,
       });
       priceLinesRef.current.push(line);
    });
  }, [priceLines]);

  // ── Redraw overlay when regime data or replay position changes ───────────
  useEffect(() => {
    drawOverlay();
  }, [regimeData, currentIndex, drawOverlay]);

  // ── Derived: current candle regime for the HUD badge ─────────────────────
  const activeIdx     = Math.max(0, currentIndex - 1);
  const currentRegime = regimeData[activeIdx] ?? null;

  return (
    <div style={{ position: 'relative', width: '100%', height }}>
      {/* Chart container */}
      <div
        ref={containerRef}
        style={{ width: '100%', height }}
        className="rounded-xl overflow-hidden"
      />

      {/* ── Regime legend (top-right corner) ─────────────────────────────── */}
      <div
        style={{
          position:   'absolute',
          top:        10,
          right:      10,
          zIndex:     10,
          display:    'flex',
          flexDirection: 'column',
          gap:        6,
          background: 'rgba(17,24,37,0.82)',
          border:     '1px solid rgba(255,255,255,0.08)',
          borderRadius: 8,
          padding:    '8px 12px',
          backdropFilter: 'blur(8px)',
        }}
      >
        <p style={{ fontSize: 9, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 2 }}>
          Regime
        </p>
        {[
          { label: 'Bull · Low Vol',  color: 'rgba(16,185,129,0.08)',  dot: '#10b981' },
          { label: 'Bull · High Vol', color: 'rgba(16,185,129,0.18)',  dot: '#10b981' },
          { label: 'Bear · Low Vol',  color: 'rgba(239,68,68,0.08)',   dot: '#ef4444' },
          { label: 'Bear · High Vol', color: 'rgba(239,68,68,0.18)',   dot: '#ef4444' },
        ].map(({ label, color, dot }) => (
          <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{
              width: 14, height: 10, borderRadius: 2,
              background: color,
              border: `1px solid ${dot}44`,
              flexShrink: 0,
            }} />
            <span style={{ fontSize: 10, color: '#94a3b8', whiteSpace: 'nowrap' }}>{label}</span>
          </div>
        ))}

        {/* Live indicator */}
        {currentRegime && (
          <div style={{
            marginTop: 4,
            paddingTop: 6,
            borderTop: '1px solid rgba(255,255,255,0.07)',
            display: 'flex',
            alignItems: 'center',
            gap: 5,
          }}>
            <div style={{
              width: 6, height: 6, borderRadius: '50%',
              background: currentRegime.trend === 'bull' ? '#10b981' : '#ef4444',
              boxShadow: `0 0 6px ${currentRegime.trend === 'bull' ? '#10b981' : '#ef4444'}`,
              animation: 'pulse 1.5s ease-in-out infinite',
            }} />
            <span style={{
              fontSize: 10,
              fontWeight: 700,
              color: currentRegime.trend === 'bull' ? '#10b981' : '#ef4444',
              textTransform: 'capitalize',
            }}>
              {currentRegime.trend}
            </span>
            <span style={{ fontSize: 10, color: '#64748b' }}>·</span>
            <span style={{
              fontSize: 10,
              color: currentRegime.volatility === 'high' ? '#f59e0b' : '#64748b',
              textTransform: 'capitalize',
            }}>
              {currentRegime.volatility} vol
            </span>
          </div>
        )}
      </div>

      <style>{`
        @keyframes pulse {
          0%,100% { opacity:1; }
          50%      { opacity:0.4; }
        }
      `}</style>
    </div>
  );
}
