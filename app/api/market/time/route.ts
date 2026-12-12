import { NextResponse } from 'next/server';
import { getForexSessionInfo } from '@/lib/market-time';

export const dynamic = 'force-dynamic';

export async function GET() {
  const serverTimeMs = Date.now();
  const session = getForexSessionInfo(serverTimeMs);

  return NextResponse.json(
    {
      serverTimeMs,
      serverTimeIso: new Date(serverTimeMs).toISOString(),
      session,
    },
    {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        Pragma: 'no-cache',
        Expires: '0',
      },
    }
  );
}
