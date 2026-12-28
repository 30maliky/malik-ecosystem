import { useEffect, useMemo, useRef, useState } from "react";
import html2canvas from "html2canvas";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Flag,
  Play,
  RefreshCw
} from "lucide-react";
import { Badge, Button, Card, Progress, useToast } from "@malik/ui";
import { MathRichText } from "../MathText";
import { mathActions, useMathStore } from "../store";
import "../math101.css";

type FilterKind = "all" | "finals" | "unsolved" | "flagged";

export function QuestionsPage({ onOpenFormulas }: { onOpenFormulas: () => void }) {
  const { ready, loadingContent, content, progress } = useMathStore();
  const { toast } = useToast();

  const [stage, setStage] = useState<"overview" | "solve">("overview");
  const [filter, setFilter] = useState<FilterKind>("all");
  const [sectionId, setSectionId] = useState<string>("all");
  const [activeIdx, setActiveIdx] = useState(0);
  const [capturing, setCapturing] = useState(false);

  const cardRef = useRef<HTMLElement | null>(null);

  const solvedSet = useMemo(() => new Set(progress.solvedIds), [progress.solvedIds]);
  const flaggedSet = useMemo(() => new Set(progress.flaggedIds), [progress.flaggedIds]);

  const allQuestions = content?.questions ?? [];
  const allSections = content?.sections ?? [];

  const counts = useMemo(() => {
    const total = allQuestions.length;
    const finals = allQuestions.filter((q) => q.isFinal).length;
    const solved = allQuestions.filter((q) => solvedSet.has(q.id)).length;
    const flagged = allQuestions.filter((q) => flaggedSet.has(q.id)).length;
    return { total, finals, solved, unsolved: total - solved, flagged };
  }, [allQuestions, solvedSet, flaggedSet]);

  const sectionStats = useMemo(() => {
    return allSections.map((sec) => {
      const qs = allQuestions.filter((q) => q.section === sec.id);
      const solved = qs.filter((q) => solvedSet.has(q.id)).length;
      const finals = qs.filter((q) => q.isFinal).length;
      return {
        ...sec,
        total: qs.length,
        solved,
        finals,
        pct: qs.length ? Math.round((solved / qs.length) * 100) : 0
      };
    });
  }, [allSections, allQuestions, solvedSet]);

  const filtered = useMemo(() => {
    return allQuestions.filter((item) => {
      if (sectionId !== "all" && String(item.section) !== sectionId) return false;
      if (filter === "finals" && !item.isFinal) return false;
      if (filter === "unsolved" && solvedSet.has(item.id)) return false;
      if (filter === "flagged" && !flaggedSet.has(item.id)) return false;
      return true;
    });
  }, [allQuestions, sectionId, filter, solvedSet, flaggedSet]);

  useEffect(() => {
    if (activeIdx >= filtered.length) {
      setActiveIdx(Math.max(0, filtered.length - 1));
    }
  }, [filtered.length, activeIdx]);

  // Lock global sidebar ArrowLeft/ArrowRight shortcuts while solving questions
  useEffect(() => {
    if (stage !== "solve") return undefined;
    document.documentElement.dataset.studySession = "true";
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setActiveIdx((i) => Math.min(filtered.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setActiveIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      delete document.documentElement.dataset.studySession;
      window.removeEventListener("keydown", onKey);
    };
  }, [stage, filtered.length]);

  const startSolving = (opts?: { filter?: FilterKind; section?: string }) => {
    const nextFilter = opts?.filter ?? "all";
    const nextSection = opts?.section ?? "all";
    setFilter(nextFilter);
    setSectionId(nextSection);

    const subset = allQuestions.filter((item) => {
      if (nextSection !== "all" && String(item.section) !== nextSection) return false;
      if (nextFilter === "finals" && !item.isFinal) return false;
      if (nextFilter === "unsolved" && solvedSet.has(item.id)) return false;
      if (nextFilter === "flagged" && !flaggedSet.has(item.id)) return false;
      return true;
    });
    const firstUnsolvedIdx = subset.findIndex((q) => !solvedSet.has(q.id));
    setActiveIdx(firstUnsolvedIdx >= 0 ? firstUnsolvedIdx : 0);
    setStage("solve");
  };

  // Direct clipboard image copy ONLY (Ctrl+V ready, never downloads a file)
  const handleCopyQuestionImage = async (questionId: number) => {
    const card = cardRef.current;
    if (!card || capturing) return;

    if (!navigator.clipboard || typeof window.ClipboardItem === "undefined") {
      toast({ title: "Bu tarayıcı görsel pano kopyalamasını desteklemiyor", variant: "danger" });
      return;
    }

    setCapturing(true);
    try {
      const bgColor =
        getComputedStyle(document.documentElement).getPropertyValue("--surface").trim() || "#1c1c1a";
      const canvas = await html2canvas(card, {
        backgroundColor: bgColor,
        scale: 2,
        useCORS: true,
        logging: false
      });

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/png")
      );
      if (!blob) throw new Error("PNG oluşturulamadı");

      window.focus();
      await navigator.clipboard.write([new window.ClipboardItem({ "image/png": blob })]);
      toast({
        title: `Soru #${questionId} panoya görsel olarak kopyalandı`,
        variant: "success"
      });
    } catch {
      toast({ title: "Görsel panoya kopyalanamadı", variant: "danger" });
    } finally {
      setCapturing(false);
    }
  };

  if (!ready || (loadingContent && allQuestions.length === 0)) {
    return (
      <div className="math-page">
        <div className="math-empty-card">
          <RefreshCw size={20} strokeWidth={1.75} className="math-spin" />
          <div>MATH 101 soru bankası buluttan yükleniyor...</div>
        </div>
      </div>
    );
  }

  if (allQuestions.length === 0) {
    return (
      <div className="math-page">
        <div className="math-empty-card">
          <div>Soru bankası şu an yüklenemedi. İnternet bağlantını kontrol edip tekrar dene.</div>
          <Button
            variant="primary"
            leftIcon={<RefreshCw size={14} strokeWidth={1.8} />}
            onClick={() => void mathActions.refreshContent()}
          >
            Tekrar Dene
          </Button>
        </div>
      </div>
    );
  }

  const pct = counts.total > 0 ? Math.round((counts.solved / counts.total) * 100) : 0;

  // =========================================================================
  // VIEW 1: CLEAN FULL-WIDTH OVERVIEW
  // =========================================================================
  if (stage === "overview") {
    return (
      <div className="math-page">
        <Card
          variant="header"
          kicker="MATH 101 · FİNAL ÇALIŞMA MASASI"
          title={
            counts.solved === 0
              ? "Final hazırlığına başla"
              : counts.unsolved === 0
                ? "Tüm 118 soruyu tamamladın"
                : `${counts.unsolved} soru kaldı`
          }
          description={`12 bölüm, ${counts.total} derlenmiş soru (${counts.finals} geçmiş final) ve görsel formül rehberi.`}
          actions={
            <>
              <Button
                variant="secondary"
                leftIcon={<BookOpen size={14} strokeWidth={1.8} />}
                onClick={onOpenFormulas}
              >
                Formül Rehberi
              </Button>
              <Button
                variant="primary"
                leftIcon={<Play size={14} strokeWidth={2.2} />}
                onClick={() => startSolving({ filter: "all", section: "all" })}
              >
                {counts.solved > 0 ? "Devam Et" : "Soru Çözmeye Başla"}
              </Button>
            </>
          }
        />

        <div className="math-kpi-row">
          <div className="math-kpi-card">
            <span className="math-kpi-label">GENEL İLERLEME</span>
            <strong className="math-kpi-val">
              {counts.solved} <small>/ {counts.total}</small>
            </strong>
            <Progress value={pct} />
          </div>
          <button
            type="button"
            className="math-kpi-card is-clickable"
            onClick={() => startSolving({ filter: "finals", section: "all" })}
          >
            <span className="math-kpi-label">GEÇMİŞ FİNALLER</span>
            <strong className="math-kpi-val is-accent">{counts.finals} soru</strong>
            <span className="math-kpi-hint">Sadece final sorularını çöz →</span>
          </button>
          <button
            type="button"
            className="math-kpi-card is-clickable"
            onClick={() => startSolving({ filter: "flagged", section: "all" })}
            disabled={counts.flagged === 0}
          >
            <span className="math-kpi-label">TAKILDIKLARIM</span>
            <strong className="math-kpi-val">{counts.flagged} soru</strong>
            <span className="math-kpi-hint">
              {counts.flagged > 0 ? "İşaretlediklerini tekrar et →" : "Henüz işaretlenen yok"}
            </span>
          </button>
        </div>

        <section className="math-sections-wrap">
          <div className="math-section-heading">
            <span>BÖLÜMLER (12)</span>
            <span className="math-section-sub">Konu seçerek doğrudan o bölümden soru çözmeye başla</span>
          </div>
          <div className="math-section-grid">
            {sectionStats.map((sec) => (
              <button
                key={sec.id}
                type="button"
                className={`math-sec-card${sec.solved === sec.total && sec.total > 0 ? " is-done" : ""}`}
                onClick={() => startSolving({ filter: "all", section: String(sec.id) })}
              >
                <div className="math-sec-top">
                  <span className="math-sec-code">{sec.code}</span>
                  {sec.finals > 0 && <Badge variant="accent">{sec.finals} final</Badge>}
                </div>
                <div className="math-sec-title">{sec.title}</div>
                <div className="math-sec-foot">
                  <span>
                    {sec.solved} / {sec.total} çözüldü
                  </span>
                  <ArrowRight size={13} strokeWidth={1.9} />
                </div>
                <div className="math-sec-bar">
                  <span style={{ width: `${sec.pct}%` }} />
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: UNIFIED SESSION BAR + PURE COMPACT QUESTION BOX + CENTERED ACTIONS
  // =========================================================================
  const currentQ = filtered[activeIdx];
  const posPct = filtered.length > 0 ? Math.round(((activeIdx + 1) / filtered.length) * 100) : 0;

  return (
    <div className="math-solve-stage">
      {/* Unified Session Bar (Farsca SrsSessionBar DNA) */}
      <div className="math-session-bar">
        <div className="math-session-bar-inner">
          <div className="math-session-left">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<ArrowLeft size={14} strokeWidth={1.9} />}
              onClick={() => setStage("overview")}
            >
              Ana Sayfa
            </Button>

            {currentQ && (
              <div className="math-q-meta-pill">
                <span className="math-q-pill-num">#{String(currentQ.id).padStart(2, "0")}</span>
                <span className="math-q-pill-sep" aria-hidden="true" />
                <span className="math-q-pill-source">{currentQ.source}</span>
                <span className="math-q-pill-topic">· {currentQ.sectionTitle}</span>
              </div>
            )}
          </div>

          <div className="math-session-right">
            <span className="math-pos-counter">
              {filtered.length > 0 ? `${activeIdx + 1} / ${filtered.length}` : "0 / 0"}
            </span>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<ChevronLeft size={14} />}
              disabled={activeIdx <= 0}
              onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
            >
              Önceki
            </Button>
            <Button
              variant="primary"
              size="sm"
              rightIcon={<ChevronRight size={14} />}
              disabled={activeIdx >= filtered.length - 1}
              onClick={() => setActiveIdx((i) => Math.min(filtered.length - 1, i + 1))}
            >
              Sonraki
            </Button>
          </div>
        </div>

        <div className="math-session-rail" aria-hidden="true">
          <div className="math-session-rail-fill" style={{ width: `${posPct}%` }} />
        </div>
      </div>

      {/* Pure Question Box — Zero Header Clutter, Balanced Padding */}
      {!currentQ ? (
        <div className="math-empty-card">
          <div>Bu bölümde gösterilecek soru kalmadı.</div>
          <Button variant="secondary" size="sm" onClick={() => setStage("overview")}>
            Ana Sayfaya Dön
          </Button>
        </div>
      ) : (
        <>
          <article
            ref={cardRef}
            className={`math-focus-card${solvedSet.has(currentQ.id) ? " is-solved" : ""}${flaggedSet.has(currentQ.id) ? " is-flagged" : ""}`}
          >
            <div className="math-focus-body">
              <MathRichText content={currentQ.html} />
            </div>
          </article>

          {/* Centered Bottom Action Bar */}
          <footer className="math-solve-footer">
            <div className="math-q-actions">
              <button
                type="button"
                className={`math-q-btn${solvedSet.has(currentQ.id) ? " is-solved" : ""}`}
                onClick={() => void mathActions.toggleSolved(currentQ.id)}
                aria-pressed={solvedSet.has(currentQ.id)}
              >
                <Check size={14} strokeWidth={2.2} />
                <span>{solvedSet.has(currentQ.id) ? "Çözüldü" : "Çözdüm"}</span>
              </button>
              <button
                type="button"
                className={`math-q-btn${flaggedSet.has(currentQ.id) ? " is-flagged" : ""}`}
                onClick={() => void mathActions.toggleFlagged(currentQ.id)}
                aria-pressed={flaggedSet.has(currentQ.id)}
              >
                <Flag size={14} strokeWidth={2} />
                <span>{flaggedSet.has(currentQ.id) ? "Takıldım" : "İşaretle"}</span>
              </button>
              <button
                type="button"
                className="math-q-btn"
                disabled={capturing}
                onClick={() => void handleCopyQuestionImage(currentQ.id)}
              >
                <Camera size={14} strokeWidth={1.9} />
                <span>{capturing ? "Kopyalanıyor..." : "Görsel Kopyala"}</span>
              </button>
            </div>
          </footer>
        </>
      )}
    </div>
  );
}
