'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MarketTimezone,
  formatClockTime,
  formatDateTimeInZone,
  getCandleCountdown,
  getTimezoneBadge,
} from '@/lib/market-time';
import { Candle, PersonalTrade } from '@/lib/types';

interface TradingChartProps {
  candles: Candle[];
  bid: number;
  ask: number;
  timeframe: string;
  timeframeSec: number;
  syncedNowMs: number;
  marketTimezone: MarketTimezone;
  onTimeframeChange: (tf: string) => void;
  activeTrade: PersonalTrade | null;
}

const TIMEFRAMES = ['M1', 'M5', 'M15', 'H1'];

function computeEma(values: number[], period: number): number[] {
  if (values.length === 0) return [];
  const k = 2 / (period + 1);
  const ema: number[] = [values[0]];
  for (let i = 1; i < values.length; i++) {
    ema.push(values[i] * k + ema[i - 1] * (1 - k));
  }
  return ema;
}

export function TradingChart({
  candles,
  bid,
  ask,
  timeframe,
  timeframeSec,
  syncedNowMs,
  marketTimezone,
  onTimeframeChange,
  activeTrade,
}: TradingChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ width: 800, height: 420 });
  const [showEma, setShowEma] = useState(true);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [crosshairY, setCrosshairY] = useState<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(300, Math.floor(entry.contentRect.width));
        const h = Math.max(280, Math.floor(entry.contentRect.height));
        setSize({ width: w, height: h });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const visibleCandles = useMemo(() => candles.slice(-72), [candles]);
  const ema20 = useMemo(
    () => computeEma(visibleCandles.map((c) => c.close), 20),
    [visibleCandles]
  );
  const ema50 = useMemo(
    () => computeEma(visibleCandles.map((c) => c.close), 50),
    [visibleCandles]
  );

  const hoveredCandle =
    hoverIdx !== null && visibleCandles[hoverIdx]
      ? visibleCandles[hoverIdx]
      : visibleCandles[visibleCandles.length - 1];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || visibleCandles.length === 0) return;

    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    canvas.width = size.width * dpr;
    canvas.height = size.height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size.width, size.height);

    const padTop = 18;
    const padBottom = 34;
    const padLeft = 10;
    const padRight = 76;
    const chartW = size.width - padLeft - padRight;
    const chartH = size.height - padTop - padBottom;

    // Calculate price bounds including active trade lines
    let minPrice = Infinity;
    let maxPrice = -Infinity;
    let maxVol = 1;
    for (const c of visibleCandles) {
      if (c.low < minPrice) minPrice = c.low;
      if (c.high > maxPrice) maxPrice = c.high;
      if (c.volume > maxVol) maxVol = c.volume;
    }
    if (bid < minPrice) minPrice = bid;
    if (ask > maxPrice) maxPrice = ask;
    if (activeTrade) {
      minPrice = Math.min(minPrice, activeTrade.stopLoss, activeTrade.trailingStop, activeTrade.entryPrice);
      maxPrice = Math.max(maxPrice, activeTrade.stopLoss, activeTrade.trailingStop, activeTrade.entryPrice);
    }

    const range = Math.max(0.0008, maxPrice - minPrice);
    minPrice -= range * 0.1;
    maxPrice += range * 0.1;
    const totalRange = maxPrice - minPrice;

    const priceToY = (p: number) => padTop + ((maxPrice - p) / totalRange) * chartH;
    const yToPrice = (y: number) => maxPrice - ((y - padTop) / chartH) * totalRange;

    // Grid lines
    ctx.strokeStyle = 'rgba(30, 34, 45, 0.9)';
    ctx.lineWidth = 1;
    ctx.font = '11px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = '#64748B';
    ctx.textAlign = 'left';

    const gridRows = 5;
    for (let i = 0; i <= gridRows; i++) {
      const y = padTop + (chartH / gridRows) * i;
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(size.width - padRight, y);
      ctx.stroke();

      const p = yToPrice(y);
      ctx.fillText(p.toFixed(5), size.width - padRight + 8, y + 3);
    }

    const stepX = chartW / visibleCandles.length;
    const candleW = Math.max(3, Math.min(11, stepX * 0.65));

    // Vertical time grid + global timezone labels
    const labelEvery = Math.max(6, Math.floor(visibleCandles.length / 6));
    visibleCandles.forEach((c, i) => {
      if (i % labelEvery === 0) {
        const x = padLeft + i * stepX + stepX / 2;
        ctx.strokeStyle = 'rgba(30, 34, 45, 0.55)';
        ctx.beginPath();
        ctx.moveTo(x, padTop);
        ctx.lineTo(x, padTop + chartH);
        ctx.stroke();

        const label = formatClockTime(c.time * 1000, marketTimezone, false);
        ctx.fillStyle = '#64748B';
        ctx.textAlign = 'center';
        ctx.fillText(label, x, size.height - 12);
      }
    });

    // Volume histogram at bottom 18% of chart
    const volMaxH = chartH * 0.18;
    visibleCandles.forEach((c, i) => {
      const x = padLeft + i * stepX + (stepX - candleW) / 2;
      const vh = (c.volume / maxVol) * volMaxH;
      const isUp = c.close >= c.open;
      ctx.fillStyle = isUp ? 'rgba(8, 153, 129, 0.18)' : 'rgba(242, 54, 69, 0.18)';
      ctx.fillRect(x, padTop + chartH - vh, candleW, vh);
    });

    // Candlesticks
    visibleCandles.forEach((c, i) => {
      const cx = padLeft + i * stepX + stepX / 2;
      const isUp = c.close >= c.open;
      const color = isUp ? '#089981' : '#F23645';

      const yHigh = priceToY(c.high);
      const yLow = priceToY(c.low);
      const yOpen = priceToY(c.open);
      const yClose = priceToY(c.close);

      // Wick
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(cx, yHigh);
      ctx.lineTo(cx, yLow);
      ctx.stroke();

      // Body
      const bodyTop = Math.min(yOpen, yClose);
      const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));
      ctx.fillStyle = color;
      ctx.fillRect(cx - candleW / 2, bodyTop, candleW, bodyH);
    });

    // EMA overlays
    if (showEma && ema20.length > 1) {
      const drawEmaLine = (arr: number[], color: string) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        arr.forEach((val, i) => {
          const cx = padLeft + i * stepX + stepX / 2;
          const cy = priceToY(val);
          if (i === 0) ctx.moveTo(cx, cy);
          else ctx.lineTo(cx, cy);
        });
        ctx.stroke();
      };
      drawEmaLine(ema20, '#2962FF');
      drawEmaLine(ema50, '#F59E0B');
    }

    // Active Position Overlays (Entry, SL, Dynamic Trailing Stop)
    const drawHorizontalTag = (price: number, label: string, color: string, dashed = false) => {
      const y = priceToY(price);
      if (y < padTop || y > padTop + chartH) return;

      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      if (dashed) ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(size.width - padRight, y);
      ctx.stroke();
      ctx.restore();

      // Right axis badge
      ctx.fillStyle = color;
      ctx.fillRect(size.width - padRight + 2, y - 9, padRight - 4, 18);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 10px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(price.toFixed(5), size.width - padRight + 6, y + 3);

      // Left tag
      ctx.fillStyle = color;
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.fillText(label, padLeft + 6, y - 4);
    };

    if (activeTrade) {
      drawHorizontalTag(activeTrade.entryPrice, `ENTRY ${activeTrade.direction}`, '#2962FF', false);
      drawHorizontalTag(activeTrade.stopLoss, 'MANDATORY SL', '#F23645', true);
      drawHorizontalTag(activeTrade.trailingStop, 'TRAILING LOCK', '#F59E0B', true);
    }

    // Live Bid line
    const bidY = priceToY(bid);
    ctx.save();
    ctx.strokeStyle = '#089981';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(padLeft, bidY);
    ctx.lineTo(size.width - padRight, bidY);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#089981';
    ctx.fillRect(size.width - padRight + 2, bidY - 9, padRight - 4, 18);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 10px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(bid.toFixed(5), size.width - padRight + 6, bidY + 3);

    // Interactive Crosshair
    if (hoverIdx !== null && visibleCandles[hoverIdx]) {
      const cx = padLeft + hoverIdx * stepX + stepX / 2;
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, padTop);
      ctx.lineTo(cx, padTop + chartH);
      ctx.stroke();

      if (crosshairY !== null && crosshairY >= padTop && crosshairY <= padTop + chartH) {
        ctx.beginPath();
        ctx.moveTo(padLeft, crosshairY);
        ctx.lineTo(size.width - padRight, crosshairY);
        ctx.stroke();
      }
      ctx.restore();
    }
  }, [visibleCandles, size, bid, ask, ema20, ema50, showEma, activeTrade, hoverIdx, crosshairY, marketTimezone]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const padLeft = 10;
    const padRight = 76;
    const chartW = size.width - padLeft - padRight;
    if (x < padLeft || x > size.width - padRight || visibleCandles.length === 0) {
      setHoverIdx(null);
      setCrosshairY(null);
      return;
    }
    const idx = Math.min(
      visibleCandles.length - 1,
      Math.max(0, Math.floor(((x - padLeft) / chartW) * visibleCandles.length))
    );
    setHoverIdx(idx);
    setCrosshairY(y);
  };

  const isUp = hoveredCandle ? hoveredCandle.close >= hoveredCandle.open : true;
  const countdown = getCandleCountdown(syncedNowMs, timeframeSec);
  const tzBadge = getTimezoneBadge(marketTimezone);

  return (
    <div className="rounded-xl border border-[#1E222D] bg-[#131722] flex flex-col overflow-hidden">
      {/* Chart Toolbar */}
      <div className="px-4 py-2.5 border-b border-[#1E222D] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="font-display font-semibold text-white">EUR/USD</span>
          <span className="text-[#64748B]" aria-hidden="true">·</span>
          <div className="flex items-center gap-1 bg-[#0B0E14] p-0.5 rounded-lg border border-[#1E222D]">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => onTimeframeChange(tf)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  timeframe === tf
                    ? 'bg-[#2962FF] text-white'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowEma((v) => !v)}
            className={`px-2.5 py-1 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              showEma
                ? 'border-[#2962FF]/50 bg-[#2962FF]/15 text-[#93C5FD]'
                : 'border-[#232A3B] text-[#94A3B8] hover:text-white'
            }`}
          >
            EMA 20/50
          </button>
          <span className="text-[#64748B] hidden sm:inline" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-[#94A3B8] whitespace-nowrap">
            Next bar <span className="text-white">{countdown.formatted}</span>{' '}
            <span className="text-[#64748B]">({tzBadge})</span>
          </span>
        </div>

        {hoveredCandle && (
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
            <span className="text-[#94A3B8]">
              {formatDateTimeInZone(hoveredCandle.time * 1000, marketTimezone)}
            </span>
            <span className="text-[#64748B]">
              O <span className="text-[#E6EAF2]">{hoveredCandle.open.toFixed(5)}</span>
            </span>
            <span className="text-[#64748B]">
              H <span className="text-[#E6EAF2]">{hoveredCandle.high.toFixed(5)}</span>
            </span>
            <span className="text-[#64748B]">
              L <span className="text-[#E6EAF2]">{hoveredCandle.low.toFixed(5)}</span>
            </span>
            <span className="text-[#64748B]">
              C{' '}
              <span className={isUp ? 'text-[#089981]' : 'text-[#F23645]'}>
                {hoveredCandle.close.toFixed(5)}
              </span>
            </span>
          </div>
        )}
      </div>

      {/* Canvas Container */}
      <div ref={containerRef} className="relative w-full h-[340px] sm:h-[420px] lg:h-[460px] select-none">
        <canvas
          ref={canvasRef}
          onPointerMove={handlePointerMove}
          onPointerLeave={() => {
            setHoverIdx(null);
            setCrosshairY(null);
          }}
          className="w-full h-full block cursor-crosshair touch-none"
        />
      </div>
    </div>
  );
}
