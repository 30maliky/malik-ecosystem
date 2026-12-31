import { useEffect, useMemo, useRef, useState } from "react";
import { Mic } from "lucide-react";
import {
  Badge,
  Button,
  EmptyState,
  Scroll,
  SegmentedControl,
  Tooltip,
  useToast
} from "@malik/ui";
import { FarscaPanel } from "../FarscaPanel";
import { stopPersianAudio } from "../audio";
import { ecosystemServices } from "../../../core/services";
import {
  curriculum,
  farscaActions,
  getSentenceDisplay,
  getWordDisplay,
  useFarscaStore
} from "../store";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  MicIcon,
  PlayIcon,
  ShuffleIcon,
  SpeakerIcon,
  StopIcon,
  TrashIcon
} from "../icons";

type SpeakingFilter = "all" | "sentences" | "words";

interface SpeechTestState {
  status: "recording" | "analyzing" | "match" | "close" | "miss" | "error";
  text: string;
  score?: number;
}

function normalizePersianForMatch(input: string): string {
  return String(input || "")
    .replace(/[\u064B-\u065F\u0670\u200C\u200D]/g, "")
    .replace(/[ي]/g, "ی")
    .replace(/[ك]/g, "ک")
    .replace(/[أإآ]/g, "ا")
    .replace(/[ة]/g, "ه")
    .replace(/[.!؟،,:;«»"'()\-–—\s]+/g, "")
    .trim();
}

function similarityPercent(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 100;
  if (a.includes(b) || b.includes(a)) return 95;
  const m = a.length;
  const n = b.length;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i += 1) {
    let prev = dp[0]!;
    dp[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const temp = dp[j]!;
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j]! + 1, dp[j - 1]! + 1, prev + cost);
      prev = temp;
    }
  }
  const dist = dp[n]!;
  return Math.max(0, Math.round((1 - dist / Math.max(m, n)) * 100));
}

async function encodeBlobToWav16kBase64(blob: Blob): Promise<string> {
  const arrayBuf = await blob.arrayBuffer();
  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const decodeCtx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await decodeCtx.decodeAudioData(arrayBuf.slice(0));
  } finally {
    void decodeCtx.close().catch(() => undefined);
  }

  const targetRate = 16000;
  const targetLen = Math.max(1, Math.ceil(decoded.duration * targetRate));
  const offline = new OfflineAudioContext(1, targetLen, targetRate);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start(0);
  const rendered = await offline.startRendering();
  const samples = rendered.getChannelData(0);

  const wavBuf = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(wavBuf);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  const bytes = new Uint8Array(wavBuf);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function SpeakingPage() {
  const { progress, register, curriculumVersion } = useFarscaStore();
  const { toast } = useToast();

  const [filter, setFilter] = useState<SpeakingFilter>("all");
  const [selectedId, setSelectedId] = useState<string>(curriculum.sentences[0]?.id || "");
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedDuration, setRecordedDuration] = useState(0);
  const [isPlayingRec, setIsPlayingRec] = useState(false);
  const [recProgress, setRecProgress] = useState(0);
  const [eqLevels, setEqLevels] = useState<number[]>(() => Array(14).fill(4));
  const [isLooping, setIsLooping] = useState(false);
  const [speechTest, setSpeechTest] = useState<SpeechTestState | null>(null);
  const canRunSpeechTest = Boolean(window.malikDesktop?.engine);
  const recordedSecondsRef = useRef(0);
  const loopTokenRef = useRef(0);
  const testRecorderRef = useRef<MediaRecorder | null>(null);
  const testStreamRef = useRef<MediaStream | null>(null);
  const testTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const compareTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const recordedAudioRef = useRef<HTMLAudioElement | null>(null);

  const items = useMemo(() => {
    const sents = curriculum.sentences.map((s) => {
      const d = getSentenceDisplay(s, register);
      return { id: s.id, fa: d.fa, translit: d.translit, tr: s.tr, kind: "Cümle" };
    });
    const words = curriculum.words.map((w) => {
      const d = getWordDisplay(w, register);
      return { id: w.id, fa: d.fa, translit: d.translit, tr: w.tr, kind: w.pos || w.category };
    });
    if (filter === "sentences") return sents;
    if (filter === "words") return words;

    // Pair each word immediately with its matching example sentence for a natural study rhythm
    const sentById = new Map(sents.map((s) => [s.id, s]));
    const paired: typeof words = [];
    const usedSentIds = new Set<string>();
    for (const w of words) {
      paired.push(w);
      const exId = `ex-${w.id}`;
      const match = sentById.get(exId);
      if (match) {
        paired.push(match);
        usedSentIds.add(exId);
      }
    }
    for (const s of sents) {
      if (!usedSentIds.has(s.id)) paired.push(s);
    }
    return paired;
  }, [filter, register, curriculumVersion]);

  const current = items.find((i) => i.id === selectedId) ?? items[0];
  const curIdx = current ? items.findIndex((i) => i.id === current.id) : -1;
  const prevItem = curIdx > 0 ? items[curIdx - 1] : null;
  const nextItem = curIdx >= 0 && curIdx < items.length - 1 ? items[curIdx + 1] : null;
  const activeVoiceName = progress.settings.voice.includes("Farid")
    ? "Farid (Erkek)"
    : "Dilara (Kadın)";

  const stopMeter = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        void audioCtxRef.current.close();
      } catch {
        // ignore
      }
      audioCtxRef.current = null;
    }
    setEqLevels(Array(14).fill(4));
  };

  const recordedUrlRef = useRef<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const speechReqIdRef = useRef(0);

  useEffect(() => {
    recordedUrlRef.current = recordedUrl;
  }, [recordedUrl]);

  const cleanupActiveMedia = () => {
    loopTokenRef.current += 1;
    stopPersianAudio();
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (testTimerRef.current) {
      clearTimeout(testTimerRef.current);
      testTimerRef.current = null;
    }
    if (compareTimerRef.current) {
      clearTimeout(compareTimerRef.current);
      compareTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
      mediaRecorderRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (testRecorderRef.current && testRecorderRef.current.state !== "inactive") {
      try {
        testRecorderRef.current.onstop = null;
        testRecorderRef.current.stop();
      } catch {
        // ignore
      }
      testRecorderRef.current = null;
    }
    if (testStreamRef.current) {
      testStreamRef.current.getTracks().forEach((t) => t.stop());
      testStreamRef.current = null;
    }
    stopMeter();
  };

  useEffect(() => {
    return () => {
      cleanupActiveMedia();
      if (recordedUrlRef.current) URL.revokeObjectURL(recordedUrlRef.current);
    };
  }, []);

  if (!current) {
    return (
      <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
        <EmptyState
          icon={<Mic size={22} />}
          title="Henüz konuşma pratiği yok"
          description="Sözlük sayfasından kelime eklediğinde kelimeler ve örnek cümleleri telaffuz pratiği için otomatik burada görünür."
        />
      </div>
    );
  }

  const selectItem = (id: string) => {
    speechReqIdRef.current += 1;
    cleanupActiveMedia();
    setIsRecording(false);
    setIsLooping(false);
    setSpeechTest(null);
    setIsPlayingRec(false);
    setRecProgress(0);
    setRecordedDuration(0);
    setSelectedId(id);
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }
  };

  const toggleSpeechTest = async () => {
    if (speechTest?.status === "recording" && testRecorderRef.current) {
      if (testTimerRef.current) {
        clearTimeout(testTimerRef.current);
        testTimerRef.current = null;
      }
      testRecorderRef.current.stop();
      return;
    }

    if (!window.malikDesktop?.engine) {
      toast({
        variant: "warning",
        title: "Canlı fa-IR analizi masaüstünde aktif",
        description: "Telefonda 01 Dinle & 3x Tekrar ile çalışabilirsin."
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      testStreamRef.current = stream;
      const testChunks: Blob[] = [];
      const recorder = new MediaRecorder(stream);
      testRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) testChunks.push(e.data);
      };

      const mySpeechReqId = ++speechReqIdRef.current;
      const targetFaSnapshot = current.fa;

      recorder.onstop = async () => {
        if (testTimerRef.current) {
          clearTimeout(testTimerRef.current);
          testTimerRef.current = null;
        }
        stream.getTracks().forEach((t) => t.stop());
        if (testStreamRef.current === stream) testStreamRef.current = null;
        testRecorderRef.current = null;
        if (speechReqIdRef.current !== mySpeechReqId) return;

        setSpeechTest({ status: "analyzing", text: "Farsça telaffuzun analiz ediliyor..." });
        try {
          const blob = new Blob(testChunks, { type: recorder.mimeType || "audio/webm" });
          const wavBase64 = await encodeBlobToWav16kBase64(blob);
          if (speechReqIdRef.current !== mySpeechReqId) return;
          const res = await ecosystemServices.engine.call<{
            transcript?: string;
            alternatives?: string[];
          }>({
            engine: "speech",
            action: "recognize",
            payload: { wavBase64, lang: "fa-IR" },
            timeoutMs: 15000
          });
          if (speechReqIdRef.current !== mySpeechReqId) return;

          if (!res.ok || !res.data?.transcript) {
            setSpeechTest({
              status: "error",
              text: res.error || "Ses algılanamadı, daha net söyleyip tekrar dene."
            });
            return;
          }

          const alts = res.data.alternatives?.length ? res.data.alternatives : [res.data.transcript];
          const targetNorm = normalizePersianForMatch(targetFaSnapshot);
          let bestScore = 0;
          let bestText = res.data.transcript;
          for (const alt of alts) {
            const score = similarityPercent(normalizePersianForMatch(alt), targetNorm);
            if (score > bestScore) {
              bestScore = score;
              bestText = alt;
            }
          }

          const status: SpeechTestState["status"] =
            bestScore >= 85 ? "match" : bestScore >= 55 ? "close" : "miss";
          setSpeechTest({ status, text: bestText, score: bestScore });
          await farscaActions.recordStat("speaking");
        } catch (err) {
          setSpeechTest({
            status: "error",
            text: err instanceof Error ? err.message : "Ses analiz edilemedi."
          });
        }
      };

      recorder.start();
      setSpeechTest({ status: "recording", text: "Dinleniyor... Farsça söyle, bitince Durdur'a bas." });
      testTimerRef.current = setTimeout(() => {
        if (testRecorderRef.current && testRecorderRef.current.state === "recording") {
          testRecorderRef.current.stop();
        }
      }, 7000);
    } catch {
      toast({
        variant: "warning",
        title: "Mikrofon erişilemedi",
        description: "Mikrofon izni verilmedi veya aygıt bulunamadı."
      });
    }
  };

  const handleRepeatThree = async () => {
    if (isLooping) {
      loopTokenRef.current += 1;
      stopPersianAudio();
      setIsLooping(false);
      return;
    }
    const token = ++loopTokenRef.current;
    setIsLooping(true);
    for (let i = 0; i < 3; i += 1) {
      if (loopTokenRef.current !== token) break;
      await farscaActions.speak(current.fa, i === 1 ? 0.78 : 1.0);
      if (loopTokenRef.current !== token) break;
      await new Promise((r) => setTimeout(r, 650));
    }
    if (loopTokenRef.current === token) {
      setIsLooping(false);
    }
  };

  const pickRandom = () => {
    const pick = items[Math.floor(Math.random() * items.length)];
    if (pick) selectItem(pick.id);
  };

  const toggleRecording = async () => {
    if (isRecording && mediaRecorderRef.current) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      stopMeter();
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      recordedSecondsRef.current = 0;
      setRecordingSeconds(0);
      setIsPlayingRec(false);
      setRecProgress(0);

      const preferredMime =
        typeof MediaRecorder !== "undefined" && typeof MediaRecorder.isTypeSupported === "function"
          ? [
              "audio/webm;codecs=opus",
              "audio/webm",
              "audio/mp4",
              "audio/ogg;codecs=opus"
            ].find((m) => MediaRecorder.isTypeSupported(m))
          : undefined;
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        stopMeter();
        stream.getTracks().forEach((t) => t.stop());
        if (streamRef.current === stream) streamRef.current = null;
        if (chunksRef.current.length === 0) {
          toast({ variant: "warning", title: "Kayıt çok kısa, tekrar dene" });
          return;
        }
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || preferredMime || "audio/webm"
        });
        setRecordedDuration(Math.max(1, recordedSecondsRef.current));
        setRecordedUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(blob);
        });
        await farscaActions.recordStat("speaking");
        toast({ variant: "success", title: "Ses kaydın hazır" });
      };

      recorder.start(250);
      setIsRecording(true);

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);

          const tick = () => {
            analyser.getByteFrequencyData(data);
            const step = Math.max(1, Math.floor(data.length / 14));
            const nextBars: number[] = [];
            for (let i = 0; i < 14; i++) {
              const val = data[Math.min(data.length - 1, i * step + 2)] || 0;
              nextBars.push(Math.max(4, Math.min(28, Math.round((val / 255) * 28) + 4)));
            }
            setEqLevels(nextBars);
            rafRef.current = requestAnimationFrame(tick);
          };
          tick();
        }
      } catch {
        // ignore if AudioContext unavailable
      }

      timerRef.current = setInterval(() => {
        recordedSecondsRef.current += 1;
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      toast({
        variant: "warning",
        title: "Mikrofon erişilemedi",
        description:
          "Bu cihazda mikrofon izni bulunmuyor. Masaüstü uygulamasından kayıt ve kıyaslama yapabilir, burada Dinle & 3x Tekrar ile çalışabilirsin."
      });
    }
  };

  const togglePlayRecording = () => {
    const el = recordedAudioRef.current;
    if (!el || !recordedUrl) return;
    if (isPlayingRec) {
      el.pause();
      setIsPlayingRec(false);
    } else {
      el.currentTime = el.ended ? 0 : el.currentTime;
      void el.play().then(() => setIsPlayingRec(true)).catch(() => {
        toast({ variant: "warning", title: "Kayıt oynatılamadı" });
      });
    }
  };

  const handleCompare = async () => {
    const spoke = await farscaActions.speak(current.fa);
    if (!spoke) return;
    if (compareTimerRef.current) clearTimeout(compareTimerRef.current);
    compareTimerRef.current = setTimeout(() => {
      compareTimerRef.current = null;
      if (recordedAudioRef.current) {
        recordedAudioRef.current.currentTime = 0;
        void recordedAudioRef.current.play().then(() => setIsPlayingRec(true)).catch(() => undefined);
      }
    }, 350);
  };

  return (
    <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
      <div className="fa-grid-12 fa-speaking-grid">
        {/* Full-Height Sticky Left Playlist Rail (zero bottom gap) */}
        <FarscaPanel
          className="fa-col-4 fa-rail-full"
          title={`Çalışma Listesi (${items.length})`}
          action={
            <div className="fa-actions">
              <Tooltip content="Önceki" placement="top">
                <Button
                  variant="secondary"
                  size="sm"
                  iconOnly
                  disabled={!prevItem}
                  onClick={() => prevItem && selectItem(prevItem.id)}
                  aria-label="Önceki"
                >
                  <ArrowLeftIcon size={14} />
                </Button>
              </Tooltip>
              <Tooltip content="Sonraki" placement="top">
                <Button
                  variant="secondary"
                  size="sm"
                  iconOnly
                  disabled={!nextItem}
                  onClick={() => nextItem && selectItem(nextItem.id)}
                  aria-label="Sonraki"
                >
                  <ArrowRightIcon size={14} />
                </Button>
              </Tooltip>
            </div>
          }
          noPadding
        >
          <div className="fa-studio-filter-bar">
            <SegmentedControl
              value={filter}
              onChange={(v) => setFilter(v as SpeakingFilter)}
              options={[
                { value: "all", label: "Tümü" },
                { value: "sentences", label: "Cümleler" },
                { value: "words", label: "Kelimeler" }
              ]}
            />
          </div>

          <Scroll className="fa-rail-scroll" fadeEdges>
            <div className="fa-speaking-list">
              {items.map((it, idx) => {
                const active = it.id === current.id;
                const isSentence = it.kind === "Cümle" || it.fa.length > 16;
                const num = String(idx + 1).padStart(2, "0");
                return (
                  <div
                    key={it.id}
                    role="button"
                    tabIndex={0}
                    className={`fa-speaking-list-item${active ? " is-active" : ""}${isSentence ? " is-sentence" : ""}`}
                    onClick={() => selectItem(it.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        selectItem(it.id);
                      }
                    }}
                  >
                    <span className="fa-speaking-idx">{num}</span>

                    {isSentence ? (
                      <div className="fa-speaking-content is-stacked">
                        <span className="fa-text fa-speaking-list-fa" lang="fa" dir="rtl">
                          {it.fa}
                        </span>
                        <div className="fa-speaking-meta-row">
                          <span className="fa-speaking-list-tr">{it.tr}</span>
                          {it.translit && (
                            <span className="fa-speaking-list-translit">{it.translit}</span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="fa-speaking-content is-inline">
                        <div className="fa-speaking-copy">
                          <span className="fa-speaking-list-tr">{it.tr}</span>
                          {it.translit && (
                            <span className="fa-speaking-list-translit">{it.translit}</span>
                          )}
                        </div>
                        <span className="fa-text fa-speaking-list-fa" lang="fa" dir="rtl">
                          {it.fa}
                        </span>
                      </div>
                    )}

                    <button
                      type="button"
                      className="fa-speaking-quick-play"
                      aria-label={`${it.tr} dinle`}
                      onClick={(e) => {
                        e.stopPropagation();
                        void farscaActions.speakToggle(it.fa);
                      }}
                    >
                      <SpeakerIcon size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          </Scroll>
        </FarscaPanel>

        {/* Right Unified Pronunciation Studio */}
        <FarscaPanel
          className="fa-col-8 fa-rail-full fa-studio-panel"
          title={`${current.kind} · ${String(curIdx + 1).padStart(2, "0")} / ${String(items.length).padStart(2, "0")}`}
          description={register === "spoken" ? "Konuşma dili" : "Kitap dili"}
          action={
            <div className="fa-actions">
              <Badge variant="neutral">{activeVoiceName}</Badge>
              <Tooltip content="Rastgele parça seç" placement="bottom">
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<ShuffleIcon size={13} />}
                  onClick={pickRandom}
                >
                  Rastgele
                </Button>
              </Tooltip>
            </div>
          }
          >
            <div className="fa-stack">
              <div key={current.id} className="fa-studio-stage">
                <div className="fa-text fa-sz-hero" lang="fa">
                  {current.fa}
                </div>
                <div className="fa-translit">{current.translit}</div>
                <div className="fa-wotd-title">{current.tr}</div>
              </div>

              {/* Unified Horizontal Studio Bar (3-Step on Desktop, 2-Step on Mobile) */}
              <div className={`fa-studio-steps${canRunSpeechTest ? "" : " is-two"}`}>
                {/* Step 1: Listen & Shadow Repeat */}
                <div className="fa-studio-step">
                  <div className="fa-studio-step-head">
                    <div>
                      <div className="fa-studio-step-num">01</div>
                      <div className="fa-studio-step-title">Dinle &amp; Tekrarla</div>
                    </div>
                    <SpeakerIcon size={15} />
                  </div>
                  <div className="fa-actions" style={{ justifyContent: "flex-start" }}>
                    <Tooltip content="1. tık normal · 2. tık yavaş (0.75x)" placement="top">
                      <Button
                        variant="primary"
                        size="sm"
                        leftIcon={<PlayIcon size={13} />}
                        onClick={() => void farscaActions.speakToggle(current.fa)}
                      >
                        Dinle
                      </Button>
                    </Tooltip>
                    <Button
                      variant={isLooping ? "danger" : "secondary"}
                      size="sm"
                      onClick={() => void handleRepeatThree()}
                    >
                      {isLooping ? "Durdur" : "3x Tekrar"}
                    </Button>
                  </div>
                </div>

                {/* Step 2: Shadow Record */}
                <div className="fa-studio-step">
                  <div className="fa-studio-step-head">
                    <div>
                      <div className="fa-studio-step-num">02</div>
                      <div className="fa-studio-step-title">Kaydet &amp; Kıyasla</div>
                    </div>
                    {isRecording ? (
                      <Badge variant="danger" dot>
                        00:{String(recordingSeconds).padStart(2, "0")}
                      </Badge>
                    ) : (
                      <MicIcon size={15} />
                    )}
                  </div>
                  <div className="fa-actions" style={{ justifyContent: "flex-start" }}>
                    <Button
                      variant={isRecording ? "danger" : "secondary"}
                      size="sm"
                      leftIcon={isRecording ? <StopIcon size={12} /> : <MicIcon size={13} />}
                      onClick={() => void toggleRecording()}
                    >
                      {isRecording ? "Durdur" : "Kaydet"}
                    </Button>
                    {recordedUrl && (
                      <Button variant="primary" size="sm" onClick={() => void handleCompare()}>
                        Kıyasla
                      </Button>
                    )}
                  </div>
                </div>

                {/* Step 3: Real fa-IR Pronunciation Test (Desktop engine only) */}
                {canRunSpeechTest && (
                <div className="fa-studio-step">
                  <div className="fa-studio-step-head">
                    <div>
                      <div className="fa-studio-step-num">03</div>
                      <div className="fa-studio-step-title">fa-IR Test</div>
                    </div>
                    {speechTest && (
                      <Badge
                        variant={
                          speechTest.status === "match"
                            ? "success"
                            : speechTest.status === "close"
                              ? "warning"
                              : speechTest.status === "miss" || speechTest.status === "error"
                                ? "danger"
                                : "accent"
                        }
                        dot
                      >
                        {speechTest.status === "match"
                          ? `Eşleşti %${speechTest.score ?? 100}`
                          : speechTest.status === "close"
                            ? `Yakın %${speechTest.score ?? 70}`
                            : speechTest.status === "miss"
                              ? `Tekrar %${speechTest.score ?? 0}`
                              : speechTest.status === "recording"
                                ? "Dinleniyor"
                                : speechTest.status === "analyzing"
                                  ? "Analiz..."
                                  : "Hata"}
                      </Badge>
                    )}
                  </div>
                  <div className="fa-actions" style={{ justifyContent: "flex-start" }}>
                    <Button
                      variant={speechTest?.status === "recording" ? "danger" : "secondary"}
                      size="sm"
                      loading={speechTest?.status === "analyzing"}
                      leftIcon={
                        speechTest?.status === "recording" ? <StopIcon size={12} /> : <MicIcon size={13} />
                      }
                      onClick={() => void toggleSpeechTest()}
                    >
                      {speechTest?.status === "recording" ? "Bitir & Analiz Et" : "Söyle & Test Et"}
                    </Button>
                  </div>
                </div>
                )}
              </div>

              {canRunSpeechTest && speechTest && speechTest.text && (
                <div className="fa-studio-rec-bar">
                  <span className="fa-note">
                    {speechTest.status === "match" ||
                    speechTest.status === "close" ||
                    speechTest.status === "miss"
                      ? "Algılanan:"
                      : "Durum:"}
                  </span>
                  <span className="fa-text fa-sz-sm" lang="fa">
                    {speechTest.text}
                  </span>
                </div>
              )}

              {isRecording && (
                <div className="fa-eq-bars" aria-label="Mikrofon seviyesi">
                  {eqLevels.map((h, i) => (
                    <span key={i} className="fa-eq-bar" style={{ height: `${h}px` }} />
                  ))}
                </div>
              )}

              {recordedUrl && (
                <div className="fa-studio-rec-bar fa-rec-player">
                  <audio
                    ref={recordedAudioRef}
                    src={recordedUrl}
                    preload="auto"
                    onLoadedMetadata={(e) => {
                      const d = e.currentTarget.duration;
                      if (Number.isFinite(d) && d > 0) setRecordedDuration(Math.max(1, Math.round(d)));
                    }}
                    onTimeUpdate={(e) => {
                      const el = e.currentTarget;
                      const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : recordedDuration || 1;
                      setRecProgress(Math.min(100, Math.round((el.currentTime / dur) * 100)));
                    }}
                    onEnded={() => {
                      setIsPlayingRec(false);
                      setRecProgress(0);
                    }}
                    onPause={() => setIsPlayingRec(false)}
                    onPlay={() => setIsPlayingRec(true)}
                  />
                  <Button
                    variant={isPlayingRec ? "primary" : "secondary"}
                    size="sm"
                    iconOnly
                    onClick={togglePlayRecording}
                    aria-label={isPlayingRec ? "Durdur" : "Kaydı dinle"}
                  >
                    {isPlayingRec ? <StopIcon size={13} /> : <PlayIcon size={13} />}
                  </Button>
                  <div className="fa-rec-meta">
                    <div className="fa-rec-meta-top">
                      <span className="fa-meaning">Kaydın</span>
                      <span className="fa-rec-time">
                        00:{String(recordedDuration).padStart(2, "0")}
                      </span>
                    </div>
                    <div className="fa-rec-track">
                      <div className="fa-rec-fill" style={{ width: `${recProgress}%` }} />
                    </div>
                  </div>
                  <Tooltip content="Kaydı sil" placement="top">
                    <Button
                      variant="secondary"
                      size="sm"
                      iconOnly
                      onClick={() => {
                        setIsPlayingRec(false);
                        setRecProgress(0);
                        setRecordedDuration(0);
                        URL.revokeObjectURL(recordedUrl);
                        setRecordedUrl(null);
                      }}
                      aria-label="Kaydı sil"
                    >
                      <TrashIcon size={14} />
                    </Button>
                  </Tooltip>
                </div>
              )}
            </div>
          </FarscaPanel>
      </div>
    </div>
  );
}
