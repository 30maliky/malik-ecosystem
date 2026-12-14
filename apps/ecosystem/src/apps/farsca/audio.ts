import { ecosystemServices } from "../../core/services";
import type { PersianVoice } from "./types";

let activeAudio: HTMLAudioElement | null = null;
let activeAudioResolve: ((ok: boolean) => void) | null = null;
let audioRequestId = 0;
let ttsIpcMissing = false;
let audioIndexPromise: Promise<Record<string, string>> | null = null;

function resolveAudioAssetUrl(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, "");
  if (typeof window !== "undefined" && window.location.protocol === "file:") {
    return `./${clean}`;
  }
  return `/${clean}`;
}

function loadBundledAudioIndex(): Promise<Record<string, string>> {
  if (audioIndexPromise) return audioIndexPromise;
  audioIndexPromise = fetch(resolveAudioAssetUrl("offline-hubs/farsca/audio/index.json"), {
    cache: "no-cache"
  })
    .then((res) => (res.ok ? (res.json() as Promise<Record<string, string>>) : {}))
    .catch(() => ({}));
  return audioIndexPromise;
}

export function sanitizeForTts(text: string): string {
  const firstPart = String(text || "").split("/")[0] ?? "";
  let clean = firstPart.replace(/ـ/g, "").trim();
  if (clean === "ه") clean = "است";
  return clean;
}

function releaseActiveAudio(result: boolean): void {
  if (activeAudio) {
    activeAudio.onended = null;
    activeAudio.onerror = null;
    activeAudio.pause();
    activeAudio = null;
  }
  if (activeAudioResolve) {
    const res = activeAudioResolve;
    activeAudioResolve = null;
    res(result);
  }
}

export function stopPersianAudio(): void {
  audioRequestId += 1;
  releaseActiveAudio(false);
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

function playAudioSrc(src: string, rate: number): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    releaseActiveAudio(false);
    const audio = new Audio(src);
    audio.preload = "auto";
    audio.playbackRate = rate;
    activeAudio = audio;
    activeAudioResolve = resolve;
    const finish = (ok: boolean) => {
      if (activeAudio === audio) {
        activeAudio = null;
        activeAudioResolve = null;
      }
      resolve(ok);
    };
    audio.onended = () => finish(true);
    audio.onerror = () => finish(false);
    audio.play().catch(() => finish(false));
  });
}

export async function speakPersian(
  text: string,
  options?: {
    rate?: number;
    voice?: PersianVoice;
  }
): Promise<boolean> {
  const cleanText = sanitizeForTts(text);
  if (!cleanText) return false;

  const myId = ++audioRequestId;
  const rate = options?.rate ?? 1.0;
  const voice = options?.voice ?? "fa-IR-FaridNeural";

  releaseActiveAudio(false);
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }

  // 1. Desktop Electron TTS IPC (Microsoft Edge Neural Persian TTS — supports Farid & Dilara)
  if (!ttsIpcMissing && typeof window !== "undefined" && window.malikDesktop?.tts) {
    try {
      const res = await ecosystemServices.tts.synthesize(cleanText, voice);
      if (myId !== audioRequestId) return false;
      if (res.ok && res.dataUrl) {
        return await playAudioSrc(res.dataUrl, rate);
      }
    } catch (err) {
      if (String(err).includes("No handler registered")) {
        ttsIpcMissing = true;
      }
      if (myId !== audioRequestId) return false;
    }
  }

  // 2. Bundled offline Microsoft Edge Neural Persian MP3 clips (100% reliable on Mobile & Web)
  try {
    const idx = await loadBundledAudioIndex();
    if (myId !== audioRequestId) return false;
    const fileName = idx[cleanText];
    if (fileName) {
      const url = resolveAudioAssetUrl(`offline-hubs/farsca/audio/${encodeURIComponent(fileName)}`);
      const played = await playAudioSrc(url, rate);
      if (played) return true;
    }
  } catch {
    // Fall through to speechSynthesis
  }

  if (myId !== audioRequestId) return false;

  // 3. Last-resort fallback: Browser Web Speech API (fa-IR)
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    return await new Promise<boolean>((resolve) => {
      const utter = new SpeechSynthesisUtterance(cleanText);
      utter.lang = "fa-IR";
      utter.rate = rate;
      const voices = window.speechSynthesis.getVoices();
      const faVoice = voices.find((v) => v.lang.toLowerCase().startsWith("fa"));
      if (faVoice) utter.voice = faVoice;
      utter.onend = () => resolve(true);
      utter.onerror = () => resolve(false);
      window.speechSynthesis.speak(utter);
    });
  }

  return false;
}
