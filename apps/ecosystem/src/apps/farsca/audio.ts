import { ecosystemServices } from "../../core/services";
import type { PersianVoice } from "./types";

let activeAudio: HTMLAudioElement | null = null;
let audioRequestId = 0;
let ttsIpcMissing = false;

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

  // Primary: Native Electron TTS IPC (cached MP3 + Microsoft Edge Neural Persian TTS + Google fallback)
  if (!ttsIpcMissing) {
    try {
      const res = await ecosystemServices.tts.synthesize(cleanText, voice);
      if (myId !== audioRequestId) return false;
      if (res.ok && res.dataUrl) {
        return await new Promise<boolean>((resolve) => {
          const audio = new Audio(res.dataUrl);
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
    } catch (err) {
      if (String(err).includes("No handler registered")) {
        ttsIpcMissing = true;
      }
      if (myId !== audioRequestId) return false;
    }
  }

  if (myId !== audioRequestId) return false;

  // Fallback: Browser Web Speech API (fa-IR)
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
