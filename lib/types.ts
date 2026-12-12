export type UserRole = 'member' | 'admin';
export type MembershipStatus = 'demo_free' | 'pending_payment' | 'active_live' | 'suspended';
export type CopyTradingState = 'idle' | 'waiting_next_signal' | 'active_position' | 'paused';
export type AccountType = 'demo' | 'live';
export type ConnectionStatus = 'connected' | 'reconnecting' | 'disconnected';
export type CopyStatus = 'idle' | 'waiting_next_signal' | 'active' | 'paused';
export type AiProvider = 'Gemini' | 'OpenRouter' | 'OpenAI' | 'Grok';
export type TradeDirection = 'BUY' | 'SELL';
export type StrategyMode = 'scalping' | 'intraday';
export type EngineStrategyMode = 'adaptive' | 'scalping' | 'intraday';
export type BlockchainNetwork = 'TRC20' | 'ERC20' | 'BEP20' | 'SOL';

export interface UserProfile {
  uid: string;
  email: string;
  displayName?: string;
  role: UserRole;
  membershipStatus: MembershipStatus;
  activeMt5AccountId?: string;
  orderAmountUsd?: number;
  pendingOrderAmountUsd?: number;
  copyTradingActive?: boolean;
  copyTradingState?: CopyTradingState;
  dailyLossLimitPct?: number;
  monthlyLossLimitPct?: number;
  profitProtectionPct?: number;
  dailyProfitTargetUsd?: number;
  soundEnabled?: boolean;
  soundVolume?: number;
  pushEnabled?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Mt5Account {
  id: string;
  ownerId: string;
  accountNumber: string;
  brokerServer: string;
  accountType: AccountType;
  encryptedPasswordRef: string;
  sessionToken: string;
  connectionStatus: ConnectionStatus;
  balance: number;
  equity: number;
  freeMargin?: number;
  marginLevel?: number;
  leverage?: number;
  orderAmountUsd: number;
  pendingOrderAmountUsd?: number;
  copyTradingEnabled: boolean;
  copyStatus: CopyStatus;
  lastHeartbeatAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AiAgentConfig {
  id: string;
  agentId: string;
  name: string;
  roleTitle: string;
  provider: AiProvider;
  model: string;
  fallbackModel?: string;
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
  executionFrequencySec: number;
  enabled: boolean;
  configVersion: number;
  totalCalls?: number;
  avgLatencyMs?: number;
  estimatedCostUsd?: number;
  lastOutputSummary?: string;
  updatedAt?: unknown;
  updatedBy?: string;
}

export interface BotSignal {
  id: string;
  pair: 'EUR/USD';
  direction: TradeDirection;
  strategy: StrategyMode;
  status: 'open' | 'closed' | 'rejected_stale';
  entryPrice: number;
  exitPrice?: number;
  stopLoss: number;
  trailingStop: number;
  profitProtectionPct?: number;
  grossPnlPips?: number;
  spreadCostUsd?: number;
  commissionUsd?: number;
  swapUsd?: number;
  slippageUsd?: number;
  netPnlUsd?: number;
  durationSec?: number;
  aiConfidence: number;
  decisionSummary: string;
  openedAt?: string;
  closedAt?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PersonalTrade {
  id: string;
  ownerId: string;
  mt5AccountId: string;
  mt5AccountNumber: string;
  accountType: AccountType;
  botSignalId?: string;
  pair: 'EUR/USD';
  direction: TradeDirection;
  strategy: StrategyMode;
  orderAmountUsd: number;
  lotSize: number;
  entryPrice: number;
  exitPrice?: number;
  stopLoss: number;
  trailingStop: number;
  grossProfitUsd?: number;
  commissionUsd?: number;
  spreadUsd?: number;
  swapUsd?: number;
  slippageUsd?: number;
  netProfitUsd?: number;
  durationSec?: number;
  status: 'open' | 'closed';
  openedAt: string;
  closedAt?: string;
  aiDecisionSummary?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AgentAuditLog {
  id: string;
  category: 'ai_decision' | 'config_version' | 'risk_event' | 'admin_action';
  agentId?: string;
  agentName?: string;
  provider?: string;
  model?: string;
  signalDirection?: 'BUY' | 'SELL' | 'HOLD' | 'REJECTED';
  strategyMode?: StrategyMode;
  confidence?: number;
  latencyMs?: number;
  costUsd?: number;
  summary: string;
  pair?: string;
  configVersion?: number;
  actorId: string;
  createdAt?: unknown;
}

export interface UsdtPayment {
  id: string;
  ownerId: string;
  ownerEmail?: string;
  mt5AccountId?: string;
  network: BlockchainNetwork;
  walletAddress: string;
  txHash: string;
  registrationFeeUsd: number;
  platformFeeUsd: number;
  totalAmountUsd: number;
  status: 'pending' | 'verified' | 'rejected';
  verifiedAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EngineSettings {
  eurUsdOnly: boolean;
  tradingEnabled: boolean;
  emergencyKillSwitch: boolean;
  activeStrategy: EngineStrategyMode;
  mandatoryStopLossPips: number;
  trailingStopActivationPips?: number;
  trailingStopDistancePips?: number;
  defaultProfitProtectionPct: number;
  maxSpreadPips?: number;
  maxSlippagePips?: number;
  newsFilterEnabled?: boolean;
  staleSignalMaxAgeSec?: number;
  demoMembershipFree?: boolean;
  liveRegistrationFeeUsd: number;
  platformFeeUsd: number;
  supportedNetworks?: BlockchainNetwork[];
  updatedAt?: unknown;
  updatedBy?: string;
}

export interface Candle {
  time: number; // unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: 'win' | 'loss' | 'info' | 'warning';
  netPnlUsd?: number;
  timestamp: string;
}

export interface ProviderModelOption {
  id: string;
  label: string;
  isFree: boolean;
  pricingLabel: string;
  contextWindow?: number;
}

export type AppSection =
  | 'terminal'
  | 'mt5'
  | 'agents'
  | 'history'
  | 'membership'
  | 'admin';
