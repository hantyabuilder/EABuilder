import React, { useState } from 'react';
import { Check, Copy, Download, Loader2, RefreshCw } from 'lucide-react';
import type { PlatformTarget, RobotStrategy } from '../types/robot';

interface CodeExportViewProps {
  strategy: RobotStrategy;
  isSyncingCode: boolean;
  onChangePlatformAndSync: (platform: PlatformTarget) => Promise<void>;
  onCodeEdit: (code: string) => void;
}

export const CodeExportView: React.FC<CodeExportViewProps> = ({
  strategy,
  isSyncingCode,
  onChangePlatformAndSync,
  onCodeEdit,
}) => {
  const [copied, setCopied] = useState(false);

  const fileExt =
    strategy.platform === 'MQL5'
      ? 'mq5'
      : strategy.platform === 'MQL4'
      ? 'mq4'
      : 'pine';

  const safeFilename = `${strategy.name.replace(/[^a-zA-Z0-9_-]+/g, '_')}.${fileExt}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(strategy.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleDownload = () => {
    const blob = new Blob([strategy.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeFilename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const lines = strategy.code.split('\n');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-100">
            Kode Sumber & Ekspor EA
          </h1>
          <p className="text-sm text-slate-400">
            Salin atau unduh file {safeFilename} untuk MetaEditor (MT4/MT5) atau TradingView Pine Editor.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-[#111827] border border-slate-800 rounded-lg">
            {(['MQL5', 'MQL4', 'PineScript'] as PlatformTarget[]).map((plat) => (
              <button
                key={plat}
                type="button"
                disabled={isSyncingCode}
                onClick={() => onChangePlatformAndSync(plat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  strategy.platform === plat
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {plat === 'PineScript' ? 'Pine v5' : plat}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-100 transition-colors whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Tersalin' : 'Salin Kode'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-4 h-9 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh .{fileExt}</span>
          </button>
        </div>
      </div>

      {/* Editor Container */}
      <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-[#0B0F17]">
          <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
            <span>{safeFilename}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{lines.length} baris</span>
          </div>
          <button
            type="button"
            disabled={isSyncingCode}
            onClick={() => onChangePlatformAndSync(strategy.platform)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300 disabled:opacity-50 transition-colors"
          >
            {isSyncingCode ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>{isSyncingCode ? 'Mengompilasi ulang via AI...' : 'Generate Ulang dari Aturan Visual'}</span>
          </button>
        </div>

        <div className="relative grid grid-cols-[52px_1fr] bg-[#0B0F17] max-h-[600px] overflow-auto">
          <div
            aria-hidden="true"
            className="py-4 px-2 text-right font-mono text-xs leading-6 text-slate-600 select-none border-r border-slate-800/70 bg-[#0B0F17]"
          >
            {lines.map((_, idx) => (
              <div key={idx}>{idx + 1}</div>
            ))}
          </div>
          <textarea
            value={strategy.code}
            onChange={(e) => onCodeEdit(e.target.value)}
            spellCheck={false}
            className="w-full min-h-[480px] p-4 bg-transparent font-mono text-xs leading-6 text-slate-200 focus:outline-none resize-none whitespace-pre"
          />
        </div>
      </div>

      {/* Deployment Guide */}
      <div className="bg-[#111827] border border-slate-800 rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="space-y-1">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            01. Instalasi MetaTrader
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Buka MetaTrader → File → Open Data Folder → MQL5/Experts (atau MQL4/Experts), tempel file .{fileExt}, lalu tekan Compile (F7) di MetaEditor.
          </p>
        </div>
        <div className="space-y-1">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            02. Uji Strategy Tester
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Selalu jalankan backtest data tick historis broker Anda pada akun demo minimal 2 minggu sebelum mengaktifkan akun live.
          </p>
        </div>
        <div className="space-y-1">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            03. Pengaturan VPS & Spread
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Pastikan tombol Algo Trading aktif dan sesuaikan batas Max Spread ({strategy.risk.maxSpreadPoints} points) dengan kondisi spread broker Anda.
          </p>
        </div>
      </div>
    </div>
  );
};
