'use client';

import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, History, Search } from 'lucide-react';
import { MarketTimezone, formatClockTime, formatDateTimeInZone, getTimezoneBadge } from '@/lib/market-time';
import { AgentAuditLog, BotSignal, PersonalTrade } from '@/lib/types';

interface HistoryAnalyticsPanelProps {
  personalTrades: PersonalTrade[];
  botSignals: BotSignal[];
  auditLogs: AgentAuditLog[];
  marketTimezone: MarketTimezone;
}

export function HistoryAnalyticsPanel({
  personalTrades,
  botSignals,
  auditLogs,
  marketTimezone,
}: HistoryAnalyticsPanelProps) {
  const [tab, setTab] = useState<'personal' | 'central' | 'audit'>('personal');
  const [strategyFilter, setStrategyFilter] = useState<'all' | 'scalping' | 'intraday'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const closedPersonal = useMemo(
    () => personalTrades.filter((t) => t.status === 'closed'),
    [personalTrades]
  );

  const analytics = useMemo(() => {
    const source = tab === 'central' ? botSignals : closedPersonal;
    let totalNet = 0;
    let totalGross = 0;
    let totalFees = 0;
    let wins = 0;
    let peak = 0;
    let equity = 0;
    let maxDrawdown = 0;

    let scalpCount = 0;
    let scalpNet = 0;
    let scalpWins = 0;
    let intradayCount = 0;
    let intradayNet = 0;
    let intradayWins = 0;

    for (const item of source) {
      const isPersonal = 'mt5AccountId' in item;
      const net = isPersonal ? (item.netProfitUsd ?? 0) : (item.netPnlUsd ?? 0);
      const gross = isPersonal ? (item.grossProfitUsd ?? net) : net;
      const fees = isPersonal
        ? (item.commissionUsd ?? 0) +
          (item.spreadUsd ?? 0) +
          (item.swapUsd ?? 0) +
          (item.slippageUsd ?? 0)
        : (item.commissionUsd ?? 0) +
          (item.spreadCostUsd ?? 0) +
          (item.swapUsd ?? 0) +
          (item.slippageUsd ?? 0);

      totalNet += net;
      totalGross += gross;
      totalFees += fees;
      if (net > 0) wins++;

      equity += net;
      if (equity > peak) peak = equity;
      const dd = peak - equity;
      if (dd > maxDrawdown) maxDrawdown = dd;

      if (item.strategy === 'scalping') {
        scalpCount++;
        scalpNet += net;
        if (net > 0) scalpWins++;
      } else {
        intradayCount++;
        intradayNet += net;
        if (net > 0) intradayWins++;
      }
    }

    const winRate = source.length > 0 ? (wins / source.length) * 100 : 0;
    return {
      count: source.length,
      totalNet,
      totalGross,
      totalFees,
      winRate,
      maxDrawdown,
      scalpCount,
      scalpNet,
      scalpWinRate: scalpCount ? (scalpWins / scalpCount) * 100 : 0,
      intradayCount,
      intradayNet,
      intradayWinRate: intradayCount ? (intradayWins / intradayCount) * 100 : 0,
    };
  }, [tab, botSignals, closedPersonal]);

  const filteredPersonal = useMemo(() => {
    return personalTrades.filter((t) => {
      if (strategyFilter !== 'all' && t.strategy !== strategyFilter) return false;
      if (
        searchQuery.trim() &&
        !`${t.mt5AccountNumber} ${t.direction} ${t.aiDecisionSummary ?? ''}`
          .toLowerCase()
          .includes(searchQuery.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [personalTrades, strategyFilter, searchQuery]);

  const filteredSignals = useMemo(() => {
    return botSignals.filter((s) => {
      if (strategyFilter !== 'all' && s.strategy !== strategyFilter) return false;
      if (
        searchQuery.trim() &&
        !`${s.direction} ${s.decisionSummary}`.toLowerCase().includes(searchQuery.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [botSignals, strategyFilter, searchQuery]);

  const exportCsv = () => {
    const rows: string[][] = [];
    if (tab === 'personal') {
      rows.push([
        'Trade ID',
        'MT5 Account',
        'Type',
        'Pair',
        'Direction',
        'Strategy',
        'Order Amount USD',
        'Duration Sec',
        'Entry Price',
        'Exit Price',
        'Gross P&L USD',
        'Commission USD',
        'Spread USD',
        'Swap USD',
        'Slippage USD',
        'Net Profit USD',
        'Opened At',
        'Closed At',
        'Status',
      ]);
      for (const t of filteredPersonal) {
        rows.push([
          t.id,
          t.mt5AccountNumber,
          t.accountType,
          t.pair,
          t.direction,
          t.strategy,
          String(t.orderAmountUsd),
          String(t.durationSec ?? 0),
          t.entryPrice.toFixed(5),
          t.exitPrice ? t.exitPrice.toFixed(5) : '',
          String(t.grossProfitUsd ?? 0),
          String(t.commissionUsd ?? 0),
          String(t.spreadUsd ?? 0),
          String(t.swapUsd ?? 0),
          String(t.slippageUsd ?? 0),
          String(t.netProfitUsd ?? 0),
          t.openedAt,
          t.closedAt ?? '',
          t.status,
        ]);
      }
    } else if (tab === 'central') {
      rows.push([
        'Signal ID',
        'Pair',
        'Direction',
        'Strategy',
        'Entry Price',
        'Exit Price',
        'Stop Loss',
        'Trailing Stop',
        'Gross Pips',
        'Commission USD',
        'Spread USD',
        'Swap USD',
        'Slippage USD',
        'Net P&L USD',
        'AI Confidence %',
        'Status',
        'Decision Summary',
      ]);
      for (const s of filteredSignals) {
        rows.push([
          s.id,
          s.pair,
          s.direction,
          s.strategy,
          s.entryPrice.toFixed(5),
          s.exitPrice ? s.exitPrice.toFixed(5) : '',
          s.stopLoss.toFixed(5),
          s.trailingStop.toFixed(5),
          String(s.grossPnlPips ?? 0),
          String(s.commissionUsd ?? 0),
          String(s.spreadCostUsd ?? 0),
          String(s.swapUsd ?? 0),
          String(s.slippageUsd ?? 0),
          String(s.netPnlUsd ?? 0),
          String(s.aiConfidence),
          s.status,
          s.decisionSummary.replace(/"/g, '""'),
        ]);
      }
    } else {
      rows.push(['Log ID', 'Category', 'Agent', 'Provider', 'Model', 'Signal', 'Latency ms', 'Cost USD', 'Summary']);
      for (const l of auditLogs) {
        rows.push([
          l.id,
          l.category,
          l.agentName ?? '',
          l.provider ?? '',
          l.model ?? '',
          l.signalDirection ?? '',
          String(l.latencyMs ?? 0),
          String(l.costUsd ?? 0),
          l.summary.replace(/"/g, '""'),
        ]);
      }
    }

    const csv = rows.map((r) => r.map((cell) => `"${cell}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `trademaster_${tab}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Trading History &amp; Performance Analytics
          </h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Transparent gross-to-net reconciliation across spread, commission, swap, and slippage,
            plus AI decision audit trails.
          </p>
        </div>

        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-2 rounded-lg border border-[#232A3B] bg-[#131722] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E2534] transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4 text-[#2962FF]" />
          Export CSV
        </button>
      </div>

      {/* Quantitative Analytics & Scalping vs Intraday Comparison */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-4 space-y-1">
          <div className="text-xs text-[#94A3B8]">Net Profit (After Expenses)</div>
          <div
            className={`text-lg font-bold font-mono ${
              analytics.totalNet >= 0 ? 'text-[#089981]' : 'text-[#F23645]'
            }`}
          >
            {analytics.totalNet >= 0 ? '+' : ''}${analytics.totalNet.toFixed(2)}
          </div>
          <div className="text-[11px] font-mono text-[#64748B]">
            Gross ${analytics.totalGross.toFixed(2)} · Fees ${analytics.totalFees.toFixed(2)}
          </div>
        </div>

        <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-4 space-y-1">
          <div className="text-xs text-[#94A3B8]">Win Rate</div>
          <div className="text-lg font-bold font-mono text-white">
            {analytics.winRate.toFixed(1)}%
          </div>
          <div className="text-[11px] font-mono text-[#64748B]">{analytics.count} trades</div>
        </div>

        <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-4 space-y-1">
          <div className="text-xs text-[#94A3B8]">Max Drawdown</div>
          <div className="text-lg font-bold font-mono text-[#F23645]">
            -${analytics.maxDrawdown.toFixed(2)}
          </div>
          <div className="text-[11px] text-[#64748B]">Peak-to-trough realized</div>
        </div>

        <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-4 space-y-1">
          <div className="text-xs text-[#94A3B8]">Scalping Strategy</div>
          <div
            className={`text-lg font-bold font-mono ${
              analytics.scalpNet >= 0 ? 'text-[#089981]' : 'text-[#F23645]'
            }`}
          >
            {analytics.scalpNet >= 0 ? '+' : ''}${analytics.scalpNet.toFixed(2)}
          </div>
          <div className="text-[11px] font-mono text-[#64748B]">
            {analytics.scalpCount} trades · {analytics.scalpWinRate.toFixed(0)}% win
          </div>
        </div>

        <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-4 space-y-1 col-span-2 lg:col-span-1">
          <div className="text-xs text-[#94A3B8]">Intraday Strategy</div>
          <div
            className={`text-lg font-bold font-mono ${
              analytics.intradayNet >= 0 ? 'text-[#089981]' : 'text-[#F23645]'
            }`}
          >
            {analytics.intradayNet >= 0 ? '+' : ''}${analytics.intradayNet.toFixed(2)}
          </div>
          <div className="text-[11px] font-mono text-[#64748B]">
            {analytics.intradayCount} trades · {analytics.intradayWinRate.toFixed(0)}% win
          </div>
        </div>
      </div>

      {/* Filters & Segmented Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#131722] border border-[#1E222D]">
          <button
            type="button"
            onClick={() => setTab('personal')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'personal' ? 'bg-[#2962FF] text-white' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            Personal History ({personalTrades.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('central')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'central' ? 'bg-[#2962FF] text-white' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            Central Bot History ({botSignals.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'audit' ? 'bg-[#2962FF] text-white' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            AI Decision Audit ({auditLogs.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab !== 'audit' && (
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#131722] border border-[#1E222D]">
              {(['all', 'scalping', 'intraday'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStrategyFilter(s)}
                  className={`px-2.5 py-1 rounded text-xs capitalize transition-colors ${
                    strategyFilter === s
                      ? 'bg-[#1E2534] text-white'
                      : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter logs or trades..."
              className="rounded-lg border border-[#232A3B] bg-[#131722] pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-[#64748B] focus:border-[#2962FF] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Data Table */}
      <div className="rounded-xl border border-[#1E222D] bg-[#131722] overflow-x-auto">
        {tab === 'personal' && (
          <table className="w-full text-left border-collapse min-w-[920px]">
            <thead>
              <tr className="border-b border-[#1E222D] text-[11px] font-medium text-[#94A3B8]">
                <th className="py-3 px-4">Timestamps ({getTimezoneBadge(marketTimezone)})</th>
                <th className="py-3 px-3">MT5 · Pair</th>
                <th className="py-3 px-3">Side · Mode</th>
                <th className="py-3 px-3 text-right">Amount</th>
                <th className="py-3 px-3 text-right">Duration</th>
                <th className="py-3 px-3 text-right">Entry / Exit</th>
                <th className="py-3 px-3 text-right">Gross P&amp;L</th>
                <th className="py-3 px-3 text-right">Comm / Sprd / Swap / Slip</th>
                <th className="py-3 px-4 text-right">Net Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E222D] text-xs">
              {filteredPersonal.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-[#64748B]">
                    <History className="w-6 h-6 mx-auto mb-2 opacity-60" />
                    No personal copy-trades recorded yet. Start Copy Trading on an active MT5
                    account to capture live EUR/USD executions.
                  </td>
                </tr>
              ) : (
                filteredPersonal.map((t) => {
                  const net = t.netProfitUsd ?? 0;
                  return (
                    <tr key={t.id} className="hover:bg-[#161B26] transition-colors">
                      <td className="py-2.5 px-4 font-mono text-[11px] text-[#94A3B8]">
                        <div>{formatDateTimeInZone(t.openedAt, marketTimezone)}</div>
                        {t.closedAt && (
                          <div className="text-[#64748B]">
                            {formatClockTime(new Date(t.closedAt).getTime(), marketTimezone, true)}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        <div className="text-white">#{t.mt5AccountNumber}</div>
                        <div className="text-[11px] text-[#64748B]">
                          {t.pair} · {t.accountType.toUpperCase()}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`font-semibold ${
                            t.direction === 'BUY' ? 'text-[#089981]' : 'text-[#F23645]'
                          }`}
                        >
                          {t.direction}
                        </span>
                        <span className="text-[#64748B]"> · </span>
                        <span className="capitalize text-[#94A3B8]">{t.strategy}</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-white">
                        ${t.orderAmountUsd.toFixed(0)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#94A3B8]">
                        {t.durationSec ? `${t.durationSec}s` : 'Open'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#E6EAF2]">
                        <div>{t.entryPrice.toFixed(5)}</div>
                        <div className="text-[11px] text-[#64748B]">
                          {t.exitPrice ? t.exitPrice.toFixed(5) : 'Active'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#E6EAF2]">
                        ${(t.grossProfitUsd ?? 0).toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[11px] text-[#94A3B8]">
                        ${(t.commissionUsd ?? 0).toFixed(2)} / ${(t.spreadUsd ?? 0).toFixed(2)} / $
                        {(t.swapUsd ?? 0).toFixed(2)} / ${(t.slippageUsd ?? 0).toFixed(2)}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono font-semibold ${
                          net >= 0 ? 'text-[#089981]' : 'text-[#F23645]'
                        }`}
                      >
                        {net >= 0 ? '+' : ''}${net.toFixed(2)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}

        {tab === 'central' && (
          <table className="w-full text-left border-collapse min-w-[860px]">
            <thead>
              <tr className="border-b border-[#1E222D] text-[11px] font-medium text-[#94A3B8]">
                <th className="py-3 px-4">Pair · Strategy</th>
                <th className="py-3 px-3">Direction</th>
                <th className="py-3 px-3 text-right">Entry / Exit</th>
                <th className="py-3 px-3 text-right">SL / Trail</th>
                <th className="py-3 px-3 text-right">Confidence</th>
                <th className="py-3 px-3 text-right">Net P&amp;L</th>
                <th className="py-3 px-4">AI Consensus Rationale</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E222D] text-xs">
              {filteredSignals.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[#64748B]">
                    <FileSpreadsheet className="w-6 h-6 mx-auto mb-2 opacity-60" />
                    No central bot signals logged yet.
                  </td>
                </tr>
              ) : (
                filteredSignals.map((s) => {
                  const net = s.netPnlUsd ?? 0;
                  return (
                    <tr key={s.id} className="hover:bg-[#161B26] transition-colors">
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-white">{s.pair}</div>
                        <div className="text-[11px] capitalize text-[#94A3B8]">{s.strategy}</div>
                      </td>
                      <td
                        className={`py-2.5 px-3 font-semibold ${
                          s.direction === 'BUY' ? 'text-[#089981]' : 'text-[#F23645]'
                        }`}
                      >
                        {s.direction}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#E6EAF2]">
                        <div>{s.entryPrice.toFixed(5)}</div>
                        <div className="text-[11px] text-[#64748B]">
                          {s.exitPrice ? s.exitPrice.toFixed(5) : s.status}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#94A3B8]">
                        <div>SL {s.stopLoss.toFixed(5)}</div>
                        <div className="text-[11px] text-[#F59E0B]">
                          TR {s.trailingStop.toFixed(5)}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-white">
                        {s.aiConfidence}%
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono font-semibold ${
                          net >= 0 ? 'text-[#089981]' : 'text-[#F23645]'
                        }`}
                      >
                        {net >= 0 ? '+' : ''}${net.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-4 text-[#94A3B8] max-w-md">{s.decisionSummary}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}

        {tab === 'audit' && (
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-[#1E222D] text-[11px] font-medium text-[#94A3B8]">
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-3">Agent / Model</th>
                <th className="py-3 px-3">Signal</th>
                <th className="py-3 px-3 text-right">Latency / Cost</th>
                <th className="py-3 px-4">Audit Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E222D] text-xs">
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-[#64748B]">
                    No AI decision or configuration audit events recorded yet.
                  </td>
                </tr>
              ) : (
                auditLogs.map((l) => (
                  <tr key={l.id} className="hover:bg-[#161B26] transition-colors">
                    <td className="py-2.5 px-4 font-mono text-[11px] text-[#94A3B8]">
                      {l.category}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="text-white font-medium">{l.agentName ?? 'Central Engine'}</div>
                      <div className="text-[11px] font-mono text-[#64748B]">
                        {l.provider ?? 'Gemini'} {l.model ? `· ${l.model}` : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-white">
                      {l.signalDirection ?? '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[#94A3B8]">
                      {l.latencyMs ? `${l.latencyMs}ms` : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-[#E6EAF2] max-w-lg">{l.summary}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
