'use client';

import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  ArrowDownRight,
  ArrowUpRight,
  Bot,
  Clock,
  Pause,
  Play,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AiAgentConfig,
  BotSignal,
  Candle,
  EngineSettings,
  Mt5Account,
  PersonalTrade,
} from '@/lib/types';
import { MarketTimezone } from '@/lib/market-time';
import { playKaChingSound, playMrDoomSound } from '@/lib/sound-engine';
import { useFirebase } from './FirebaseProvider';
import { TradingChart } from './TradingChart';

interface TerminalWorkspaceProps {
  candles: Candle[];
  bid: number;
  ask: number;
  spreadPips: number;
  timeframe: string;
  timeframeSec: number;
  syncedNowMs: number;
  marketTimezone: MarketTimezone;
  sessionLabel: string;
  clockSynced: boolean;
  onTimeframeChange: (tf: string) => void;
  accounts: Mt5Account[];
  activeAccount: Mt5Account | null;
  onSelectAccount: (id: string) => void;
  personalTrades: PersonalTrade[];
  botSignals: BotSignal[];
  agents: AiAgentConfig[];
  engineSettings: EngineSettings;
  isEvaluatingAi: boolean;
  lastAiConsensusNote: string | null;
  onRunAiCycle: () => Promise<void>;
  onStartCopyTrading: () => Promise<void>;
  onPauseCopyTrading: () => Promise<void>;
  onUpdateOrderAmount: (amountUsd: number) => Promise<void>;
  onCloseOpenTrade: (trade: PersonalTrade) => Promise<void>;
  onToggleEmergencyKillSwitch: () => Promise<void>;
  onNavigate: (tab: 'mt5' | 'membership' | 'agents' | 'history') => void;
}

export function TerminalWorkspace({
  candles,
  bid,
  ask,
  spreadPips,
  timeframe,
  timeframeSec,
  syncedNowMs,
  marketTimezone,
  sessionLabel,
  clockSynced,
  onTimeframeChange,
  accounts,
  activeAccount,
  onSelectAccount,
  personalTrades,
  botSignals,
  agents,
  engineSettings,
  isEvaluatingAi,
  lastAiConsensusNote,
  onRunAiCycle,
  onStartCopyTrading,
  onPauseCopyTrading,
  onUpdateOrderAmount,
  onCloseOpenTrade,
  onToggleEmergencyKillSwitch,
  onNavigate,
}: TerminalWorkspaceProps) {
  const { profile, isAdmin, updateUserPreferences } = useFirebase();

  const [orderAmountDraft, setOrderAmountDraft] = useState<string>(
    String(activeAccount?.pendingOrderAmountUsd ?? activeAccount?.orderAmountUsd ?? profile?.orderAmountUsd ?? 250)
  );
  const [savingAmount, setSavingAmount] = useState(false);

  const openTrade = useMemo(
    () =>
      personalTrades.find(
        (t) =>
          t.status === 'open' &&
          (!activeAccount || t.mt5AccountId === activeAccount.id)
      ) ?? null,
    [personalTrades, activeAccount]
  );

  // Live unrealized P&L for active trade
  const unrealizedPnl = useMemo(() => {
    if (!openTrade) return 0;
    const pipDiff =
      openTrade.direction === 'BUY'
        ? (bid - openTrade.entryPrice) * 10000
        : (openTrade.entryPrice - ask) * 10000;
    const gross = pipDiff * (openTrade.lotSize * 10);
    return Number((gross - openTrade.orderAmountUsd * 0.0012).toFixed(2));
  }, [openTrade, bid, ask]);

  const perfMetrics = useMemo(() => {
    const closed = personalTrades.filter((t) => t.status === 'closed');
    const now = new Date(syncedNowMs);
    const todayPrefix = now.toISOString().slice(0, 10);
    const monthPrefix = now.toISOString().slice(0, 7);

    let netTotal = 0;
    let dailyPnl = 0;
    let monthlyPnl = 0;
    let wins = 0;

    for (const t of closed) {
      const net = t.netProfitUsd ?? 0;
      netTotal += net;
      if (net > 0) wins++;
      if ((t.closedAt ?? t.openedAt).startsWith(todayPrefix)) dailyPnl += net;
      if ((t.closedAt ?? t.openedAt).startsWith(monthPrefix)) monthlyPnl += net;
    }

    const winRate = closed.length > 0 ? Math.round((wins / closed.length) * 100) : 0;
    return {
      netTotal: netTotal + unrealizedPnl,
      dailyPnl: dailyPnl + unrealizedPnl,
      monthlyPnl: monthlyPnl + unrealizedPnl,
      closedCount: closed.length,
      winRate,
    };
  }, [personalTrades, unrealizedPnl, syncedNowMs]);

  const balance = activeAccount?.balance ?? 0;
  const equity = activeAccount ? Number((activeAccount.balance + unrealizedPnl).toFixed(2)) : 0;
  const liveNeedsMembership =
    activeAccount?.accountType === 'live' && profile?.membershipStatus !== 'active_live';

  const copyStatusLabel = useMemo(() => {
    if (engineSettings.emergencyKillSwitch) return 'Emergency Kill Switch Active';
    if (!activeAccount) return 'No MT5 Account Linked';
    if (activeAccount.copyTradingEnabled) {
      if (openTrade) return 'Active Position Monitored';
      return 'Waiting for Next New AI Trade';
    }
    if (activeAccount.copyStatus === 'paused') return 'Copy Trading Paused';
    return 'Idle · Ready to Start';
  }, [engineSettings.emergencyKillSwitch, activeAccount, openTrade]);

  const soundEnabled = profile?.soundEnabled ?? true;
  const soundVolume = profile?.soundVolume ?? 0.7;

  return (
    <div className="space-y-5">
      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-4 space-y-1">
          <div className="text-xs text-[#94A3B8]">MT5 Balance / Equity</div>
          <div className="text-xl font-bold font-mono text-white">
            ${balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-xs font-mono text-[#94A3B8]">
            Equity ${equity.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>

        <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-4 space-y-1">
          <div className="text-xs text-[#94A3B8]">Net P&amp;L (After Fees)</div>
          <div
            className={`text-xl font-bold font-mono ${
              perfMetrics.netTotal >= 0 ? 'text-[#089981]' : 'text-[#F23645]'
            }`}
          >
            {perfMetrics.netTotal >= 0 ? '+' : ''}${perfMetrics.netTotal.toFixed(2)}
          </div>
          <div className="text-xs text-[#94A3B8] font-mono">
            {perfMetrics.closedCount} closed · {perfMetrics.winRate}% win rate
          </div>
        </div>

        <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-4 space-y-1">
          <div className="text-xs text-[#94A3B8]">Daily / Monthly Performance</div>
          <div
            className={`text-xl font-bold font-mono ${
              perfMetrics.dailyPnl >= 0 ? 'text-[#089981]' : 'text-[#F23645]'
            }`}
          >
            {perfMetrics.dailyPnl >= 0 ? '+' : ''}${perfMetrics.dailyPnl.toFixed(2)}{' '}
            <span className="text-xs font-normal text-[#94A3B8]">today</span>
          </div>
          <div className="text-xs font-mono text-[#94A3B8]">
            Month {perfMetrics.monthlyPnl >= 0 ? '+' : ''}${perfMetrics.monthlyPnl.toFixed(2)}
          </div>
        </div>

        <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-4 space-y-1">
          <div className="text-xs text-[#94A3B8]">Active Trading Status</div>
          <div className="text-sm font-semibold text-white truncate">{copyStatusLabel}</div>
          <div className="text-xs text-[#94A3B8] flex items-center gap-1.5">
            <span>EUR/USD Exclusive</span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{engineSettings.activeStrategy}</span>
          </div>
        </div>
      </div>

      {/* Main Chart + Copy-Trading & Risk Control Column */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-4">
          {/* Live Quote Header */}
          <div className="rounded-xl border border-[#1E222D] bg-[#131722] px-4 py-3 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <div className="text-xs text-[#94A3B8]">EUR/USD Live Stream</div>
                <div className="flex items-baseline gap-3 font-mono">
                  <span className="text-lg font-bold text-[#089981]">{bid.toFixed(5)}</span>
                  <span className="text-xs text-[#64748B]">/</span>
                  <span className="text-lg font-bold text-[#F23645]">{ask.toFixed(5)}</span>
                </div>
              </div>
              <div className="text-xs text-[#94A3B8] font-mono">
                Spread <span className="text-white">{spreadPips.toFixed(2)} pips</span>
                <span className="text-[#475569] mx-2" aria-hidden="true">·</span>
                <span className="font-sans text-[#E6EAF2]">{sessionLabel}</span>
                {clockSynced && (
                  <>
                    <span className="text-[#475569] mx-2 hidden sm:inline" aria-hidden="true">·</span>
                    <span className="hidden sm:inline font-sans text-[#089981]">Global UTC Sync</span>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void onRunAiCycle()}
                disabled={isEvaluatingAi || engineSettings.emergencyKillSwitch}
                className="inline-flex items-center gap-2 rounded-lg bg-[#2962FF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E53E5] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 min-h-[38px]"
              >
                <Bot className={`w-4 h-4 ${isEvaluatingAi ? 'animate-spin' : ''}`} />
                {isEvaluatingAi ? 'Running 7-Agent Consensus...' : 'Run 7-Agent AI Cycle'}
              </button>
            </div>
          </div>

          <TradingChart
            candles={candles}
            bid={bid}
            ask={ask}
            timeframe={timeframe}
            timeframeSec={timeframeSec}
            syncedNowMs={syncedNowMs}
            marketTimezone={marketTimezone}
            onTimeframeChange={onTimeframeChange}
            activeTrade={openTrade}
          />

          {/* AI Consensus & Risk Guard Strip */}
          <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-medium text-[#94A3B8] flex items-center gap-2">
                <Activity className="w-3.5 h-3.5 text-[#2962FF]" />
                <span>Central Engine Consensus Trail</span>
                <span aria-hidden="true">·</span>
                <span>{agents.filter((a) => a.enabled).length}/7 Agents Active</span>
              </div>
              <p className="text-xs text-[#E6EAF2] leading-relaxed">
                {lastAiConsensusNote ||
                  botSignals[0]?.decisionSummary ||
                  'Seven AI agents monitor EUR/USD order flow, structure, macro calendar, and transaction cost analysis before initiating automated entries.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('agents')}
              className="text-xs font-medium text-[#2962FF] hover:text-[#60A5FA] whitespace-nowrap shrink-0"
            >
              Inspect Agents
            </button>
          </div>
        </div>

        {/* Right Control Column: MT5 Copy Trading + Risk Protection + Audio */}
        <div className="lg:col-span-4 space-y-4">
          {/* MT5 Copy Trading Panel */}
          <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Copy Trading Control</h2>
              <button
                type="button"
                onClick={() => onNavigate('mt5')}
                className="text-xs font-medium text-[#2962FF] hover:text-[#60A5FA]"
              >
                Manage MT5
              </button>
            </div>

            {accounts.length === 0 ? (
              <div className="rounded-lg border border-[#232A3B] bg-[#0B0E14] p-4 space-y-3">
                <p className="text-xs text-[#94A3B8]">
                  Connect a Demo or Live MetaTrader 5 account to mirror TradeMaster AI EUR/USD
                  trades.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('mt5')}
                  className="w-full min-h-[42px] rounded-lg bg-[#2962FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E53E5] transition-colors"
                >
                  Connect MT5 Account
                </button>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1">Active MT5 Account</label>
                  <select
                    value={activeAccount?.id ?? ''}
                    onChange={(e) => {
                      onSelectAccount(e.target.value);
                      void updateUserPreferences({ activeMt5AccountId: e.target.value });
                    }}
                    className="w-full rounded-lg border border-[#232A3B] bg-[#0B0E14] px-3 py-2 text-xs font-mono text-white focus:border-[#2962FF] focus:outline-none"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        #{a.accountNumber} · {a.accountType.toUpperCase()} ({a.brokerServer})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs text-[#94A3B8]">Order Amount per Trade (USD)</label>
                    <span className="text-[11px] text-[#64748B]">Next trades only</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={10}
                      max={1000000}
                      step={10}
                      value={orderAmountDraft}
                      onChange={(e) => setOrderAmountDraft(e.target.value)}
                      className="flex-1 rounded-lg border border-[#232A3B] bg-[#0B0E14] px-3 py-2 text-sm font-mono text-white focus:border-[#2962FF] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={savingAmount}
                      onClick={async () => {
                        const parsed = Math.max(10, Number(orderAmountDraft) || 100);
                        setSavingAmount(true);
                        await onUpdateOrderAmount(parsed);
                        setSavingAmount(false);
                      }}
                      className="rounded-lg border border-[#232A3B] bg-[#161B26] px-3 py-2 text-xs font-medium text-white hover:bg-[#1E2534] transition-colors whitespace-nowrap shrink-0"
                    >
                      {savingAmount ? 'Saving...' : 'Apply'}
                    </button>
                  </div>
                  <p className="text-[11px] text-[#64748B] mt-1">
                    Active allocation: ${(activeAccount?.orderAmountUsd ?? 250).toFixed(0)} · Any
                    change applies strictly to subsequent new AI trades.
                  </p>
                </div>

                {liveNeedsMembership ? (
                  <div className="rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-3 space-y-2.5">
                    <div className="text-xs text-[#FCD34D]">
                      Verify your USDT membership payment to activate copy trading on this Live MT5
                      account.
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('membership')}
                      className="w-full rounded-lg bg-[#F59E0B] py-2 text-xs font-semibold text-[#0B0E14] hover:bg-[#D97706] transition-colors"
                    >
                      Complete USDT Membership
                    </button>
                  </div>
                ) : activeAccount?.copyTradingEnabled ? (
                  <button
                    type="button"
                    onClick={() => void onPauseCopyTrading()}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border border-[#F59E0B]/50 bg-[#F59E0B]/15 px-4 py-2.5 text-sm font-semibold text-[#FCD34D] hover:bg-[#F59E0B]/25 transition-colors"
                  >
                    <Pause className="w-4 h-4" />
                    Pause Copy Trading
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void onStartCopyTrading()}
                    disabled={engineSettings.emergencyKillSwitch}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#089981] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#067A67] transition-colors disabled:opacity-50"
                  >
                    <Play className="w-4 h-4" />
                    Start Copy Trading
                  </button>
                )}

                {activeAccount?.copyTradingEnabled && !openTrade && (
                  <div className="flex items-center gap-2 text-xs text-[#94A3B8] pt-1">
                    <Clock className="w-3.5 h-3.5 text-[#2962FF] shrink-0" />
                    <span>Waiting for next fresh EUR/USD AI signal (stale signals rejected).</span>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Active Monitored Position */}
          {openTrade && (
            <div className="rounded-xl border border-[#2962FF]/40 bg-[#131722] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  {openTrade.direction === 'BUY' ? (
                    <ArrowUpRight className="w-4 h-4 text-[#089981]" />
                  ) : (
                    <ArrowDownRight className="w-4 h-4 text-[#F23645]" />
                  )}
                  <span>
                    EUR/USD {openTrade.direction} · {openTrade.lotSize.toFixed(2)} lots
                  </span>
                </div>
                <span
                  className={`text-sm font-bold font-mono ${
                    unrealizedPnl >= 0 ? 'text-[#089981]' : 'text-[#F23645]'
                  }`}
                >
                  {unrealizedPnl >= 0 ? '+' : ''}${unrealizedPnl.toFixed(2)}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs font-mono">
                <div>
                  <div className="text-[#64748B]">Entry</div>
                  <div className="text-white">{openTrade.entryPrice.toFixed(5)}</div>
                </div>
                <div>
                  <div className="text-[#64748B]">Mandatory SL</div>
                  <div className="text-[#F23645]">{openTrade.stopLoss.toFixed(5)}</div>
                </div>
                <div>
                  <div className="text-[#64748B]">Trailing Lock</div>
                  <div className="text-[#F59E0B]">{openTrade.trailingStop.toFixed(5)}</div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void onCloseOpenTrade(openTrade)}
                className="w-full rounded-lg border border-[#232A3B] bg-[#0B0E14] py-2 text-xs font-medium text-[#E6EAF2] hover:bg-[#1E2534] transition-colors"
              >
                Close Position &amp; Settle Net P&amp;L
              </button>
            </div>
          )}

          {/* Risk & Profit Protection Guard */}
          <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <ShieldCheck className="w-4 h-4 text-[#089981]" />
                <span>Risk &amp; Profit Protection</span>
              </div>
              <SlidersHorizontal className="w-4 h-4 text-[#64748B]" />
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between text-[#94A3B8]">
                <span>Mandatory Stop-Loss</span>
                <span className="font-mono text-white">{engineSettings.mandatoryStopLossPips} pips</span>
              </div>
              <div className="flex justify-between text-[#94A3B8]">
                <span>Profit Protection Lock</span>
                <span className="font-mono text-white">{engineSettings.defaultProfitProtectionPct}%</span>
              </div>
              <div className="flex justify-between text-[#94A3B8]">
                <span>Daily / Monthly Loss Cap</span>
                <span className="font-mono text-white">
                  {profile?.dailyLossLimitPct ?? 3}% / {profile?.monthlyLossLimitPct ?? 10}%
                </span>
              </div>
              <div className="flex justify-between text-[#94A3B8]">
                <span>Discipline Policy</span>
                <span className="text-[#089981]">No Martingale · No Revenge</span>
              </div>
              <div className="flex justify-between text-[#94A3B8]">
                <span>Outage Protection</span>
                <span className="text-white">SL/Trailing Active on MT5</span>
              </div>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => void onToggleEmergencyKillSwitch()}
                className={`w-full min-h-[40px] inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  engineSettings.emergencyKillSwitch
                    ? 'bg-[#089981] text-white hover:bg-[#067A67]'
                    : 'border border-[#F23645]/50 bg-[#F23645]/10 text-[#FCA5A5] hover:bg-[#F23645]/20'
                }`}
              >
                <AlertOctagon className="w-4 h-4" />
                {engineSettings.emergencyKillSwitch
                  ? 'Reset Emergency Kill Switch'
                  : 'Activate Emergency Kill Switch'}
              </button>
            )}

            {!isAdmin && engineSettings.emergencyKillSwitch && (
              <div className="rounded-lg border border-[#F23645]/40 bg-[#F23645]/10 p-2.5 flex items-center gap-2 text-xs text-[#FCA5A5]">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>New entries halted by Admin kill switch. Open positions remain protected.</span>
              </div>
            )}
          </div>

          {/* Sound & Notification Controls */}
          <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-white">Trade Sound Alerts</span>
              <button
                type="button"
                onClick={() => void updateUserPreferences({ soundEnabled: !soundEnabled })}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#232A3B] bg-[#0B0E14] px-2.5 py-1 text-xs text-[#E6EAF2] hover:bg-[#1E2534]"
              >
                {soundEnabled ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-[#089981]" />
                    <span>Enabled</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-[#F23645]" />
                    <span>Muted</span>
                  </>
                )}
              </button>
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-[#94A3B8] mb-1">
                <span>Volume</span>
                <span className="font-mono">{Math.round(soundVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={soundVolume}
                onChange={(e) =>
                  void updateUserPreferences({ soundVolume: Number(e.target.value) })
                }
                className="w-full accent-[#2962FF]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => playKaChingSound(soundEnabled ? soundVolume : 0.7)}
                className="rounded-lg border border-[#089981]/40 bg-[#089981]/10 py-2 text-xs font-medium text-[#34D399] hover:bg-[#089981]/20 transition-colors"
              >
                Preview Ka-ching
              </button>
              <button
                type="button"
                onClick={() => playMrDoomSound(soundEnabled ? soundVolume : 0.7)}
                className="rounded-lg border border-[#F23645]/40 bg-[#F23645]/10 py-2 text-xs font-medium text-[#FCA5A5] hover:bg-[#F23645]/20 transition-colors"
              >
                Preview Mr. Doom
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
