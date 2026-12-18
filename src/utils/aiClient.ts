import type {
  AiEngineConfig,
  BacktestResult,
  ForexPair,
  PlatformTarget,
  RobotAuditReport,
  RobotStrategy,
  Timeframe,
} from '../types/robot';

function validateLocalEndpointUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('URL server lokal tidak valid. Gunakan format seperti http://127.0.0.1:8080');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Endpoint lokal harus menggunakan protokol http:// atau https://');
  }

  const host = parsed.hostname.toLowerCase();
  const isLocalHost =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local') ||
    host.startsWith('192.168.') ||
    host.startsWith('10.');

  if (!isLocalHost) {
    throw new Error(
      'Endpoint AI lokal hanya diizinkan ke localhost, 127.0.0.1, atau jaringan lokal (.local / LAN).'
    );
  }

  return `${parsed.protocol}//${parsed.host}${parsed.pathname === '/' ? '' : parsed.pathname}`;
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced && fenced[1] ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  const jsonText = start !== -1 && end > start ? candidate.slice(start, end + 1) : candidate;
  return JSON.parse(jsonText);
}

async function callLocalLlamaCpp(params: {
  baseUrl: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
}): Promise<Record<string, unknown>> {
  const cleanBase = validateLocalEndpointUrl(params.baseUrl);
  const endpoint = `${cleanBase}/v1/chat/completions`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: params.model.trim() || 'local-model',
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: params.systemPrompt },
          { role: 'user', content: params.userPrompt },
        ],
      }),
    });
  } catch {
    throw new Error(
      `Tidak dapat terhubung ke server llama.cpp di ${cleanBase}. Pastikan llama-server berjalan dengan flag CORS/host lokal (contoh: llama-server -m model.gguf --port 8080).`
    );
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(
      `Server lokal merespons HTTP ${response.status}${errText ? `: ${errText.slice(0, 180)}` : ''}`
    );
  }

  const data = await response.json();
  const content: string | undefined = data?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('Server llama.cpp tidak mengembalikan konten pada choices[0].message.content.');
  }

  try {
    return extractJsonObject(content);
  } catch {
    throw new Error(
      'Model lokal mengembalikan format yang bukan JSON valid. Coba gunakan model coding (seperti Qwen2.5-Coder / Llama-3.1-Instruct) atau naikkan context length.'
    );
  }
}

export async function testLocalLlamaConnection(
  baseUrl: string
): Promise<{ ok: boolean; models: string[]; message: string }> {
  const cleanBase = validateLocalEndpointUrl(baseUrl);
  try {
    const res = await fetch(`${cleanBase}/v1/models`, { method: 'GET' });
    if (!res.ok) {
      return {
        ok: false,
        models: [],
        message: `Server merespons status ${res.status}. Periksa endpoint ${cleanBase}/v1/models.`,
      };
    }
    const json = await res.json().catch(() => ({}));
    const models = Array.isArray(json?.data)
      ? json.data.map((m: { id?: string }) => m.id).filter(Boolean)
      : [];
    return {
      ok: true,
      models,
      message:
        models.length > 0
          ? `Terhubung ke server lokal (${models.length} model terdeteksi).`
          : `Terhubung ke ${cleanBase}.`,
    };
  } catch {
    return {
      ok: false,
      models: [],
      message: `Gagal menjangkau ${cleanBase}. Pastikan llama-server aktif di komputer Anda.`,
    };
  }
}

export async function generateRobotWithEngine(
  engine: AiEngineConfig,
  params: {
    prompt: string;
    platform: PlatformTarget;
    pair: ForexPair;
    timeframe: Timeframe;
    riskProfile: string;
    currentStrategy: RobotStrategy;
  }
) {
  if (engine.provider === 'llama_cpp') {
    const systemPrompt = `Anda adalah arsitek algoritmik Forex Expert Advisor (EA) untuk ${params.platform}.
Balas HANYA dengan 1 objek JSON valid (tanpa teks lain) berisi field:
{
  "name": "string",
  "description": "string",
  "aiSummary": "string",
  "pair": "EURUSD" | "XAUUSD" | "GBPUSD" | "USDJPY" | "GBPJPY" | "AUDUSD",
  "timeframe": "M5" | "M15" | "M30" | "H1" | "H4" | "D1",
  "platform": "MQL5" | "MQL4" | "PineScript",
  "entryLong": [{ "leftIndicator": "EMA"|"SMA"|"RSI"|"MACD"|"BB_UPPER"|"BB_LOWER"|"ATR"|"PRICE_CLOSE", "leftPeriod": number, "operator": "CROSS_ABOVE"|"CROSS_BELOW"|"GREATER_THAN"|"LESS_THAN", "rightMode": "INDICATOR"|"VALUE", "rightIndicator": "EMA"|"SMA"|"RSI"|"MACD"|"BB_UPPER"|"BB_LOWER"|"ATR"|"PRICE_CLOSE", "rightPeriod": number, "rightValue": number }],
  "entryShort": [ ...same structure... ],
  "risk": { "lotMode": "FIXED"|"RISK_PERCENT", "fixedLot": number, "riskPercent": number, "stopLossPips": number, "takeProfitPips": number, "trailingStopPips": number, "breakEvenPips": number, "maxOpenTrades": number, "maxSpreadPoints": number, "maxDailyDrawdownPct": number, "magicNumber": number, "useLondonSession": boolean, "useNewYorkSession": boolean, "useAsianSession": boolean },
  "code": "string kode sumber lengkap"
}`;

    const userPrompt = `Instruksi: ${params.prompt}
Platform: ${params.platform}, Pair: ${params.pair}, Timeframe: ${params.timeframe}, Profil Risiko: ${params.riskProfile}.`;

    return callLocalLlamaCpp({
      baseUrl: engine.localBaseUrl,
      model: engine.model,
      systemPrompt,
      userPrompt,
    });
  }

  const resp = await fetch('/api/robot/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...params,
      provider: engine.provider,
      model: engine.model,
    }),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.hint ? `${data.error} — ${data.hint}` : data.error || 'Gagal membuat robot AI.');
  }
  return data;
}

export async function syncCodeWithEngine(engine: AiEngineConfig, strategy: RobotStrategy) {
  if (engine.provider === 'llama_cpp') {
    const systemPrompt = `Anda adalah compiler MQL5, MQL4, dan Pine Script v5.
Balas HANYA dengan 1 objek JSON valid: { "code": "string kode lengkap", "aiSummary": "ringkasan singkat" }.`;
    const userPrompt = `Hasilkan kode ${strategy.platform} lengkap sesuai parameter strategi berikut:\n${JSON.stringify({
      name: strategy.name,
      pair: strategy.pair,
      timeframe: strategy.timeframe,
      platform: strategy.platform,
      entryLong: strategy.entryLong,
      entryShort: strategy.entryShort,
      risk: strategy.risk,
    })}`;

    return callLocalLlamaCpp({
      baseUrl: engine.localBaseUrl,
      model: engine.model,
      systemPrompt,
      userPrompt,
    });
  }

  const resp = await fetch('/api/robot/sync-code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      strategy,
      provider: engine.provider,
      model: engine.model,
    }),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.hint ? `${data.error} — ${data.hint}` : data.error || 'Gagal menyinkronkan kode.');
  }
  return data;
}

export async function auditStrategyWithEngine(
  engine: AiEngineConfig,
  strategy: RobotStrategy,
  backtest: BacktestResult
): Promise<RobotAuditReport> {
  if (engine.provider === 'llama_cpp') {
    const systemPrompt = `Anda adalah auditor kuantitatif Forex. Balas HANYA dengan 1 objek JSON valid:
{
  "overallSummary": "string",
  "findings": [{ "severity": "KRITIS"|"PERINGATAN"|"OPTIMASI", "title": "string", "detail": "string", "recommendation": "string" }],
  "suggestedRiskPatch": { "stopLossPips": number, "takeProfitPips": number, "trailingStopPips": number, "riskPercent": number, "maxSpreadPoints": number }
}`;

    const userPrompt = `Audit strategi:\n${JSON.stringify({
      name: strategy.name,
      pair: strategy.pair,
      timeframe: strategy.timeframe,
      risk: strategy.risk,
      backtestMetrics: {
        netProfitPct: backtest.netProfitPct,
        winRatePct: backtest.winRatePct,
        profitFactor: backtest.profitFactor,
        maxDrawdownPct: backtest.maxDrawdownPct,
        totalTrades: backtest.totalTrades,
      },
    })}`;

    const res = await callLocalLlamaCpp({
      baseUrl: engine.localBaseUrl,
      model: engine.model,
      systemPrompt,
      userPrompt,
    });
    return res as unknown as RobotAuditReport;
  }

  const resp = await fetch('/api/robot/audit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      strategy,
      backtest,
      provider: engine.provider,
      model: engine.model,
    }),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.hint ? `${data.error} — ${data.hint}` : data.error || 'Gagal menjalankan audit AI.');
  }
  return data;
}
