import { useEffect, useMemo, useRef, useState } from "react";
import {
  Badge,
  Button,
  PageHeader,
  ScrollArea,
  SectionCard,
  SegmentedControl,
  Tooltip,
  useToast
} from "@malik/ui";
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

interface SpeechRecResult {
  status: "listening" | "match" | "miss" | "error";
  text: string;
}

export function SpeakingPage() {
  const { progress, register } = useFarscaStore();
  const { toast } = useToast();

  const [filter, setFilter] = useState<SpeakingFilter>("all");
  const [selectedId, setSelectedId] = useState<string>(curriculum.sentences[0]?.id || "");
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [eqLevels, setEqLevels] = useState<number[]>(() => Array(14).fill(4));
  const [speechRec, setSpeechRec] = useState<SpeechRecResult | null>(null);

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
      return { id: w.id, fa: d.fa, translit: d.translit, tr: w.tr, kind: w.category };
    });
    if (filter === "sentences") return sents;
    if (filter === "words") return words;
    return [...sents, ...words];
  }, [filter, register]);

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

  useEffect(() => {
    recordedUrlRef.current = recordedUrl;
  }, [recordedUrl]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        try {
          mediaRecorderRef.current.onstop = null;
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      stopMeter();
      if (recordedUrlRef.current) URL.revokeObjectURL(recordedUrlRef.current);
    };
  }, []);

  if (!current) return null;

  const selectItem = (id: string) => {
    setSelectedId(id);
    setSpeechRec(null);
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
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
      setRecordingSeconds(0);
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        stopMeter();
        stream.getTracks().forEach((t) => t.stop());
        if (streamRef.current === stream) streamRef.current = null;
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        setRecordedUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(blob);
        });
        await farscaActions.recordStat("speaking");
        toast({ variant: "success", title: "Ses kaydın hazır" });
      };

      recorder.start();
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
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      toast({
        variant: "danger",
        title: "Mikrofon erişilemedi",
        description: "Mikrofon izni verilmedi veya aygıt bulunamadı."
      });
    }
  };

  const handleCompare = async () => {
    await farscaActions.speak(current.fa);
    setTimeout(() => {
      if (recordedAudioRef.current) {
        recordedAudioRef.current.currentTime = 0;
        void recordedAudioRef.current.play();
      } else if (recordedUrl) {
        void new Audio(recordedUrl).play();
      }
    }, 350);
  };

  const runSpeechRecognition = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        start: () => void;
      };
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      toast({
        variant: "warning",
        title: "Ses tanıma desteklenmiyor",
        description: "Bu ortamda canlı fa-IR ses tanıma kullanılamıyor."
      });
      return;
    }

    const rec = new SR();
    rec.lang = "fa-IR";
    rec.interimResults = false;
    rec.maxAlternatives = 3;
    setSpeechRec({ status: "listening", text: "Dinleniyor... Farsça söyle!" });

    rec.onresult = async (e) => {
      const firstResult = e.results[0];
      const alts = firstResult ? Array.from(firstResult).map((r) => r.transcript.trim()) : [];
      const cleanTarget = current.fa.replace(/[.!؟،\s]/g, "");
      const matched = alts.some((t) => {
        const cleanT = t.replace(/[.!؟،\s]/g, "");
        return cleanT.includes(cleanTarget) || cleanTarget.includes(cleanT);
      });
      setSpeechRec({ status: matched ? "match" : "miss", text: alts[0] || "" });
      await farscaActions.recordStat("speaking");
    };
    rec.onerror = () => {
      setSpeechRec({ status: "error", text: "Ses algılanamadı, tekrar dene." });
    };
    rec.start();
  };

  return (
    <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
      <PageHeader
        kicker={`KONUŞMA STÜDYOSU · ${progress.stats.speakingSessions} PRATİK`}
        title="Telaffuz & Gölgeleme"
        description="İran Farsçası sesini dinle, gölgeleme kaydıyla kendi telaffuzunu kıyasla ve fa-IR ile test et."
        actions={
          <Button
            variant="primary"
            leftIcon={<ShuffleIcon size={14} />}
            onClick={pickRandom}
          >
            Rastgele Parça
          </Button>
        }
      />

      <div className="fa-grid-12 fa-speaking-grid">
        {/* Full-Height Sticky Left Playlist Rail (zero bottom gap) */}
        <SectionCard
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

          <ScrollArea className="fa-rail-scroll">
            <div className="fa-nav-list">
              {items.map((it) => {
                const active = it.id === current.id;
                return (
                  <button
                    key={it.id}
                    type="button"
                    className={`fa-lesson-item${active ? " is-active" : ""}`}
                    onClick={() => selectItem(it.id)}
                  >
                    <div className="fa-lesson-item-copy">
                      <div className="fa-lesson-item-title">{it.tr}</div>
                      <div className="fa-lesson-item-meta">{it.translit}</div>
                    </div>
                    <span className="fa-text fa-sz-sm" lang="fa">
                      {it.fa}
                    </span>
                  </button>
                );
              })}
            </div>
          </ScrollArea>
        </SectionCard>

        {/* Right Unified Pronunciation Studio */}
        <div className="fa-col-8 fa-stack">
          <SectionCard
            title={current.kind}
            description={register === "spoken" ? "Konuşma dili" : "Kitap dili"}
            action={<Badge variant="neutral">{activeVoiceName}</Badge>}
          >
            <div className="fa-stack">
              <div key={current.id} className="fa-studio-stage">
                <div className="fa-text fa-sz-hero" lang="fa">
                  {current.fa}
                </div>
                <div className="fa-translit">{current.translit}</div>
                <div className="fa-wotd-title">{current.tr}</div>
              </div>

              {/* Unified 3-Step Horizontal Studio Bar */}
              <div className="fa-studio-steps">
                {/* Step 1: Listen */}
                <div className="fa-studio-step">
                  <div className="fa-studio-step-head">
                    <div>
                      <div className="fa-studio-step-num">01</div>
                      <div className="fa-studio-step-title">Dinle</div>
                    </div>
                    <SpeakerIcon size={15} />
                  </div>
                  <div className="fa-actions" style={{ justifyContent: "flex-start" }}>
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<PlayIcon size={13} />}
                      onClick={() => farscaActions.speak(current.fa)}
                    >
                      Normal
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => farscaActions.speak(current.fa, 0.72)}
                    >
                      0.75x
                    </Button>
                  </div>
                </div>

                {/* Step 2: Shadow Record */}
                <div className="fa-studio-step">
                  <div className="fa-studio-step-head">
                    <div>
                      <div className="fa-studio-step-num">02</div>
                      <div className="fa-studio-step-title">Kaydet</div>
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

                {/* Step 3: Live Recognition */}
                <div className="fa-studio-step">
                  <div className="fa-studio-step-head">
                    <div>
                      <div className="fa-studio-step-num">03</div>
                      <div className="fa-studio-step-title">fa-IR Test</div>
                    </div>
                    {speechRec && (
                      <Badge
                        variant={
                          speechRec.status === "match"
                            ? "success"
                            : speechRec.status === "miss"
                              ? "danger"
                              : "warning"
                        }
                        dot
                      >
                        {speechRec.status === "match"
                          ? "Eşleşti"
                          : speechRec.status === "miss"
                            ? "Tekrar"
                            : "Dinliyor"}
                      </Badge>
                    )}
                  </div>
                  <div className="fa-actions" style={{ justifyContent: "flex-start" }}>
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<MicIcon size={13} />}
                      onClick={runSpeechRecognition}
                    >
                      Söyle & Test Et
                    </Button>
                  </div>
                </div>
              </div>

              {isRecording && (
                <div className="fa-eq-bars" aria-label="Mikrofon seviyesi">
                  {eqLevels.map((h, i) => (
                    <span key={i} className="fa-eq-bar" style={{ height: `${h}px` }} />
                  ))}
                </div>
              )}

              {speechRec && speechRec.text && (
                <div className="fa-studio-rec-bar">
                  <span className="fa-note">Algılanan:</span>
                  <span className="fa-text fa-sz-sm" lang="fa">
                    {speechRec.text}
                  </span>
                </div>
              )}

              {recordedUrl && (
                <div className="fa-studio-rec-bar">
                  <span className="fa-meaning">Kaydın</span>
                  <audio
                    ref={recordedAudioRef}
                    src={recordedUrl}
                    controls
                    className="fa-audio-player"
                  />
                  <Tooltip content="Kaydı sil" placement="top">
                    <Button
                      variant="secondary"
                      size="sm"
                      iconOnly
                      onClick={() => {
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
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
