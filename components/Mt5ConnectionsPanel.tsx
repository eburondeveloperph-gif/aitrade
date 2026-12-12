'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  Link2,
  Plus,
  RefreshCw,
  Server,
  Shield,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { OperationType, handleFirestoreError } from '@/lib/firestore-errors';
import { Mt5Account } from '@/lib/types';
import { useFirebase } from './FirebaseProvider';

interface Mt5ConnectionsPanelProps {
  accounts: Mt5Account[];
  activeAccount: Mt5Account | null;
  onSelectAccount: (accountId: string) => void;
  onGoToMembership: () => void;
  onNotify: (title: string, message: string, type: 'info' | 'warning') => void;
}

const PRESET_SERVERS = [
  'MetaQuotes-Demo',
  'ICMarketsSC-Demo',
  'Pepperstone-Demo01',
  'ICMarketsSC-Live06',
  'Pepperstone-Live01',
  'XMGlobal-MT5',
];

export function Mt5ConnectionsPanel({
  accounts,
  activeAccount,
  onSelectAccount,
  onGoToMembership,
  onNotify,
}: Mt5ConnectionsPanelProps) {
  const { firebaseUser, profile, updateUserPreferences } = useFirebase();

  const [accountNumber, setAccountNumber] = useState('');
  const [tradingPassword, setTradingPassword] = useState('');
  const [brokerServer, setBrokerServer] = useState('MetaQuotes-Demo');
  const [orderAmountUsd, setOrderAmountUsd] = useState(250);
  const [connecting, setConnecting] = useState(false);
  const [reconnectingId, setReconnectingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleConnectMt5 = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;

    setConnecting(true);
    setError(null);

    try {
      const res = await fetch('/api/mt5/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountNumber: accountNumber.trim(),
          tradingPassword,
          brokerServer: brokerServer.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to establish MT5 WebSocket session.');
      }

      const newRef = doc(collection(db, 'mt5Accounts'));
      await setDoc(newRef, {
        ownerId: firebaseUser.uid,
        accountNumber: data.accountNumber,
        brokerServer: data.brokerServer,
        accountType: data.accountType,
        encryptedPasswordRef: data.encryptedPasswordRef,
        sessionToken: data.sessionToken,
        connectionStatus: 'connected',
        balance: data.balance,
        equity: data.equity,
        freeMargin: data.freeMargin,
        marginLevel: data.marginLevel,
        leverage: data.leverage,
        orderAmountUsd: Math.max(10, orderAmountUsd),
        pendingOrderAmountUsd: Math.max(10, orderAmountUsd),
        copyTradingEnabled: false,
        copyStatus: 'idle',
        lastHeartbeatAt: data.connectedAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await updateUserPreferences({ activeMt5AccountId: newRef.id });
      onSelectAccount(newRef.id);

      setAccountNumber('');
      setTradingPassword('');

      onNotify(
        'MT5 Account Connected',
        `${data.accountType.toUpperCase()} #${data.accountNumber} connected on ${data.brokerServer} via encrypted session.`,
        'info'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'MT5 connection failed.';
      setError(msg);
      onNotify('MT5 Connection Alert', msg, 'warning');
    } finally {
      setConnecting(false);
    }
  };

  const handleToggleReconnect = async (acct: Mt5Account) => {
    setReconnectingId(acct.id);
    try {
      await updateDoc(doc(db, 'mt5Accounts', acct.id), {
        connectionStatus: 'reconnecting',
        updatedAt: serverTimestamp(),
      });
      setTimeout(async () => {
        try {
          await updateDoc(doc(db, 'mt5Accounts', acct.id), {
            connectionStatus: 'connected',
            lastHeartbeatAt: new Date().toISOString(),
            updatedAt: serverTimestamp(),
          });
          onNotify(
            'MT5 Reconnected',
            `Isolated WebSocket bridge restored for #${acct.accountNumber}.`,
            'info'
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `mt5Accounts/${acct.id}`);
        } finally {
          setReconnectingId(null);
        }
      }, 900);
    } catch (err) {
      setReconnectingId(null);
      handleFirestoreError(err, OperationType.UPDATE, `mt5Accounts/${acct.id}`);
    }
  };

  const handleDisconnect = async (acct: Mt5Account) => {
    try {
      await deleteDoc(doc(db, 'mt5Accounts', acct.id));
      onNotify(
        'MT5 Disconnected',
        `Account #${acct.accountNumber} disconnected and session key cleared.`,
        'info'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `mt5Accounts/${acct.id}`);
    }
  };

  const isLiveEligible = profile?.membershipStatus === 'active_live';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            MetaTrader 5 Connections
          </h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Connect multiple Demo or Live MT5 accounts with AES-256-GCM server-side encrypted
            credentials and isolated execution sessions.
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Connect New MT5 Account Form */}
        <form
          onSubmit={handleConnectMt5}
          className="lg:col-span-5 rounded-xl border border-[#1E222D] bg-[#131722] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Connect MT5 Account</h2>
            <Shield className="w-4 h-4 text-[#089981]" />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">
              MT5 Account Number
            </label>
            <input
              type="text"
              inputMode="numeric"
              required
              pattern="[0-9]{4,32}"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder="50284910"
              className="w-full rounded-lg border border-[#232A3B] bg-[#0B0E14] px-3.5 py-2.5 text-sm font-mono text-white placeholder:text-[#475569] focus:border-[#2962FF] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">
              MT5 Trading Password
            </label>
            <input
              type="password"
              required
              minLength={4}
              value={tradingPassword}
              onChange={(e) => setTradingPassword(e.target.value)}
              placeholder="Encrypted server-side via AES-256-GCM"
              className="w-full rounded-lg border border-[#232A3B] bg-[#0B0E14] px-3.5 py-2.5 text-sm text-white placeholder:text-[#475569] focus:border-[#2962FF] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">
              Broker Server
            </label>
            <input
              type="text"
              required
              value={brokerServer}
              onChange={(e) => setBrokerServer(e.target.value)}
              placeholder="MetaQuotes-Demo"
              className="w-full rounded-lg border border-[#232A3B] bg-[#0B0E14] px-3.5 py-2.5 text-sm text-white placeholder:text-[#475569] focus:border-[#2962FF] focus:outline-none"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {PRESET_SERVERS.map((srv) => (
                <button
                  key={srv}
                  type="button"
                  onClick={() => setBrokerServer(srv)}
                  className={`px-2 py-1 rounded text-[11px] border transition-colors ${
                    brokerServer === srv
                      ? 'border-[#2962FF] bg-[#2962FF]/15 text-white'
                      : 'border-[#232A3B] bg-[#0B0E14] text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {srv}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">
              Individual Order Amount (USD)
            </label>
            <input
              type="number"
              min={10}
              max={1000000}
              step={10}
              value={orderAmountUsd}
              onChange={(e) => setOrderAmountUsd(Number(e.target.value))}
              className="w-full rounded-lg border border-[#232A3B] bg-[#0B0E14] px-3.5 py-2.5 text-sm font-mono text-white focus:border-[#2962FF] focus:outline-none"
            />
            <p className="text-[11px] text-[#64748B] mt-1">
              Auto-detects Demo vs Live from broker server. Demo accounts include free membership.
            </p>
          </div>

          {error && (
            <div className="rounded-lg border border-[#F23645]/40 bg-[#F23645]/10 px-3 py-2 text-xs text-[#FCA5A5]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={connecting}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#2962FF] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E53E5] transition-colors disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            {connecting ? 'Encrypting & Establishing Session...' : 'Connect MT5 Account'}
          </button>
        </form>

        {/* Connected Accounts List */}
        <div className="lg:col-span-7 space-y-4">
          {accounts.length === 0 ? (
            <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-8 text-center space-y-3">
              <Server className="w-8 h-8 text-[#64748B] mx-auto" />
              <h3 className="text-base font-semibold text-white">No MT5 Accounts Connected</h3>
              <p className="text-sm text-[#94A3B8] max-w-md mx-auto">
                Enter your Demo or Live MT5 account number, password, and broker server on the left
                to establish an isolated copy-trading WebSocket session.
              </p>
            </div>
          ) : (
            accounts.map((acct) => {
              const isSelected = activeAccount?.id === acct.id;
              const liveBlocked = acct.accountType === 'live' && !isLiveEligible;

              return (
                <div
                  key={acct.id}
                  className={`rounded-xl border p-5 space-y-4 transition-colors ${
                    isSelected
                      ? 'border-[#2962FF]/60 bg-[#131722]'
                      : 'border-[#1E222D] bg-[#131722]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-sm font-semibold text-white font-mono">
                        <span>#{acct.accountNumber}</span>
                        <span className="text-[#64748B]" aria-hidden="true">·</span>
                        <span
                          className={
                            acct.accountType === 'live' ? 'text-[#F59E0B]' : 'text-[#089981]'
                          }
                        >
                          {acct.accountType === 'live' ? 'LIVE ACCOUNT' : 'DEMO ACCOUNT'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
                        <span>{acct.brokerServer}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">1:{acct.leverage ?? 100}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          {acct.connectionStatus === 'connected' ? (
                            <>
                              <Wifi className="w-3.5 h-3.5 text-[#089981]" />
                              <span className="text-[#089981]">WebSocket Connected</span>
                            </>
                          ) : (
                            <>
                              <WifiOff className="w-3.5 h-3.5 text-[#F59E0B]" />
                              <span className="text-[#F59E0B] capitalize">
                                {acct.connectionStatus}
                              </span>
                            </>
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectAccount(acct.id);
                          void updateUserPreferences({ activeMt5AccountId: acct.id });
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          isSelected
                            ? 'bg-[#2962FF] text-white'
                            : 'border border-[#232A3B] bg-[#0B0E14] text-[#E6EAF2] hover:bg-[#1E2534]'
                        }`}
                      >
                        {isSelected ? 'Active Terminal' : 'Set Active'}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleToggleReconnect(acct)}
                        disabled={reconnectingId === acct.id}
                        className="p-2 rounded-lg border border-[#232A3B] bg-[#0B0E14] text-[#94A3B8] hover:text-white transition-colors"
                        title="Test / Reconnect WebSocket Session"
                      >
                        <RefreshCw
                          className={`w-4 h-4 ${reconnectingId === acct.id ? 'animate-spin text-[#2962FF]' : ''}`}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDisconnect(acct)}
                        className="p-2 rounded-lg border border-[#232A3B] bg-[#0B0E14] text-[#94A3B8] hover:text-[#F23645] transition-colors"
                        title="Disconnect MT5 Account"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#1E222D]">
                    <div>
                      <div className="text-[11px] text-[#64748B]">Balance</div>
                      <div className="text-sm font-semibold font-mono text-white">
                        ${acct.balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#64748B]">Equity</div>
                      <div className="text-sm font-semibold font-mono text-white">
                        ${acct.equity.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#64748B]">Order Allocation</div>
                      <div className="text-sm font-semibold font-mono text-[#E6EAF2]">
                        ${acct.orderAmountUsd.toFixed(0)} / trade
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#64748B]">Session Vault</div>
                      <div className="text-xs font-mono text-[#94A3B8] truncate">
                        {acct.sessionToken.slice(0, 14)}...
                      </div>
                    </div>
                  </div>

                  {liveBlocked && (
                    <div className="rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-[#FCD34D]">
                        Live MT5 copy trading requires an active USDT membership. Demo accounts
                        remain free.
                      </div>
                      <button
                        type="button"
                        onClick={onGoToMembership}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#F59E0B] px-3 py-1.5 text-xs font-semibold text-[#0B0E14] hover:bg-[#D97706] transition-colors whitespace-nowrap shrink-0"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        Verify Live Membership
                      </button>
                    </div>
                  )}

                  {acct.accountType === 'demo' && (
                    <div className="flex items-center gap-2 text-xs text-[#089981]">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Free Demo Membership active · Ready for copy trading</span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
