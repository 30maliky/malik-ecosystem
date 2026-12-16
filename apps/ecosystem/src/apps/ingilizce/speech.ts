/**
 * Lightweight English TTS pronunciation helper using the browser / WebView
 * SpeechSynthesis API (works offline on both Electron Desktop & Android WebView).
 */
export function speakEnglish(text: string, rate = 0.96): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "en-US";
    utter.rate = rate;
    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => /en[-_]US/i.test(v.lang) && /natural|google|aria|guy|samantha/i.test(v.name)) ??
      voices.find((v) => /en[-_]US/i.test(v.lang)) ??
      voices.find((v) => /^en/i.test(v.lang));
    if (preferred) utter.voice = preferred;
    window.speechSynthesis.speak(utter);
  } catch {
    // Non-fatal if TTS engine is unavailable
  }
}
