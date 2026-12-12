'use client';

import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { CheckCircle2, Copy, CreditCard, ShieldCheck } from 'lucide-react';
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { TREASURY_WALLETS } from '@/lib/constants';
import { OperationType, handleFirestoreError } from '@/lib/firestore-errors';
import { BlockchainNetwork, EngineSettings, Mt5Account, UsdtPayment } from '@/lib/types';
import { useFirebase } from './FirebaseProvider';

interface MembershipPaymentsPanelProps {
  engineSettings: EngineSettings;
  accounts: Mt5Account[];
  payments: UsdtPayment[];
  onNotify: (title: string, message: string, type: 'info' | 'warning') => void;
}

export function MembershipPaymentsPanel({
  engineSettings,
  accounts,
  payments,
  onNotify,
}: MembershipPaymentsPanelProps) {
  const { firebaseUser, profile, isAdmin } = useFirebase();

  const supportedNetworks = (engineSettings.supportedNetworks ?? [
    'TRC20',
    'ERC20',
    'BEP20',
    'SOL',
  ]) as BlockchainNetwork[];

  const [network, setNetwork] = useState<BlockchainNetwork>(supportedNetworks[0] ?? 'TRC20');
  const [txHash, setTxHash] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState(
    accounts.find((a) => a.accountType === 'live')?.id ?? accounts[0]?.id ?? ''
  );
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totalDue = engineSettings.liveRegistrationFeeUsd + engineSettings.platformFeeUsd;
  const wallet = TREASURY_WALLETS[network];

  const handleCopyWallet = async () => {
    await navigator.clipboard.writeText(wallet.address);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setSubmitting(true);
    setError(null);

    try {
      const verifyRes = await fetch('/api/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          network,
          txHash: txHash.trim(),
          expectedAmountUsd: totalDue,
          walletAddress: wallet.address,
        }),
      });
      const verifyData = await verifyRes.json();
      if (!verifyRes.ok) {
        throw new Error(verifyData.error || 'Transaction verification failed.');
      }

      const normalizedHash = verifyData.txHashNormalized as string;
      const paymentRef = doc(collection(db, 'usdtPayments'));
      const claimRef = doc(db, 'txClaims', normalizedHash);

      // Atomic batch prevents duplicate transaction hash claims at Firestore rule level
      const batch = writeBatch(db);
      batch.set(claimRef, {
        ownerId: firebaseUser.uid,
        paymentId: paymentRef.id,
        createdAt: serverTimestamp(),
      });
      batch.set(paymentRef, {
        ownerId: firebaseUser.uid,
        ownerEmail: firebaseUser.email ?? '',
        mt5AccountId: selectedAccountId || 'live-membership',
        network,
        walletAddress: wallet.address,
        txHash: normalizedHash,
        registrationFeeUsd: engineSettings.liveRegistrationFeeUsd,
        platformFeeUsd: engineSettings.platformFeeUsd,
        totalAmountUsd: totalDue,
        status: isAdmin ? 'verified' : 'pending',
        verifiedAt: isAdmin ? new Date().toISOString() : '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (isAdmin) {
        batch.update(doc(db, 'users', firebaseUser.uid), {
          membershipStatus: 'active_live',
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      setTxHash('');
      onNotify(
        'USDT Payment Submitted',
        isAdmin
          ? 'Transaction verified and Live membership activated.'
          : 'Transaction verified on-chain format and queued for Admin Live activation.',
        'info'
      );
    } catch (err) {
      const msg =
        err instanceof Error && err.message.includes('PERMISSION_DENIED')
          ? 'This transaction hash has already been claimed or failed security validation.'
          : err instanceof Error
          ? err.message
          : 'Unable to submit payment.';
      setError(msg);
      if (err instanceof Error && err.message.includes('PERMISSION_DENIED')) {
        handleFirestoreError(err, OperationType.WRITE, 'usdtPayments');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">
          Membership &amp; USDT Payments
        </h1>
        <p className="text-sm text-[#94A3B8] mt-1">
          Demo MT5 accounts are free forever. Live MT5 copy trading requires a verified USDT
          membership. Trading capital always stays inside your personal MT5 broker account.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Tier Summary */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Demo Membership</h2>
              <span className="text-sm font-bold font-mono text-[#089981]">$0.00 / Free</span>
            </div>
            <p className="text-xs text-[#94A3B8] leading-relaxed">
              Includes unlimited Demo MT5 account connections, full 7-agent EUR/USD signal copy
              trading, mandatory stop-loss protection, and performance analytics.
            </p>
            <div className="flex items-center gap-2 text-xs text-[#089981]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Automatically active for all registered traders</span>
            </div>
          </div>

          <div className="rounded-xl border border-[#2962FF]/40 bg-[#131722] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Live Account Membership</h2>
              <span className="text-sm font-bold font-mono text-white">${totalDue} USDT</span>
            </div>
            <div className="space-y-2 text-xs border-t border-b border-[#1E222D] py-3">
              <div className="flex justify-between text-[#94A3B8]">
                <span>Live Registration Fee</span>
                <span className="font-mono text-white">
                  ${engineSettings.liveRegistrationFeeUsd} USDT
                </span>
              </div>
              <div className="flex justify-between text-[#94A3B8]">
                <span>Platform Access Fee</span>
                <span className="font-mono text-white">${engineSettings.platformFeeUsd} USDT</span>
              </div>
              <div className="flex justify-between font-semibold text-white pt-1">
                <span>Total Membership Due</span>
                <span className="font-mono">${totalDue} USDT</span>
              </div>
            </div>

            <div className="flex items-start gap-2.5 text-xs text-[#94A3B8]">
              <ShieldCheck className="w-4 h-4 text-[#089981] shrink-0 mt-0.5" />
              <span>
                Current Status:{' '}
                <strong className="text-white uppercase">
                  {profile?.membershipStatus ?? 'demo_free'}
                </strong>
                . Your trading capital remains segregated in your MT5 broker account at all times.
              </span>
            </div>
          </div>
        </div>

        {/* USDT Payment QR & TX Verification */}
        <form
          onSubmit={handleSubmitPayment}
          className="lg:col-span-7 rounded-xl border border-[#1E222D] bg-[#131722] p-5 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-white">Submit USDT Membership Payment</h2>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B0E14] border border-[#1E222D]">
              {supportedNetworks.map((net) => (
                <button
                  key={net}
                  type="button"
                  onClick={() => setNetwork(net)}
                  className={`px-2.5 py-1 rounded text-xs font-mono font-medium transition-colors ${
                    network === net ? 'bg-[#2962FF] text-white' : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {net}
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-12 gap-5 items-center rounded-xl border border-[#232A3B] bg-[#0B0E14] p-4">
            <div className="sm:col-span-4 flex justify-center">
              <div className="p-2.5 bg-white rounded-lg">
                <QRCodeSVG value={wallet.address} size={136} level="M" />
              </div>
            </div>

            <div className="sm:col-span-8 space-y-3">
              <div>
                <div className="text-xs text-[#94A3B8]">{wallet.label} Treasury Address</div>
                <div className="mt-1 flex items-center gap-2">
                  <code className="flex-1 text-xs font-mono text-white break-all bg-[#131722] border border-[#232A3B] rounded-lg px-2.5 py-2">
                    {wallet.address}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyWallet()}
                    className="p-2 rounded-lg border border-[#232A3B] bg-[#131722] text-[#94A3B8] hover:text-white transition-colors shrink-0"
                    title="Copy Wallet Address"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
                {copied && (
                  <span className="text-[11px] text-[#089981]">Address copied to clipboard</span>
                )}
              </div>

              <div className="text-xs text-[#94A3B8]">
                Send exactly <span className="text-white font-mono font-semibold">{totalDue} USDT</span>{' '}
                over <span className="text-white font-mono">{network}</span> ({wallet.confirmations}{' '}
                confirmations required).
              </div>
            </div>
          </div>

          {accounts.length > 0 && (
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">
                Eligible Live MT5 Account
              </label>
              <select
                value={selectedAccountId}
                onChange={(e) => setSelectedAccountId(e.target.value)}
                className="w-full rounded-lg border border-[#232A3B] bg-[#0B0E14] px-3 py-2 text-xs font-mono text-white focus:border-[#2962FF] focus:outline-none"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    #{a.accountNumber} · {a.accountType.toUpperCase()} ({a.brokerServer})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">
              Blockchain Transaction Hash (TXID)
            </label>
            <input
              type="text"
              required
              minLength={16}
              value={txHash}
              onChange={(e) => setTxHash(e.target.value)}
              placeholder={
                network === 'TRC20'
                  ? '64-character TRON transaction hash'
                  : network === 'SOL'
                  ? 'Base58 Solana transaction signature'
                  : '0x... 64-hex transaction hash'
              }
              className="w-full rounded-lg border border-[#232A3B] bg-[#0B0E14] px-3.5 py-2.5 text-xs font-mono text-white placeholder:text-[#475569] focus:border-[#2962FF] focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-[#F23645]/40 bg-[#F23645]/10 px-3 py-2 text-xs text-[#FCA5A5]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#2962FF] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E53E5] transition-colors disabled:opacity-50"
          >
            <CreditCard className="w-4 h-4" />
            {submitting ? 'Verifying Transaction Hash...' : 'Verify & Submit Payment'}
          </button>
        </form>
      </div>

      {/* Payment History Table */}
      <div className="rounded-xl border border-[#1E222D] bg-[#131722] overflow-x-auto">
        <div className="px-4 py-3 border-b border-[#1E222D] text-sm font-semibold text-white">
          Membership Payment History
        </div>
        <table className="w-full text-left border-collapse min-w-[680px]">
          <thead>
            <tr className="border-b border-[#1E222D] text-[11px] font-medium text-[#94A3B8]">
              <th className="py-3 px-4">Network</th>
              <th className="py-3 px-3">Transaction Hash</th>
              <th className="py-3 px-3 text-right">Reg / Platform</th>
              <th className="py-3 px-3 text-right">Total USDT</th>
              <th className="py-3 px-4 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1E222D] text-xs">
            {payments.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-[#64748B]">
                  No USDT membership payments submitted yet.
                </td>
              </tr>
            ) : (
              payments.map((p) => (
                <tr key={p.id} className="hover:bg-[#161B26]">
                  <td className="py-2.5 px-4 font-mono text-white">{p.network}</td>
                  <td className="py-2.5 px-3 font-mono text-[#94A3B8]">
                    {p.txHash.slice(0, 18)}...{p.txHash.slice(-8)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-[#94A3B8]">
                    ${p.registrationFeeUsd} + ${p.platformFeeUsd}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-semibold text-white">
                    ${p.totalAmountUsd} USDT
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <span
                      className={`font-semibold uppercase text-[11px] ${
                        p.status === 'verified'
                          ? 'text-[#089981]'
                          : p.status === 'rejected'
                          ? 'text-[#F23645]'
                          : 'text-[#F59E0B]'
                      }`}
                    >
                      {p.status}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
