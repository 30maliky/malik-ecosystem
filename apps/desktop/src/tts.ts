import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { app, ipcMain } from "electron";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

const ALLOWED_VOICES = new Set(["fa-IR-DilaraNeural", "fa-IR-FaridNeural"]);

function getAudioCacheDir(): string {
  const ecoRoot = path.join(app.getPath("documents"), "MalikEcosystem");
  const dir = path.join(ecoRoot, "hubs", "farsca", "audio-cache");
  const legacyDir = path.join(ecoRoot, "audio-cache", "farsca");
  try {
    if (fs.existsSync(legacyDir) && !fs.existsSync(dir)) {
      fs.mkdirSync(path.dirname(dir), { recursive: true });
      fs.renameSync(legacyDir, dir);
      const legacyRoot = path.join(ecoRoot, "audio-cache");
      if (fs.existsSync(legacyRoot) && fs.readdirSync(legacyRoot).length === 0) {
        fs.rmdirSync(legacyRoot);
      }
    }
  } catch {
    // ignore migration error
  }
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

async function synthesizeWithEdgeTts(text: string, voice: string): Promise<Buffer> {
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text);
    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  } finally {
    try {
      tts.close();
    } catch {
      // ignore close errors
    }
  }
}

async function synthesizeWithGoogleFallback(text: string): Promise<Buffer | null> {
  const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=fa&client=gtx&q=${encodeURIComponent(text)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(ttsUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
      },
      signal: controller.signal
    });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > 200 ? buf : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function registerTtsIpc(): void {
  ipcMain.handle(
    "tts:synthesize",
    async (_event, text: string, requestedVoice?: string): Promise<{ ok: boolean; dataUrl?: string; cached?: boolean; error?: string }> => {
      const clean = String(text ?? "").trim().slice(0, 220);
      if (!clean) {
        return { ok: false, error: "Metin boş." };
      }

      const voice = requestedVoice && ALLOWED_VOICES.has(requestedVoice)
        ? requestedVoice
        : "fa-IR-FaridNeural";

      const cacheDir = getAudioCacheDir();
      const hash = crypto.createHash("sha1").update(`edge-v2:${voice}:${clean}`).digest("hex");
      const cacheFile = path.join(cacheDir, `${hash}.mp3`);

      try {
        if (fs.existsSync(cacheFile) && fs.statSync(cacheFile).size > 200) {
          const buf = fs.readFileSync(cacheFile);
          return {
            ok: true,
            cached: true,
            dataUrl: `data:audio/mpeg;base64,${buf.toString("base64")}`
          };
        }
      } catch {
        // continue to synthesis
      }

      // Primary: Microsoft Edge Neural Persian TTS (Dilara / Farid)
      try {
        const buf = await synthesizeWithEdgeTts(clean, voice);
        if (buf.length > 200) {
          fs.writeFileSync(cacheFile, buf);
          return {
            ok: true,
            cached: false,
            dataUrl: `data:audio/mpeg;base64,${buf.toString("base64")}`
          };
        }
      } catch {
        // fallback to Google TTS
      }

      // Secondary fallback: Google Translate TTS
      const fallbackBuf = await synthesizeWithGoogleFallback(clean);
      if (fallbackBuf) {
        try {
          fs.writeFileSync(cacheFile, fallbackBuf);
        } catch {
          // ignore write errors
        }
        return {
          ok: true,
          cached: false,
          dataUrl: `data:audio/mpeg;base64,${fallbackBuf.toString("base64")}`
        };
      }

      return { ok: false, error: "TTS servisi yanıt vermedi." };
    }
  );

  ipcMain.handle("tts:cacheInfo", (): { count: number; dir: string } => {
    const dir = getAudioCacheDir();
    try {
      const count = fs.readdirSync(dir).filter((f) => f.endsWith(".mp3")).length;
      return { count, dir };
    } catch {
      return { count: 0, dir };
    }
  });

  ipcMain.handle("tts:clearCache", (): { ok: boolean; removed: number } => {
    const dir = getAudioCacheDir();
    let removed = 0;
    try {
      for (const f of fs.readdirSync(dir)) {
        if (f.endsWith(".mp3")) {
          fs.unlinkSync(path.join(dir, f));
          removed += 1;
        }
      }
      return { ok: true, removed };
    } catch {
      return { ok: false, removed };
    }
  });
}
