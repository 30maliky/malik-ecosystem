import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { ecosystemServices } from "../../core/services";
import type { PersianVoice } from "./types";

let activeAudio: HTMLAudioElement | null = null;
let audioRequestId = 0;
let ttsIpcMissing = false;
const mobileTtsCache = new Map<string, string>();

export function sanitizeForTts(text: string): string {
  const firstPart = String(text || "").split("/")[0] ?? "";
  let clean = firstPart.replace(/ـ/g, "").trim();
  if (clean === "ه") clean = "است";
  return clean;
}

export function stopPersianAudio(): void {
  audioRequestId += 1;
  if (activeAudio) {
    activeAudio.pause();
    activeAudio = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

function playDataUrl(dataUrl: string, rate: number): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const audio = new Audio(dataUrl);
    audio.playbackRate = rate;
    activeAudio = audio;
    audio.onended = () => {
      if (activeAudio === audio) activeAudio = null;
      resolve(true);
    };
    audio.onerror = () => {
      if (activeAudio === audio) activeAudio = null;
      resolve(false);
    };
    audio.play().catch(() => {
      if (activeAudio === audio) activeAudio = null;
      resolve(false);
    });
  });
}

async function fetchMobilePersianTts(cleanText: string): Promise<string | null> {
  const cached = mobileTtsCache.get(cleanText);
  if (cached) return cached;

  try {
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=fa&q=${encodeURIComponent(
      cleanText.slice(0, 180)
    )}`;
    const res = await CapacitorHttp.get({
      url,
      responseType: "blob",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36"
      }
    });
    if (res.status >= 200 && res.status < 300 && typeof res.data === "string" && res.data.length > 64) {
      const dataUrl = res.data.startsWith("data:")
        ? res.data
        : `data:audio/mpeg;base64,${res.data.replace(/\s+/g, "")}`;
      if (mobileTtsCache.size >= 120) {
        const firstKey = mobileTtsCache.keys().next().value;
        if (firstKey) mobileTtsCache.delete(firstKey);
      }
      mobileTtsCache.set(cleanText, dataUrl);
      return dataUrl;
    }
  } catch {
    // Fall through to speechSynthesis
  }
  return null;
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

  if (activeAudio) {
    activeAudio.pause();
    activeAudio = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }

  // 1. Desktop Electron TTS IPC (Microsoft Edge Neural Persian TTS + local cache)
  if (!ttsIpcMissing && typeof window !== "undefined" && window.malikDesktop?.tts) {
    try {
      const res = await ecosystemServices.tts.synthesize(cleanText, voice);
      if (myId !== audioRequestId) return false;
      if (res.ok && res.dataUrl) {
        return await playDataUrl(res.dataUrl, rate);
      }
    } catch (err) {
      if (String(err).includes("No handler registered")) {
        ttsIpcMissing = true;
      }
      if (myId !== audioRequestId) return false;
    }
  }

  // 2. Native Mobile (CapacitorHttp MP3 Persian TTS — works on all Android devices without local fa-IR voice pack)
  if (Capacitor.isNativePlatform()) {
    const dataUrl = await fetchMobilePersianTts(cleanText);
    if (myId !== audioRequestId) return false;
    if (dataUrl) {
      const played = await playDataUrl(dataUrl, rate);
      if (played) return true;
    }
  }

  if (myId !== audioRequestId) return false;

  // 3. Offline fallback: Browser Web Speech API (fa-IR)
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
