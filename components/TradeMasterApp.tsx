'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  Bell,
  BellOff,
  Bot,
  CandlestickChart,
  Clock,
  CreditCard,
  History,
  LogOut,
  Server,
  Shield,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import {
  DEFAULT_ENGINE_SETTINGS,
  DEFAULT_SEVEN_AGENTS,
} from '@/lib/constants';
import {
  MARKET_TIMEZONES,
  MarketTimezone,
  formatClockTime,
  generateGlobalEurUsdCandles,
  getGlobalEurUsdTick,
  getTimezoneBadge,
} from '@/lib/market-time';
import { useGlobalMarketTime } from '@/hooks/use-global-market-time';
import { OperationType, handleFirestoreError } from '@/lib/firestore-errors';
import {
  playKaChingSound,
  playMrDoomSound,
  triggerBrowserPushNotification,
} from '@/lib/sound-engine';
import {
  AgentAuditLog,
  AiAgentConfig,
  AppNotification,
  AppSection,
  BotSignal,
  Candle,
  EngineSettings,
  Mt5Account,
  PersonalTrade,
  UsdtPayment,
} from '@/lib/types';
import { LandingScreen } from './LandingScreen';
import { useFirebase } from './FirebaseProvider';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallPrompt';
import { TerminalWorkspace } from './TerminalWorkspace';
import { Mt5ConnectionsPanel } from './Mt5ConnectionsPanel';
import { SevenAgentsPanel } from './SevenAgentsPanel';
import { HistoryAnalyticsPanel } from './HistoryAnalyticsPanel';
import { MembershipPaymentsPanel } from './MembershipPaymentsPanel';
import { AdminConsolePanel } from './AdminConsolePanel';

const TIMEFRAME_SECONDS: Record<string, number> = {
  M1: 60,
  M5: 300,
  M15: 900,
  H1: 3600,
};

export function TradeMasterApp() {
  const router = useRouter();
  const {
    authReady,
    firebaseUser,
    profile,
    isAdmin,
    isEmailVerified,
    logout,
    updateUserPreferences,
  } = useFirebase();

  const [section, setSection] = useState<AppSection>('terminal');
  const [timeframe, setTimeframe] = useState('M5');
  const marketClock = useGlobalMarketTime();

  const timeframeSec = TIMEFRAME_SECONDS[timeframe] ?? 300;
  const epochSec = Math.floor(marketClock.nowMs / 1000);

  const { bid, ask, spreadPips } = useMemo(
    () => getGlobalEurUsdTick(epochSec * 1000),
    [epochSec]
  );

  const candles = useMemo(
    () => generateGlobalEurUsdCandles(100, timeframeSec, epochSec * 1000),
    [timeframeSec, epochSec]
  );

  // Firestore collections
  const [accounts, setAccounts] = useState<Mt5Account[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [personalTrades, setPersonalTrades] = useState<PersonalTrade[]>([]);
  const [botSignals, setBotSignals] = useState<BotSignal[]>([]);
  const [agents, setAgents] = useState<AiAgentConfig[]>(() =>
    DEFAULT_SEVEN_AGENTS.map((a) => ({ ...a, id: a.agentId, updatedAt: null }))
  );
  const [auditLogs, setAuditLogs] = useState<AgentAuditLog[]>([]);
  const [payments, setPayments] = useState<UsdtPayment[]>([]);
  const [engineSettings, setEngineSettings] = useState<EngineSettings>(DEFAULT_ENGINE_SETTINGS);

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [isEvaluatingAi, setIsEvaluatingAi] = useState(false);
  const [lastAiConsensusNote, setLastAiConsensusNote] = useState<string | null>(null);

  const seededRef = useRef(false);

  const pushNotification = useCallback(
    (title: string, message: string, type: AppNotification['type'], netPnlUsd?: number) => {
      const note: AppNotification = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title,
        message,
        type,
        netPnlUsd,
        timestamp: formatClockTime(marketClock.getNowMs(), marketClock.timezone, true),
      };
      setNotifications((prev) => [note, ...prev].slice(0, 4));
      if (profile?.pushEnabled) {
        void triggerBrowserPushNotification(title, message);
      }
      setTimeout(() => {
        setNotifications((prev) => prev.filter((n) => n.id !== note.id));
      }, 6500);
    },
    [profile?.pushEnabled, marketClock]
  );

  const handleTimeframeChange = useCallback((tf: string) => {
    setTimeframe(tf);
  }, []);

  const uid = firebaseUser?.uid ?? null;
  const canQueryFirestore = Boolean(authReady && uid && isEmailVerified);

  // Seed default 7 AI Agents & Engine Settings once when Admin connects
  useEffect(() => {
    if (!canQueryFirestore || !isAdmin || !uid || seededRef.current) return;
    seededRef.current = true;

    const seedIfEmpty = async () => {
      try {
        await setDoc(
          doc(db, 'engineSettings', 'global'),
          {
            ...DEFAULT_ENGINE_SETTINGS,
            updatedBy: uid,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
        for (const agent of DEFAULT_SEVEN_AGENTS) {
          await setDoc(
            doc(db, 'aiAgents', agent.agentId),
            {
              ...agent,
              updatedBy: uid,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        }
      } catch (err) {
        console.error('Seed check error:', err);
      }
    };
    void seedIfEmpty();
  }, [canQueryFirestore, isAdmin, uid]);

  // Firestore Live Listeners (bounded & auth-gated)
  useEffect(() => {
    if (!canQueryFirestore || !uid) return;

    const unsubMt5 = onSnapshot(
      query(collection(db, 'mt5Accounts'), where('ownerId', '==', uid), limit(20)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Mt5Account);
        setAccounts(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'mt5Accounts')
    );

    const unsubTrades = onSnapshot(
      query(collection(db, 'personalTrades'), where('ownerId', '==', uid), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }) as PersonalTrade)
          .sort((a, b) => b.openedAt.localeCompare(a.openedAt));
        setPersonalTrades(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'personalTrades')
    );

    const unsubPayments = onSnapshot(
      query(collection(db, 'usdtPayments'), where('ownerId', '==', uid), limit(30)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as UsdtPayment);
        setPayments(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'usdtPayments')
    );

    const unsubAgents = onSnapshot(
      query(collection(db, 'aiAgents'), limit(10)),
      (snap) => {
        if (!snap.empty) {
          const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as AiAgentConfig);
          setAgents(list);
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'aiAgents')
    );

    const unsubSignals = onSnapshot(
      query(collection(db, 'botSignals'), orderBy('createdAt', 'desc'), limit(50)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as BotSignal);
        setBotSignals(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'botSignals')
    );

    const auditQuery = isAdmin
      ? query(collection(db, 'agentAuditLogs'), limit(60))
      : query(
          collection(db, 'agentAuditLogs'),
          where('category', 'in', ['ai_decision', 'risk_event']),
          limit(40)
        );
    const unsubLogs = onSnapshot(
      auditQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as AgentAuditLog);
        setAuditLogs(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'agentAuditLogs')
    );

    const unsubSettings = onSnapshot(
      doc(db, 'engineSettings', 'global'),
      (snap) => {
        if (snap.exists()) {
          setEngineSettings(snap.data() as EngineSettings);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'engineSettings/global')
    );

    return () => {
      unsubMt5();
      unsubTrades();
      unsubPayments();
      unsubAgents();
      unsubSignals();
      unsubLogs();
      unsubSettings();
    };
  }, [canQueryFirestore, uid, isAdmin]);

  const activeAccount = useMemo(() => {
    const preferredId = selectedAccountId ?? profile?.activeMt5AccountId;
    return accounts.find((a) => a.id === preferredId) ?? accounts[0] ?? null;
  }, [accounts, selectedAccountId, profile?.activeMt5AccountId]);

  const handleCloseOpenTrade = useCallback(
    async (trade: PersonalTrade) => {
      const exitPrice = trade.direction === 'BUY' ? bid : ask;
      const pipDiff =
        trade.direction === 'BUY'
          ? (exitPrice - trade.entryPrice) * 10000
          : (trade.entryPrice - exitPrice) * 10000;

      const grossProfitUsd = Number((pipDiff * (trade.lotSize * 10)).toFixed(2));
      const commissionUsd = Number((trade.lotSize * 3.5).toFixed(2));
      const spreadUsd = Number((spreadPips * trade.lotSize * 10 * 0.2).toFixed(2));
      const swapUsd = 0;
      const slippageUsd = Number((trade.lotSize * 0.4).toFixed(2));
      const netProfitUsd = Number(
        (grossProfitUsd - commissionUsd - spreadUsd - swapUsd - slippageUsd).toFixed(2)
      );
      const syncedNow = marketClock.getNowMs();
      const durationSec = Math.max(
        3,
        Math.round((syncedNow - new Date(trade.openedAt).getTime()) / 1000)
      );

      try {
        await updateDoc(doc(db, 'personalTrades', trade.id), {
          exitPrice,
          grossProfitUsd,
          commissionUsd,
          spreadUsd,
          swapUsd,
          slippageUsd,
          netProfitUsd,
          durationSec,
          status: 'closed',
          closedAt: new Date(syncedNow).toISOString(),
          updatedAt: serverTimestamp(),
        });

        const targetAcct = accounts.find((a) => a.id === trade.mt5AccountId);
        if (targetAcct) {
          const updatedBalance = Number((targetAcct.balance + netProfitUsd).toFixed(2));
          await updateDoc(doc(db, 'mt5Accounts', targetAcct.id), {
            balance: updatedBalance,
            equity: updatedBalance,
            copyStatus: targetAcct.copyTradingEnabled ? 'waiting_next_signal' : 'paused',
            updatedAt: serverTimestamp(),
          });
        }

        const soundEnabled = profile?.soundEnabled ?? true;
        const soundVolume = profile?.soundVolume ?? 0.7;

        if (netProfitUsd >= 0) {
          if (soundEnabled) playKaChingSound(soundVolume);
          pushNotification(
            'Trade Closed in Profit',
            `EUR/USD ${trade.direction} settled +$${netProfitUsd.toFixed(2)} net.`,
            'win',
            netProfitUsd
          );
        } else {
          if (soundEnabled) playMrDoomSound(soundVolume);
          pushNotification(
            'Trade Closed at Stop/Loss',
            `EUR/USD ${trade.direction} settled -$${Math.abs(netProfitUsd).toFixed(2)} net.`,
            'loss',
            netProfitUsd
          );
        }

        // Daily profit target check
        const dailyTarget = profile?.dailyProfitTargetUsd ?? 500;
        if (netProfitUsd > 0 && netProfitUsd >= dailyTarget * 0.25) {
          pushNotification(
            'Daily Target Progress',
            `Session profit progressed toward your $${dailyTarget} daily profit target.`,
            'info'
          );
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `personalTrades/${trade.id}`);
      }
    },
    [bid, ask, spreadPips, accounts, profile, pushNotification, marketClock]
  );

  // Automatic SL / Trailing Stop Protection Monitor (continues protecting open positions)
  useEffect(() => {
    const open = personalTrades.find((t) => t.status === 'open');
    if (!open) return;

    const currentPrice = open.direction === 'BUY' ? bid : ask;
    const hitSl =
      open.direction === 'BUY'
        ? currentPrice <= open.stopLoss || currentPrice <= open.trailingStop
        : currentPrice >= open.stopLoss || currentPrice >= open.trailingStop;

    if (!hitSl) return;

    const timer = setTimeout(() => {
      void handleCloseOpenTrade(open);
    }, 50);
    return () => clearTimeout(timer);
  }, [bid, ask, personalTrades, handleCloseOpenTrade]);

  const handleStartCopyTrading = async () => {
    if (!activeAccount || !uid) return;
    if (activeAccount.accountType === 'live' && profile?.membershipStatus !== 'active_live') {
      pushNotification(
        'Membership Required',
        'Verify your USDT membership payment before starting copy trading on a Live account.',
        'warning'
      );
      setSection('membership');
      return;
    }

    try {
      await updateDoc(doc(db, 'mt5Accounts', activeAccount.id), {
        copyTradingEnabled: true,
        copyStatus: 'waiting_next_signal',
        updatedAt: serverTimestamp(),
      });
      await updateUserPreferences({
        copyTradingActive: true,
        copyTradingState: 'waiting_next_signal',
      });
      pushNotification(
        'Copy Trading Active',
        `#${activeAccount.accountNumber} is waiting for the next new EUR/USD AI trade.`,
        'info'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `mt5Accounts/${activeAccount.id}`);
    }
  };

  const handlePauseCopyTrading = async () => {
    if (!activeAccount) return;
    try {
      await updateDoc(doc(db, 'mt5Accounts', activeAccount.id), {
        copyTradingEnabled: false,
        copyStatus: 'paused',
        updatedAt: serverTimestamp(),
      });
      await updateUserPreferences({
        copyTradingActive: false,
        copyTradingState: 'paused',
      });
      pushNotification(
        'Copy Trading Paused',
        'New automated entries paused. Any open position remains protected by SL/trailing stop.',
        'info'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `mt5Accounts/${activeAccount.id}`);
    }
  };

  const handleUpdateOrderAmount = async (amountUsd: number) => {
    if (!activeAccount) return;
    const hasOpen = personalTrades.some(
      (t) => t.status === 'open' && t.mt5AccountId === activeAccount.id
    );
    try {
      await updateDoc(doc(db, 'mt5Accounts', activeAccount.id), {
        ...(hasOpen ? {} : { orderAmountUsd: amountUsd }),
        pendingOrderAmountUsd: amountUsd,
        updatedAt: serverTimestamp(),
      });
      await updateUserPreferences({
        pendingOrderAmountUsd: amountUsd,
        ...(hasOpen ? {} : { orderAmountUsd: amountUsd }),
      });
      pushNotification(
        'Order Amount Scheduled',
        hasOpen
          ? `$${amountUsd} saved and will apply to subsequent new AI trades only.`
          : `Order amount set to $${amountUsd} for upcoming EUR/USD AI trades.`,
        'info'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `mt5Accounts/${activeAccount.id}`);
    }
  };

  const handleRunAiCycle = async () => {
    if (!firebaseUser) return;
    if (engineSettings.emergencyKillSwitch) {
      pushNotification(
        'Kill Switch Engaged',
        'Automated trade initiation is halted by Admin emergency kill switch.',
        'warning'
      );
      return;
    }

    setIsEvaluatingAi(true);
    try {
      const res = await fetch('/api/ai/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'consensus',
          agents: agents.filter((a) => a.enabled),
          marketContext: {
            pair: 'EUR/USD',
            bid,
            ask,
            spreadPips,
            recentCandles: candles.slice(-20),
            activeStrategy: engineSettings.activeStrategy,
            newsFilterEnabled: Boolean(engineSettings.newsFilterEnabled),
            mandatoryStopLossPips: engineSettings.mandatoryStopLossPips,
            defaultProfitProtectionPct: engineSettings.defaultProfitProtectionPct,
            signalGeneratedAtMs: marketClock.getNowMs(),
            staleSignalMaxAgeSec: engineSettings.staleSignalMaxAgeSec ?? 15,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || '7-Agent consensus failed.');
      }

      setLastAiConsensusNote(data.rationale);

      await addDoc(collection(db, 'agentAuditLogs'), {
        category: 'ai_decision',
        agentName: '7-Agent Central Consensus',
        provider: 'Gemini',
        model: 'gemini-4-hydrogen',
        signalDirection: data.rejectedStale ? 'REJECTED' : data.direction,
        strategyMode: data.strategy,
        confidence: data.confidence,
        latencyMs: data.latencyMs,
        costUsd: data.estimatedCostUsd,
        summary: data.rationale.slice(0, 950),
        pair: 'EUR/USD',
        actorId: firebaseUser.uid,
        createdAt: serverTimestamp(),
      });

      const dir = data.direction as 'BUY' | 'SELL' | 'HOLD';
      const entryPrice = dir === 'BUY' ? ask : bid;
      const slDist = (data.stopLossPips ?? engineSettings.mandatoryStopLossPips) * 0.0001;
      const trailDist = 0.0006;
      const stopLoss =
        dir === 'BUY'
          ? Number((entryPrice - slDist).toFixed(5))
          : Number((entryPrice + slDist).toFixed(5));
      const trailingStop =
        dir === 'BUY'
          ? Number((entryPrice - trailDist).toFixed(5))
          : Number((entryPrice + trailDist).toFixed(5));

      if (isAdmin && (dir === 'BUY' || dir === 'SELL')) {
        await addDoc(collection(db, 'botSignals'), {
          pair: 'EUR/USD',
          direction: dir,
          strategy: data.strategy,
          status: 'open',
          entryPrice,
          stopLoss,
          trailingStop,
          profitProtectionPct: data.profitProtectionPct,
          aiConfidence: data.confidence,
          decisionSummary: data.rationale.slice(0, 950),
          openedAt: new Date(marketClock.getNowMs()).toISOString(),
          createdBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Execute one-to-many isolated copy trade if active MT5 account is listening & no duplicate open position
      const alreadyOpen = personalTrades.some(
        (t) => t.status === 'open' && activeAccount && t.mt5AccountId === activeAccount.id
      );

      if (
        activeAccount &&
        activeAccount.copyTradingEnabled &&
        !alreadyOpen &&
        (dir === 'BUY' || dir === 'SELL') &&
        data.tcaPassed &&
        data.newsSafe
      ) {
        const orderAmt = activeAccount.pendingOrderAmountUsd ?? activeAccount.orderAmountUsd;
        // Apply any scheduled order amount update on this new trade
        if (orderAmt !== activeAccount.orderAmountUsd) {
          await updateDoc(doc(db, 'mt5Accounts', activeAccount.id), {
            orderAmountUsd: orderAmt,
            updatedAt: serverTimestamp(),
          });
        }
        const lotSize = Number(Math.max(0.01, orderAmt / 1000).toFixed(2));

        await addDoc(collection(db, 'personalTrades'), {
          ownerId: firebaseUser.uid,
          mt5AccountId: activeAccount.id,
          mt5AccountNumber: activeAccount.accountNumber,
          accountType: activeAccount.accountType,
          pair: 'EUR/USD',
          direction: dir,
          strategy: data.strategy,
          orderAmountUsd: orderAmt,
          lotSize,
          entryPrice,
          stopLoss,
          trailingStop,
          status: 'open',
          openedAt: new Date(marketClock.getNowMs()).toISOString(),
          aiDecisionSummary: data.rationale.slice(0, 950),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await updateDoc(doc(db, 'mt5Accounts', activeAccount.id), {
          copyStatus: 'active',
          updatedAt: serverTimestamp(),
        });

        pushNotification(
          `AI Executed EUR/USD ${dir}`,
          `Copied $${orderAmt} (${lotSize} lots) on #${activeAccount.accountNumber} with SL ${stopLoss.toFixed(5)}.`,
          'info'
        );
      } else {
        pushNotification(
          `7-Agent Consensus: ${dir}`,
          data.rationale,
          'info'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI consensus evaluation failed.';
      pushNotification('AI Engine Error', msg, 'warning');
    } finally {
      setIsEvaluatingAi(false);
    }
  };

  const handleToggleKillSwitch = async () => {
    if (!isAdmin || !firebaseUser) return;
    const next = !engineSettings.emergencyKillSwitch;
    try {
      await setDoc(
        doc(db, 'engineSettings', 'global'),
        {
          ...engineSettings,
          emergencyKillSwitch: next,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      pushNotification(
        next ? 'Emergency Kill Switch Activated' : 'Kill Switch Reset',
        next
          ? 'All new automated entries halted immediately. Existing positions remain protected.'
          : 'Central engine resumed normal operation.',
        next ? 'warning' : 'info'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'engineSettings/global');
    }
  };

  const handleTogglePush = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (!profile?.pushEnabled) {
      const perm = await Notification.requestPermission();
      await updateUserPreferences({ pushEnabled: perm === 'granted' });
      pushNotification(
        perm === 'granted' ? 'Push Notifications Enabled' : 'Browser Permission Denied',
        perm === 'granted'
          ? 'Real-time trade completion alerts will appear as system notifications.'
          : 'Enable notifications in your browser settings to receive background alerts.',
        perm === 'granted' ? 'info' : 'warning'
      );
    } else {
      await updateUserPreferences({ pushEnabled: false });
    }
  };

  useEffect(() => {
    if (authReady && firebaseUser && !isEmailVerified) {
      router.replace('/auth');
    }
  }, [authReady, firebaseUser, isEmailVerified, router]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0B0E14] flex items-center justify-center text-sm text-[#94A3B8]">
        Initializing TradeMaster AI terminal...
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <>
        <LandingScreen />
        <OfflineIndicator />
      </>
    );
  }

  if (!isEmailVerified) {
    return (
      <div className="min-h-screen bg-[#0B0E14] flex items-center justify-center text-sm text-[#94A3B8]">
        Redirecting to email verification...
      </div>
    );
  }

  const navItems: Array<{ id: AppSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'terminal', label: 'Terminal', icon: CandlestickChart },
    { id: 'mt5', label: 'MT5 Accounts', icon: Server },
    { id: 'agents', label: '7 AI Agents', icon: Bot },
    { id: 'history', label: 'History', icon: History },
    { id: 'membership', label: 'Membership', icon: CreditCard },
    ...(isAdmin ? [{ id: 'admin' as AppSection, label: 'Admin', icon: Shield }] : []),
  ];

  return (
    <div className="min-h-screen bg-[#0B0E14] text-[#E6EAF2] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#1E222D] bg-[#0F131C]">
        <div className="px-5 py-4 border-b border-[#1E222D]">
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            TradeMaster AI
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#2962FF]/15 text-white'
                    : 'text-[#94A3B8] hover:bg-[#161B26] hover:text-white'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#2962FF]' : ''}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#1E222D] space-y-3">
          <div className="text-xs space-y-0.5">
            <div className="font-medium text-white truncate">
              {profile?.displayName || firebaseUser.email}
            </div>
            <div className="text-[#64748B] truncate">
              {isAdmin ? 'Administrator' : 'Member'} ·{' '}
              <span className="uppercase">{profile?.membershipStatus ?? 'demo_free'}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="w-full flex items-center justify-center gap-2 rounded-lg border border-[#232A3B] bg-[#131722] py-2 text-xs font-medium text-[#94A3B8] hover:text-white transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-60 flex flex-col min-h-screen pb-20 lg:pb-0">
        {/* Top Bar Contract: 3 clean zones */}
        <header className="sticky top-0 z-30 border-b border-[#1E222D] bg-[#0B0E14]/95 backdrop-blur-md">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="lg:hidden font-display text-base font-bold text-white whitespace-nowrap shrink-0">
                TradeMaster AI
              </span>
              <span className="hidden lg:inline text-sm font-medium text-[#E6EAF2] whitespace-nowrap">
                {navItems.find((n) => n.id === section)?.label}
              </span>
              <span className="text-[#475569] hidden sm:inline" aria-hidden="true">·</span>
              <span className="hidden sm:inline text-xs font-mono text-[#94A3B8] whitespace-nowrap">
                EUR/USD <span className="text-[#089981]">{bid.toFixed(5)}</span>
              </span>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              <div
                className="flex items-center gap-2 rounded-lg border border-[#232A3B] bg-[#131722] px-2.5 py-1.5 text-xs font-mono tabular-nums whitespace-nowrap shrink-0"
                title={
                  marketClock.synced
                    ? `Global clock synced (${marketClock.rttMs ?? 0}ms RTT)`
                    : 'Syncing global trading clock'
                }
              >
                <Clock className="w-3.5 h-3.5 text-[#2962FF] shrink-0" />
                <span className="text-white">
                  {formatClockTime(marketClock.nowMs, marketClock.timezone, true)}
                </span>
                <select
                  aria-label="Global market timezone"
                  value={marketClock.timezone}
                  onChange={(e) => marketClock.setTimezone(e.target.value as MarketTimezone)}
                  className="bg-transparent text-[#94A3B8] hover:text-white focus:outline-none cursor-pointer text-[11px] font-mono"
                >
                  {MARKET_TIMEZONES.map((tz) => (
                    <option key={tz.id} value={tz.id} className="bg-[#0B0E14] text-white">
                      {getTimezoneBadge(tz.id)}
                    </option>
                  ))}
                </select>
              </div>
              <PWAInstallButton />
              <button
                type="button"
                onClick={() => void handleTogglePush()}
                className="inline-flex items-center justify-center rounded-lg border border-[#232A3B] bg-[#131722] p-2 text-[#94A3B8] hover:text-white transition-colors min-h-[36px] min-w-[36px]"
                title={profile?.pushEnabled ? 'Disable Push Alerts' : 'Enable Push Alerts'}
              >
                {profile?.pushEnabled ? (
                  <Bell className="w-4 h-4 text-[#089981]" />
                ) : (
                  <BellOff className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                className="lg:hidden inline-flex items-center justify-center rounded-lg border border-[#232A3B] bg-[#131722] p-2 text-[#94A3B8] hover:text-white min-h-[36px] min-w-[36px]"
                title="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 sm:py-6">
          {section === 'terminal' && (
            <TerminalWorkspace
              candles={candles}
              bid={bid}
              ask={ask}
              spreadPips={spreadPips}
              timeframe={timeframe}
              timeframeSec={timeframeSec}
              syncedNowMs={marketClock.nowMs}
              marketTimezone={marketClock.timezone}
              sessionLabel={marketClock.session.primaryLabel}
              clockSynced={marketClock.synced}
              onTimeframeChange={handleTimeframeChange}
              accounts={accounts}
              activeAccount={activeAccount}
              onSelectAccount={setSelectedAccountId}
              personalTrades={personalTrades}
              botSignals={botSignals}
              agents={agents}
              engineSettings={engineSettings}
              isEvaluatingAi={isEvaluatingAi}
              lastAiConsensusNote={lastAiConsensusNote}
              onRunAiCycle={handleRunAiCycle}
              onStartCopyTrading={handleStartCopyTrading}
              onPauseCopyTrading={handlePauseCopyTrading}
              onUpdateOrderAmount={handleUpdateOrderAmount}
              onCloseOpenTrade={handleCloseOpenTrade}
              onToggleEmergencyKillSwitch={handleToggleKillSwitch}
              onNavigate={(tab) => setSection(tab)}
            />
          )}

          {section === 'mt5' && (
            <Mt5ConnectionsPanel
              accounts={accounts}
              activeAccount={activeAccount}
              onSelectAccount={setSelectedAccountId}
              onGoToMembership={() => setSection('membership')}
              onNotify={(title, msg, type) => pushNotification(title, msg, type)}
            />
          )}

          {section === 'agents' && (
            <SevenAgentsPanel
              agents={agents}
              candles={candles}
              bid={bid}
              ask={ask}
              spreadPips={spreadPips}
              onNotify={(title, msg, type) => pushNotification(title, msg, type)}
            />
          )}

          {section === 'history' && (
            <HistoryAnalyticsPanel
              personalTrades={personalTrades}
              botSignals={botSignals}
              auditLogs={auditLogs}
              marketTimezone={marketClock.timezone}
            />
          )}

          {section === 'membership' && (
            <MembershipPaymentsPanel
              engineSettings={engineSettings}
              accounts={accounts}
              payments={payments}
              onNotify={(title, msg, type) => pushNotification(title, msg, type)}
            />
          )}

          {section === 'admin' && (
            <AdminConsolePanel
              engineSettings={engineSettings}
              agents={agents}
              botSignals={botSignals}
              auditLogs={auditLogs}
              onNotify={(title, msg, type) => pushNotification(title, msg, type)}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 border-t border-[#1E222D] bg-[#0F131C]/95 backdrop-blur-md grid grid-cols-5 items-center">
        {navItems.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
                active ? 'text-[#2962FF]' : 'text-[#94A3B8]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium truncate max-w-[64px]">
                {item.label.replace(' Accounts', '').replace('7 AI ', '')}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Real-time Notification Toast Stack */}
      <div className="fixed top-16 right-4 z-50 space-y-2 w-80 max-w-[calc(100vw-2rem)] pointer-events-none">
        <AnimatePresence>
          {notifications.map((n) => (
            <motion.div
              key={n.id}
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ duration: 0.18 }}
              className={`pointer-events-auto rounded-xl border p-3.5 shadow-xl backdrop-blur-md bg-[#131722]/95 ${
                n.type === 'win'
                  ? 'border-[#089981]/50'
                  : n.type === 'loss'
                  ? 'border-[#F23645]/50'
                  : n.type === 'warning'
                  ? 'border-[#F59E0B]/50'
                  : 'border-[#232A3B]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <Activity
                    className={`w-3.5 h-3.5 shrink-0 ${
                      n.type === 'win'
                        ? 'text-[#089981]'
                        : n.type === 'loss'
                        ? 'text-[#F23645]'
                        : n.type === 'warning'
                        ? 'text-[#F59E0B]'
                        : 'text-[#2962FF]'
                    }`}
                  />
                  <span>{n.title}</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setNotifications((prev) => prev.filter((item) => item.id !== n.id))
                  }
                  className="text-[#64748B] hover:text-white"
                  aria-label="Dismiss notification"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-xs text-[#94A3B8] mt-1 leading-relaxed">{n.message}</p>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Admin quick switcher floating chip on mobile if admin */}
      {isAdmin && (
        <button
          type="button"
          onClick={() => setSection('admin')}
          className={`lg:hidden fixed bottom-20 right-4 z-30 inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold shadow-lg ${
            section === 'admin'
              ? 'border-[#2962FF] bg-[#2962FF] text-white'
              : 'border-[#232A3B] bg-[#131722] text-[#E6EAF2]'
          }`}
        >
          <Shield className="w-3.5 h-3.5" />
          Admin
        </button>
      )}

      <OfflineIndicator />
    </div>
  );
}
