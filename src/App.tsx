import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  Code2,
  Cpu,
  LineChart,
  Menu,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { STARTER_PRESETS } from './data/presets';
import type {
  AiEngineConfig,
  ForexPair,
  PlatformTarget,
  RiskConfig,
  RobotStrategy,
  ServerProviderStatus,
  Timeframe,
} from './types/robot';
import { runBacktest } from './utils/backtester';
import { generateRobotWithEngine, syncCodeWithEngine } from './utils/aiClient';
import { AiStudioView } from './components/AiStudioView';
import { VisualBuilderView } from './components/VisualBuilderView';
import { BacktestView } from './components/BacktestView';
import { CodeExportView } from './components/CodeExportView';

type ActiveTab = 'studio' | 'builder' | 'backtest' | 'code';

const STORAGE_KEY = 'algodesk_fx_strategies_v1';
const ENGINE_STORAGE_KEY = 'algodesk_fx_ai_engine_v1';

const DEFAULT_PROVIDER_STATUS: ServerProviderStatus = {
  gemini: {
    configured: true,
    models: [
      { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
      { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite' },
    ],
  },
  claude: {
    configured: false,
    models: [
      { id: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4' },
      { id: 'claude-3-7-sonnet-latest', label: 'Claude 3.7 Sonnet' },
      { id: 'claude-3-5-haiku-latest', label: 'Claude 3.5 Haiku' },
    ],
  },
};

export default function App() {
  const [strategies, setStrategies] = useState<RobotStrategy[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return STARTER_PRESETS;
  });

  const [aiEngine, setAiEngine] = useState<AiEngineConfig>(() => {
    try {
      const saved = localStorage.getItem(ENGINE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.provider) return parsed;
      }
    } catch {
      // ignore
    }
    return {
      provider: 'gemini',
      model: 'gemini-4-hydrogen',
      localBaseUrl: 'http://127.0.0.1:8080',
    };
  });

  const [providerStatus, setProviderStatus] = useState<ServerProviderStatus>(DEFAULT_PROVIDER_STATUS);
  const [activeId, setActiveId] = useState<string>(() => strategies[0]?.id || STARTER_PRESETS[0].id);
  const [activeTab, setActiveTab] = useState<ActiveTab>('studio');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [isSyncingCode, setIsSyncingCode] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const [backtestParams, setBacktestParams] = useState({
    initialBalance: 10000,
    candleCount: 600,
    seedOffset: 1,
  });

  useEffect(() => {
    fetch('/api/providers')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.gemini && data?.claude) {
          setProviderStatus(data);
        }
      })
      .catch(() => {
        // Keep defaults if offline
      });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(strategies));
    } catch {
      // ignore storage quota errors
    }
  }, [strategies]);

  useEffect(() => {
    try {
      localStorage.setItem(ENGINE_STORAGE_KEY, JSON.stringify(aiEngine));
    } catch {
      // ignore
    }
  }, [aiEngine]);

  const activeStrategy = useMemo(
    () => strategies.find((s) => s.id === activeId) ?? strategies[0] ?? STARTER_PRESETS[0],
    [strategies, activeId]
  );

  const backtestResult = useMemo(
    () => runBacktest(activeStrategy, backtestParams),
    [activeStrategy, backtestParams]
  );

  const updateActiveStrategy = (updated: RobotStrategy) => {
    setStrategies((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  };

  const handleSaveSnapshot = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(strategies));
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 1800);
    } catch {
      setErrorMessage('Gagal menyimpan strategi ke penyimpanan browser.');
    }
  };

  const handleCreateBlankStrategy = () => {
    const id = `robot-${Date.now()}`;
    const blank: RobotStrategy = {
      ...STARTER_PRESETS[0],
      id,
      name: `Strategi Kustom ${strategies.length + 1}`,
      description: 'Strategi Forex kustom baru. Gunakan AI Studio atau Visual Builder untuk mengatur aturan.',
      updatedAt: new Date().toISOString(),
    };
    setStrategies((prev) => [blank, ...prev]);
    setActiveId(id);
    setActiveTab('studio');
    setMobileMenuOpen(false);
  };

  const handleDeleteStrategy = (id: string) => {
    if (strategies.length <= 1) return;
    const remaining = strategies.filter((s) => s.id !== id);
    setStrategies(remaining);
    if (activeId === id && remaining[0]) {
      setActiveId(remaining[0].id);
    }
  };

  const handleGenerateRobot = async (params: {
    prompt: string;
    platform: PlatformTarget;
    pair: ForexPair;
    timeframe: Timeframe;
    riskProfile: string;
  }) => {
    setIsGenerating(true);
    setErrorMessage(null);
    try {
      const data = await generateRobotWithEngine(aiEngine, {
        ...params,
        currentStrategy: activeStrategy,
      });

      const newId = `ai-${Date.now()}`;
      const withRuleIds = (rules: unknown, prefix: string) =>
        (Array.isArray(rules) ? rules : []).map((r, i) => ({
          ...(r as Record<string, unknown>),
          id: `${prefix}-${Date.now()}-${i}`,
        }));

      const generatedStrategy: RobotStrategy = {
        id: newId,
        name: (data.name as string) || 'Robot AI Kustom',
        description: (data.description as string) || params.prompt,
        aiSummary: (data.aiSummary as string) || '',
        pair: (data.pair as ForexPair) || params.pair,
        timeframe: (data.timeframe as Timeframe) || params.timeframe,
        platform: (data.platform as PlatformTarget) || params.platform,
        entryLong: withRuleIds(data.entryLong, 'long') as RobotStrategy['entryLong'],
        entryShort: withRuleIds(data.entryShort, 'short') as RobotStrategy['entryShort'],
        risk: (data.risk as RiskConfig) || activeStrategy.risk,
        code: (data.code as string) || '',
        updatedAt: new Date().toISOString(),
      };

      setStrategies((prev) => [generatedStrategy, ...prev]);
      setActiveId(newId);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menghasilkan robot AI.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSyncCode = async (targetPlatform?: PlatformTarget) => {
    const strategyToSync = targetPlatform
      ? { ...activeStrategy, platform: targetPlatform }
      : activeStrategy;

    if (targetPlatform && targetPlatform !== activeStrategy.platform) {
      updateActiveStrategy(strategyToSync);
    }

    setIsSyncingCode(true);
    setErrorMessage(null);
    try {
      const data = await syncCodeWithEngine(aiEngine, strategyToSync);
      updateActiveStrategy({
        ...strategyToSync,
        code: (data.code as string) || strategyToSync.code,
        aiSummary: (data.aiSummary as string) || strategyToSync.aiSummary,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal menyinkronkan kode dengan AI.');
    } finally {
      setIsSyncingCode(false);
    }
  };

  const handleApplyRiskPatch = (patch: Partial<RiskConfig>) => {
    updateActiveStrategy({
      ...activeStrategy,
      risk: { ...activeStrategy.risk, ...patch },
      updatedAt: new Date().toISOString(),
    });
  };

  const navItems: { id: ActiveTab; label: string; icon: typeof Cpu }[] = [
    { id: 'studio', label: 'AI Robot Studio', icon: Cpu },
    { id: 'builder', label: 'Visual Builder', icon: SlidersHorizontal },
    { id: 'backtest', label: 'Simulasi Backtest', icon: LineChart },
    { id: 'code', label: 'Kode & Ekspor', icon: Code2 },
  ];

  const engineLabel =
    aiEngine.provider === 'llama_cpp'
      ? 'llama.cpp Lokal'
      : aiEngine.provider === 'claude'
      ? 'Claude'
      : 'Gemini';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0D131F] border-r border-slate-800/90">
      {/* Brand */}
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-800/90 shrink-0">
        <span className="font-display text-base font-bold tracking-tight text-slate-100 whitespace-nowrap">
          AlgoDesk FX
        </span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-md text-slate-400 hover:text-white"
          aria-label="Tutup navigasi"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary Navigation */}
      <nav className="p-3 space-y-1 border-b border-slate-800/90">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-blue-600/15 text-blue-400 border border-blue-500/25'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 border border-transparent'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Saved Robots Library */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        <div className="flex items-center justify-between px-2 pt-1 pb-1">
          <span className="text-xs font-medium text-slate-400">Daftar Robot EA</span>
          <button
            type="button"
            onClick={handleCreateBlankStrategy}
            title="Buat robot baru"
            className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="space-y-1">
          {strategies.map((item) => {
            const isSelected = item.id === activeStrategy.id;
            return (
              <div
                key={item.id}
                className={`group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 border transition-colors ${
                  isSelected
                    ? 'bg-slate-800/75 border-slate-700 text-slate-100'
                    : 'bg-transparent border-transparent text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveId(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className="flex-1 text-left min-w-0"
                >
                  <div className="text-xs font-medium truncate">{item.name}</div>
                  <div className="text-[11px] text-slate-500 font-mono truncate">
                    {item.pair} · {item.timeframe} · {item.platform}
                  </div>
                </button>
                {strategies.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteStrategy(item.id)}
                    aria-label={`Hapus ${item.name}`}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-500 hover:text-red-400 transition-opacity shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer note */}
      <div className="p-4 border-t border-slate-800/90 text-[11px] text-slate-500 leading-relaxed">
        Mesin aktif: {engineLabel}. Uji di akun demo sebelum live.
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] h-full z-10">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on Left, Primary Actions on Right */}
        <header className="h-14 px-4 sm:px-6 border-b border-slate-800/90 bg-[#0B0F17]/95 backdrop-blur-sm sticky top-0 z-30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              aria-label="Buka menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <span className="text-slate-400 whitespace-nowrap hidden sm:inline">Strategi</span>
              <span className="text-slate-600 hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-medium text-slate-100 truncate">{activeStrategy.name}</span>
              <span className="text-slate-600 hidden md:inline" aria-hidden="true">·</span>
              <span className="text-xs font-mono text-slate-400 hidden md:inline whitespace-nowrap">
                {activeStrategy.pair} · {activeStrategy.timeframe} · {activeStrategy.platform}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleSaveSnapshot}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              {savedNotice ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Tersimpan</span>
                </>
              ) : (
                <>
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>Simpan</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('code')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Ekspor EA</span>
            </button>
          </div>
        </header>

        {/* Viewport Workspace */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1360px] w-full mx-auto">
          {errorMessage && activeTab !== 'studio' && (
            <div className="mb-6 rounded-lg border border-red-500/40 bg-red-950/30 px-4 py-3 text-sm text-red-200 flex items-center justify-between gap-4">
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                className="text-xs text-red-300 hover:text-white shrink-0"
              >
                Tutup
              </button>
            </div>
          )}

          {activeTab === 'studio' && (
            <AiStudioView
              strategy={activeStrategy}
              aiEngine={aiEngine}
              providerStatus={providerStatus}
              isGenerating={isGenerating}
              errorMessage={errorMessage}
              onAiEngineChange={setAiEngine}
              onGenerate={handleGenerateRobot}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'builder' && (
            <VisualBuilderView
              strategy={activeStrategy}
              isSyncingCode={isSyncingCode}
              onChange={updateActiveStrategy}
              onSyncCodeWithAi={() => handleSyncCode()}
              onRunBacktest={() => setActiveTab('backtest')}
            />
          )}

          {activeTab === 'backtest' && (
            <BacktestView
              strategy={activeStrategy}
              aiEngine={aiEngine}
              result={backtestResult}
              initialBalance={backtestParams.initialBalance}
              candleCount={backtestParams.candleCount}
              seedOffset={backtestParams.seedOffset}
              onParamsChange={setBacktestParams}
              onApplyRiskPatch={handleApplyRiskPatch}
            />
          )}

          {activeTab === 'code' && (
            <CodeExportView
              strategy={activeStrategy}
              isSyncingCode={isSyncingCode}
              onChangePlatformAndSync={(plat) => handleSyncCode(plat)}
              onCodeEdit={(code) =>
                updateActiveStrategy({
                  ...activeStrategy,
                  code,
                  updatedAt: new Date().toISOString(),
                })
              }
            />
          )}
        </main>
      </div>
    </div>
  );
}
