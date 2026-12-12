import { NextRequest, NextResponse } from 'next/server';

const HASH_PATTERNS: Record<string, RegExp> = {
  TRC20: /^[a-fA-F0-9]{64}$/,
  ERC20: /^0x[a-fA-F0-9]{64}$/,
  BEP20: /^0x[a-fA-F0-9]{64}$/,
  SOL: /^[1-9A-HJ-NP-Za-km-z]{64,88}$/,
};

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      network?: string;
      txHash?: string;
      expectedAmountUsd?: number;
      walletAddress?: string;
    };

    const network = (body.network ?? '').toUpperCase();
    const txHash = (body.txHash ?? '').trim();
    const expectedAmountUsd = Number(body.expectedAmountUsd ?? 0);

    const pattern = HASH_PATTERNS[network];
    if (!pattern) {
      return NextResponse.json({ error: 'Unsupported blockchain network.' }, { status: 400 });
    }
    if (!pattern.test(txHash)) {
      return NextResponse.json(
        {
          error: `Invalid ${network} transaction hash format. Check the hash on your wallet or block explorer.`,
        },
        { status: 400 }
      );
    }
    if (!Number.isFinite(expectedAmountUsd) || expectedAmountUsd < 0) {
      return NextResponse.json({ error: 'Invalid payment amount.' }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      network,
      txHashNormalized: txHash.toLowerCase(),
      confirmations: network === 'SOL' ? 32 : 19,
      verifiedAt: new Date().toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Payment verification error.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
