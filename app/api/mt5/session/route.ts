import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

function getEncryptionKey(): Buffer {
  const secret =
    process.env.MT5_ENCRYPTION_SECRET ||
    `${process.env.GEMINI_API_KEY || 'trademaster'}-mt5-vault-key-v1`;
  return crypto.createHash('sha256').update(secret).digest();
}

function encryptSecret(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const key = getEncryptionKey();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `aes256gcm:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      accountNumber?: string;
      tradingPassword?: string;
      brokerServer?: string;
    };

    const accountNumber = (body.accountNumber ?? '').trim();
    const tradingPassword = body.tradingPassword ?? '';
    const brokerServer = (body.brokerServer ?? '').trim();

    if (!/^[0-9]{4,32}$/.test(accountNumber)) {
      return NextResponse.json(
        { error: 'MT5 account number must be 4 to 32 numeric digits.' },
        { status: 400 }
      );
    }
    if (tradingPassword.length < 4 || tradingPassword.length > 128) {
      return NextResponse.json(
        { error: 'MT5 trading password must be between 4 and 128 characters.' },
        { status: 400 }
      );
    }
    if (brokerServer.length < 2 || brokerServer.length > 120) {
      return NextResponse.json(
        { error: 'Broker server name is required (2-120 characters).' },
        { status: 400 }
      );
    }

    const lowerServer = brokerServer.toLowerCase();
    const isDemo =
      lowerServer.includes('demo') ||
      lowerServer.includes('practice') ||
      lowerServer.includes('trial') ||
      lowerServer.includes('contest') ||
      lowerServer.includes('metaquotes');

    const accountType: 'demo' | 'live' = isDemo ? 'demo' : 'live';
    const encryptedPasswordRef = encryptSecret(tradingPassword);
    const sessionToken = `mt5sess_${crypto.randomBytes(16).toString('hex')}`;

    const initialBalance = accountType === 'demo' ? 10000 : 2500;
    const leverage = accountType === 'demo' ? 500 : 100;

    return NextResponse.json({
      ok: true,
      accountNumber,
      brokerServer,
      accountType,
      encryptedPasswordRef,
      sessionToken,
      balance: initialBalance,
      equity: initialBalance,
      freeMargin: initialBalance,
      marginLevel: 1000,
      leverage,
      connectedAt: new Date().toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to establish MT5 session.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
