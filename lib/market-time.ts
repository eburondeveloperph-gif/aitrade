import { Candle } from './types';

export type MarketTimezone =
  | 'UTC'
  | 'America/New_York'
  | 'Europe/London'
  | 'Asia/Tokyo'
  | 'local';

export interface MarketTimezoneOption {
  id: MarketTimezone;
  shortLabel: string;
  label: string;
}

export const MARKET_TIMEZONES: MarketTimezoneOption[] = [
  { id: 'UTC', shortLabel: 'UTC', label: 'UTC (Global Standard)' },
  { id: 'America/New_York', shortLabel: 'NYC', label: 'New York (ET)' },
  { id: 'Europe/London', shortLabel: 'LDN', label: 'London (UK)' },
  { id: 'Asia/Tokyo', shortLabel: 'TYO', label: 'Tokyo (JST)' },
  { id: 'local', shortLabel: 'LOCAL', label: 'Device Local Time' },
];

export interface ForexSessionInfo {
  isWeekendRollover: boolean;
  activeSessions: string[];
  primaryLabel: string;
  utcHour: number;
}

export function getForexSessionInfo(utcMs: number): ForexSessionInfo {
  const dt = new Date(utcMs);
  const day = dt.getUTCDay(); // 0=Sun ... 6=Sat
  const hour = dt.getUTCHours();

  // FX global market closes Fri 22:00 UTC and reopens Sun 22:00 UTC
  const isWeekendRollover =
    day === 6 || (day === 5 && hour >= 22) || (day === 0 && hour < 22);

  const activeSessions: string[] = [];
  if (hour >= 22 || hour < 7) activeSessions.push('Sydney');
  if (hour >= 0 && hour < 9) activeSessions.push('Tokyo');
  if (hour >= 8 && hour < 17) activeSessions.push('London');
  if (hour >= 13 && hour < 22) activeSessions.push('New York');

  let primaryLabel = 'Off-Peak Session';
  if (isWeekendRollover) {
    primaryLabel = 'Weekend Rollover';
  } else if (hour >= 13 && hour < 17) {
    primaryLabel = 'London · NY Overlap';
  } else if (hour >= 8 && hour < 9) {
    primaryLabel = 'Tokyo · London Overlap';
  } else if (activeSessions.length > 0) {
    primaryLabel = `${activeSessions[activeSessions.length - 1]} Session`;
  }

  return {
    isWeekendRollover,
    activeSessions,
    primaryLabel,
    utcHour: hour,
  };
}

function resolveTimeZone(tz: MarketTimezone): string | undefined {
  return tz === 'local' ? undefined : tz;
}

export function getTimezoneBadge(tz: MarketTimezone): string {
  if (tz === 'UTC') return 'UTC';
  if (tz === 'America/New_York') return 'ET';
  if (tz === 'Europe/London') return 'LDN';
  if (tz === 'Asia/Tokyo') return 'JST';
  return 'Local';
}

export function formatClockTime(utcMs: number, tz: MarketTimezone, includeSeconds = true): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: resolveTimeZone(tz),
      hour: '2-digit',
      minute: '2-digit',
      ...(includeSeconds ? { second: '2-digit' } : {}),
      hour12: false,
    }).format(new Date(utcMs));
  } catch {
    return new Date(utcMs).toISOString().slice(11, includeSeconds ? 19 : 16);
  }
}

export function formatDateTimeInZone(isoOrMs: string | number, tz: MarketTimezone): string {
  const dt = typeof isoOrMs === 'number' ? new Date(isoOrMs) : new Date(isoOrMs);
  if (Number.isNaN(dt.getTime())) return String(isoOrMs);
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: resolveTimeZone(tz),
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(dt);
  } catch {
    return dt.toISOString().replace('T', ' ').slice(0, 19);
  }
}

export function getCandleCountdown(
  utcMs: number,
  timeframeSec: number
): { remainingSec: number; formatted: string; progressPct: number } {
  const nowSec = Math.floor(utcMs / 1000);
  const elapsed = nowSec % timeframeSec;
  const remainingSec = Math.max(0, timeframeSec - elapsed);
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  const hours = Math.floor(mins / 60);
  const formatted =
    hours > 0
      ? `${String(hours).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
      : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const progressPct = Math.min(100, Math.max(0, (elapsed / timeframeSec) * 100));
  return { remainingSec, formatted, progressPct };
}

// Deterministic hash in [0, 1) keyed by integer epoch bucket so all global clients agree on price
function hashBucket(n: number): number {
  let x = (n ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  return x / 4294967296;
}

// Deterministic continuous global EUR/USD mid price at any integer UTC second
export function getGlobalEurUsdMidAtSec(epochSec: number): number {
  const base = 1.0842;
  // Macro multi-hour + intraday harmonics
  const slowWave = Math.sin(epochSec / 7200) * 0.0028 + Math.cos(epochSec / 21600) * 0.0019;
  const mediumWave = Math.sin(epochSec / 900) * 0.00075 + Math.cos(epochSec / 300) * 0.00032;

  // Interpolated 15s micro-structure noise for smooth realistic tick flow across clients
  const bucket15 = Math.floor(epochSec / 15);
  const frac15 = (epochSec % 15) / 15;
  const n0 = (hashBucket(bucket15) - 0.5) * 0.00024;
  const n1 = (hashBucket(bucket15 + 1) - 0.5) * 0.00024;
  const microWave = n0 + (n1 - n0) * frac15;

  // 1-second micro-tick jitter
  const secNoise = (hashBucket(epochSec) - 0.5) * 0.00008;

  return Number((base + slowWave + mediumWave + microWave + secNoise).toFixed(5));
}

export function getGlobalEurUsdTick(utcMs: number): {
  bid: number;
  ask: number;
  spreadPips: number;
  epochSec: number;
} {
  const epochSec = Math.floor(utcMs / 1000);
  const mid = getGlobalEurUsdMidAtSec(epochSec);
  const session = getForexSessionInfo(utcMs);
  // Tighter spread during London-NY overlap, slightly wider off-peak
  const baseSpread = session.utcHour >= 13 && session.utcHour < 17 ? 0.32 : 0.48;
  const spreadPips = Number((baseSpread + hashBucket(epochSec + 77) * 0.28).toFixed(2));
  const halfSpread = (spreadPips * 0.0001) / 2;
  const bid = Number((mid - halfSpread).toFixed(5));
  const ask = Number((mid + halfSpread).toFixed(5));
  return { bid, ask, spreadPips, epochSec };
}

export function generateGlobalEurUsdCandles(
  count = 100,
  timeframeSec = 300,
  utcMs = Date.now()
): Candle[] {
  const nowSec = Math.floor(utcMs / 1000);
  const alignedNow = nowSec - (nowSec % timeframeSec);
  const candles: Candle[] = [];

  for (let i = count - 1; i >= 0; i--) {
    const startSec = alignedNow - i * timeframeSec;
    const isCurrentBar = i === 0;
    const endSec = isCurrentBar ? nowSec : startSec + timeframeSec - 1;

    const open = getGlobalEurUsdMidAtSec(startSec);
    const close = getGlobalEurUsdMidAtSec(endSec);

    let high = Math.max(open, close);
    let low = Math.min(open, close);

    // Sample intermediate points inside the bar for consistent global high/low wicks
    const samples = isCurrentBar
      ? Math.max(1, Math.min(10, Math.floor((endSec - startSec) / Math.max(1, Math.floor(timeframeSec / 10))) + 1))
      : 8;

    for (let s = 1; s < samples; s++) {
      const sampleSec = startSec + Math.floor(((endSec - startSec) * s) / samples);
      const p = getGlobalEurUsdMidAtSec(sampleSec);
      if (p > high) high = p;
      if (p < low) low = p;
    }

    const wickUp = isCurrentBar ? 0.00004 : hashBucket(startSec + 11) * 0.00024;
    const wickDown = isCurrentBar ? 0.00004 : hashBucket(startSec + 29) * 0.00024;

    high = Number((high + wickUp).toFixed(5));
    low = Number((low - wickDown).toFixed(5));

    const elapsedRatio = isCurrentBar
      ? Math.max(0.08, (nowSec - startSec) / timeframeSec)
      : 1;
    const volume = Math.max(
      18,
      Math.round((150 + hashBucket(startSec + 53) * 440) * elapsedRatio)
    );

    candles.push({
      time: startSec,
      open,
      high,
      low,
      close,
      volume,
    });
  }

  return candles;
}
