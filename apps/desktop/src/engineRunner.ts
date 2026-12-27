import { ipcMain } from "electron";
import type { EngineCallRequest, EngineCallResponse } from "@malik/shared";

const GOOGLE_SPEECH_URL = "https://www.google.com/speech-api/v2/recognize";
const CHROMIUM_PUBLIC_SPEECH_TOKEN = Buffer.from(
  "QUl6YVN5Qk90aTRtTS02eDlXRG5aSWpJZXlFVTIxT3BCWHFXQmd3",
  "base64"
).toString("ascii");
const MAX_WAV_BASE64_CHARS = 8 * 1024 * 1024;

function resolveSpeechClientKey(): string {
  const envKey = (
    process.env.MALIK_GOOGLE_SPEECH_KEY ||
    process.env.GOOGLE_SPEECH_CLIENT_KEY ||
    ""
  ).trim();
  return envKey || CHROMIUM_PUBLIC_SPEECH_TOKEN;
}

function parseWavPcm16(wavBytes: Buffer): { sampleRate: number; pcm: Buffer } | { error: string } {
  if (wavBytes.length < 44 || wavBytes.toString("ascii", 0, 4) !== "RIFF" || wavBytes.toString("ascii", 8, 12) !== "WAVE") {
    return { error: "Geçersiz WAV ses verisi." };
  }

  let sampleRate = 16000;
  let bitsPerSample = 16;
  let dataStart = -1;
  let dataSize = 0;

  let offset = 12;
  while (offset + 8 <= wavBytes.length) {
    const chunkId = wavBytes.toString("ascii", offset, offset + 4);
    const chunkSize = wavBytes.readUInt32LE(offset + 4);
    const bodyStart = offset + 8;

    if (chunkId === "fmt " && bodyStart + 16 <= wavBytes.length) {
      sampleRate = wavBytes.readUInt32LE(bodyStart + 4) || 16000;
      bitsPerSample = wavBytes.readUInt16LE(bodyStart + 14);
    } else if (chunkId === "data") {
      dataStart = bodyStart;
      dataSize = Math.min(chunkSize, wavBytes.length - bodyStart);
      break;
    }

    offset = bodyStart + chunkSize + (chunkSize % 2);
  }

  if (bitsPerSample !== 16) {
    return { error: "Desteklenmeyen WAV bit derinliği (16-bit PCM bekleniyor)." };
  }
  if (dataStart < 0 || dataSize <= 0) {
    return { error: "Ses kaydı boş, mikrofona konuşup tekrar dene." };
  }

  return {
    sampleRate,
    pcm: wavBytes.subarray(dataStart, dataStart + dataSize)
  };
}

async function handleSpeechRecognize(
  payload: Record<string, unknown>,
  timeoutMs: number
): Promise<EngineCallResponse> {
  const wavB64 = String(payload.wavBase64 ?? "").trim();
  const lang = String(payload.lang ?? "fa-IR").trim() || "fa-IR";

  if (!wavB64) {
    return { ok: false, error: "Ses verisi boş." };
  }
  if (wavB64.length > MAX_WAV_BASE64_CHARS) {
    return { ok: false, error: "Ses kaydı çok uzun; daha kısa bir kayıt ile tekrar dene." };
  }

  const parsedWav = parseWavPcm16(Buffer.from(wavB64, "base64"));
  if ("error" in parsedWav) {
    return { ok: false, error: parsedWav.error };
  }

  const url = new URL(GOOGLE_SPEECH_URL);
  url.searchParams.set("client", "chromium");
  url.searchParams.set("lang", lang);
  url.searchParams.set("key", resolveSpeechClientKey());

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch(url.toString(), {
      method: "POST",
      headers: { "Content-Type": `audio/l16; rate=${parsedWav.sampleRate}` },
      body: new Uint8Array(parsedWav.pcm),
      signal: controller.signal
    });
    if (!resp.ok) {
      return { ok: false, error: `Ses tanıma servisi yanıt vermedi (HTTP ${resp.status}).` };
    }

    const body = await resp.text();
    const alternatives: string[] = [];

    for (const rawLine of body.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      try {
        const parsed = JSON.parse(line) as {
          result?: Array<{ alternative?: Array<{ transcript?: string }> }>;
        };
        if (!Array.isArray(parsed.result)) continue;
        for (const res of parsed.result) {
          if (!Array.isArray(res?.alternative)) continue;
          for (const alt of res.alternative) {
            const tr = String(alt?.transcript ?? "").trim();
            if (tr && !alternatives.includes(tr)) {
              alternatives.push(tr);
            }
          }
        }
      } catch {
        // ignore non-JSON chunk lines
      }
    }

    if (alternatives.length === 0) {
      return { ok: false, error: "Ses algılanamadı, daha net söyleyip tekrar dene." };
    }

    return {
      ok: true,
      data: {
        transcript: alternatives[0],
        alternatives: alternatives.slice(0, 5)
      }
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.name === "AbortError"
          ? `Ses tanıma isteği zaman aşımına uğradı (${timeoutMs}ms).`
          : `Ses tanıma servisine ulaşılamadı: ${err instanceof Error ? err.message : String(err)}`
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function callPythonEngine(request: EngineCallRequest): Promise<EngineCallResponse> {
  const startedAt = Date.now();
  const rawTimeout = Number(request.timeoutMs ?? 20_000);
  const timeoutMs = Number.isFinite(rawTimeout)
    ? Math.max(1_000, Math.min(60_000, Math.round(rawTimeout)))
    : 20_000;
  const payload =
    request.payload && typeof request.payload === "object"
      ? (request.payload as Record<string, unknown>)
      : {};

  let result: EngineCallResponse;
  if (request.engine === "system" && request.action === "ping") {
    result = {
      ok: true,
      data: {
        pong: true,
        runtime: `node ${process.version}`,
        platform: process.platform,
        echo: payload
      }
    };
  } else if (request.engine === "speech" && request.action === "recognize") {
    result = await handleSpeechRecognize(payload, timeoutMs);
  } else {
    result = { ok: false, error: `Kayıtlı olmayan motor aksiyonu: ${request.engine}.${request.action}` };
  }

  return { ...result, durationMs: Date.now() - startedAt };
}

export function stopAllEngineProcesses(): void {
  // Pure in-process Node fetch engine — no child processes to clean up
}

export function registerEngineIpc(): void {
  ipcMain.handle("engine:health", async () => ({
    pythonAvailable: true,
    pythonCommand: `Node ${process.version} (Yerleşik)`,
    uvAvailable: false
  }));

  ipcMain.handle("engine:call", async (_event, request: EngineCallRequest) => {
    if (!request || typeof request.engine !== "string" || typeof request.action !== "string") {
      return { ok: false, error: "Geçersiz motor isteği." };
    }
    return callPythonEngine(request);
  });
}
