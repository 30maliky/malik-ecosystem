import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  Volume2,
  XCircle
} from "lucide-react";
import {
  Badge,
  Button,
  Input,
  PageHeader,
  Progress,
  SegmentedControl
} from "@malik/ui";
import { speakEnglish } from "../speech";
import { engActions, getAllWords, useEngStore } from "../store";
import type { EngWord } from "../types";

type DrillMode = "mc-en-tr" | "mc-tr-en" | "cloze" | "typing" | "match";

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

export function PracticePage() {
  const { progress } = useEngStore();
  const allWords = useMemo(() => getAllWords(progress), [progress]);

  const [mode, setMode] = useState<DrillMode>("mc-en-tr");
  const [roundSeed, setRoundSeed] = useState(0);
  const [idx, setIdx] = useState(0);
  const [chosenOpt, setChosenOpt] = useState<string | null>(null);
  const [typedValue, setTypedValue] = useState("");
  const [typedResult, setTypedResult] = useState<"idle" | "correct" | "wrong">("idle");
  const [score, setScore] = useState({ correct: 0, total: 0 });

  // Speed Match state
  const [selectedEn, setSelectedEn] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [wrongPair, setWrongPair] = useState<{ en: string; tr: string } | null>(null);

  const deck = useMemo(() => shuffle(allWords).slice(0, 12), [allWords, roundSeed, mode]);
  const current = deck[idx];

  const options = useMemo(() => {
    if (!current) return [];
    const distractors = shuffle(allWords.filter((w) => w.id !== current.id)).slice(0, 3);
    return shuffle([current, ...distractors]);
  }, [current, allWords]);

  // Match board 5 pairs
  const matchSet = useMemo(() => {
    const sample = deck.slice(0, 5);
    return {
      enCol: shuffle(sample),
      trCol: shuffle(sample)
    };
  }, [deck]);

  useEffect(() => {
    setIdx(0);
    setChosenOpt(null);
    setTypedValue("");
    setTypedResult("idle");
    setScore({ correct: 0, total: 0 });
    setSelectedEn(null);
    setMatchedIds([]);
    setWrongPair(null);
  }, [mode, roundSeed]);

  const handleMcPick = (picked: EngWord) => {
    if (!current || chosenOpt !== null) return;
    const isOk = picked.id === current.id;
    setChosenOpt(picked.id);
    setScore((s) => ({ correct: s.correct + (isOk ? 1 : 0), total: s.total + 1 }));
    engActions.reviewCard(current.id, isOk ? 3 : 1);
  };

  const handleTypingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!current || typedResult !== "idle") return;
    const cleanInput = typedValue.trim().toLowerCase();
    const cleanTarget = current.en.trim().toLowerCase();
    const isOk = cleanInput === cleanTarget;
    setTypedResult(isOk ? "correct" : "wrong");
    setScore((s) => ({ correct: s.correct + (isOk ? 1 : 0), total: s.total + 1 }));
    engActions.reviewCard(current.id, isOk ? 4 : 1);
    speakEnglish(current.en);
  };

  const nextQuestion = () => {
    setIdx((i) => i + 1);
    setChosenOpt(null);
    setTypedValue("");
    setTypedResult("idle");
  };

  const handleMatchTr = (trWord: EngWord) => {
    if (!selectedEn || matchedIds.includes(trWord.id)) return;
    if (selectedEn === trWord.id) {
      setMatchedIds((prev) => [...prev, trWord.id]);
      setSelectedEn(null);
      setWrongPair(null);
      setScore((s) => ({ correct: s.correct + 1, total: s.total + 1 }));
      engActions.reviewCard(trWord.id, 3);
      speakEnglish(trWord.en);
    } else {
      setWrongPair({ en: selectedEn, tr: trWord.id });
      setScore((s) => ({ correct: s.correct, total: s.total + 1 }));
      engActions.reviewCard(selectedEn, 1);
      setTimeout(() => setWrongPair(null), 550);
    }
  };

  const pct =
    mode === "match"
      ? Math.round((matchedIds.length / Math.max(1, matchSet.enCol.length)) * 100)
      : Math.round((idx / Math.max(1, deck.length)) * 100);

  return (
    <div className="eng-page">
      <PageHeader
        kicker="İNGİLİZCE STÜDYOSU · AKTİF HATIRLAMA"
        title="Alıştırma Atölyesi"
        description="Tüm cevapların otomatik olarak SM-2 tekrar çizelgene işlenir."
        actions={
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<RotateCcw size={13} />}
            onClick={() => setRoundSeed((s) => s + 1)}
          >
            Yeni Tur
          </Button>
        }
      />

      <div className="eng-drill-modes">
        <SegmentedControl
          value={mode}
          onChange={(v) => setMode(v as DrillMode)}
          options={[
            { value: "mc-en-tr", label: "EN → TR" },
            { value: "mc-tr-en", label: "TR → EN" },
            { value: "cloze", label: "Boşluk Doldurma" },
            { value: "typing", label: "Yazarak Hatırla" },
            { value: "match", label: "Hızlı Eşleştirme" }
          ]}
        />
      </div>

      <div className="eng-session-bar">
        <Progress value={pct} size="sm" variant="accent" showValue={false} />
        <span className="eng-session-meta">
          Skor: {score.correct}/{score.total} doğru
        </span>
      </div>

      {/* ===== MODE: SPEED MATCH ===== */}
      {mode === "match" ? (
        matchedIds.length >= matchSet.enCol.length ? (
          <section className="eng-empty-stage">
            <CheckCircle2 size={32} className="eng-ok-icon" />
            <h2 className="eng-empty-title">Tüm 5 Eşleştirme Tamamlandı!</h2>
            <p className="eng-empty-desc">
              Skor: {score.correct}/{score.total} doğru hamle.
            </p>
            <Button variant="primary" onClick={() => setRoundSeed((s) => s + 1)}>
              Yeni 5'li Tur Başlat
            </Button>
          </section>
        ) : (
          <div className="eng-match-grid">
            <div className="eng-match-col">
              <span className="eng-match-col-lbl">İngilizce</span>
              {matchSet.enCol.map((w) => {
                const isDone = matchedIds.includes(w.id);
                const isSel = selectedEn === w.id;
                const isWrong = wrongPair?.en === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    disabled={isDone}
                    className={`eng-match-tile ${isDone ? "is-done" : ""} ${isSel ? "is-selected" : ""} ${isWrong ? "is-wrong" : ""}`}
                    onClick={() => {
                      setSelectedEn(w.id);
                      speakEnglish(w.en);
                    }}
                  >
                    <strong>{w.en}</strong>
                    <span className="eng-ipa">{w.ipa}</span>
                  </button>
                );
              })}
            </div>
            <div className="eng-match-col">
              <span className="eng-match-col-lbl">Türkçe Karşılık</span>
              {matchSet.trCol.map((w) => {
                const isDone = matchedIds.includes(w.id);
                const isWrong = wrongPair?.tr === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    disabled={isDone}
                    className={`eng-match-tile ${isDone ? "is-done" : ""} ${isWrong ? "is-wrong" : ""}`}
                    onClick={() => handleMatchTr(w)}
                  >
                    <span>{w.tr}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )
      ) : !current ? (
        <section className="eng-empty-stage">
          <CheckCircle2 size={32} className="eng-ok-icon" />
          <h2 className="eng-empty-title">Tur Tamamlandı!</h2>
          <p className="eng-empty-desc">
            12 soruda {score.correct} doğru cevap (%{Math.round((score.correct / Math.max(1, score.total)) * 100)}).
          </p>
          <Button variant="primary" onClick={() => setRoundSeed((s) => s + 1)}>
            Yeni 12 Soruluk Tur
          </Button>
        </section>
      ) : mode === "typing" ? (
        /* ===== MODE: TYPING RECALL ===== */
        <article className="eng-drill-card">
          <div className="eng-card-badges">
            <Badge variant="accent">Soru {idx + 1} / {deck.length}</Badge>
            <Badge variant="neutral">{current.cefr}</Badge>
            <Badge variant="neutral">{current.pos}</Badge>
          </div>

          <div className="eng-drill-prompt-tr">{current.tr}</div>
          <p className="eng-drill-cloze">Bağlam: “{current.cloze}”</p>
          <p className="eng-drill-hint">
            İpucu: İlk harf <strong>{current.en[0]?.toUpperCase()}</strong> · {current.en.length} karakter
          </p>

          <form className="eng-typing-form" onSubmit={handleTypingSubmit}>
            <Input
              value={typedValue}
              onChange={(e) => setTypedValue(e.target.value)}
              placeholder="İngilizce kelimeyi veya kalıbı yaz..."
              disabled={typedResult !== "idle"}
              autoFocus
            />
            {typedResult === "idle" && (
              <Button type="submit" variant="primary" disabled={!typedValue.trim()}>
                Kontrol Et
              </Button>
            )}
          </form>

          {typedResult !== "idle" && (
            <div className={`eng-feedback ${typedResult === "correct" ? "is-ok" : "is-bad"}`}>
              <div className="eng-feedback-head">
                {typedResult === "correct" ? (
                  <>
                    <CheckCircle2 size={16} /> <strong>Doğru!</strong>
                  </>
                ) : (
                  <>
                    <XCircle size={16} /> <strong>Doğru Cevap: {current.en}</strong>{" "}
                    <span className="eng-ipa">{current.ipa}</span>
                  </>
                )}
              </div>
              <p className="eng-feedback-ex">“{current.example}”</p>
            </div>
          )}

          {typedResult !== "idle" && (
            <div className="eng-drill-foot">
              <Button
                variant="primary"
                rightIcon={<ArrowRight size={14} />}
                onClick={nextQuestion}
              >
                Sonraki Kelime
              </Button>
            </div>
          )}
        </article>
      ) : (
        /* ===== MODES: MC EN->TR, MC TR->EN, CLOZE ===== */
        <article className="eng-drill-card">
          <div className="eng-card-top">
            <div className="eng-card-badges">
              <Badge variant="accent">Soru {idx + 1} / {deck.length}</Badge>
              <Badge variant="neutral">{current.cefr}</Badge>
              <Badge variant="neutral">{current.category}</Badge>
            </div>
            {mode === "mc-en-tr" && (
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Volume2 size={14} />}
                onClick={() => speakEnglish(current.en)}
              >
                Dinle
              </Button>
            )}
          </div>

          {mode === "mc-en-tr" && (
            <div className="eng-drill-prompt-en">
              <span>{current.en}</span>
              <span className="eng-ipa">{current.ipa}</span>
            </div>
          )}
          {mode === "mc-tr-en" && (
            <div className="eng-drill-prompt-tr">{current.tr}</div>
          )}
          {mode === "cloze" && (
            <>
              <div className="eng-drill-cloze-lg">“{current.cloze}”</div>
              <div className="eng-drill-hint">Türkçe anlam: {current.tr}</div>
            </>
          )}

          <div className="eng-options-grid">
            {options.map((opt, i) => {
              const isPicked = chosenOpt === opt.id;
              const isRight = opt.id === current.id;
              let cls = "eng-opt-btn";
              if (chosenOpt !== null) {
                if (isRight) cls += " is-correct";
                else if (isPicked) cls += " is-wrong";
              }
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={chosenOpt !== null}
                  className={cls}
                  onClick={() => handleMcPick(opt)}
                >
                  <span className="eng-opt-letter">{String.fromCharCode(65 + i)}</span>
                  <span className="eng-opt-text">
                    {mode === "mc-en-tr" ? opt.tr : opt.en}
                  </span>
                </button>
              );
            })}
          </div>

          {chosenOpt !== null && (
            <div className={`eng-feedback ${chosenOpt === current.id ? "is-ok" : "is-bad"}`}>
              <div className="eng-feedback-head">
                <strong>
                  {current.en} ({current.ipa}) — {current.tr}
                </strong>
                <button
                  type="button"
                  className="eng-audio-btn"
                  onClick={() => speakEnglish(current.example, 0.92)}
                >
                  <Volume2 size={14} />
                </button>
              </div>
              <p className="eng-feedback-ex">“{current.example}”</p>
            </div>
          )}

          {chosenOpt !== null && (
            <div className="eng-drill-foot">
              <Button
                variant="primary"
                rightIcon={<ArrowRight size={14} />}
                onClick={nextQuestion}
              >
                Sonraki Soru
              </Button>
            </div>
          )}
        </article>
      )}
    </div>
  );
}
