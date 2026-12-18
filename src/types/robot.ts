export type PlatformTarget = 'MQL5' | 'MQL4' | 'PineScript';

export type ForexPair = 'EURUSD' | 'XAUUSD' | 'GBPUSD' | 'USDJPY' | 'GBPJPY' | 'AUDUSD';

export type Timeframe = 'M5' | 'M15' | 'M30' | 'H1' | 'H4' | 'D1';

export type AiProviderId = 'gemini' | 'claude' | 'llama_cpp';

export interface AiEngineConfig {
  provider: AiProviderId;
  model: string;
  localBaseUrl: string;
}

export interface ServerProviderStatus {
  gemini: { configured: boolean; models: { id: string; label: string }[] };
  claude: { configured: boolean; models: { id: string; label: string }[] };
}

export type IndicatorType =
  | 'EMA'
  | 'SMA'
  | 'RSI'
  | 'MACD'
  | 'BB_UPPER'
  | 'BB_LOWER'
  | 'ATR'
  | 'PRICE_CLOSE';

export type RuleOperator =
  | 'CROSS_ABOVE'
  | 'CROSS_BELOW'
  | 'GREATER_THAN'
  | 'LESS_THAN';

export interface LogicRule {
  id: string;
  leftIndicator: IndicatorType;
  leftPeriod: number;
  operator: RuleOperator;
  rightMode: 'INDICATOR' | 'VALUE';
  rightIndicator: IndicatorType;
  rightPeriod: number;
  rightValue: number;
}

export interface RiskConfig {
  lotMode: 'FIXED' | 'RISK_PERCENT';
  fixedLot: number;
  riskPercent: number;
  stopLossPips: number;
  takeProfitPips: number;
  trailingStopPips: number;
  breakEvenPips: number;
  maxOpenTrades: number;
  maxSpreadPoints: number;
  maxDailyDrawdownPct: number;
  magicNumber: number;
  useLondonSession: boolean;
  useNewYorkSession: boolean;
  useAsianSession: boolean;
}

export interface RobotStrategy {
  id: string;
  name: string;
  description: string;
  pair: ForexPair;
  timeframe: Timeframe;
  platform: PlatformTarget;
  entryLong: LogicRule[];
  entryShort: LogicRule[];
  risk: RiskConfig;
  code: string;
  aiSummary?: string;
  updatedAt: string;
}

export interface BacktestTrade {
  id: number;
  type: 'BUY' | 'SELL';
  entryBar: number;
  exitBar: number;
  entryTime: string;
  exitTime: string;
  entryPrice: number;
  exitPrice: number;
  lots: number;
  pips: number;
  pnl: number;
  reason: 'TP' | 'SL' | 'TRAIL' | 'SIGNAL' | 'EOD';
}

export interface EquityPoint {
  bar: number;
  time: string;
  balance: number;
  equity: number;
  drawdownPct: number;
}

export interface BacktestResult {
  initialBalance: number;
  finalBalance: number;
  netProfit: number;
  netProfitPct: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRatePct: number;
  profitFactor: number;
  maxDrawdownPct: number;
  maxDrawdownUsd: number;
  sharpeRatio: number;
  avgWinUsd: number;
  avgLossUsd: number;
  equityCurve: EquityPoint[];
  trades: BacktestTrade[];
}

export interface AuditFinding {
  severity: 'KRITIS' | 'PERINGATAN' | 'OPTIMASI';
  title: string;
  detail: string;
  recommendation: string;
}

export interface RobotAuditReport {
  overallSummary: string;
  findings: AuditFinding[];
  suggestedRiskPatch?: Partial<RiskConfig>;
}
