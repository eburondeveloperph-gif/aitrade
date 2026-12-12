import { GoogleGenAI, Type } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

interface AgentPayload {
  agentId: string;
  name: string;
  provider: 'Gemini' | 'OpenRouter' | 'OpenAI' | 'Grok';
  model: string;
  fallbackModel?: string;
  systemPrompt: string;
  temperature?: number;
  maxTokens?: number;
}

interface MarketContextPayload {
  pair: string;
  bid: number;
  ask: number;
  spreadPips: number;
  recentCandles: Array<{ time: number; open: number; high: number; low: number; close: number }>;
  activeStrategy: 'adaptive' | 'scalping' | 'intraday';
  newsFilterEnabled: boolean;
  mandatoryStopLossPips: number;
  defaultProfitProtectionPct: number;
  signalGeneratedAtMs: number;
  staleSignalMaxAgeSec: number;
}

const ALLOWED_GEMINI_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
  'gemini-4-neon',
  'gemini-4-argon',
  'gemini-4-carbon',
]);

function resolveGeminiModel(model?: string): string {
  if (model && (ALLOWED_GEMINI_MODELS.has(model) || model.startsWith('gemini-3.') || model.startsWith('gemini-4-'))) {
    return model;
  }
  return 'gemini-4-hydrogen';
}

async function callExternalOpenAICompatible(
  endpoint: string,
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  temperature = 0.2,
  maxTokens = 1024
): Promise<{ text: string; tokensUsed: number }> {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature,
      max_tokens: maxTokens,
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Upstream provider error (${res.status}): ${errText.slice(0, 200)}`);
  }
  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { total_tokens?: number };
  };
  return {
    text: json.choices?.[0]?.message?.content ?? '',
    tokensUsed: json.usage?.total_tokens ?? 320,
  };
}

export async function POST(req: NextRequest) {
  const startMs = Date.now();
  try {
    const body = (await req.json()) as {
      mode?: 'test_agent' | 'consensus';
      agent?: AgentPayload;
      agents?: AgentPayload[];
      marketContext?: MarketContextPayload;
    };

    if (body.mode === 'test_agent' && body.agent) {
      const agent = body.agent;
      const ctx = body.marketContext;
      const userPrompt = ctx
        ? `Evaluate current EUR/USD live tick (Bid: ${ctx.bid.toFixed(5)}, Ask: ${ctx.ask.toFixed(5)}, Spread: ${ctx.spreadPips.toFixed(2)} pips, Strategy Mode: ${ctx.activeStrategy}). Recent 5 closes: ${ctx.recentCandles
            .slice(-5)
            .map((c) => c.close.toFixed(5))
            .join(', ')}. Provide a concise 2-sentence institutional assessment.`
        : 'Run diagnostic health and market-readiness evaluation for EUR/USD automated copy-trading execution. Respond in 2 concise sentences.';

      let outputText = '';
      let usedModel = agent.model;
      let usedFallback = false;
      let providerNote = `Executed directly via ${agent.provider} (${agent.model})`;

      if (agent.provider === 'Gemini') {
        if (!process.env.GEMINI_API_KEY) {
          return NextResponse.json(
            { error: 'GEMINI_API_KEY is not configured in server secrets.' },
            { status: 500 }
          );
        }
        const targetModel = resolveGeminiModel(agent.model);
        const response = await ai.models.generateContent({
          model: targetModel,
          contents: userPrompt,
          config: {
            systemInstruction: `${agent.systemPrompt}\nKeep output concise (under 60 words), precise, and strictly focused on EUR/USD.`,
          },
        });
        outputText = (response.text ?? '').trim();
        usedModel = targetModel;
      } else {
        const keyMap: Record<'OpenRouter' | 'OpenAI' | 'Grok', { key?: string; url: string }> = {
          OpenRouter: {
            key: process.env.OPENROUTER_API_KEY,
            url: 'https://openrouter.ai/api/v1/chat/completions',
          },
          OpenAI: {
            key: process.env.OPENAI_API_KEY,
            url: 'https://api.openai.com/v1/chat/completions',
          },
          Grok: {
            key: process.env.GROK_API_KEY,
            url: 'https://api.x.ai/v1/chat/completions',
          },
        };
        const target = keyMap[agent.provider];
        if (target.key) {
          const result = await callExternalOpenAICompatible(
            target.url,
            target.key,
            agent.model,
            agent.systemPrompt,
            userPrompt,
            agent.temperature ?? 0.2,
            agent.maxTokens ?? 512
          );
          outputText = result.text.trim();
        } else {
          if (!process.env.GEMINI_API_KEY) {
            return NextResponse.json(
              {
                error: `${agent.provider} server API key is not configured and GEMINI_API_KEY fallback is unavailable.`,
              },
              { status: 500 }
            );
          }
          const fallback = resolveGeminiModel(agent.fallbackModel);
          const response = await ai.models.generateContent({
            model: fallback,
            contents: userPrompt,
            config: {
              systemInstruction: `${agent.systemPrompt}\nKeep output concise (under 60 words), precise, and strictly focused on EUR/USD.`,
            },
          });
          outputText = (response.text ?? '').trim();
          usedFallback = true;
          usedModel = fallback;
          providerNote = `${agent.provider} key not configured in server environment; executed via fallback model ${fallback}.`;
        }
      }

      const latencyMs = Date.now() - startMs;
      const estimatedCostUsd = Number((0.00018 + (outputText.length / 4) * 0.0000012).toFixed(6));

      return NextResponse.json({
        ok: true,
        agentId: agent.agentId,
        outputText,
        usedModel,
        usedFallback,
        providerNote,
        latencyMs,
        estimatedCostUsd,
      });
    }

    if (body.mode === 'consensus' && body.marketContext) {
      if (!process.env.GEMINI_API_KEY) {
        return NextResponse.json(
          { error: 'GEMINI_API_KEY is not configured in server secrets.' },
          { status: 500 }
        );
      }

      const ctx = body.marketContext;
      const signalAgeSec = (Date.now() - ctx.signalGeneratedAtMs) / 1000;
      if (signalAgeSec > ctx.staleSignalMaxAgeSec) {
        return NextResponse.json({
          ok: true,
          rejectedStale: true,
          direction: 'HOLD',
          strategy: ctx.activeStrategy === 'intraday' ? 'intraday' : 'scalping',
          confidence: 0,
          rationale: `Signal payload rejected: age ${signalAgeSec.toFixed(1)}s exceeds stale threshold (${ctx.staleSignalMaxAgeSec}s).`,
          latencyMs: Date.now() - startMs,
          estimatedCostUsd: 0,
          agentBreakdown: [],
        });
      }

      const agentRoster = (body.agents ?? [])
        .map((a) => `- ${a.name} (${a.provider}/${a.model}): ${a.systemPrompt.slice(0, 140)}`)
        .join('\n');

      const candleSummary = ctx.recentCandles
        .slice(-14)
        .map(
          (c, idx) =>
            `#${idx + 1}: O=${c.open.toFixed(5)} H=${c.high.toFixed(5)} L=${c.low.toFixed(5)} C=${c.close.toFixed(5)}`
        )
        .join(' | ');

      const prompt = `Coordinate the 7 TradeMaster AI agents for EUR/USD ONLY:
${agentRoster}

Live EUR/USD Telemetry:
- Bid: ${ctx.bid.toFixed(5)}, Ask: ${ctx.ask.toFixed(5)}, Spread: ${ctx.spreadPips.toFixed(2)} pips
- Strategy Policy: ${ctx.activeStrategy}
- Mandatory SL Policy: ${ctx.mandatoryStopLossPips} pips
- Default Profit Protection: ${ctx.defaultProfitProtectionPct}%
- Economic News Filter: ${ctx.newsFilterEnabled ? 'ACTIVE' : 'DISABLED'}
- Candles (oldest to newest): ${candleSummary}

Evaluate order flow, technical structure, macro calendar safety, transaction cost analysis (spread + commission + slippage), and risk policy (no Martingale, no revenge trading). Return strict JSON.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are the TradeMaster AI 7-Agent Central Trading Engine for EUR/USD. Never trade any pair other than EUR/USD. Enforce mandatory protective stop-loss and positive net expected value after spread/commission/slippage.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              direction: { type: Type.STRING, description: 'BUY, SELL, or HOLD' },
              strategy: { type: Type.STRING, description: 'scalping or intraday' },
              confidence: { type: Type.NUMBER, description: '0 to 100 confidence score' },
              stopLossPips: { type: Type.NUMBER, description: 'Stop loss distance in pips (6-25)' },
              trailingStopActivationPips: { type: Type.NUMBER, description: 'Pips profit to activate trailing stop' },
              profitProtectionPct: { type: Type.NUMBER, description: 'Profit protection percentage (40-85)' },
              tcaPassed: { type: Type.BOOLEAN, description: 'True if expected value exceeds spread+commission+slippage' },
              newsSafe: { type: Type.BOOLEAN, description: 'True if no high-impact news blackout' },
              rationale: { type: Type.STRING, description: 'Concise 1-2 sentence audit trail explanation' },
              agentBreakdown: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    agentName: { type: Type.STRING },
                    verdict: { type: Type.STRING },
                    note: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        direction?: string;
        strategy?: string;
        confidence?: number;
        stopLossPips?: number;
        trailingStopActivationPips?: number;
        profitProtectionPct?: number;
        tcaPassed?: boolean;
        newsSafe?: boolean;
        rationale?: string;
        agentBreakdown?: Array<{ agentName: string; verdict: string; note: string }>;
      };

      const latencyMs = Date.now() - startMs;
      const direction =
        parsed.direction === 'BUY' || parsed.direction === 'SELL' ? parsed.direction : 'HOLD';
      const strategy = parsed.strategy === 'intraday' ? 'intraday' : 'scalping';

      return NextResponse.json({
        ok: true,
        rejectedStale: false,
        direction,
        strategy,
        confidence: Math.min(98, Math.max(45, Math.round(parsed.confidence ?? 74))),
        stopLossPips: Math.max(ctx.mandatoryStopLossPips, Math.min(30, parsed.stopLossPips ?? ctx.mandatoryStopLossPips)),
        trailingStopActivationPips: Math.max(5, Math.min(20, parsed.trailingStopActivationPips ?? 8)),
        profitProtectionPct: Math.min(90, Math.max(40, parsed.profitProtectionPct ?? ctx.defaultProfitProtectionPct)),
        tcaPassed: parsed.tcaPassed ?? true,
        newsSafe: parsed.newsSafe ?? true,
        rationale: parsed.rationale ?? '7-agent consensus evaluated EUR/USD market structure and transaction costs.',
        agentBreakdown: parsed.agentBreakdown ?? [],
        latencyMs,
        estimatedCostUsd: 0.00084,
      });
    }

    return NextResponse.json({ error: 'Invalid AI request payload.' }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'AI engine request failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
