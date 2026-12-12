import {
  AiAgentConfig,
  AiProvider,
  BlockchainNetwork,
  Candle,
  EngineSettings,
  ProviderModelOption,
} from './types';

export const BOOTSTRAP_ADMIN_EMAIL = 'eburondeveloperph@gmail.com';

export const PROVIDER_MODEL_CATALOG: Record<AiProvider, ProviderModelOption[]> = {
  Gemini: [
    { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Fast)', isFree: true, pricingLabel: 'Free Tier' },
    { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', isFree: true, pricingLabel: 'Free Tier' },
    { id: 'gemini-4-neon', label: 'Gemini 4 Neon (Reasoning)', isFree: false, pricingLabel: 'Paid Tier' },
    { id: 'gemini-4-argon', label: 'Gemini 4 Argon', isFree: false, pricingLabel: 'Paid Tier' },
    { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon (Deep)', isFree: false, pricingLabel: 'Paid Tier' },
  ],
  OpenRouter: [
    { id: 'deepseek/deepseek-r1:free', label: 'DeepSeek R1 (Free)', isFree: true, pricingLabel: 'Free' },
    { id: 'meta-llama/llama-3.3-70b-instruct:free', label: 'Llama 3.3 70B Instruct (Free)', isFree: true, pricingLabel: 'Free' },
    { id: 'google/gemini-2.0-flash-exp:free', label: 'Google Gemini Flash Exp (Free)', isFree: true, pricingLabel: 'Free' },
    { id: 'qwen/qwen-2.5-72b-instruct:free', label: 'Qwen 2.5 72B Instruct (Free)', isFree: true, pricingLabel: 'Free' },
    { id: 'mistralai/mistral-small-3.1-24b-instruct:free', label: 'Mistral Small 3.1 24B (Free)', isFree: true, pricingLabel: 'Free' },
    { id: 'anthropic/claude-3.7-sonnet', label: 'Claude 3.7 Sonnet', isFree: false, pricingLabel: '$3.00/1M' },
    { id: 'deepseek/deepseek-r1', label: 'DeepSeek R1', isFree: false, pricingLabel: '$0.55/1M' },
    { id: 'openai/gpt-4o', label: 'OpenAI GPT-4o', isFree: false, pricingLabel: '$2.50/1M' },
  ],
  OpenAI: [
    { id: 'gpt-4o-mini', label: 'GPT-4o Mini', isFree: true, pricingLabel: 'Free / Low-Cost' },
    { id: 'gpt-4.1-mini', label: 'GPT-4.1 Mini', isFree: true, pricingLabel: 'Free / Low-Cost' },
    { id: 'gpt-4.1-nano', label: 'GPT-4.1 Nano', isFree: true, pricingLabel: 'Free / Low-Cost' },
    { id: 'o4-mini', label: 'o4-mini', isFree: true, pricingLabel: 'Free / Low-Cost' },
    { id: 'gpt-4o', label: 'GPT-4o', isFree: false, pricingLabel: 'Paid' },
    { id: 'gpt-4.1', label: 'GPT-4.1', isFree: false, pricingLabel: 'Paid' },
    { id: 'o3', label: 'o3 Reasoning', isFree: false, pricingLabel: 'Paid' },
  ],
  Grok: [
    { id: 'grok-3-mini-fast', label: 'Grok 3 Mini Fast', isFree: true, pricingLabel: 'Free Credit / Fast' },
    { id: 'grok-3-mini', label: 'Grok 3 Mini', isFree: true, pricingLabel: 'Free Credit / Fast' },
    { id: 'grok-3', label: 'Grok 3', isFree: false, pricingLabel: 'Paid' },
    { id: 'grok-3-fast', label: 'Grok 3 Fast', isFree: false, pricingLabel: 'Paid' },
    { id: 'grok-2-1212', label: 'Grok 2 (1212)', isFree: false, pricingLabel: 'Paid' },
  ],
};

export const PROVIDER_MODELS: Record<AiProvider, string[]> = {
  Gemini: PROVIDER_MODEL_CATALOG.Gemini.map((m) => m.id),
  OpenRouter: PROVIDER_MODEL_CATALOG.OpenRouter.map((m) => m.id),
  OpenAI: PROVIDER_MODEL_CATALOG.OpenAI.map((m) => m.id),
  Grok: PROVIDER_MODEL_CATALOG.Grok.map((m) => m.id),
};

export const TREASURY_WALLETS: Record<BlockchainNetwork, { address: string; label: string; confirmations: number }> = {
  TRC20: {
    address: 'TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE',
    label: 'TRON (TRC-20)',
    confirmations: 19,
  },
  ERC20: {
    address: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
    label: 'Ethereum (ERC-20)',
    confirmations: 12,
  },
  BEP20: {
    address: '0x8894E0a0c962CB723c1976a4421c95949bE2D4E3',
    label: 'BNB Smart Chain (BEP-20)',
    confirmations: 15,
  },
  SOL: {
    address: '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU',
    label: 'Solana (SPL USDT)',
    confirmations: 32,
  },
};

export const DEFAULT_ENGINE_SETTINGS: EngineSettings = {
  eurUsdOnly: true,
  tradingEnabled: true,
  emergencyKillSwitch: false,
  activeStrategy: 'adaptive',
  mandatoryStopLossPips: 12,
  trailingStopActivationPips: 8,
  trailingStopDistancePips: 5,
  defaultProfitProtectionPct: 65,
  maxSpreadPips: 1.6,
  maxSlippagePips: 0.5,
  newsFilterEnabled: true,
  staleSignalMaxAgeSec: 15,
  demoMembershipFree: true,
  liveRegistrationFeeUsd: 49,
  platformFeeUsd: 15,
  supportedNetworks: ['TRC20', 'ERC20', 'BEP20', 'SOL'],
};

export const DEFAULT_SEVEN_AGENTS: Omit<AiAgentConfig, 'id' | 'updatedAt'>[] = [
  {
    agentId: 'market-intelligence',
    name: 'Market Intelligence Agent',
    roleTitle: 'Order-Flow & Liquidity Regime',
    provider: 'Gemini',
    model: 'gemini-4-hydrogen',
    fallbackModel: 'gemini-3.5-flash-lite',
    systemPrompt:
      'Analyze real-time EUR/USD order-flow, London/NY session liquidity depth, bid-ask spread stability, and institutional sweep patterns. Output concise directional bias and volatility regime.',
    temperature: 0.2,
    maxTokens: 1024,
    executionFrequencySec: 15,
    enabled: true,
    configVersion: 1,
    totalCalls: 428,
    avgLatencyMs: 310,
    estimatedCostUsd: 0.42,
    lastOutputSummary: 'London-NY overlap liquidity normal (spread 0.4 pips). Mild bullish absorption near 1.0840.',
  },
  {
    agentId: 'technical-analysis',
    name: 'Technical Analysis Agent',
    roleTitle: 'Multi-Timeframe Structure & Price Action',
    provider: 'Gemini',
    model: 'gemini-4-hydrogen',
    fallbackModel: 'gemini-3.5-flash-lite',
    systemPrompt:
      'Evaluate EUR/USD M1/M5/M15/H1 market structure, EMA 20/50 alignment, RSI divergence, swing highs/lows, and fair-value gaps to determine scalping vs intraday setup quality.',
    temperature: 0.15,
    maxTokens: 1024,
    executionFrequencySec: 15,
    enabled: true,
    configVersion: 1,
    totalCalls: 428,
    avgLatencyMs: 285,
    estimatedCostUsd: 0.39,
    lastOutputSummary: 'M5 higher-low confirmed above EMA-20; M15 structure bullish with clean 14-pip room to resistance.',
  },
  {
    agentId: 'macroeconomic-intelligence',
    name: 'Macroeconomic Intelligence Agent',
    roleTitle: 'ECB / Fed Policy & News Calendar Guard',
    provider: 'Gemini',
    model: 'gemini-3.5-flash-lite',
    fallbackModel: 'gemini-4-hydrogen',
    systemPrompt:
      'Monitor high-impact USD and EUR macroeconomic releases (NFP, CPI, FOMC, ECB rate decisions) and bond yield differentials. Flag news blackout windows to halt automated entries.',
    temperature: 0.1,
    maxTokens: 768,
    executionFrequencySec: 60,
    enabled: true,
    configVersion: 1,
    totalCalls: 190,
    avgLatencyMs: 215,
    estimatedCostUsd: 0.18,
    lastOutputSummary: 'No tier-1 USD/EUR news within 45 minutes. US10Y-DE10Y spread stable; clear for execution.',
  },
  {
    agentId: 'quantitative-analysis',
    name: 'Quantitative Analysis Agent',
    roleTitle: 'Statistical Edge & Cost-Adjusted EV',
    provider: 'Gemini',
    model: 'gemini-4-hydrogen',
    fallbackModel: 'gemini-3.5-flash-lite',
    systemPrompt:
      'Compute z-score mean-reversion, ATR volatility bands, expected win probability, and transaction cost analysis (spread + commission + slippage). Reject setups with negative net expectancy.',
    temperature: 0.1,
    maxTokens: 1024,
    executionFrequencySec: 15,
    enabled: true,
    configVersion: 1,
    totalCalls: 428,
    avgLatencyMs: 340,
    estimatedCostUsd: 0.45,
    lastOutputSummary: 'Z-score +0.62, ATR(14) 5.8 pips. Net expectancy after 0.6 pip friction: +1.72R.',
  },
  {
    agentId: 'chief-trading',
    name: 'Chief Trading Agent',
    roleTitle: 'Master Consensus & Strategy Arbiter',
    provider: 'Gemini',
    model: 'gemini-4-hydrogen',
    fallbackModel: 'gemini-3.5-flash-lite',
    systemPrompt:
      'Synthesize Market Intelligence, Technical, Macro, and Quantitative outputs for EUR/USD only. Select adaptive scalping or intraday mode, verify signal freshness, and issue BUY/SELL/HOLD.',
    temperature: 0.15,
    maxTokens: 1200,
    executionFrequencySec: 15,
    enabled: true,
    configVersion: 1,
    totalCalls: 428,
    avgLatencyMs: 410,
    estimatedCostUsd: 0.56,
    lastOutputSummary: 'Consensus aligns on EUR/USD adaptive scalping long bias (78% confidence) awaiting Risk sign-off.',
  },
  {
    agentId: 'risk-management',
    name: 'Risk Management Agent',
    roleTitle: 'Capital Preservation & Stop-Loss Enforcer',
    provider: 'Gemini',
    model: 'gemini-4-hydrogen',
    fallbackModel: 'gemini-3.5-flash-lite',
    systemPrompt:
      'Enforce mandatory protective stop-loss, dynamic trailing stop, daily/monthly loss limits, margin checks, zero Martingale, zero revenge trading, and spread/slippage caps before any order.',
    temperature: 0.05,
    maxTokens: 1024,
    executionFrequencySec: 10,
    enabled: true,
    configVersion: 1,
    totalCalls: 512,
    avgLatencyMs: 260,
    estimatedCostUsd: 0.34,
    lastOutputSummary: 'Mandatory SL 12 pips validated. Trailing stop triggers at +8 pips (65% profit lock). Margin healthy.',
  },
  {
    agentId: 'execution',
    name: 'Execution Agent',
    roleTitle: 'One-to-Many MT5 Copy Router',
    provider: 'Gemini',
    model: 'gemini-3.5-flash-lite',
    fallbackModel: 'gemini-4-hydrogen',
    systemPrompt:
      'Validate signal freshness (<15s), prevent duplicate order submission, size lots strictly from each member individual order amount USD, and route isolated MT5 execution commands.',
    temperature: 0.05,
    maxTokens: 768,
    executionFrequencySec: 5,
    enabled: true,
    configVersion: 1,
    totalCalls: 512,
    avgLatencyMs: 180,
    estimatedCostUsd: 0.21,
    lastOutputSummary: 'Signal age 1.2s (fresh). Duplicate lock clear. Ready for isolated one-to-many MT5 routing.',
  },
];

export function generateInitialEurUsdCandles(count = 120, timeframeSec = 300): Candle[] {
  const nowSec = Math.floor(Date.now() / 1000);
  const alignedNow = nowSec - (nowSec % timeframeSec);
  const candles: Candle[] = [];
  let price = 1.0824;

  // Deterministic pseudo-random walk with realistic FX structure
  let seed = 4219;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = count - 1; i >= 0; i--) {
    const time = alignedNow - i * timeframeSec;
    const wave = Math.sin((count - i) * 0.14) * 0.00035;
    const drift = (nextRand() - 0.485) * 0.00065 + wave * 0.12;
    const open = price;
    const close = Number((open + drift).toFixed(5));
    const wickUp = nextRand() * 0.00038;
    const wickDown = nextRand() * 0.00038;
    const high = Number((Math.max(open, close) + wickUp).toFixed(5));
    const low = Number((Math.min(open, close) - wickDown).toFixed(5));
    const volume = Math.round(140 + nextRand() * 480);

    candles.push({ time, open, high, low, close, volume });
    price = close;
  }

  return candles;
}
