'use client';

import React, { useMemo, useState } from 'react';
import { Activity, Bot, CheckCircle2, Play, Save, Shield } from 'lucide-react';
import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { PROVIDER_MODELS } from '@/lib/constants';
import { OperationType, handleFirestoreError } from '@/lib/firestore-errors';
import { AiAgentConfig, AiProvider, Candle } from '@/lib/types';
import { useFirebase } from './FirebaseProvider';

interface SevenAgentsPanelProps {
  agents: AiAgentConfig[];
  candles: Candle[];
  bid: number;
  ask: number;
  spreadPips: number;
  onNotify: (title: string, message: string, type: 'info' | 'warning') => void;
}

export function SevenAgentsPanel({
  agents,
  candles,
  bid,
  ask,
  spreadPips,
  onNotify,
}: SevenAgentsPanelProps) {
  const { firebaseUser, isAdmin } = useFirebase();

  const [drafts, setDrafts] = useState<Record<string, AiAgentConfig>>({});
  const [testingId, setTestingId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [testOutputs, setTestOutputs] = useState<
    Record<string, { text: string; latencyMs: number; costUsd: number; note: string }>
  >({});

  const getAgentState = (agent: AiAgentConfig) => drafts[agent.agentId] ?? agent;

  const setAgentField = <K extends keyof AiAgentConfig>(
    agent: AiAgentConfig,
    field: K,
    value: AiAgentConfig[K]
  ) => {
    const current = getAgentState(agent);
    const updated: AiAgentConfig = { ...current, [field]: value };
    if (field === 'provider') {
      const models = PROVIDER_MODELS[value as AiProvider];
      updated.model = models[0];
    }
    setDrafts((prev) => ({ ...prev, [agent.agentId]: updated }));
  };

  const totals = useMemo(() => {
    let calls = 0;
    let totalCost = 0;
    let latencySum = 0;
    agents.forEach((a) => {
      calls += a.totalCalls ?? 0;
      totalCost += a.estimatedCostUsd ?? 0;
      latencySum += a.avgLatencyMs ?? 0;
    });
    return {
      calls,
      totalCost,
      avgLatency: agents.length ? Math.round(latencySum / agents.length) : 0,
    };
  }, [agents]);

  const handleTestAgent = async (agent: AiAgentConfig) => {
    const cfg = getAgentState(agent);
    setTestingId(cfg.agentId);
    try {
      const res = await fetch('/api/ai/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'test_agent',
          agent: {
            agentId: cfg.agentId,
            name: cfg.name,
            provider: cfg.provider,
            model: cfg.model,
            fallbackModel: cfg.fallbackModel,
            systemPrompt: cfg.systemPrompt,
            temperature: cfg.temperature,
            maxTokens: cfg.maxTokens,
          },
          marketContext: {
            pair: 'EUR/USD',
            bid,
            ask,
            spreadPips,
            recentCandles: candles.slice(-10),
            activeStrategy: 'adaptive',
            newsFilterEnabled: true,
            mandatoryStopLossPips: 12,
            defaultProfitProtectionPct: 65,
            signalGeneratedAtMs: Date.now(),
            staleSignalMaxAgeSec: 15,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Agent diagnostic failed.');
      }

      setTestOutputs((prev) => ({
        ...prev,
        [cfg.agentId]: {
          text: data.outputText,
          latencyMs: data.latencyMs,
          costUsd: data.estimatedCostUsd,
          note: data.providerNote,
        },
      }));

      if (firebaseUser) {
        await addDoc(collection(db, 'agentAuditLogs'), {
          category: 'ai_decision',
          agentId: cfg.agentId,
          agentName: cfg.name,
          provider: cfg.provider,
          model: data.usedModel,
          latencyMs: data.latencyMs,
          costUsd: data.estimatedCostUsd,
          summary: data.outputText.slice(0, 950),
          pair: 'EUR/USD',
          actorId: firebaseUser.uid,
          createdAt: serverTimestamp(),
        });
      }

      onNotify(
        `${cfg.name} Tested`,
        `Completed in ${data.latencyMs}ms (${data.usedModel}).`,
        'info'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Agent test failed.';
      onNotify('Agent Test Error', msg, 'warning');
    } finally {
      setTestingId(null);
    }
  };

  const handleSaveAgent = async (agent: AiAgentConfig) => {
    if (!isAdmin || !firebaseUser) return;
    const cfg = getAgentState(agent);
    setSavingId(cfg.agentId);
    const nextVersion = (agent.configVersion ?? 1) + 1;

    try {
      await updateDoc(doc(db, 'aiAgents', cfg.agentId), {
        name: cfg.name.trim().slice(0, 80),
        provider: cfg.provider,
        model: cfg.model,
        fallbackModel: cfg.fallbackModel ?? 'gemini-3.5-flash-lite',
        systemPrompt: cfg.systemPrompt.trim().slice(0, 4000),
        temperature: Number(cfg.temperature),
        maxTokens: Number(cfg.maxTokens),
        executionFrequencySec: Number(cfg.executionFrequencySec),
        enabled: Boolean(cfg.enabled),
        configVersion: nextVersion,
        updatedBy: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      });

      await addDoc(collection(db, 'agentAuditLogs'), {
        category: 'config_version',
        agentId: cfg.agentId,
        agentName: cfg.name.trim().slice(0, 80),
        provider: cfg.provider,
        model: cfg.model,
        configVersion: nextVersion,
        summary: `Updated ${cfg.name} to v${nextVersion} (${cfg.provider} / ${cfg.model}, freq ${cfg.executionFrequencySec}s).`,
        actorId: firebaseUser.uid,
        createdAt: serverTimestamp(),
      });

      setDrafts((prev) => {
        const copy = { ...prev };
        delete copy[cfg.agentId];
        return copy;
      });
      onNotify('Agent Config Saved', `${cfg.name} updated to v${nextVersion}.`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `aiAgents/${cfg.agentId}`);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Seven Autonomous AI Trading Agents
          </h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            {isAdmin
              ? 'Admin AI Configuration: customize providers, dynamic models, prompts, cadence, and test live output.'
              : 'Live operational monitor of the seven TradeMaster AI agents coordinating EUR/USD execution.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[#1E222D] bg-[#131722] px-4 py-2.5 text-xs font-mono">
          <div>
            <span className="text-[#64748B]">API Calls </span>
            <span className="text-white font-semibold">{totals.calls.toLocaleString()}</span>
          </div>
          <span className="text-[#232A3B]">|</span>
          <div>
            <span className="text-[#64748B]">Avg Latency </span>
            <span className="text-[#089981] font-semibold">{totals.avgLatency} ms</span>
          </div>
          <span className="text-[#232A3B]">|</span>
          <div>
            <span className="text-[#64748B]">Est. Expenses </span>
            <span className="text-[#F59E0B] font-semibold">${totals.totalCost.toFixed(2)}</span>
          </div>
        </div>
      </div>

      {isAdmin && (
        <div className="rounded-xl border border-[#232A3B] bg-[#131722] px-4 py-3 flex items-center gap-3 text-xs text-[#94A3B8]">
          <Shield className="w-4 h-4 text-[#2962FF] shrink-0" />
          <span>
            Server-side API Key Management: GEMINI_API_KEY, OPENROUTER_API_KEY, OPENAI_API_KEY,
            and GROK_API_KEY are read strictly from server environment secrets and never exposed to
            browser clients.
          </span>
        </div>
      )}

      <div className="grid xl:grid-cols-2 gap-5">
        {agents.map((agent, index) => {
          const cfg = getAgentState(agent);
          const availableModels = PROVIDER_MODELS[cfg.provider] ?? PROVIDER_MODELS.Gemini;
          const testResult = testOutputs[cfg.agentId];
          const isDirty = Boolean(drafts[cfg.agentId]);

          return (
            <div
              key={cfg.agentId}
              className="rounded-xl border border-[#1E222D] bg-[#131722] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
                    <span>0{index + 1}. {cfg.roleTitle}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">v{cfg.configVersion}</span>
                  </div>
                  {isAdmin ? (
                    <input
                      type="text"
                      value={cfg.name}
                      onChange={(e) => setAgentField(agent, 'name', e.target.value)}
                      className="font-display text-base font-semibold text-white bg-[#0B0E14] border border-[#232A3B] rounded-lg px-2.5 py-1 w-full sm:w-72 focus:border-[#2962FF] focus:outline-none"
                    />
                  ) : (
                    <h2 className="font-display text-base font-semibold text-white">{cfg.name}</h2>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => setAgentField(agent, 'enabled', !cfg.enabled)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                        cfg.enabled
                          ? 'bg-[#089981]/15 text-[#34D399] border border-[#089981]/40'
                          : 'bg-[#1E222D] text-[#94A3B8] border border-[#232A3B]'
                      }`}
                    >
                      {cfg.enabled ? 'Enabled' : 'Disabled'}
                    </button>
                  ) : (
                    <span
                      className={`text-xs font-medium ${
                        cfg.enabled ? 'text-[#089981]' : 'text-[#64748B]'
                      }`}
                    >
                      {cfg.enabled ? 'Active' : 'Paused'}
                    </span>
                  )}
                </div>
              </div>

              {isAdmin ? (
                <>
                  <div className="grid sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] text-[#94A3B8] mb-1">Provider</label>
                      <select
                        value={cfg.provider}
                        onChange={(e) =>
                          setAgentField(agent, 'provider', e.target.value as AiProvider)
                        }
                        className="w-full rounded-lg border border-[#232A3B] bg-[#0B0E14] px-2.5 py-2 text-xs text-white focus:border-[#2962FF] focus:outline-none"
                      >
                        <option value="Gemini">Gemini</option>
                        <option value="OpenRouter">OpenRouter</option>
                        <option value="OpenAI">OpenAI</option>
                        <option value="Grok">Grok</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] text-[#94A3B8] mb-1">Dynamic Model</label>
                      <select
                        value={cfg.model}
                        onChange={(e) => setAgentField(agent, 'model', e.target.value)}
                        className="w-full rounded-lg border border-[#232A3B] bg-[#0B0E14] px-2.5 py-2 text-xs font-mono text-white focus:border-[#2962FF] focus:outline-none"
                      >
                        {availableModels.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] text-[#94A3B8] mb-1">
                        Fallback Model
                      </label>
                      <select
                        value={cfg.fallbackModel ?? 'gemini-3.5-flash-lite'}
                        onChange={(e) => setAgentField(agent, 'fallbackModel', e.target.value)}
                        className="w-full rounded-lg border border-[#232A3B] bg-[#0B0E14] px-2.5 py-2 text-xs font-mono text-white focus:border-[#2962FF] focus:outline-none"
                      >
                        <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
                        <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] text-[#94A3B8] mb-1">Temperature</label>
                      <input
                        type="number"
                        min={0}
                        max={2}
                        step={0.05}
                        value={cfg.temperature}
                        onChange={(e) =>
                          setAgentField(agent, 'temperature', Number(e.target.value))
                        }
                        className="w-full rounded-lg border border-[#232A3B] bg-[#0B0E14] px-2.5 py-1.5 text-xs font-mono text-white focus:border-[#2962FF] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#94A3B8] mb-1">Max Tokens</label>
                      <input
                        type="number"
                        min={64}
                        max={16384}
                        step={64}
                        value={cfg.maxTokens}
                        onChange={(e) => setAgentField(agent, 'maxTokens', Number(e.target.value))}
                        className="w-full rounded-lg border border-[#232A3B] bg-[#0B0E14] px-2.5 py-1.5 text-xs font-mono text-white focus:border-[#2962FF] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#94A3B8] mb-1">
                        Frequency (sec)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={3600}
                        step={5}
                        value={cfg.executionFrequencySec}
                        onChange={(e) =>
                          setAgentField(agent, 'executionFrequencySec', Number(e.target.value))
                        }
                        className="w-full rounded-lg border border-[#232A3B] bg-[#0B0E14] px-2.5 py-1.5 text-xs font-mono text-white focus:border-[#2962FF] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#94A3B8] mb-1">System Prompt</label>
                    <textarea
                      rows={3}
                      value={cfg.systemPrompt}
                      onChange={(e) => setAgentField(agent, 'systemPrompt', e.target.value)}
                      className="w-full rounded-lg border border-[#232A3B] bg-[#0B0E14] p-2.5 text-xs text-[#E6EAF2] leading-relaxed focus:border-[#2962FF] focus:outline-none"
                    />
                  </div>
                </>
              ) : (
                <div className="space-y-2 text-xs text-[#94A3B8]">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[#E6EAF2]">
                    <span>{cfg.provider}</span>
                    <span className="text-[#64748B]">/</span>
                    <span>{cfg.model}</span>
                    <span className="text-[#64748B]">·</span>
                    <span>Every {cfg.executionFrequencySec}s</span>
                  </div>
                  <p className="text-xs text-[#94A3B8] leading-relaxed">
                    {cfg.lastOutputSummary || cfg.systemPrompt}
                  </p>
                </div>
              )}

              {/* Telemetry & Test Output */}
              <div className="rounded-lg border border-[#1E222D] bg-[#0B0E14] p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#94A3B8]">
                  <span>Calls: {cfg.totalCalls ?? 0}</span>
                  <span>Latency: {testResult?.latencyMs ?? cfg.avgLatencyMs ?? 0} ms</span>
                  <span>Spend: ${(cfg.estimatedCostUsd ?? 0).toFixed(3)}</span>
                </div>
                {testResult ? (
                  <div className="text-xs text-[#E6EAF2] space-y-1 pt-1 border-t border-[#1E222D]">
                    <div className="flex items-center gap-1.5 text-[11px] text-[#089981]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{testResult.note}</span>
                    </div>
                    <p className="leading-relaxed">{testResult.text}</p>
                  </div>
                ) : (
                  cfg.lastOutputSummary && (
                    <div className="text-xs text-[#94A3B8] pt-1 border-t border-[#1E222D] flex items-start gap-2">
                      <Activity className="w-3.5 h-3.5 text-[#2962FF] shrink-0 mt-0.5" />
                      <span>{cfg.lastOutputSummary}</span>
                    </div>
                  )
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void handleTestAgent(agent)}
                  disabled={testingId === cfg.agentId}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#232A3B] bg-[#0B0E14] px-3 py-2 text-xs font-medium text-[#E6EAF2] hover:bg-[#1E2534] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {testingId === cfg.agentId ? (
                    <Bot className="w-3.5 h-3.5 animate-spin text-[#2962FF]" />
                  ) : (
                    <Play className="w-3.5 h-3.5 text-[#089981]" />
                  )}
                  {testingId === cfg.agentId ? 'Testing...' : 'Test Agent'}
                </button>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => void handleSaveAgent(agent)}
                    disabled={savingId === cfg.agentId || !isDirty}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#2962FF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E53E5] transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingId === cfg.agentId ? 'Versioning...' : 'Save Config'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
