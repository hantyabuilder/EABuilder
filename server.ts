import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: "1mb" }));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const GEMINI_MODELS = [
  { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen" },
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash Lite" },
];

const CLAUDE_MODELS = [
  { id: "claude-sonnet-4-20250514", label: "Claude Sonnet 4" },
  { id: "claude-3-7-sonnet-latest", label: "Claude 3.7 Sonnet" },
  { id: "claude-3-5-haiku-latest", label: "Claude 3.5 Haiku" },
];

function extractJsonString(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

async function callClaudeJson(params: {
  model: string;
  systemInstruction: string;
  userPrompt: string;
  schemaDescription: string;
}) {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error("ANTHROPIC_API_KEY belum dikonfigurasi di server.");
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const allowedModel = CLAUDE_MODELS.some((m) => m.id === params.model)
    ? params.model
    : CLAUDE_MODELS[0].id;

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: allowedModel,
      max_tokens: 4096,
      system: `${params.systemInstruction}\n\nWAJIB: Balas HANYA dengan objek JSON valid tanpa teks pengantar atau penutup, mengikuti skema berikut:\n${params.schemaDescription}`,
      messages: [{ role: "user", content: params.userPrompt }],
    }),
  });

  const payload = await response.json();
  if (!response.ok) {
    const msg = payload?.error?.message || `Anthropic API error (${response.status})`;
    const err = new Error(msg);
    (err as Error & { statusCode?: number }).statusCode = response.status;
    throw err;
  }

  const textBlock = Array.isArray(payload?.content)
    ? payload.content.find((b: { type?: string; text?: string }) => b.type === "text")?.text
    : "";
  if (!textBlock) {
    throw new Error("Claude tidak mengembalikan teks output.");
  }

  return JSON.parse(extractJsonString(textBlock));
}

function handleProviderError(res: express.Response, err: unknown, provider: string) {
  console.error(`${provider} API error:`, err);
  const statusCode = (err as { statusCode?: number })?.statusCode;
  const message =
    err instanceof Error ? err.message : "Terjadi kesalahan saat menghubungi layanan AI.";

  const status =
    statusCode ||
    (message.includes("PERMISSION_DENIED") ||
    message.includes("API_KEY_INVALID") ||
    message.includes("authentication_error")
      ? 401
      : message.includes("RESOURCE_EXHAUSTED") || message.includes("rate_limit")
      ? 429
      : 500);

  let hint = "Gagal memproses strategi dengan AI. Silakan coba lagi.";
  if (provider === "claude" && (status === 400 || status === 401)) {
    hint = "Tambahkan atau periksa ANTHROPIC_API_KEY di panel Settings > Secrets.";
  } else if (status === 401) {
    hint = "Periksa GEMINI_API_KEY di panel Settings > Secrets.";
  } else if (status === 429) {
    hint = "Kuota API tercapai. Coba beberapa saat lagi atau periksa paket kunci API Anda.";
  }

  res.status(status).json({ error: message, hint });
}

const RULE_SCHEMA = {
  type: "object",
  properties: {
    leftIndicator: {
      type: "string",
      enum: ["EMA", "SMA", "RSI", "MACD", "BB_UPPER", "BB_LOWER", "ATR", "PRICE_CLOSE"],
    },
    leftPeriod: { type: "integer" },
    operator: {
      type: "string",
      enum: ["CROSS_ABOVE", "CROSS_BELOW", "GREATER_THAN", "LESS_THAN"],
    },
    rightMode: { type: "string", enum: ["INDICATOR", "VALUE"] },
    rightIndicator: {
      type: "string",
      enum: ["EMA", "SMA", "RSI", "MACD", "BB_UPPER", "BB_LOWER", "ATR", "PRICE_CLOSE"],
    },
    rightPeriod: { type: "integer" },
    rightValue: { type: "number" },
  },
  required: [
    "leftIndicator",
    "leftPeriod",
    "operator",
    "rightMode",
    "rightIndicator",
    "rightPeriod",
    "rightValue",
  ],
};

const GENERATE_SCHEMA = {
  type: "object",
  properties: {
    name: { type: "string", description: "Nama singkat profesional untuk robot EA." },
    description: { type: "string", description: "Penjelasan ringkas mekanisme strategi dalam 1-2 kalimat." },
    aiSummary: { type: "string", description: "Catatan logika entry, exit, dan manajemen risiko untuk trader." },
    pair: {
      type: "string",
      enum: ["EURUSD", "XAUUSD", "GBPUSD", "USDJPY", "GBPJPY", "AUDUSD"],
    },
    timeframe: {
      type: "string",
      enum: ["M5", "M15", "M30", "H1", "H4", "D1"],
    },
    platform: {
      type: "string",
      enum: ["MQL5", "MQL4", "PineScript"],
    },
    entryLong: {
      type: "array",
      items: RULE_SCHEMA,
    },
    entryShort: {
      type: "array",
      items: RULE_SCHEMA,
    },
    risk: {
      type: "object",
      properties: {
        lotMode: { type: "string", enum: ["FIXED", "RISK_PERCENT"] },
        fixedLot: { type: "number" },
        riskPercent: { type: "number" },
        stopLossPips: { type: "integer" },
        takeProfitPips: { type: "integer" },
        trailingStopPips: { type: "integer" },
        breakEvenPips: { type: "integer" },
        maxOpenTrades: { type: "integer" },
        maxSpreadPoints: { type: "integer" },
        maxDailyDrawdownPct: { type: "number" },
        magicNumber: { type: "integer" },
        useLondonSession: { type: "boolean" },
        useNewYorkSession: { type: "boolean" },
        useAsianSession: { type: "boolean" },
      },
      required: [
        "lotMode",
        "fixedLot",
        "riskPercent",
        "stopLossPips",
        "takeProfitPips",
        "trailingStopPips",
        "breakEvenPips",
        "maxOpenTrades",
        "maxSpreadPoints",
        "maxDailyDrawdownPct",
        "magicNumber",
        "useLondonSession",
        "useNewYorkSession",
        "useAsianSession",
      ],
    },
    code: {
      type: "string",
      description: "Kode sumber lengkap EA dalam MQL5, MQL4, atau Pine Script v5.",
    },
  },
  required: [
    "name",
    "description",
    "aiSummary",
    "pair",
    "timeframe",
    "platform",
    "entryLong",
    "entryShort",
    "risk",
    "code",
  ],
};

app.get("/api/providers", (_req, res) => {
  res.json({
    gemini: {
      configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      models: GEMINI_MODELS,
    },
    claude: {
      configured: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
      models: CLAUDE_MODELS,
    },
  });
});

app.post("/api/robot/generate", async (req, res) => {
  const provider = req.body?.provider === "claude" ? "claude" : "gemini";
  const requestedModel = typeof req.body?.model === "string" ? req.body.model : "";

  try {
    const {
      prompt,
      platform = "MQL5",
      pair = "EURUSD",
      timeframe = "H1",
      riskProfile = "Moderat (1% Risk)",
      currentStrategy,
    } = req.body ?? {};

    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      res.status(400).json({ error: "Deskripsi strategi tidak boleh kosong." });
      return;
    }

    const systemInstruction = `Anda adalah arsitek algoritmik Forex Expert Advisor (EA) senior yang menguasai MQL5, MQL4, dan Pine Script v5 serta manajemen risiko institusional.
Tugas Anda:
1. Terjemahkan permintaan pengguna menjadi spesifikasi strategi trading Forex yang terstruktur, logis, bebas bug, dan realistis.
2. Buat kode sumber lengkap, bersih, terkomentar rapi dalam bahasa Indonesia/Inggris yang siap kompilasi untuk platform target (${platform}).
   - Untuk MQL5: gunakan #include <Trade\\Trade.mqh>, CTrade, handle indikator di OnInit(), IndicatorRelease() di OnDeinit(), CopyBuffer(), pengecekan bar baru (iTime), pengecekan spread, penghitungan lot dinamis/fixed, Stop Loss, Take Profit, dan Trailing Stop.
   - Untuk MQL4: gunakan #property strict, OrderSend(), pengecekan MarketInfo(Symbol(), MODE_SPREAD), OrderSelect() loop dengan MagicNumber, serta penanganan GetLastError().
   - Untuk PineScript: gunakan //@version=5, strategy(...), input.*, ta.*, strategy.entry, dan strategy.exit.
3. Isi entryLong dan entryShort minimal 1 hingga 3 aturan terstruktur yang kompatibel dengan engine indikator: EMA, SMA, RSI, MACD, BB_UPPER, BB_LOWER, ATR, PRICE_CLOSE.
4. Hindari strategi martingale berbahaya tanpa stop loss kecuali diminta secara eksplisit; selalu sertakan stop loss dan batas drawdown harian yang sehat.
5. Gunakan bahasa Indonesia yang profesional dan ringkas untuk field name, description, dan aiSummary.`;

    const contextText = currentStrategy
      ? `\nKonfigurasi saat ini sebagai referensi jika pengguna meminta modifikasi:\n${JSON.stringify({
          name: currentStrategy.name,
          pair: currentStrategy.pair,
          timeframe: currentStrategy.timeframe,
          platform: currentStrategy.platform,
          risk: currentStrategy.risk,
        })}`
      : "";

    const userPrompt = `Buat atau perbarui robot trading Forex berdasarkan instruksi berikut:
Permintaan Pengguna: "${prompt.trim()}"
Target Platform: ${platform}
Pasangan Mata Uang Preferensi: ${pair}
Timeframe Preferensi: ${timeframe}
Profil Risiko: ${riskProfile}${contextText}`;

    if (provider === "claude") {
      const parsed = await callClaudeJson({
        model: requestedModel,
        systemInstruction,
        userPrompt,
        schemaDescription: JSON.stringify(GENERATE_SCHEMA),
      });
      res.json(parsed);
      return;
    }

    const geminiModel = GEMINI_MODELS.some((m) => m.id === requestedModel)
      ? requestedModel
      : GEMINI_MODELS[0].id;

    const interaction = await ai.interactions.create({
      model: geminiModel,
      system_instruction: systemInstruction,
      input: userPrompt,
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: GENERATE_SCHEMA,
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: "AI tidak mengembalikan output." });
      return;
    }

    res.json(JSON.parse(raw));
  } catch (err) {
    handleProviderError(res, err, provider);
  }
});

app.post("/api/robot/sync-code", async (req, res) => {
  const provider = req.body?.provider === "claude" ? "claude" : "gemini";
  const requestedModel = typeof req.body?.model === "string" ? req.body.model : "";

  try {
    const { strategy } = req.body ?? {};
    if (!strategy) {
      res.status(400).json({ error: "Data strategi diperlukan." });
      return;
    }

    const systemInstruction = `Anda adalah compiler & generator kode MQL5, MQL4, dan Pine Script v5.
Konversi aturan visual strategi dan konfigurasi manajemen risiko menjadi kode sumber lengkap yang siap kompilasi sesuai platform target (${strategy.platform}).
Pastikan semua angka periode indikator, Stop Loss, Take Profit, Trailing Stop, Risk %, Max Spread, dan Magic Number di kode sama persis dengan parameter JSON yang diberikan.`;

    const userPrompt = `Hasilkan kode ${strategy.platform} lengkap untuk strategi berikut:\n${JSON.stringify({
      name: strategy.name,
      pair: strategy.pair,
      timeframe: strategy.timeframe,
      platform: strategy.platform,
      entryLong: strategy.entryLong,
      entryShort: strategy.entryShort,
      risk: strategy.risk,
    })}`;

    const schema = {
      type: "object",
      properties: {
        code: { type: "string" },
        aiSummary: { type: "string" },
      },
      required: ["code", "aiSummary"],
    };

    if (provider === "claude") {
      const parsed = await callClaudeJson({
        model: requestedModel,
        systemInstruction,
        userPrompt,
        schemaDescription: JSON.stringify(schema),
      });
      res.json(parsed);
      return;
    }

    const geminiModel = GEMINI_MODELS.some((m) => m.id === requestedModel)
      ? requestedModel
      : GEMINI_MODELS[0].id;

    const interaction = await ai.interactions.create({
      model: geminiModel,
      system_instruction: systemInstruction,
      input: userPrompt,
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema,
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: "AI tidak mengembalikan kode." });
      return;
    }

    res.json(JSON.parse(raw));
  } catch (err) {
    handleProviderError(res, err, provider);
  }
});

app.post("/api/robot/audit", async (req, res) => {
  const provider = req.body?.provider === "claude" ? "claude" : "gemini";
  const requestedModel = typeof req.body?.model === "string" ? req.body.model : "";

  try {
    const { strategy, backtest } = req.body ?? {};
    if (!strategy) {
      res.status(400).json({ error: "Data strategi diperlukan untuk audit." });
      return;
    }

    const systemInstruction = `Anda adalah auditor kuantitatif Forex dan manajemen risiko trading algoritmik.
Analisis aturan entry, manajemen risiko, kode EA, serta hasil simulasi backtest jika tersedia.
Berikan temuan objektif dalam bahasa Indonesia yang tajam dan praktis (bukan pujian generik). Periksa rasio Risk-to-Reward, potensi over-trading, kesesuaian spread/trailing stop dengan pasangan ${strategy.pair} dan timeframe ${strategy.timeframe}, serta kestabilan kode.`;

    const userPrompt = `Audit strategi berikut:\n${JSON.stringify({
      name: strategy.name,
      pair: strategy.pair,
      timeframe: strategy.timeframe,
      platform: strategy.platform,
      entryLong: strategy.entryLong,
      entryShort: strategy.entryShort,
      risk: strategy.risk,
      backtestMetrics: backtest
        ? {
            netProfitPct: backtest.netProfitPct,
            winRatePct: backtest.winRatePct,
            profitFactor: backtest.profitFactor,
            maxDrawdownPct: backtest.maxDrawdownPct,
            totalTrades: backtest.totalTrades,
          }
        : null,
      codeSnippet: (strategy.code || "").slice(0, 3500),
    })}`;

    const schema = {
      type: "object",
      properties: {
        overallSummary: { type: "string" },
        findings: {
          type: "array",
          items: {
            type: "object",
            properties: {
              severity: { type: "string", enum: ["KRITIS", "PERINGATAN", "OPTIMASI"] },
              title: { type: "string" },
              detail: { type: "string" },
              recommendation: { type: "string" },
            },
            required: ["severity", "title", "detail", "recommendation"],
          },
        },
        suggestedRiskPatch: {
          type: "object",
          properties: {
            stopLossPips: { type: "integer" },
            takeProfitPips: { type: "integer" },
            trailingStopPips: { type: "integer" },
            riskPercent: { type: "number" },
            maxSpreadPoints: { type: "integer" },
          },
        },
      },
      required: ["overallSummary", "findings"],
    };

    if (provider === "claude") {
      const parsed = await callClaudeJson({
        model: requestedModel,
        systemInstruction,
        userPrompt,
        schemaDescription: JSON.stringify(schema),
      });
      res.json(parsed);
      return;
    }

    const geminiModel = GEMINI_MODELS.some((m) => m.id === requestedModel)
      ? requestedModel
      : GEMINI_MODELS[0].id;

    const interaction = await ai.interactions.create({
      model: geminiModel,
      system_instruction: systemInstruction,
      input: userPrompt,
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema,
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: "AI gagal membuat laporan audit." });
      return;
    }

    res.json(JSON.parse(raw));
  } catch (err) {
    handleProviderError(res, err, provider);
  }
});

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`AlgoDesk FX server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
