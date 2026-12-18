import React from 'react';
import { Loader2, Play, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type {
  ForexPair,
  IndicatorType,
  LogicRule,
  PlatformTarget,
  RiskConfig,
  RobotStrategy,
  RuleOperator,
  Timeframe,
} from '../types/robot';

interface VisualBuilderViewProps {
  strategy: RobotStrategy;
  isSyncingCode: boolean;
  onChange: (updated: RobotStrategy) => void;
  onSyncCodeWithAi: () => Promise<void>;
  onRunBacktest: () => void;
}

const INDICATOR_OPTIONS: { value: IndicatorType; label: string }[] = [
  { value: 'EMA', label: 'EMA (Exponential MA)' },
  { value: 'SMA', label: 'SMA (Simple MA)' },
  { value: 'RSI', label: 'RSI (Relative Strength)' },
  { value: 'MACD', label: 'MACD Histogram' },
  { value: 'BB_UPPER', label: 'Bollinger Upper' },
  { value: 'BB_LOWER', label: 'Bollinger Lower' },
  { value: 'ATR', label: 'ATR (Volatility)' },
  { value: 'PRICE_CLOSE', label: 'Harga Close' },
];

const OPERATOR_OPTIONS: { value: RuleOperator; label: string }[] = [
  { value: 'CROSS_ABOVE', label: 'Menembus ke Atas' },
  { value: 'CROSS_BELOW', label: 'Menembus ke Bawah' },
  { value: 'GREATER_THAN', label: 'Lebih Besar Dari (>)' },
  { value: 'LESS_THAN', label: 'Lebih Kecil Dari (<)' },
];

export const VisualBuilderView: React.FC<VisualBuilderViewProps> = ({
  strategy,
  isSyncingCode,
  onChange,
  onSyncCodeWithAi,
  onRunBacktest,
}) => {
  const updateRule = (side: 'entryLong' | 'entryShort', ruleId: string, patch: Partial<LogicRule>) => {
    const updatedRules = strategy[side].map((r) => (r.id === ruleId ? { ...r, ...patch } : r));
    onChange({ ...strategy, [side]: updatedRules, updatedAt: new Date().toISOString() });
  };

  const addRule = (side: 'entryLong' | 'entryShort') => {
    const newRule: LogicRule = {
      id: `rule-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      leftIndicator: 'EMA',
      leftPeriod: 20,
      operator: side === 'entryLong' ? 'GREATER_THAN' : 'LESS_THAN',
      rightMode: 'INDICATOR',
      rightIndicator: 'EMA',
      rightPeriod: 50,
      rightValue: 50,
    };
    onChange({
      ...strategy,
      [side]: [...strategy[side], newRule],
      updatedAt: new Date().toISOString(),
    });
  };

  const removeRule = (side: 'entryLong' | 'entryShort', ruleId: string) => {
    onChange({
      ...strategy,
      [side]: strategy[side].filter((r) => r.id !== ruleId),
      updatedAt: new Date().toISOString(),
    });
  };

  const updateRisk = (patch: Partial<RiskConfig>) => {
    onChange({
      ...strategy,
      risk: { ...strategy.risk, ...patch },
      updatedAt: new Date().toISOString(),
    });
  };

  const renderRuleList = (side: 'entryLong' | 'entryShort', title: string, accentLabel: string) => {
    const rules = strategy[side];
    return (
      <div className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-3.5">
          <div>
            <span className="text-xs font-medium text-slate-400">{accentLabel}</span>
            <h2 className="font-display text-base font-semibold text-slate-100">{title}</h2>
          </div>
          <button
            type="button"
            onClick={() => addRule(side)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Kondisi</span>
          </button>
        </div>

        {rules.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-800 p-6 text-center space-y-2">
            <p className="text-sm text-slate-400">Belum ada kondisi entry untuk sisi ini.</p>
            <button
              type="button"
              onClick={() => addRule(side)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600/20 text-blue-300 text-xs font-medium hover:bg-blue-600/30 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Buat Kondisi Pertama</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {rules.map((rule, idx) => (
              <div
                key={rule.id}
                className="rounded-lg bg-[#0B0F17] border border-slate-800 p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-slate-400">
                    Kondisi {idx + 1} {idx > 0 ? '· AND' : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeRule(side, rule.id)}
                    aria-label="Hapus kondisi"
                    className="p-1.5 rounded-md text-slate-500 hover:text-red-400 hover:bg-slate-800/70 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  {/* Left Indicator */}
                  <div className="sm:col-span-4 flex gap-2">
                    <select
                      value={rule.leftIndicator}
                      onChange={(e) =>
                        updateRule(side, rule.id, { leftIndicator: e.target.value as IndicatorType })
                      }
                      className="flex-1 h-9 rounded-md bg-[#111827] border border-slate-800 px-2.5 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                    >
                      {INDICATOR_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    {rule.leftIndicator !== 'PRICE_CLOSE' && (
                      <input
                        type="number"
                        min={1}
                        max={500}
                        value={rule.leftPeriod}
                        onChange={(e) =>
                          updateRule(side, rule.id, { leftPeriod: Math.max(1, Number(e.target.value) || 1) })
                        }
                        title="Periode"
                        className="w-16 h-9 rounded-md bg-[#111827] border border-slate-800 px-2 text-xs font-mono tabular-nums text-slate-100 text-center focus:outline-none focus:border-blue-500"
                      />
                    )}
                  </div>

                  {/* Operator */}
                  <div className="sm:col-span-3">
                    <select
                      value={rule.operator}
                      onChange={(e) =>
                        updateRule(side, rule.id, { operator: e.target.value as RuleOperator })
                      }
                      className="w-full h-9 rounded-md bg-[#111827] border border-slate-800 px-2.5 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                    >
                      {OPERATOR_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Right Mode + Operand */}
                  <div className="sm:col-span-5 flex gap-2">
                    <select
                      value={rule.rightMode}
                      onChange={(e) =>
                        updateRule(side, rule.id, { rightMode: e.target.value as 'INDICATOR' | 'VALUE' })
                      }
                      className="w-24 h-9 rounded-md bg-[#111827] border border-slate-800 px-2 text-xs text-slate-300 focus:outline-none focus:border-blue-500"
                    >
                      <option value="INDICATOR">Indikator</option>
                      <option value="VALUE">Nilai</option>
                    </select>

                    {rule.rightMode === 'INDICATOR' ? (
                      <>
                        <select
                          value={rule.rightIndicator}
                          onChange={(e) =>
                            updateRule(side, rule.id, {
                              rightIndicator: e.target.value as IndicatorType,
                            })
                          }
                          className="flex-1 h-9 rounded-md bg-[#111827] border border-slate-800 px-2.5 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                        >
                          {INDICATOR_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        {rule.rightIndicator !== 'PRICE_CLOSE' && (
                          <input
                            type="number"
                            min={1}
                            max={500}
                            value={rule.rightPeriod}
                            onChange={(e) =>
                              updateRule(side, rule.id, {
                                rightPeriod: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                            className="w-16 h-9 rounded-md bg-[#111827] border border-slate-800 px-2 text-xs font-mono tabular-nums text-slate-100 text-center focus:outline-none focus:border-blue-500"
                          />
                        )}
                      </>
                    ) : (
                      <input
                        type="number"
                        step="any"
                        value={rule.rightValue}
                        onChange={(e) =>
                          updateRule(side, rule.id, { rightValue: Number(e.target.value) || 0 })
                        }
                        className="flex-1 h-9 rounded-md bg-[#111827] border border-slate-800 px-3 text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-blue-500"
                      />
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-100">
            Visual Logic & Risk Builder
          </h1>
          <p className="text-sm text-slate-400">
            Ubah aturan sinyal indikator dan parameter risiko secara presisi, lalu sinkronkan ulang kode sumber EA.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onSyncCodeWithAi}
            disabled={isSyncingCode}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs font-medium text-slate-100 border border-slate-700 transition-colors whitespace-nowrap"
          >
            {isSyncingCode ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>{isSyncingCode ? 'Menyinkronkan...' : 'Sinkronkan Kode AI'}</span>
          </button>
          <button
            type="button"
            onClick={onRunBacktest}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white transition-colors whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Uji Backtest</span>
          </button>
        </div>
      </div>

      {/* Metadata & Pair Configuration */}
      <div className="bg-[#111827] border border-slate-800 rounded-xl p-5 grid grid-cols-1 md:grid-cols-12 gap-4">
        <div className="md:col-span-5">
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Nama Robot EA</label>
          <input
            type="text"
            value={strategy.name}
            onChange={(e) => onChange({ ...strategy, name: e.target.value })}
            className="w-full h-10 rounded-lg bg-[#0B0F17] border border-slate-800 px-3 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
          />
        </div>
        <div className="md:col-span-3">
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Pasangan</label>
          <select
            value={strategy.pair}
            onChange={(e) => onChange({ ...strategy, pair: e.target.value as ForexPair })}
            className="w-full h-10 rounded-lg bg-[#0B0F17] border border-slate-800 px-3 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
          >
            <option value="EURUSD">EUR/USD</option>
            <option value="XAUUSD">XAU/USD</option>
            <option value="GBPUSD">GBP/USD</option>
            <option value="USDJPY">USD/JPY</option>
            <option value="GBPJPY">GBP/JPY</option>
            <option value="AUDUSD">AUD/USD</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Timeframe</label>
          <select
            value={strategy.timeframe}
            onChange={(e) => onChange({ ...strategy, timeframe: e.target.value as Timeframe })}
            className="w-full h-10 rounded-lg bg-[#0B0F17] border border-slate-800 px-3 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
          >
            <option value="M5">M5</option>
            <option value="M15">M15</option>
            <option value="M30">M30</option>
            <option value="H1">H1</option>
            <option value="H4">H4</option>
            <option value="D1">D1</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Target Kode</label>
          <select
            value={strategy.platform}
            onChange={(e) => onChange({ ...strategy, platform: e.target.value as PlatformTarget })}
            className="w-full h-10 rounded-lg bg-[#0B0F17] border border-slate-800 px-3 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
          >
            <option value="MQL5">MQL5</option>
            <option value="MQL4">MQL4</option>
            <option value="PineScript">Pine Script</option>
          </select>
        </div>
      </div>

      {/* Entry Rules */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {renderRuleList('entryLong', 'Aturan Entry Buy (Long)', 'Sinyal Beli · Semua kondisi terpenuhi')}
        {renderRuleList('entryShort', 'Aturan Entry Sell (Short)', 'Sinyal Jual · Semua kondisi terpenuhi')}
      </div>

      {/* Risk & Session Panel */}
      <div className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-5">
        <div className="border-b border-slate-800 pb-3.5">
          <h2 className="font-display text-base font-semibold text-slate-100">
            Manajemen Risiko & Filter Eksekusi
          </h2>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Mode Lot</label>
            <select
              value={strategy.risk.lotMode}
              onChange={(e) => updateRisk({ lotMode: e.target.value as 'FIXED' | 'RISK_PERCENT' })}
              className="w-full h-10 rounded-lg bg-[#0B0F17] border border-slate-800 px-3 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
            >
              <option value="RISK_PERCENT">Risk % Balance</option>
              <option value="FIXED">Fixed Lot</option>
            </select>
          </div>

          {strategy.risk.lotMode === 'RISK_PERCENT' ? (
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Risiko (%)</label>
              <input
                type="number"
                step="0.1"
                min={0.1}
                max={10}
                value={strategy.risk.riskPercent}
                onChange={(e) => updateRisk({ riskPercent: Math.max(0.1, Number(e.target.value) || 0.5) })}
                className="w-full h-10 rounded-lg bg-[#0B0F17] border border-slate-800 px-3 text-sm font-mono tabular-nums text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Fixed Lot</label>
              <input
                type="number"
                step="0.01"
                min={0.01}
                max={100}
                value={strategy.risk.fixedLot}
                onChange={(e) => updateRisk({ fixedLot: Math.max(0.01, Number(e.target.value) || 0.01) })}
                className="w-full h-10 rounded-lg bg-[#0B0F17] border border-slate-800 px-3 text-sm font-mono tabular-nums text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Stop Loss (Pips)</label>
            <input
              type="number"
              min={5}
              max={1000}
              value={strategy.risk.stopLossPips}
              onChange={(e) => updateRisk({ stopLossPips: Math.max(5, Number(e.target.value) || 20) })}
              className="w-full h-10 rounded-lg bg-[#0B0F17] border border-slate-800 px-3 text-sm font-mono tabular-nums text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Take Profit (Pips)</label>
            <input
              type="number"
              min={5}
              max={2000}
              value={strategy.risk.takeProfitPips}
              onChange={(e) => updateRisk({ takeProfitPips: Math.max(5, Number(e.target.value) || 40) })}
              className="w-full h-10 rounded-lg bg-[#0B0F17] border border-slate-800 px-3 text-sm font-mono tabular-nums text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Trailing Stop (Pips)</label>
            <input
              type="number"
              min={0}
              max={500}
              value={strategy.risk.trailingStopPips}
              onChange={(e) => updateRisk({ trailingStopPips: Math.max(0, Number(e.target.value) || 0) })}
              className="w-full h-10 rounded-lg bg-[#0B0F17] border border-slate-800 px-3 text-sm font-mono tabular-nums text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Max Spread (Pts)</label>
            <input
              type="number"
              min={5}
              max={200}
              value={strategy.risk.maxSpreadPoints}
              onChange={(e) => updateRisk({ maxSpreadPoints: Math.max(5, Number(e.target.value) || 25) })}
              className="w-full h-10 rounded-lg bg-[#0B0F17] border border-slate-800 px-3 text-sm font-mono tabular-nums text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-800/80">
          <div className="flex flex-wrap items-center gap-5">
            <span className="text-xs font-medium text-slate-400">Filter Sesi Pasar (UTC):</span>
            <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={strategy.risk.useAsianSession}
                onChange={(e) => updateRisk({ useAsianSession: e.target.checked })}
                className="rounded border-slate-700 bg-[#0B0F17] text-blue-600 focus:ring-blue-500"
              />
              <span>Asia (00:00 - 08:00)</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={strategy.risk.useLondonSession}
                onChange={(e) => updateRisk({ useLondonSession: e.target.checked })}
                className="rounded border-slate-700 bg-[#0B0F17] text-blue-600 focus:ring-blue-500"
              />
              <span>London (07:00 - 16:00)</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={strategy.risk.useNewYorkSession}
                onChange={(e) => updateRisk({ useNewYorkSession: e.target.checked })}
                className="rounded border-slate-700 bg-[#0B0F17] text-blue-600 focus:ring-blue-500"
              />
              <span>New York (12:00 - 21:00)</span>
            </label>
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-400 font-mono tabular-nums">
            <span>Magic: {strategy.risk.magicNumber}</span>
            <span>R:R 1:{(strategy.risk.takeProfitPips / Math.max(1, strategy.risk.stopLossPips)).toFixed(2)}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
