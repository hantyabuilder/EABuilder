import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Play, ShieldAlert, TrendingUp } from 'lucide-react';
import type { AiEngineConfig, BacktestResult, RiskConfig, RobotAuditReport, RobotStrategy } from '../types/robot';
import { auditStrategyWithEngine } from '../utils/aiClient';

interface BacktestViewProps {
  strategy: RobotStrategy;
  aiEngine: AiEngineConfig;
  result: BacktestResult;
  initialBalance: number;
  candleCount: number;
  seedOffset: number;
  onParamsChange: (params: { initialBalance: number; candleCount: number; seedOffset: number }) => void;
  onApplyRiskPatch: (patch: Partial<RiskConfig>) => void;
}

export const BacktestView: React.FC<BacktestViewProps> = ({
  strategy,
  aiEngine,
  result,
  initialBalance,
  candleCount,
  seedOffset,
  onParamsChange,
  onApplyRiskPatch,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditReport, setAuditReport] = useState<RobotAuditReport | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [tradeFilter, setTradeFilter] = useState<'ALL' | 'WIN' | 'LOSS'>('ALL');

  const chartData = useMemo(() => {
    const pts = result.equityCurve;
    if (pts.length === 0) return null;
    const width = 880;
    const height = 240;
    const padX = 12;
    const padY = 18;

    const minVal = Math.min(...pts.map((p) => Math.min(p.equity, p.balance)), initialBalance * 0.97);
    const maxVal = Math.max(...pts.map((p) => Math.max(p.equity, p.balance)), initialBalance * 1.03);
    const range = Math.max(1, maxVal - minVal);

    const toX = (idx: number) =>
      padX + (idx / Math.max(1, pts.length - 1)) * (width - padX * 2);
    const toY = (val: number) =>
      height - padY - ((val - minVal) / range) * (height - padY * 2);

    const equityPath = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p.equity).toFixed(1)}`)
      .join(' ');

    const balancePath = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p.balance).toFixed(1)}`)
      .join(' ');

    const areaPath = `${equityPath} L ${toX(pts.length - 1).toFixed(1)} ${(height - padY).toFixed(1)} L ${toX(0).toFixed(1)} ${(height - padY).toFixed(1)} Z`;

    const baselineY = toY(initialBalance);

    return { width, height, pts, equityPath, balancePath, areaPath, baselineY, toX, toY };
  }, [result.equityCurve, initialBalance]);

  const filteredTrades = useMemo(() => {
    if (tradeFilter === 'WIN') return result.trades.filter((t) => t.pnl > 0);
    if (tradeFilter === 'LOSS') return result.trades.filter((t) => t.pnl <= 0);
    return result.trades;
  }, [result.trades, tradeFilter]);

  const handleAudit = async () => {
    setIsAuditing(true);
    setAuditError(null);
    try {
      const data = await auditStrategyWithEngine(aiEngine, strategy, result);
      setAuditReport(data);
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : 'Gagal menghubungi layanan audit AI.');
    } finally {
      setIsAuditing(false);
    }
  };

  const activePoint =
    hoverIdx !== null && chartData && chartData.pts[hoverIdx]
      ? chartData.pts[hoverIdx]
      : chartData?.pts[chartData.pts.length - 1];

  return (
    <div className="space-y-6">
      {/* Header + Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-100">
            Simulasi & Backtest Strategi
          </h1>
          <p className="text-sm text-slate-400">
            Eksekusi bar-by-bar untuk {strategy.pair} ({strategy.timeframe}) dengan kalkulasi spread, SL/TP, break-even, dan trailing stop.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <select
            value={initialBalance}
            onChange={(e) =>
              onParamsChange({
                initialBalance: Number(e.target.value),
                candleCount,
                seedOffset,
              })
            }
            aria-label="Modal Awal"
            className="h-9 rounded-lg bg-[#111827] border border-slate-800 px-3 text-xs font-mono text-slate-200 focus:outline-none focus:border-blue-500"
          >
            <option value={1000}>Modal $1,000</option>
            <option value={5000}>Modal $5,000</option>
            <option value={10000}>Modal $10,000</option>
            <option value={50000}>Modal $50,000</option>
          </select>

          <select
            value={candleCount}
            onChange={(e) =>
              onParamsChange({
                initialBalance,
                candleCount: Number(e.target.value),
                seedOffset,
              })
            }
            aria-label="Jumlah Bar"
            className="h-9 rounded-lg bg-[#111827] border border-slate-800 px-3 text-xs font-mono text-slate-200 focus:outline-none focus:border-blue-500"
          >
            <option value={400}>400 Bar</option>
            <option value={600}>600 Bar</option>
            <option value={1000}>1,000 Bar</option>
            <option value={1500}>1,500 Bar</option>
          </select>

          <button
            type="button"
            onClick={() =>
              onParamsChange({
                initialBalance,
                candleCount,
                seedOffset: seedOffset + 1,
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-100 transition-colors whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Skenario Pasar Baru</span>
          </button>

          <button
            type="button"
            onClick={handleAudit}
            disabled={isAuditing}
            className="inline-flex items-center gap-1.5 px-4 h-9 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-medium text-white transition-colors whitespace-nowrap"
          >
            {isAuditing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ShieldAlert className="w-3.5 h-3.5" />
            )}
            <span>{isAuditing ? 'Mengaudit...' : 'Audit Risiko AI'}</span>
          </button>
        </div>
      </div>

      {/* 4-Column Tabular KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-4 space-y-1">
          <span className="text-xs text-slate-400 block">Net Profit</span>
          <div className="flex items-baseline justify-between gap-2">
            <span
              className={`font-mono tabular-nums text-xl font-semibold ${
                result.netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {result.netProfit >= 0 ? '+' : '-'}${Math.abs(result.netProfit).toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </span>
            <span
              className={`font-mono tabular-nums text-xs ${
                result.netProfitPct >= 0 ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {result.netProfitPct >= 0 ? '+' : ''}{result.netProfitPct}%
            </span>
          </div>
          <span className="text-xs text-slate-500 font-mono tabular-nums block">
            Saldo Akhir: ${result.finalBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </span>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-xl p-4 space-y-1">
          <span className="text-xs text-slate-400 block">Win Rate</span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono tabular-nums text-xl font-semibold text-slate-100">
              {result.winRatePct}%
            </span>
            <span className="font-mono tabular-nums text-xs text-slate-400">
              {result.totalTrades} trade
            </span>
          </div>
          <span className="text-xs text-slate-500 font-mono tabular-nums block">
            {result.winningTrades} menang · {result.losingTrades} kalah
          </span>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-xl p-4 space-y-1">
          <span className="text-xs text-slate-400 block">Profit Factor</span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono tabular-nums text-xl font-semibold text-slate-100">
              {result.profitFactor.toFixed(2)}
            </span>
            <span className="font-mono tabular-nums text-xs text-slate-400">
              Sharpe {result.sharpeRatio.toFixed(2)}
            </span>
          </div>
          <span className="text-xs text-slate-500 font-mono tabular-nums block">
            Avg +${result.avgWinUsd} / -${result.avgLossUsd}
          </span>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-xl p-4 space-y-1">
          <span className="text-xs text-slate-400 block">Max Drawdown</span>
          <div className="flex items-baseline justify-between gap-2">
            <span
              className={`font-mono tabular-nums text-xl font-semibold ${
                result.maxDrawdownPct <= 10
                  ? 'text-slate-100'
                  : result.maxDrawdownPct <= 20
                  ? 'text-amber-400'
                  : 'text-red-400'
              }`}
            >
              -{result.maxDrawdownPct}%
            </span>
            <span className="font-mono tabular-nums text-xs text-slate-400">
              -${result.maxDrawdownUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </span>
          </div>
          <span className="text-xs text-slate-500 block">
            Batas Harian: {strategy.risk.maxDailyDrawdownPct}%
          </span>
        </div>
      </div>

      {/* Equity Curve Chart */}
      <div className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              Kurva Ekuitas & Saldo
            </h2>
            <p className="text-xs text-slate-400">
              Arahkan kursor pada grafik untuk membaca nilai ekuitas dan drawdown per bar.
            </p>
          </div>
          {activePoint && (
            <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-slate-300">
              <span className="text-slate-400">{activePoint.time}</span>
              <span>Ekuitas: ${activePoint.equity.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
              <span className="text-amber-400">DD: -{activePoint.drawdownPct}%</span>
            </div>
          )}
        </div>

        {chartData ? (
          <div className="w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${chartData.width} ${chartData.height}`}
              className="w-full h-60 select-none"
              onMouseLeave={() => setHoverIdx(null)}
            >
              <defs>
                <linearGradient id="eqFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Baseline Initial Balance */}
              <line
                x1={12}
                x2={chartData.width - 12}
                y1={chartData.baselineY}
                y2={chartData.baselineY}
                stroke="rgba(148,163,184,0.22)"
                strokeDasharray="4 4"
                strokeWidth="1"
              />

              <path d={chartData.areaPath} fill="url(#eqFill)" />
              <path
                d={chartData.balancePath}
                fill="none"
                stroke="rgba(148,163,184,0.45)"
                strokeWidth="1.25"
              />
              <path
                d={chartData.equityPath}
                fill="none"
                stroke="#3B82F6"
                strokeWidth="2"
                strokeLinejoin="round"
              />

              {/* Hover Vertical Line */}
              {hoverIdx !== null && chartData.pts[hoverIdx] && (
                <g>
                  <line
                    x1={chartData.toX(hoverIdx)}
                    x2={chartData.toX(hoverIdx)}
                    y1={10}
                    y2={chartData.height - 10}
                    stroke="rgba(148,163,184,0.4)"
                    strokeWidth="1"
                  />
                  <circle
                    cx={chartData.toX(hoverIdx)}
                    cy={chartData.toY(chartData.pts[hoverIdx].equity)}
                    r="4"
                    fill="#3B82F6"
                    stroke="#0B0F17"
                    strokeWidth="2"
                  />
                </g>
              )}

              {/* Invisible interactive overlay */}
              <rect
                x={0}
                y={0}
                width={chartData.width}
                height={chartData.height}
                fill="transparent"
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const relX = (e.clientX - rect.left) / rect.width;
                  const idx = Math.max(
                    0,
                    Math.min(chartData.pts.length - 1, Math.round(relX * (chartData.pts.length - 1)))
                  );
                  setHoverIdx(idx);
                }}
              />
            </svg>
          </div>
        ) : (
          <div className="h-52 flex items-center justify-center text-sm text-slate-500">
            Tidak ada data ekuitas untuk dirender.
          </div>
        )}
      </div>

      {/* AI Risk Audit Report */}
      {auditError && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/25 p-4 text-sm text-red-200">
          {auditError}
        </div>
      )}

      {auditReport && (
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-800 pb-3.5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                Laporan Audit Kuantitatif AI
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">{auditReport.overallSummary}</p>
            </div>
            {auditReport.suggestedRiskPatch && (
              <button
                type="button"
                onClick={() => onApplyRiskPatch(auditReport.suggestedRiskPatch!)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
              >
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Terapkan Saran Parameter Risiko</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {auditReport.findings.map((f, idx) => (
              <div
                key={idx}
                className="rounded-lg bg-[#0B0F17] border border-slate-800 p-4 space-y-2"
              >
                <div className="flex items-center gap-2 text-xs font-medium">
                  {f.severity === 'KRITIS' ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                  ) : f.severity === 'PERINGATAN' ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  )}
                  <span
                    className={
                      f.severity === 'KRITIS'
                        ? 'text-red-400'
                        : f.severity === 'PERINGATAN'
                        ? 'text-amber-400'
                        : 'text-emerald-400'
                    }
                  >
                    {f.severity}
                  </span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="text-slate-100">{f.title}</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{f.detail}</p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Rekomendasi: {f.recommendation}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Trade History Ledger */}
      <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-b border-slate-800">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              Riwayat Transaksi Simulasi
            </h2>
            <p className="text-xs text-slate-400">
              Menampilkan {filteredTrades.length} dari {result.trades.length} eksekusi posisi
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#0B0F17] rounded-lg border border-slate-800">
            <button
              type="button"
              onClick={() => setTradeFilter('ALL')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tradeFilter === 'ALL'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Semua
            </button>
            <button
              type="button"
              onClick={() => setTradeFilter('WIN')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tradeFilter === 'WIN'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Profit
            </button>
            <button
              type="button"
              onClick={() => setTradeFilter('LOSS')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tradeFilter === 'LOSS'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Loss
            </button>
          </div>
        </div>

        {filteredTrades.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            Tidak ada transaksi yang dipicu oleh kombinasi aturan saat ini. Coba longgarkan filter indikator di Visual Builder.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-96">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#0B0F17] border-b border-slate-800 sticky top-0">
                <tr className="text-xs font-medium text-slate-400">
                  <th className="py-2.5 px-4">#</th>
                  <th className="py-2.5 px-4">Arah</th>
                  <th className="py-2.5 px-4">Waktu Masuk</th>
                  <th className="py-2.5 px-4">Waktu Keluar</th>
                  <th className="py-2.5 px-4 text-right">Harga Masuk</th>
                  <th className="py-2.5 px-4 text-right">Harga Keluar</th>
                  <th className="py-2.5 px-4 text-right">Lot</th>
                  <th className="py-2.5 px-4 text-right">Pips</th>
                  <th className="py-2.5 px-4 text-right">PnL ($)</th>
                  <th className="py-2.5 px-4">Alasan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-xs">
                {filteredTrades.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-800/35 transition-colors">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-400">{t.id}</td>
                    <td
                      className={`py-2.5 px-4 font-medium ${
                        t.type === 'BUY' ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {t.type}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-300 whitespace-nowrap">
                      {t.entryTime}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                      {t.exitTime}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-200">
                      {t.entryPrice}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-200">
                      {t.exitPrice}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-300">
                      {t.lots.toFixed(2)}
                    </td>
                    <td
                      className={`py-2.5 px-4 font-mono tabular-nums text-right ${
                        t.pips >= 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {t.pips >= 0 ? '+' : ''}{t.pips.toFixed(1)}
                    </td>
                    <td
                      className={`py-2.5 px-4 font-mono tabular-nums text-right font-medium ${
                        t.pnl >= 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {t.pnl >= 0 ? '+' : '-'}${Math.abs(t.pnl).toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-400">{t.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
