'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ForexSessionInfo,
  MarketTimezone,
  getForexSessionInfo,
} from '@/lib/market-time';

const TZ_STORAGE_KEY = 'trademaster_market_timezone';

export interface GlobalMarketClock {
  nowMs: number;
  offsetMs: number;
  rttMs: number | null;
  synced: boolean;
  lastSyncedAtMs: number | null;
  timezone: MarketTimezone;
  setTimezone: (tz: MarketTimezone) => void;
  session: ForexSessionInfo;
  getNowMs: () => number;
  resync: () => Promise<void>;
}

export function useGlobalMarketTime(): GlobalMarketClock {
  const [offsetMs, setOffsetMs] = useState(0);
  const [rttMs, setRttMs] = useState<number | null>(null);
  const [synced, setSynced] = useState(false);
  const [lastSyncedAtMs, setLastSyncedAtMs] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [timezone, setTimezoneState] = useState<MarketTimezone>(() => {
    if (typeof window === 'undefined') return 'UTC';
    const saved = window.localStorage.getItem(TZ_STORAGE_KEY) as MarketTimezone | null;
    if (
      saved === 'UTC' ||
      saved === 'America/New_York' ||
      saved === 'Europe/London' ||
      saved === 'Asia/Tokyo' ||
      saved === 'local'
    ) {
      return saved;
    }
    return 'UTC';
  });

  const offsetRef = useRef(offsetMs);

  const setTimezone = useCallback((tz: MarketTimezone) => {
    setTimezoneState(tz);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(TZ_STORAGE_KEY, tz);
    }
  }, []);

  const syncWithServer = useCallback(async () => {
    try {
      const t0 = Date.now();
      const res = await fetch('/api/market/time', { cache: 'no-store' });
      const t1 = Date.now();
      if (!res.ok) return;
      const data = (await res.json()) as { serverTimeMs?: number };
      if (typeof data.serverTimeMs !== 'number') return;

      const rtt = Math.max(0, t1 - t0);
      const estimatedClientAtServerResponse = t0 + rtt / 2;
      const nextOffset = Math.round(data.serverTimeMs - estimatedClientAtServerResponse);

      offsetRef.current = nextOffset;
      setOffsetMs(nextOffset);
      setRttMs(rtt);
      setSynced(true);
      setLastSyncedAtMs(t1 + nextOffset);
      setNowMs(Date.now() + nextOffset);
    } catch {
      // Retain last known offset when offline
    }
  }, []);

  useEffect(() => {
    const initialTimer = setTimeout(() => {
      void syncWithServer();
    }, 0);

    const periodicTimer = setInterval(() => {
      void syncWithServer();
    }, 60_000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void syncWithServer();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(periodicTimer);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [syncWithServer]);

  // Tick aligned to global synced UTC second boundary
  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>;

    const scheduleNextTick = () => {
      const currentSynced = Date.now() + offsetRef.current;
      const msUntilNextSecond = Math.max(50, 1000 - (currentSynced % 1000) + 12);
      timeoutId = setTimeout(() => {
        setNowMs(Date.now() + offsetRef.current);
        scheduleNextTick();
      }, msUntilNextSecond);
    };

    scheduleNextTick();
    return () => clearTimeout(timeoutId);
  }, []);

  const getNowMs = useCallback(() => Date.now() + offsetRef.current, []);
  const session = useMemo(() => getForexSessionInfo(nowMs), [nowMs]);

  return {
    nowMs,
    offsetMs,
    rttMs,
    synced,
    lastSyncedAtMs,
    timezone,
    setTimezone,
    session,
    getNowMs,
    resync: syncWithServer,
  };
}
