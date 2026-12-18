import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  Cpu,
  LineChart,
  Loader2,
  PlugZap,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  AiEngineConfig,
  AiProviderId,
  ForexPair,
  PlatformTarget,
  RobotStrategy,
  ServerProviderStatus,
  Timeframe,
} from '../types/robot';
import { testLocalLlamaConnection } from '../utils/aiClient';

interface AiStudioViewProps {
  strategy: RobotStrategy;
  aiEngine: AiEngineConfig;
  providerStatus: ServerProviderStatus;
  isGenerating: boolean;
  errorMessage: string | null;
  onAiEngineChange: (next: AiEngineConfig) => void;
  onGenerate: (params: {
    prompt: string;
    platform: PlatformTarget;
    pair: ForexPair;
    timeframe: Timeframe;
    riskProfile: string;
  }) => Promise<void>;
  onNavigate: (tab: 'builder' | 'backtest' | 'code') => void;
}

const PROMPT_TEMPLATES = [
  {
    label: 'Scalper EMA + RSI XAUUSD',
    pair: 'XAUUSD' as ForexPair,
    timeframe: 'M15' as Timeframe,
    platform: 'MQL5' as PlatformTarget,
    prompt:
      'Buatkan robot scalping XAUUSD timeframe M15 menggunakan persilangan EMA 12 dan EMA 34 dengan filter RSI 14 di atas 55 untuk Buy dan di bawah 45 untuk Sell. Gunakan risiko 1% per trade, SL 45 pips, TP 90 pips, trailing stop 25 pips, dan aktif hanya saat sesi London dan New York.',
  },
  {
    label: 'Mean Reversion Bollinger',
    pair: 'EURUSD' as ForexPair,
    timeframe: 'M30' as Timeframe,
    platform: 'MQL4' as PlatformTarget,
    prompt:
      'Buatkan EA mean reversion untuk EURUSD M30 yang entry Buy saat harga penutupan di bawah Bollinger Bands Lower 20 dan RSI 14 di bawah 30, serta Sell saat harga di atas Bollinger Bands Upper 20 dan RSI 14 di atas 70. SL 30 pips, TP 55 pips, lot tetap 0.10.',
  },
  {
    label: 'Swing SMA 200 + MACD',
    pair: 'GBPUSD' as ForexPair,
    timeframe: 'H4' as Timeframe,
    platform: 'PineScript' as PlatformTarget,
    prompt:
      'Buatkan strategi swing GBPUSD H4 di Pine Script v5 yang mengikuti tren jangka panjang SMA 200 dengan konfirmasi momentum MACD di atas nol untuk Buy dan di bawah nol untuk Sell. Risiko 1.5% per posisi dengan R:R 1:2.5 dan break-even otomatis.',
  },
  {
    label: 'Breakout USDJPY Sesi Tokyo-London',
    pair: 'USDJPY' as ForexPair,
    timeframe: 'H1' as Timeframe,
    platform: 'MQL5' as PlatformTarget,
    prompt:
      'Rancang robot trend momentum USDJPY H1 dengan EMA 21 menembus EMA 55 serta konfirmasi harga di atas SMA 100. Terapkan proteksi spread maksimal 20 points, SL 35 pips, TP 80 pips, dan batas drawdown harian maksimal 3%.',
  },
];

const RISK_PROFILES = [
  'Konservatif (0.5% Risk)',
  'Moderat (1.0% Risk)',
  'Agresif (2.0% Risk)',
  'Lot Tetap (0.10 Lot)',
];

export const AiStudioView: React.FC<AiStudioViewProps> = ({
  strategy,
  aiEngine,
  providerStatus,
  isGenerating,
  errorMessage,
  onAiEngineChange,
  onGenerate,
  onNavigate,
}) => {
  const [prompt, setPrompt] = useState(
    'Buatkan robot trading EURUSD H1 berbasis persilangan EMA 20 dan EMA 50 dengan filter konfirmasi RSI 14, risiko 1% per transaksi, Stop Loss 35 pips, Take Profit 75 pips, dan trailing stop 25 pips.'
  );
  const [platform, setPlatform] = useState<PlatformTarget>(strategy.platform);
  const [pair, setPair] = useState<ForexPair>(strategy.pair);
  const [timeframe, setTimeframe] = useState<Timeframe>(strategy.timeframe);
  const [riskProfile, setRiskProfile] = useState<string>('Moderat (1.0% Risk)');

  const [testingLocal, setTestingLocal] = useState(false);
  const [localCheckResult, setLocalCheckResult] = useState<{
    ok: boolean;
    models: string[];
    message: string;
  } | null>(null);

  const handleProviderSelect = (provider: AiProviderId) => {
    setLocalCheckResult(null);
    if (provider === 'gemini') {
      onAiEngineChange({
        ...aiEngine,
        provider: 'gemini',
        model: providerStatus.gemini.models[0]?.id || 'gemini-4-hydrogen',
      });
    } else if (provider === 'claude') {
      onAiEngineChange({
        ...aiEngine,
        provider: 'claude',
        model: providerStatus.claude.models[0]?.id || 'claude-sonnet-4-20250514',
      });
    } else {
      onAiEngineChange({
        ...aiEngine,
        provider: 'llama_cpp',
        model: aiEngine.provider === 'llama_cpp' ? aiEngine.model : 'qwen2.5-coder-7b-instruct',
      });
    }
  };

  const handleTestLocal = async () => {
    setTestingLocal(true);
    try {
      const res = await testLocalLlamaConnection(aiEngine.localBaseUrl);
      setLocalCheckResult(res);
      if (res.ok && res.models.length > 0) {
        onAiEngineChange({ ...aiEngine, model: res.models[0] });
      }
    } catch (err) {
      setLocalCheckResult({
        ok: false,
        models: [],
        message: err instanceof Error ? err.message : 'Gagal memeriksa endpoint lokal.',
      });
    } finally {
      setTestingLocal(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || isGenerating) return;
    await onGenerate({ prompt, platform, pair, timeframe, riskProfile });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 border-b border-slate-800 pb-5">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-100 text-balance">
          Arsitek Robot Forex AI
        </h1>
        <p className="text-sm text-slate-400 max-w-3xl">
          Pilih mesin AI online (Gemini atau Claude) maupun AI lokal (llama.cpp), lalu jelaskan logika entry dan manajemen risiko untuk menghasilkan Expert Advisor siap kompilasi.
        </p>
      </div>

      {/* AI Engine Selector Panel */}
      <div className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Mesin AI Generator
            </h2>
            <p className="text-xs text-slate-400">
              Digunakan untuk penyusunan strategi, sinkronisasi kode, dan audit risiko.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-lg self-start">
            <button
              type="button"
              onClick={() => handleProviderSelect('gemini')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                aiEngine.provider === 'gemini'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Gemini (Online)
            </button>
            <button
              type="button"
              onClick={() => handleProviderSelect('claude')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                aiEngine.provider === 'claude'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Claude (Online)
            </button>
            <button
              type="button"
              onClick={() => handleProviderSelect('llama_cpp')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                aiEngine.provider === 'llama_cpp'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Lokal (llama.cpp)
            </button>
          </div>
        </div>

        {aiEngine.provider === 'gemini' && (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center pt-3 border-t border-slate-800/80">
            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Model Gemini</label>
              <select
                value={aiEngine.model}
                onChange={(e) => onAiEngineChange({ ...aiEngine, model: e.target.value })}
                className="w-full h-9 rounded-lg bg-[#0B0F17] border border-slate-800 px-3 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
              >
                {providerStatus.gemini.models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-7 text-xs text-slate-400 leading-relaxed pt-4 sm:pt-5">
              {providerStatus.gemini.configured
                ? 'Terhubung melalui server backend. Mendukung skema JSON terstruktur untuk MQL4, MQL5, dan Pine Script.'
                : 'GEMINI_API_KEY belum terdeteksi di server. Atur di panel Settings > Secrets.'}
            </div>
          </div>
        )}

        {aiEngine.provider === 'claude' && (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center pt-3 border-t border-slate-800/80">
            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Model Claude (Anthropic)
              </label>
              <select
                value={aiEngine.model}
                onChange={(e) => onAiEngineChange({ ...aiEngine, model: e.target.value })}
                className="w-full h-9 rounded-lg bg-[#0B0F17] border border-slate-800 px-3 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
              >
                {providerStatus.claude.models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-7 text-xs leading-relaxed pt-4 sm:pt-5">
              {providerStatus.claude.configured ? (
                <span className="text-slate-300">
                  Kunci Anthropic aktif di server. Siap menghasilkan kode EA Forex dengan Claude.
                </span>
              ) : (
                <span className="text-amber-300">
                  ANTHROPIC_API_KEY belum disetel di server. Tambahkan variabel ANTHROPIC_API_KEY pada panel Settings &gt; Secrets untuk menggunakan Claude.
                </span>
              )}
            </div>
          </div>
        )}

        {aiEngine.provider === 'llama_cpp' && (
          <div className="space-y-3 pt-3 border-t border-slate-800/80">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-5">
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Endpoint Server Lokal (OpenAI-Compatible)
                </label>
                <input
                  type="url"
                  value={aiEngine.localBaseUrl}
                  onChange={(e) =>
                    onAiEngineChange({ ...aiEngine, localBaseUrl: e.target.value })
                  }
                  placeholder="http://127.0.0.1:8080"
                  className="w-full h-9 rounded-lg bg-[#0B0F17] border border-slate-800 px-3 text-xs font-mono text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="md:col-span-4">
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Nama Model Lokal
                </label>
                <input
                  type="text"
                  value={aiEngine.model}
                  onChange={(e) => onAiEngineChange({ ...aiEngine, model: e.target.value })}
                  placeholder="qwen2.5-coder-7b-instruct"
                  className="w-full h-9 rounded-lg bg-[#0B0F17] border border-slate-800 px-3 text-xs font-mono text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="md:col-span-3">
                <button
                  type="button"
                  onClick={handleTestLocal}
                  disabled={testingLocal}
                  className="w-full h-9 inline-flex items-center justify-center gap-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-100 transition-colors whitespace-nowrap"
                >
                  {testingLocal ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <PlugZap className="w-3.5 h-3.5" />
                  )}
                  <span>{testingLocal ? 'Memeriksa...' : 'Uji Koneksi'}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <div className="flex flex-wrap items-center gap-2">
                <span>Preset Port:</span>
                <button
                  type="button"
                  onClick={() =>
                    onAiEngineChange({ ...aiEngine, localBaseUrl: 'http://127.0.0.1:8080' })
                  }
                  className="px-2 py-1 rounded bg-slate-800/70 hover:bg-slate-800 text-slate-300 font-mono text-[11px]"
                >
                  llama.cpp (:8080)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAiEngineChange({ ...aiEngine, localBaseUrl: 'http://127.0.0.1:11434' })
                  }
                  className="px-2 py-1 rounded bg-slate-800/70 hover:bg-slate-800 text-slate-300 font-mono text-[11px]"
                >
                  Ollama (:11434)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAiEngineChange({ ...aiEngine, localBaseUrl: 'http://127.0.0.1:1234' })
                  }
                  className="px-2 py-1 rounded bg-slate-800/70 hover:bg-slate-800 text-slate-300 font-mono text-[11px]"
                >
                  LM Studio (:1234)
                </button>
              </div>
              <span className="font-mono text-[11px] text-slate-500">
                llama-server -m model.gguf --port 8080
              </span>
            </div>

            {localCheckResult && (
              <div
                className={`rounded-lg px-3.5 py-2.5 text-xs border flex items-center gap-2 ${
                  localCheckResult.ok
                    ? 'bg-emerald-950/25 border-emerald-500/30 text-emerald-300'
                    : 'bg-amber-950/25 border-amber-500/30 text-amber-300'
                }`}
              >
                {localCheckResult.ok && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                <span>{localCheckResult.message}</span>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Prompt Architect Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-5"
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="strategy-prompt" className="text-sm font-medium text-slate-200">
                Instruksi Strategi Robot
              </label>
              <span className="text-xs text-slate-400">Bahasa Indonesia / Inggris</span>
            </div>
            <textarea
              id="strategy-prompt"
              rows={5}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Contoh: Buatkan robot scalping XAUUSD M15 memakai EMA 20/50 crossover, filter RSI 14, SL 40 pips, TP 80 pips, dan aktif hanya di sesi London..."
              className="w-full rounded-lg bg-[#0B0F17] border border-slate-800 px-3.5 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 transition-colors resize-y"
            />
          </div>

          {/* Quick-start Templates */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-400 block">
              Template Strategi Cepat
            </span>
            <div className="flex flex-wrap gap-2">
              {PROMPT_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => {
                    setPrompt(tpl.prompt);
                    setPair(tpl.pair);
                    setTimeframe(tpl.timeframe);
                    setPlatform(tpl.platform);
                  }}
                  className="px-3 py-1.5 text-xs font-medium rounded-md bg-slate-800/70 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700/70 transition-colors whitespace-nowrap shrink-0"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          {/* Parameter Selectors */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Platform</label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as PlatformTarget)}
                className="w-full h-10 rounded-lg bg-[#0B0F17] border border-slate-800 px-3 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value="MQL5">MQL5 (MT5)</option>
                <option value="MQL4">MQL4 (MT4)</option>
                <option value="PineScript">Pine Script v5</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Pasangan</label>
              <select
                value={pair}
                onChange={(e) => setPair(e.target.value as ForexPair)}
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

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Timeframe</label>
              <select
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value as Timeframe)}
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

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Profil Risiko</label>
              <select
                value={riskProfile}
                onChange={(e) => setRiskProfile(e.target.value)}
                className="w-full h-10 rounded-lg bg-[#0B0F17] border border-slate-800 px-3 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              >
                {RISK_PROFILES.map((rp) => (
                  <option key={rp} value={rp}>
                    {rp}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {errorMessage && (
            <div className="rounded-lg border border-red-500/40 bg-red-950/30 px-4 py-3 text-sm text-red-200">
              {errorMessage}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-800/80">
            <span className="text-xs text-slate-400 font-mono">
              Mesin: {aiEngine.provider === 'llama_cpp' ? 'llama.cpp Lokal' : aiEngine.provider === 'claude' ? 'Claude' : 'Gemini'} · {aiEngine.model}
            </span>
            <button
              type="submit"
              disabled={isGenerating || !prompt.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menyusun Robot AI...</span>
                </>
              ) : (
                <>
                  <Cpu className="w-4 h-4" />
                  <span>Bangun Robot Sekarang</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Right: Active Strategy Blueprint Summary */}
        <div className="lg:col-span-5 bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span>{strategy.pair}</span>
              <span aria-hidden="true">·</span>
              <span>{strategy.timeframe}</span>
              <span aria-hidden="true">·</span>
              <span>{strategy.platform}</span>
            </div>
            <h2 className="font-display text-lg font-semibold text-slate-100">
              {strategy.name}
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">{strategy.description}</p>
          </div>

          {strategy.aiSummary && (
            <div className="rounded-lg bg-[#0B0F17] border border-slate-800 p-3.5 space-y-1">
              <span className="text-xs font-medium text-slate-300 block">
                Ringkasan Arsitektur AI
              </span>
              <p className="text-xs text-slate-400 leading-relaxed">{strategy.aiSummary}</p>
            </div>
          )}

          {/* Compact Key Metrics Table */}
          <div className="border-t border-slate-800 pt-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Aturan Entry Buy</span>
              <span className="font-mono tabular-nums text-slate-200">
                {strategy.entryLong.length} kondisi
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Aturan Entry Sell</span>
              <span className="font-mono tabular-nums text-slate-200">
                {strategy.entryShort.length} kondisi
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Stop Loss / Take Profit</span>
              <span className="font-mono tabular-nums text-slate-200">
                {strategy.risk.stopLossPips} / {strategy.risk.takeProfitPips} pips
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Ukuran Lot</span>
              <span className="font-mono tabular-nums text-slate-200">
                {strategy.risk.lotMode === 'FIXED'
                  ? `${strategy.risk.fixedLot} Lot Tetap`
                  : `${strategy.risk.riskPercent}% Balance`}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Trailing / Drawdown Maks</span>
              <span className="font-mono tabular-nums text-slate-200">
                {strategy.risk.trailingStopPips} pips · {strategy.risk.maxDailyDrawdownPct}%
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => onNavigate('builder')}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-slate-800/70 hover:bg-slate-800 border border-slate-700/70 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Edit Aturan</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('backtest')}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-slate-800/70 hover:bg-slate-800 border border-slate-700/70 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
            >
              <LineChart className="w-3.5 h-3.5" />
              <span>Backtest</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('code')}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-blue-600/15 hover:bg-blue-600/25 border border-blue-500/30 text-xs font-medium text-blue-300 transition-colors whitespace-nowrap"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Lihat Kode</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
