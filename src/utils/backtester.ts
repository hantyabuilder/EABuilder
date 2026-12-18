import type {
  BacktestResult,
  BacktestTrade,
  EquityPoint,
  ForexPair,
  IndicatorType,
  LogicRule,
  RobotStrategy,
  Timeframe,
} from '../types/robot';

interface Candle {
  time: string;
  hourUtc: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

const PAIR_CONFIG: Record<
  ForexPair,
  { basePrice: number; pipSize: number; volatility: number; decimals: number; pipValuePerLot: number }
> = {
  EURUSD: { basePrice: 1.084, pipSize: 0.0001, volatility: 0.0014, decimals: 5, pipValuePerLot: 10 },
  GBPUSD: { basePrice: 1.268, pipSize: 0.0001, volatility: 0.0018, decimals: 5, pipValuePerLot: 10 },
  AUDUSD: { basePrice: 0.654, pipSize: 0.0001, volatility: 0.0013, decimals: 5, pipValuePerLot: 10 },
  USDJPY: { basePrice: 151.4, pipSize: 0.01, volatility: 0.19, decimals: 3, pipValuePerLot: 6.6 },
  GBPJPY: { basePrice: 191.8, pipSize: 0.01, volatility: 0.27, decimals: 3, pipValuePerLot: 6.6 },
  XAUUSD: { basePrice: 2645.0, pipSize: 0.1, volatility: 3.4, decimals: 2, pipValuePerLot: 10 },
};

const TF_MINUTES: Record<Timeframe, number> = {
  M5: 5,
  M15: 15,
  M30: 30,
  H1: 60,
  H4: 240,
  D1: 1440,
};

function seededRandom(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function generateCandles(pair: ForexPair, timeframe: Timeframe, count: number, seedOffset = 1): Candle[] {
  const cfg = PAIR_CONFIG[pair];
  const tfMin = TF_MINUTES[timeframe];
  const tfScale = Math.sqrt(tfMin / 60);
  const vol = cfg.volatility * tfScale;

  const seedBase =
    pair.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 17, 0) + tfMin * 13 + seedOffset * 97;
  const rand = seededRandom(seedBase);

  const candles: Candle[] = [];
  let price = cfg.basePrice;
  const startMs = Date.UTC(2026, 6, 1, 0, 0, 0);

  let regimeDrift = 0;
  for (let i = 0; i < count; i++) {
    if (i % 38 === 0) {
      // Alternate between trending and mean-reverting regimes
      const regimePick = rand();
      regimeDrift = regimePick < 0.36 ? 0.22 * vol : regimePick < 0.72 ? -0.22 * vol : 0;
    }

    const u1 = Math.max(0.0001, rand());
    const u2 = rand();
    const normal = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);

    const ts = new Date(startMs + i * tfMin * 60_000);
    const hourUtc = ts.getUTCHours();
    // Higher liquidity/volatility during London & NY overlap
    const sessionBoost = hourUtc >= 7 && hourUtc <= 19 ? 1.25 : 0.7;

    const delta = regimeDrift + normal * vol * sessionBoost;
    const open = price;
    const close = Math.max(cfg.pipSize * 10, open + delta);
    const wickUp = Math.abs(rand() * vol * 0.85 * sessionBoost);
    const wickDown = Math.abs(rand() * vol * 0.85 * sessionBoost);
    const high = Math.max(open, close) + wickUp;
    const low = Math.min(open, close) - wickDown;

    candles.push({
      time: ts.toISOString().slice(0, 16).replace('T', ' '),
      hourUtc,
      open,
      high,
      low,
      close,
    });
    price = close;
  }
  return candles;
}

function calcSMA(values: number[], period: number): number[] {
  const out = new Array<number>(values.length).fill(NaN);
  if (period <= 0) return out;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

function calcEMA(values: number[], period: number): number[] {
  const out = new Array<number>(values.length).fill(NaN);
  if (period <= 0 || values.length < period) return out;
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  let prev = sum / period;
  out[period - 1] = prev;
  for (let i = period; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

function calcRSI(values: number[], period: number): number[] {
  const out = new Array<number>(values.length).fill(NaN);
  if (period <= 0 || values.length <= period) return out;
  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = values[i] - values[i - 1];
    if (diff >= 0) gainSum += diff;
    else lossSum -= diff;
  }
  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

function calcMACD(values: number[], fastPeriod = 12): number[] {
  const fast = calcEMA(values, Math.max(4, fastPeriod));
  const slow = calcEMA(values, Math.max(10, fastPeriod * 2 + 2));
  const macdLine = values.map((_, i) =>
    Number.isFinite(fast[i]) && Number.isFinite(slow[i]) ? fast[i] - slow[i] : NaN
  );
  const validStart = macdLine.findIndex((v) => Number.isFinite(v));
  if (validStart === -1) return macdLine;
  const signalSlice = calcEMA(macdLine.slice(validStart), 9);
  return macdLine.map((v, i) => {
    if (i < validStart) return NaN;
    const sig = signalSlice[i - validStart];
    return Number.isFinite(v) && Number.isFinite(sig) ? v - sig : NaN;
  });
}

function calcBB(values: number[], period: number, upper: boolean): number[] {
  const sma = calcSMA(values, period);
  const out = new Array<number>(values.length).fill(NaN);
  for (let i = period - 1; i < values.length; i++) {
    const mean = sma[i];
    let variance = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const d = values[j] - mean;
      variance += d * d;
    }
    const std = Math.sqrt(variance / period);
    out[i] = upper ? mean + 2 * std : mean - 2 * std;
  }
  return out;
}

function calcATR(candles: Candle[], period: number): number[] {
  const tr = candles.map((c, i) => {
    if (i === 0) return c.high - c.low;
    const prevClose = candles[i - 1].close;
    return Math.max(c.high - c.low, Math.abs(c.high - prevClose), Math.abs(c.low - prevClose));
  });
  return calcSMA(tr, period);
}

function computeSeries(
  candles: Candle[],
  closes: number[],
  type: IndicatorType,
  period: number,
  cache: Map<string, number[]>
): number[] {
  const key = `${type}_${period}`;
  const existing = cache.get(key);
  if (existing) return existing;

  let result: number[];
  switch (type) {
    case 'EMA':
      result = calcEMA(closes, period);
      break;
    case 'SMA':
      result = calcSMA(closes, period);
      break;
    case 'RSI':
      result = calcRSI(closes, period);
      break;
    case 'MACD':
      result = calcMACD(closes, period);
      break;
    case 'BB_UPPER':
      result = calcBB(closes, period, true);
      break;
    case 'BB_LOWER':
      result = calcBB(closes, period, false);
      break;
    case 'ATR':
      result = calcATR(candles, period);
      break;
    case 'PRICE_CLOSE':
    default:
      result = closes;
      break;
  }

  cache.set(key, result);
  return result;
}

function evaluateRules(
  rules: LogicRule[],
  barIdx: number,
  candles: Candle[],
  closes: number[],
  cache: Map<string, number[]>
): boolean {
  if (rules.length === 0 || barIdx < 2) return false;
  for (const rule of rules) {
    const left = computeSeries(candles, closes, rule.leftIndicator, rule.leftPeriod, cache);
    const lCurr = left[barIdx];
    const lPrev = left[barIdx - 1];
    if (!Number.isFinite(lCurr) || !Number.isFinite(lPrev)) return false;

    let rCurr = rule.rightValue;
    let rPrev = rule.rightValue;

    if (rule.rightMode === 'INDICATOR') {
      const right = computeSeries(candles, closes, rule.rightIndicator, rule.rightPeriod, cache);
      rCurr = right[barIdx];
      rPrev = right[barIdx - 1];
      if (!Number.isFinite(rCurr) || !Number.isFinite(rPrev)) return false;
    }

    switch (rule.operator) {
      case 'CROSS_ABOVE':
        if (!(lPrev <= rPrev && lCurr > rCurr)) return false;
        break;
      case 'CROSS_BELOW':
        if (!(lPrev >= rPrev && lCurr < rCurr)) return false;
        break;
      case 'GREATER_THAN':
        if (!(lCurr > rCurr)) return false;
        break;
      case 'LESS_THAN':
        if (!(lCurr < rCurr)) return false;
        break;
    }
  }
  return true;
}

function isInSession(hourUtc: number, strategy: RobotStrategy): boolean {
  const { useAsianSession, useLondonSession, useNewYorkSession } = strategy.risk;
  if (!useAsianSession && !useLondonSession && !useNewYorkSession) return true;
  const asian = hourUtc >= 0 && hourUtc < 8;
  const london = hourUtc >= 7 && hourUtc < 16;
  const ny = hourUtc >= 12 && hourUtc < 21;
  return (useAsianSession && asian) || (useLondonSession && london) || (useNewYorkSession && ny);
}

export function runBacktest(
  strategy: RobotStrategy,
  options: { initialBalance?: number; candleCount?: number; seedOffset?: number } = {}
): BacktestResult {
  const initialBalance = options.initialBalance ?? 10000;
  const candleCount = options.candleCount ?? 600;
  const cfg = PAIR_CONFIG[strategy.pair];
  const candles = generateCandles(strategy.pair, strategy.timeframe, candleCount, options.seedOffset ?? 1);
  const closes = candles.map((c) => c.close);
  const cache = new Map<string, number[]>();

  const spreadPips = Math.min(strategy.risk.maxSpreadPoints, 20) / 10;
  const spreadPrice = spreadPips * cfg.pipSize;
  const slDist = Math.max(5, strategy.risk.stopLossPips) * cfg.pipSize;
  const tpDist = Math.max(5, strategy.risk.takeProfitPips) * cfg.pipSize;
  const trailDist = strategy.risk.trailingStopPips > 0 ? strategy.risk.trailingStopPips * cfg.pipSize : 0;
  const beTrigger = strategy.risk.breakEvenPips > 0 ? strategy.risk.breakEvenPips * cfg.pipSize : 0;

  let balance = initialBalance;
  let peakEquity = initialBalance;
  let maxDrawdownUsd = 0;
  let maxDrawdownPct = 0;

  const equityCurve: EquityPoint[] = [];
  const trades: BacktestTrade[] = [];

  interface OpenPos {
    type: 'BUY' | 'SELL';
    entryBar: number;
    entryTime: string;
    entryPrice: number;
    sl: number;
    tp: number;
    lots: number;
  }

  let openPos: OpenPos | null = null;
  let tradeId = 1;

  const warmup = 50;

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];

    // Manage existing position intrabar
    if (openPos) {
      let closed = false;
      let exitPrice = c.close;
      let reason: BacktestTrade['reason'] = 'SIGNAL';

      if (openPos.type === 'BUY') {
        if (c.low <= openPos.sl) {
          exitPrice = openPos.sl;
          reason = openPos.sl > openPos.entryPrice ? 'TRAIL' : 'SL';
          closed = true;
        } else if (c.high >= openPos.tp) {
          exitPrice = openPos.tp;
          reason = 'TP';
          closed = true;
        } else {
          // Break-even & Trailing stop adjustment
          if (beTrigger > 0 && c.high - openPos.entryPrice >= beTrigger && openPos.sl < openPos.entryPrice) {
            openPos.sl = openPos.entryPrice + cfg.pipSize;
          }
          if (trailDist > 0) {
            const candidateSL = c.high - trailDist;
            if (candidateSL > openPos.sl && candidateSL > openPos.entryPrice) {
              openPos.sl = candidateSL;
            }
          }
        }
      } else {
        if (c.high >= openPos.sl) {
          exitPrice = openPos.sl;
          reason = openPos.sl < openPos.entryPrice ? 'TRAIL' : 'SL';
          closed = true;
        } else if (c.low <= openPos.tp) {
          exitPrice = openPos.tp;
          reason = 'TP';
          closed = true;
        } else {
          if (beTrigger > 0 && openPos.entryPrice - c.low >= beTrigger && openPos.sl > openPos.entryPrice) {
            openPos.sl = openPos.entryPrice - cfg.pipSize;
          }
          if (trailDist > 0) {
            const candidateSL = c.low + trailDist;
            if (candidateSL < openPos.sl && candidateSL < openPos.entryPrice) {
              openPos.sl = candidateSL;
            }
          }
        }
      }

      if (closed) {
        const rawPips =
          openPos.type === 'BUY'
            ? (exitPrice - openPos.entryPrice) / cfg.pipSize
            : (openPos.entryPrice - exitPrice) / cfg.pipSize;
        const netPips = rawPips - spreadPips;
        const pnl = netPips * cfg.pipValuePerLot * openPos.lots;
        balance += pnl;

        trades.push({
          id: tradeId++,
          type: openPos.type,
          entryBar: openPos.entryBar,
          exitBar: i,
          entryTime: openPos.entryTime,
          exitTime: c.time,
          entryPrice: Number(openPos.entryPrice.toFixed(cfg.decimals)),
          exitPrice: Number(exitPrice.toFixed(cfg.decimals)),
          lots: openPos.lots,
          pips: Number(netPips.toFixed(1)),
          pnl: Number(pnl.toFixed(2)),
          reason,
        });
        openPos = null;
      }
    }

    // Entry evaluation on closed bar i - 1 (prevents lookahead bias)
    if (!openPos && i >= warmup && i < candles.length - 1 && isInSession(c.hourUtc, strategy)) {
      const longSignal = evaluateRules(strategy.entryLong, i - 1, candles, closes, cache);
      const shortSignal = !longSignal && evaluateRules(strategy.entryShort, i - 1, candles, closes, cache);

      if (longSignal || shortSignal) {
        const lots =
          strategy.risk.lotMode === 'FIXED'
            ? Math.max(0.01, strategy.risk.fixedLot)
            : Math.max(
                0.01,
                Number(
                  (
                    (balance * (strategy.risk.riskPercent / 100)) /
                    (Math.max(5, strategy.risk.stopLossPips) * cfg.pipValuePerLot)
                  ).toFixed(2)
                )
              );

        if (longSignal) {
          const entry = c.open + spreadPrice;
          openPos = {
            type: 'BUY',
            entryBar: i,
            entryTime: c.time,
            entryPrice: entry,
            sl: entry - slDist,
            tp: entry + tpDist,
            lots,
          };
        } else {
          const entry = c.open;
          openPos = {
            type: 'SELL',
            entryBar: i,
            entryTime: c.time,
            entryPrice: entry,
            sl: entry + slDist,
            tp: entry - tpDist,
            lots,
          };
        }
      }
    }

    // Compute floating equity
    let floatingPnl = 0;
    if (openPos) {
      const rawPips =
        openPos.type === 'BUY'
          ? (c.close - openPos.entryPrice) / cfg.pipSize
          : (openPos.entryPrice - c.close) / cfg.pipSize;
      floatingPnl = (rawPips - spreadPips) * cfg.pipValuePerLot * openPos.lots;
    }

    const equity = balance + floatingPnl;
    if (equity > peakEquity) peakEquity = equity;
    const ddUsd = Math.max(0, peakEquity - equity);
    const ddPct = peakEquity > 0 ? (ddUsd / peakEquity) * 100 : 0;
    if (ddUsd > maxDrawdownUsd) maxDrawdownUsd = ddUsd;
    if (ddPct > maxDrawdownPct) maxDrawdownPct = ddPct;

    if (i >= warmup) {
      equityCurve.push({
        bar: i,
        time: c.time,
        balance: Number(balance.toFixed(2)),
        equity: Number(equity.toFixed(2)),
        drawdownPct: Number(ddPct.toFixed(2)),
      });
    }
  }

  // Close remaining open position at end of data
  if (openPos) {
    const last = candles[candles.length - 1];
    const rawPips =
      openPos.type === 'BUY'
        ? (last.close - openPos.entryPrice) / cfg.pipSize
        : (openPos.entryPrice - last.close) / cfg.pipSize;
    const netPips = rawPips - spreadPips;
    const pnl = netPips * cfg.pipValuePerLot * openPos.lots;
    balance += pnl;
    trades.push({
      id: tradeId++,
      type: openPos.type,
      entryBar: openPos.entryBar,
      exitBar: candles.length - 1,
      entryTime: openPos.entryTime,
      exitTime: last.time,
      entryPrice: Number(openPos.entryPrice.toFixed(cfg.decimals)),
      exitPrice: Number(last.close.toFixed(cfg.decimals)),
      lots: openPos.lots,
      pips: Number(netPips.toFixed(1)),
      pnl: Number(pnl.toFixed(2)),
      reason: 'EOD',
    });
  }

  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl <= 0);
  const grossWin = wins.reduce((s, t) => s + t.pnl, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnl, 0));

  const profitFactor =
    grossLoss > 0 ? Number((grossWin / grossLoss).toFixed(2)) : grossWin > 0 ? 9.99 : 0;

  const returns = trades.map((t) => t.pnl / initialBalance);
  const meanRet = returns.length ? returns.reduce((a, b) => a + b, 0) / returns.length : 0;
  const stdRet =
    returns.length > 1
      ? Math.sqrt(returns.reduce((s, r) => s + Math.pow(r - meanRet, 2), 0) / (returns.length - 1))
      : 0;
  const sharpeRatio = stdRet > 0 ? Number(((meanRet / stdRet) * Math.sqrt(returns.length)).toFixed(2)) : 0;

  return {
    initialBalance,
    finalBalance: Number(balance.toFixed(2)),
    netProfit: Number((balance - initialBalance).toFixed(2)),
    netProfitPct: Number((((balance - initialBalance) / initialBalance) * 100).toFixed(2)),
    totalTrades: trades.length,
    winningTrades: wins.length,
    losingTrades: losses.length,
    winRatePct: trades.length > 0 ? Number(((wins.length / trades.length) * 100).toFixed(1)) : 0,
    profitFactor,
    maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
    maxDrawdownUsd: Number(maxDrawdownUsd.toFixed(2)),
    sharpeRatio,
    avgWinUsd: wins.length ? Number((grossWin / wins.length).toFixed(2)) : 0,
    avgLossUsd: losses.length ? Number((grossLoss / losses.length).toFixed(2)) : 0,
    equityCurve,
    trades: trades.slice().reverse(),
  };
}
