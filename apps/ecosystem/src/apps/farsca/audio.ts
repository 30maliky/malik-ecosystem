import { ecosystemServices } from "../../core/services";
import type { PersianVoice } from "./types";

let activeAudio: HTMLAudioElement | null = null;
let activeAudioResolve: ((ok: boolean) => void) | null = null;
let audioRequestId = 0;
let ttsIpcMissing = false;

export function sanitizeForTts(text: string): string {
  const firstPart = String(text || "").split("/")[0] ?? "";
  return firstPart.replace(/ـ/g, "").trim();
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

  // 1. Native TTS service (Desktop Electron Edge Neural TTS & Android NativeTts + persistent disk cache)
  if (!ttsIpcMissing) {
    try {
      const res = await ecosystemServices.tts.synthesize(cleanText, voice);
      if (myId !== audioRequestId) return false;
      if (res.ok && res.dataUrl) {
        const played = await playAudioSrc(res.dataUrl, rate);
        if (played) return true;
      }
    } catch (err) {
      if (String(err).includes("No handler registered")) {
        ttsIpcMissing = true;
      }
      if (myId !== audioRequestId) return false;
    }
  }

  if (myId !== audioRequestId) return false;

  // 2. Fallback: Browser Web Speech API (fa-IR)
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    return await new Promise<boolean>((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (activeAudioResolve === done) activeAudioResolve = null;
        resolve(ok);
      };
      activeAudioResolve = done;
      const utter = new SpeechSynthesisUtterance(cleanText);
      utter.lang = "fa-IR";
      utter.rate = rate;
      const voices = window.speechSynthesis.getVoices();
      const faVoice = voices.find((v) => v.lang.toLowerCase().startsWith("fa"));
      if (faVoice) utter.voice = faVoice;
      utter.onend = () => done(true);
      utter.onerror = () => done(false);
      window.speechSynthesis.speak(utter);
    });
  }

  return false;
}
