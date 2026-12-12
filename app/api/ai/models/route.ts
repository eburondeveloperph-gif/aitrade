import { GoogleGenAI } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import { PROVIDER_MODEL_CATALOG } from '@/lib/constants';
import { AiProvider, ProviderModelOption } from '@/lib/types';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const DEPRECATED_GEMINI_PREFIXES = ['gemini-1.', 'gemini-2.0', 'gemini-pro'];
const NON_TEXT_GEMINI_KEYWORDS = ['image', 'tts', 'transcribe', 'embedding', 'omni', 'lyria', 'genie', 'live', 'decision'];

function sortFreeFirst(models: ProviderModelOption[]): ProviderModelOption[] {
  const seen = new Set<string>();
  const deduped: ProviderModelOption[] = [];
  for (const m of models) {
    if (!m.id || seen.has(m.id)) continue;
    seen.add(m.id);
    deduped.push(m);
  }
  return deduped.sort((a, b) => {
    if (a.isFree !== b.isFree) return a.isFree ? -1 : 1;
    return a.id.localeCompare(b.id);
  });
}

async function fetchGeminiModels(): Promise<{
  models: ProviderModelOption[];
  source: 'live' | 'catalog';
  apiKeyConfigured: boolean;
}> {
  const baseCatalog = PROVIDER_MODEL_CATALOG.Gemini;
  const apiKeyConfigured = Boolean(process.env.GEMINI_API_KEY);

  if (!apiKeyConfigured) {
    return {
      models: sortFreeFirst(baseCatalog),
      source: 'catalog',
      apiKeyConfigured: false,
    };
  }

  try {
    const pager = await ai.models.list({ config: { pageSize: 50 } });
    const discovered: ProviderModelOption[] = [...baseCatalog];
    for await (const model of pager) {
      const rawName = (model.name ?? '').replace(/^models\//, '');
      if (!rawName.startsWith('gemini-')) continue;
      if (DEPRECATED_GEMINI_PREFIXES.some((p) => rawName.startsWith(p))) continue;
      if (NON_TEXT_GEMINI_KEYWORDS.some((kw) => rawName.includes(kw))) continue;

      const isKnownFree =
        rawName === 'gemini-4-hydrogen' ||
        rawName === 'gemini-3.5-flash-lite' ||
        rawName.includes('flash-lite');

      if (!discovered.some((d) => d.id === rawName)) {
        discovered.push({
          id: rawName,
          label: model.displayName || rawName,
          isFree: isKnownFree,
          pricingLabel: isKnownFree ? 'Free Tier' : 'Paid Tier',
          contextWindow: model.inputTokenLimit,
        });
      }
    }

    return {
      models: sortFreeFirst(discovered),
      source: 'live',
      apiKeyConfigured: true,
    };
  } catch {
    return {
      models: sortFreeFirst(baseCatalog),
      source: 'catalog',
      apiKeyConfigured: true,
    };
  }
}

async function fetchOpenRouterModels(): Promise<{
  models: ProviderModelOption[];
  source: 'live' | 'catalog';
  apiKeyConfigured: boolean;
}> {
  const apiKeyConfigured = Boolean(process.env.OPENROUTER_API_KEY);
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    const res = await fetch('https://openrouter.ai/api/v1/models', {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      next: { revalidate: 300 },
    });
    clearTimeout(timeout);

    if (!res.ok) {
      throw new Error(`OpenRouter models HTTP ${res.status}`);
    }

    const payload = (await res.json()) as {
      data?: Array<{
        id: string;
        name?: string;
        context_length?: number;
        pricing?: { prompt?: string; completion?: string };
      }>;
    };

    const rawList = payload.data ?? [];
    if (rawList.length === 0) {
      throw new Error('OpenRouter returned empty list');
    }

    const mapped: ProviderModelOption[] = rawList.map((m) => {
      const promptPrice = Number(m.pricing?.prompt ?? '1');
      const completionPrice = Number(m.pricing?.completion ?? '1');
      const isFree =
        m.id.endsWith(':free') || (promptPrice === 0 && completionPrice === 0);

      let pricingLabel = 'Free';
      if (!isFree) {
        const perMillion = promptPrice * 1_000_000;
        pricingLabel =
          Number.isFinite(perMillion) && perMillion > 0
            ? `$${perMillion < 0.01 ? perMillion.toFixed(4) : perMillion.toFixed(2)}/1M`
            : 'Paid';
      }

      return {
        id: m.id,
        label: m.name || m.id,
        isFree,
        pricingLabel,
        contextWindow: m.context_length,
      };
    });

    return {
      models: sortFreeFirst(mapped),
      source: 'live',
      apiKeyConfigured,
    };
  } catch {
    return {
      models: sortFreeFirst(PROVIDER_MODEL_CATALOG.OpenRouter),
      source: 'catalog',
      apiKeyConfigured,
    };
  }
}

async function fetchOpenAIModels(): Promise<{
  models: ProviderModelOption[];
  source: 'live' | 'catalog';
  apiKeyConfigured: boolean;
}> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return {
      models: sortFreeFirst(PROVIDER_MODEL_CATALOG.OpenAI),
      source: 'catalog',
      apiKeyConfigured: false,
    };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch('https://api.openai.com/v1/models', {
      signal: controller.signal,
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    clearTimeout(timeout);

    if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);

    const payload = (await res.json()) as { data?: Array<{ id: string }> };
    const chatPrefixes = ['gpt-4o', 'gpt-4.1', 'gpt-5', 'o1', 'o3', 'o4'];
    const excludeWords = ['realtime', 'audio', 'transcribe', 'tts', 'image', 'search', 'diarize'];

    const mapped: ProviderModelOption[] = (payload.data ?? [])
      .filter(
        (m) =>
          chatPrefixes.some((p) => m.id.startsWith(p)) &&
          !excludeWords.some((w) => m.id.includes(w))
      )
      .map((m) => {
        const isFreeTier = m.id.includes('mini') || m.id.includes('nano');
        return {
          id: m.id,
          label: m.id,
          isFree: isFreeTier,
          pricingLabel: isFreeTier ? 'Free / Low-Cost' : 'Paid',
        };
      });

    if (mapped.length === 0) throw new Error('No OpenAI chat models matched');

    return {
      models: sortFreeFirst(mapped),
      source: 'live',
      apiKeyConfigured: true,
    };
  } catch {
    return {
      models: sortFreeFirst(PROVIDER_MODEL_CATALOG.OpenAI),
      source: 'catalog',
      apiKeyConfigured: true,
    };
  }
}

async function fetchGrokModels(): Promise<{
  models: ProviderModelOption[];
  source: 'live' | 'catalog';
  apiKeyConfigured: boolean;
}> {
  const apiKey = process.env.GROK_API_KEY;
  if (!apiKey) {
    return {
      models: sortFreeFirst(PROVIDER_MODEL_CATALOG.Grok),
      source: 'catalog',
      apiKeyConfigured: false,
    };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch('https://api.x.ai/v1/models', {
      signal: controller.signal,
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    clearTimeout(timeout);

    if (!res.ok) throw new Error(`xAI HTTP ${res.status}`);

    const payload = (await res.json()) as { data?: Array<{ id: string }> };
    const mapped: ProviderModelOption[] = (payload.data ?? [])
      .filter((m) => m.id.startsWith('grok-') && !m.id.includes('image'))
      .map((m) => {
        const isMini = m.id.includes('mini') || m.id.includes('fast');
        return {
          id: m.id,
          label: m.id,
          isFree: isMini,
          pricingLabel: isMini ? 'Free Credit / Fast' : 'Paid',
        };
      });

    if (mapped.length === 0) throw new Error('No Grok models matched');

    return {
      models: sortFreeFirst(mapped),
      source: 'live',
      apiKeyConfigured: true,
    };
  } catch {
    return {
      models: sortFreeFirst(PROVIDER_MODEL_CATALOG.Grok),
      source: 'catalog',
      apiKeyConfigured: true,
    };
  }
}

async function fetchProvider(provider: AiProvider) {
  switch (provider) {
    case 'Gemini':
      return fetchGeminiModels();
    case 'OpenRouter':
      return fetchOpenRouterModels();
    case 'OpenAI':
      return fetchOpenAIModels();
    case 'Grok':
      return fetchGrokModels();
  }
}

export async function GET(req: NextRequest) {
  const providerParam = req.nextUrl.searchParams.get('provider') as AiProvider | null;
  const validProviders: AiProvider[] = ['Gemini', 'OpenRouter', 'OpenAI', 'Grok'];

  if (providerParam && validProviders.includes(providerParam)) {
    const result = await fetchProvider(providerParam);
    const freeCount = result.models.filter((m) => m.isFree).length;
    return NextResponse.json({
      provider: providerParam,
      ...result,
      freeCount,
      totalCount: result.models.length,
    });
  }

  const [gemini, openrouter, openai, grok] = await Promise.all([
    fetchProvider('Gemini'),
    fetchProvider('OpenRouter'),
    fetchProvider('OpenAI'),
    fetchProvider('Grok'),
  ]);

  return NextResponse.json({
    providers: {
      Gemini: { ...gemini, freeCount: gemini.models.filter((m) => m.isFree).length, totalCount: gemini.models.length },
      OpenRouter: { ...openrouter, freeCount: openrouter.models.filter((m) => m.isFree).length, totalCount: openrouter.models.length },
      OpenAI: { ...openai, freeCount: openai.models.filter((m) => m.isFree).length, totalCount: openai.models.length },
      Grok: { ...grok, freeCount: grok.models.filter((m) => m.isFree).length, totalCount: grok.models.length },
    },
  });
}
