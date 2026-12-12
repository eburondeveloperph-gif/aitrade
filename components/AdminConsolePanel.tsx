'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Save,
  Server,
  Shield,
  Users,
  XCircle,
} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { OperationType, handleFirestoreError } from '@/lib/firestore-errors';
import {
  AgentAuditLog,
  AiAgentConfig,
  BotSignal,
  EngineSettings,
  EngineStrategyMode,
  Mt5Account,
  PersonalTrade,
  UsdtPayment,
  UserProfile,
} from '@/lib/types';
import { useFirebase } from './FirebaseProvider';

interface AdminConsolePanelProps {
  engineSettings: EngineSettings;
  agents: AiAgentConfig[];
  botSignals: BotSignal[];
  auditLogs: AgentAuditLog[];
  onNotify: (title: string, message: string, type: 'info' | 'warning') => void;
}

export function AdminConsolePanel({
  engineSettings,
  agents,
  botSignals,
  auditLogs,
  onNotify,
}: AdminConsolePanelProps) {
  const { firebaseUser, isAdmin } = useFirebase();

  const [members, setMembers] = useState<UserProfile[]>([]);
  const [allMt5, setAllMt5] = useState<Mt5Account[]>([]);
  const [allPayments, setAllPayments] = useState<UsdtPayment[]>([]);
  const [allTrades, setAllTrades] = useState<PersonalTrade[]>([]);
  const [loading, setLoading] = useState(true);

  const [settingsOverrides, setSettingsOverrides] = useState<Partial<EngineSettings>>({});
  const [savingSettings, setSavingSettings] = useState(false);

  const settingsDraft = useMemo(
    () => ({ ...engineSettings, ...settingsOverrides }),
    [engineSettings, settingsOverrides]
  );

  const setSettingsDraft = (
    updater: EngineSettings | ((prev: EngineSettings) => EngineSettings)
  ) => {
    setSettingsOverrides((prev) => {
      const current = { ...engineSettings, ...prev };
      const next = typeof updater === 'function' ? updater(current) : updater;
      return next;
    });
  };

  const loadAdminData = async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [usersSnap, mt5Snap, paySnap, tradesSnap] = await Promise.all([
        getDocs(query(collection(db, 'users'), limit(100))),
        getDocs(query(collection(db, 'mt5Accounts'), limit(100))),
        getDocs(query(collection(db, 'usdtPayments'), orderBy('createdAt', 'desc'), limit(100))),
        getDocs(query(collection(db, 'personalTrades'), orderBy('createdAt', 'desc'), limit(150))),
      ]);

      setMembers(usersSnap.docs.map((d) => d.data() as UserProfile));
      setAllMt5(mt5Snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Mt5Account));
      setAllPayments(paySnap.docs.map((d) => ({ id: d.id, ...d.data() }) as UsdtPayment));
      setAllTrades(tradesSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as PersonalTrade));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'admin-console');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    Promise.all([
      getDocs(query(collection(db, 'users'), limit(100))),
      getDocs(query(collection(db, 'mt5Accounts'), limit(100))),
      getDocs(query(collection(db, 'usdtPayments'), orderBy('createdAt', 'desc'), limit(100))),
      getDocs(query(collection(db, 'personalTrades'), orderBy('createdAt', 'desc'), limit(150))),
    ])
      .then(([usersSnap, mt5Snap, paySnap, tradesSnap]) => {
        if (!active) return;
        setMembers(usersSnap.docs.map((d) => d.data() as UserProfile));
        setAllMt5(mt5Snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Mt5Account));
        setAllPayments(paySnap.docs.map((d) => ({ id: d.id, ...d.data() }) as UsdtPayment));
        setAllTrades(tradesSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as PersonalTrade));
        setLoading(false);
      })
      .catch((err) => {
        if (active) setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'admin-console');
      });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const globalMetrics = useMemo(() => {
    const totalAiSpend = agents.reduce((sum, a) => sum + (a.estimatedCostUsd ?? 0), 0);
    const botNetPnl = botSignals.reduce((sum, s) => sum + (s.netPnlUsd ?? 0), 0);
    const memberNetPnl = allTrades.reduce((sum, t) => sum + (t.netProfitUsd ?? 0), 0);
    return { totalAiSpend, botNetPnl, memberNetPnl };
  }, [agents, botSignals, allTrades]);

  if (!isAdmin) {
    return (
      <div className="rounded-xl border border-[#F23645]/40 bg-[#131722] p-8 text-center space-y-2">
        <Shield className="w-8 h-8 text-[#F23645] mx-auto" />
        <h2 className="text-lg font-semibold text-white">Admin Access Restricted</h2>
        <p className="text-sm text-[#94A3B8]">
          This console requires verified administrator privileges.
        </p>
      </div>
    );
  }

  const handleSaveEngineSettings = async () => {
    if (!firebaseUser) return;
    setSavingSettings(true);
    try {
      await setDoc(
        doc(db, 'engineSettings', 'global'),
        {
          ...settingsDraft,
          eurUsdOnly: true,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await addDoc(collection(db, 'agentAuditLogs'), {
        category: 'admin_action',
        summary: `Updated global trading policy: strategy=${settingsDraft.activeStrategy}, SL=${settingsDraft.mandatoryStopLossPips}pips, killSwitch=${settingsDraft.emergencyKillSwitch}, regFee=$${settingsDraft.liveRegistrationFeeUsd}.`,
        actorId: firebaseUser.uid,
        createdAt: serverTimestamp(),
      });
      onNotify('Global Engine Updated', 'Central trading policy saved and synced.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'engineSettings/global');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleMembershipAction = async (
    uid: string,
    membershipStatus: UserProfile['membershipStatus']
  ) => {
    if (!firebaseUser) return;
    try {
      await updateDoc(doc(db, 'users', uid), {
        membershipStatus,
        updatedAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'agentAuditLogs'), {
        category: 'admin_action',
        summary: `Updated membership status for user ${uid} to ${membershipStatus}.`,
        actorId: firebaseUser.uid,
        createdAt: serverTimestamp(),
      });
      setMembers((prev) =>
        prev.map((m) => (m.uid === uid ? { ...m, membershipStatus } : m))
      );
      onNotify('Membership Updated', `User updated to ${membershipStatus}.`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  };

  const handlePaymentDecision = async (payment: UsdtPayment, decision: 'verified' | 'rejected') => {
    if (!firebaseUser) return;
    try {
      await updateDoc(doc(db, 'usdtPayments', payment.id), {
        status: decision,
        verifiedAt: decision === 'verified' ? new Date().toISOString() : '',
        updatedAt: serverTimestamp(),
      });
      if (decision === 'verified') {
        await updateDoc(doc(db, 'users', payment.ownerId), {
          membershipStatus: 'active_live',
          updatedAt: serverTimestamp(),
        });
      }
      await addDoc(collection(db, 'agentAuditLogs'), {
        category: 'admin_action',
        summary: `${decision === 'verified' ? 'Verified' : 'Rejected'} USDT payment ${payment.txHash.slice(0, 12)}... ($${payment.totalAmountUsd}).`,
        actorId: firebaseUser.uid,
        createdAt: serverTimestamp(),
      });
      setAllPayments((prev) =>
        prev.map((p) => (p.id === payment.id ? { ...p, status: decision } : p))
      );
      onNotify('Payment Processed', `Payment marked ${decision}.`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `usdtPayments/${payment.id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Admin Operations Console
          </h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Global bot performance, member directory, MT5 connections, USDT payment approvals, and
            central risk controls.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAdminData()}
          className="rounded-lg border border-[#232A3B] bg-[#131722] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1E2534] transition-colors"
        >
          {loading ? 'Refreshing...' : 'Refresh Directory'}
        </button>
      </div>

      {/* Global Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-4 space-y-1">
          <div className="text-xs text-[#94A3B8]">Registered Members</div>
          <div className="text-xl font-bold font-mono text-white">{members.length}</div>
          <div className="text-[11px] text-[#64748B]">
            {members.filter((m) => m.membershipStatus === 'active_live').length} Active Live
          </div>
        </div>

        <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-4 space-y-1">
          <div className="text-xs text-[#94A3B8]">Connected MT5 Accounts</div>
          <div className="text-xl font-bold font-mono text-white">{allMt5.length}</div>
          <div className="text-[11px] text-[#64748B]">
            {allMt5.filter((a) => a.copyTradingEnabled).length} Copy-Trading Active
          </div>
        </div>

        <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-4 space-y-1">
          <div className="text-xs text-[#94A3B8]">Global Bot / Member Net P&amp;L</div>
          <div className="text-xl font-bold font-mono text-[#089981]">
            ${globalMetrics.botNetPnl.toFixed(2)}
          </div>
          <div className="text-[11px] font-mono text-[#64748B]">
            Member realized: ${globalMetrics.memberNetPnl.toFixed(2)}
          </div>
        </div>

        <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-4 space-y-1">
          <div className="text-xs text-[#94A3B8]">Operational AI Expenses</div>
          <div className="text-xl font-bold font-mono text-[#F59E0B]">
            ${globalMetrics.totalAiSpend.toFixed(2)}
          </div>
          <div className="text-[11px] text-[#64748B]">7-Agent cumulative API spend</div>
        </div>
      </div>

      {/* Global Trading Controls & Membership Fee Policy */}
      <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-white">
            Global Trading &amp; Fee Controls
          </h2>
          <button
            type="button"
            onClick={() =>
              setSettingsDraft((s) => ({ ...s, emergencyKillSwitch: !s.emergencyKillSwitch }))
            }
            className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              settingsDraft.emergencyKillSwitch
                ? 'bg-[#F23645] text-white'
                : 'border border-[#F23645]/40 bg-[#F23645]/10 text-[#FCA5A5]'
            }`}
          >
            <AlertOctagon className="w-3.5 h-3.5" />
            {settingsDraft.emergencyKillSwitch ? 'Kill Switch ENGAGED' : 'Kill Switch Disengaged'}
          </button>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-[11px] text-[#94A3B8] mb-1">Active Strategy Mode</label>
            <select
              value={settingsDraft.activeStrategy}
              onChange={(e) =>
                setSettingsDraft((s) => ({
                  ...s,
                  activeStrategy: e.target.value as EngineStrategyMode,
                }))
              }
              className="w-full rounded-lg border border-[#232A3B] bg-[#0B0E14] px-3 py-2 text-xs text-white"
            >
              <option value="adaptive">Adaptive (Scalping + Intraday)</option>
              <option value="scalping">Scalping Only</option>
              <option value="intraday">Intraday Only</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-[#94A3B8] mb-1">
              Mandatory Stop-Loss (pips)
            </label>
            <input
              type="number"
              min={2}
              max={100}
              value={settingsDraft.mandatoryStopLossPips}
              onChange={(e) =>
                setSettingsDraft((s) => ({
                  ...s,
                  mandatoryStopLossPips: Number(e.target.value),
                }))
              }
              className="w-full rounded-lg border border-[#232A3B] bg-[#0B0E14] px-3 py-2 text-xs font-mono text-white"
            />
          </div>

          <div>
            <label className="block text-[11px] text-[#94A3B8] mb-1">
              Profit Protection Lock (%)
            </label>
            <input
              type="number"
              min={10}
              max={95}
              value={settingsDraft.defaultProfitProtectionPct}
              onChange={(e) =>
                setSettingsDraft((s) => ({
                  ...s,
                  defaultProfitProtectionPct: Number(e.target.value),
                }))
              }
              className="w-full rounded-lg border border-[#232A3B] bg-[#0B0E14] px-3 py-2 text-xs font-mono text-white"
            />
          </div>

          <div>
            <label className="block text-[11px] text-[#94A3B8] mb-1">
              Live Reg Fee + Platform Fee (USD)
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                min={0}
                value={settingsDraft.liveRegistrationFeeUsd}
                onChange={(e) =>
                  setSettingsDraft((s) => ({
                    ...s,
                    liveRegistrationFeeUsd: Number(e.target.value),
                  }))
                }
                className="w-1/2 rounded-lg border border-[#232A3B] bg-[#0B0E14] px-2.5 py-2 text-xs font-mono text-white"
              />
              <input
                type="number"
                min={0}
                value={settingsDraft.platformFeeUsd}
                onChange={(e) =>
                  setSettingsDraft((s) => ({
                    ...s,
                    platformFeeUsd: Number(e.target.value),
                  }))
                }
                className="w-1/2 rounded-lg border border-[#232A3B] bg-[#0B0E14] px-2.5 py-2 text-xs font-mono text-white"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1E222D]">
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#94A3B8]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settingsDraft.tradingEnabled}
                onChange={(e) =>
                  setSettingsDraft((s) => ({ ...s, tradingEnabled: e.target.checked }))
                }
                className="accent-[#2962FF]"
              />
              <span>Central AI Trading Enabled</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(settingsDraft.newsFilterEnabled)}
                onChange={(e) =>
                  setSettingsDraft((s) => ({ ...s, newsFilterEnabled: e.target.checked }))
                }
                className="accent-[#2962FF]"
              />
              <span>Economic News Filter Active</span>
            </label>
          </div>

          <button
            type="button"
            disabled={savingSettings}
            onClick={() => void handleSaveEngineSettings()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2962FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E53E5] transition-colors disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {savingSettings ? 'Saving Policy...' : 'Save Global Controls'}
          </button>
        </div>
      </div>

      {/* Members & USDT Payment Verification Queues */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-[#1E222D] bg-[#131722] overflow-x-auto">
          <div className="px-4 py-3 border-b border-[#1E222D] flex items-center gap-2 text-sm font-semibold text-white">
            <Users className="w-4 h-4 text-[#2962FF]" />
            <span>Registered Members</span>
          </div>
          <table className="w-full text-left border-collapse min-w-[460px]">
            <thead>
              <tr className="border-b border-[#1E222D] text-[11px] text-[#94A3B8]">
                <th className="py-2.5 px-4">Member</th>
                <th className="py-2.5 px-3">Membership</th>
                <th className="py-2.5 px-4 text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E222D] text-xs">
              {members.map((m) => (
                <tr key={m.uid} className="hover:bg-[#161B26]">
                  <td className="py-2.5 px-4">
                    <div className="text-white font-medium">{m.displayName || m.email}</div>
                    <div className="text-[11px] text-[#64748B]">{m.email}</div>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-[#E6EAF2] uppercase">
                    {m.membershipStatus}
                  </td>
                  <td className="py-2.5 px-4 text-right space-x-1.5">
                    <button
                      type="button"
                      onClick={() => void handleMembershipAction(m.uid, 'active_live')}
                      className="px-2 py-1 rounded border border-[#089981]/40 text-[11px] text-[#34D399] hover:bg-[#089981]/15"
                    >
                      Activate Live
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleMembershipAction(m.uid, 'suspended')}
                      className="px-2 py-1 rounded border border-[#F23645]/40 text-[11px] text-[#FCA5A5] hover:bg-[#F23645]/15"
                    >
                      Suspend
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-xl border border-[#1E222D] bg-[#131722] overflow-x-auto">
          <div className="px-4 py-3 border-b border-[#1E222D] flex items-center gap-2 text-sm font-semibold text-white">
            <Server className="w-4 h-4 text-[#089981]" />
            <span>USDT Payment Verification Queue</span>
          </div>
          <table className="w-full text-left border-collapse min-w-[460px]">
            <thead>
              <tr className="border-b border-[#1E222D] text-[11px] text-[#94A3B8]">
                <th className="py-2.5 px-4">Member / TX</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E222D] text-xs">
              {allPayments.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-8 text-center text-[#64748B]">
                    No USDT payments submitted yet.
                  </td>
                </tr>
              ) : (
                allPayments.map((p) => (
                  <tr key={p.id} className="hover:bg-[#161B26]">
                    <td className="py-2.5 px-4">
                      <div className="text-white">{p.ownerEmail || p.ownerId}</div>
                      <div className="text-[11px] font-mono text-[#64748B]">
                        {p.network} · {p.txHash.slice(0, 14)}...
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-white">
                      ${p.totalAmountUsd}
                    </td>
                    <td className="py-2.5 px-4 text-right space-x-1.5">
                      {p.status === 'pending' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void handlePaymentDecision(p, 'verified')}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#089981] text-[11px] font-medium text-white"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Verify
                          </button>
                          <button
                            type="button"
                            onClick={() => void handlePaymentDecision(p, 'rejected')}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#F23645]/20 text-[11px] font-medium text-[#FCA5A5]"
                          >
                            <XCircle className="w-3 h-3" />
                            Reject
                          </button>
                        </>
                      ) : (
                        <span className="uppercase font-mono text-[11px] text-[#94A3B8]">
                          {p.status}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Connected MT5 Fleet + Recent Audit Trail */}
      <div className="rounded-xl border border-[#1E222D] bg-[#131722] overflow-x-auto">
        <div className="px-4 py-3 border-b border-[#1E222D] text-sm font-semibold text-white">
          Global MT5 Fleet &amp; Admin Audit Logs ({auditLogs.length} events)
        </div>
        <table className="w-full text-left border-collapse min-w-[680px]">
          <thead>
            <tr className="border-b border-[#1E222D] text-[11px] text-[#94A3B8]">
              <th className="py-2.5 px-4">MT5 Account</th>
              <th className="py-2.5 px-3">Server · Type</th>
              <th className="py-2.5 px-3 text-right">Balance</th>
              <th className="py-2.5 px-3 text-right">Order Amount</th>
              <th className="py-2.5 px-4 text-right">Copy Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1E222D] text-xs">
            {allMt5.map((a) => (
              <tr key={a.id} className="hover:bg-[#161B26]">
                <td className="py-2.5 px-4 font-mono text-white">#{a.accountNumber}</td>
                <td className="py-2.5 px-3 text-[#94A3B8]">
                  {a.brokerServer} · <span className="uppercase">{a.accountType}</span>
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-white">
                  ${a.balance.toFixed(2)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-[#E6EAF2]">
                  ${a.orderAmountUsd.toFixed(0)}
                </td>
                <td className="py-2.5 px-4 text-right font-mono text-[11px] text-[#089981]">
                  {a.copyTradingEnabled ? 'COPYING' : a.copyStatus.toUpperCase()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
