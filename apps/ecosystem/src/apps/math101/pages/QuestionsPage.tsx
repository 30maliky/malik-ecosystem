import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Flag,
  RefreshCw,
  Search,
  Sparkles
} from "lucide-react";
import { Badge, Button, Input, Progress, SegmentedControl, Select, useToast } from "@malik/ui";
import { MathRichText } from "../MathText";
import { mathActions, useMathStore } from "../store";
import "../math101.css";

type FilterKind = "all" | "finals" | "unsolved" | "flagged";
type ViewMode = "list" | "focus";

export function QuestionsPage({ onOpenFormulas }: { onOpenFormulas: () => void }) {
  const { ready, loadingContent, content, progress } = useMathStore();
  const { toast } = useToast();

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterKind>("all");
  const [sectionId, setSectionId] = useState<string>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [focusIdx, setFocusIdx] = useState(0);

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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allQuestions.filter((item) => {
      if (sectionId !== "all" && String(item.section) !== sectionId) return false;
      if (filter === "finals" && !item.isFinal) return false;
      if (filter === "unsolved" && solvedSet.has(item.id)) return false;
      if (filter === "flagged" && !flaggedSet.has(item.id)) return false;
      if (q) {
        const hay = `${item.id} ${item.source} ${item.sectionCode} ${item.sectionTitle} ${item.rawText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allQuestions, sectionId, filter, search, solvedSet, flaggedSet]);

  useEffect(() => {
    if (focusIdx >= filtered.length) {
      setFocusIdx(Math.max(0, filtered.length - 1));
    }
  }, [filtered.length, focusIdx]);

  useEffect(() => {
    if (viewMode !== "focus") return undefined;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight") {
        setFocusIdx((i) => Math.min(filtered.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        setFocusIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [viewMode, filtered.length]);

  const handleCopyQuestion = async (rawText: string, id: number) => {
    try {
      await navigator.clipboard.writeText(rawText);
      toast({ title: `Soru #${id} LaTeX metni kopyalandı`, variant: "success" });
    } catch {
      toast({ title: "Kopyalama başarısız", variant: "danger" });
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
          <Button variant="primary" onClick={() => void mathActions.refreshContent()}>
            <RefreshCw size={14} strokeWidth={1.8} />
            Tekrar Dene
          </Button>
        </div>
      </div>
    );
  }

  const pct = counts.total > 0 ? Math.round((counts.solved / counts.total) * 100) : 0;
  const sectionOptions = [
    { value: "all", label: `Tüm Bölümler (${allSections.length})` },
    ...allSections.map((s) => ({
      value: String(s.id),
      label: `${s.code} · ${s.title}`
    }))
  ];

  const currentFocusQuestion = filtered[focusIdx];

  return (
    <div className="math-page">
      {/* Header Progress Strip */}
      <section className="math-hero-strip">
        <div className="math-hero-top">
          <div>
            <div className="math-hero-eyebrow">MATH 101 · FİNAL ÇALIŞMA MASASI</div>
            <h1 className="math-hero-title">
              {counts.solved} / {counts.total} soru çözüldü
              <span className="math-hero-pct">%{pct}</span>
            </h1>
          </div>
          <div className="math-hero-actions">
            <Button variant="secondary" size="sm" onClick={onOpenFormulas}>
              <BookOpen size={14} strokeWidth={1.8} />
              Formül Rehberi
            </Button>
            <SegmentedControl
              value={viewMode}
              onChange={(v) => setViewMode(v as ViewMode)}
              options={[
                { value: "list", label: "Liste" },
                { value: "focus", label: "Tek Soru" }
              ]}
            />
          </div>
        </div>
        <Progress value={pct} />
      </section>

      {/* Filter & Search Toolbar */}
      <section className="math-toolbar">
        <div className="math-search-wrap">
          <Search size={14} strokeWidth={1.8} className="math-search-icon" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Soru no, yıl veya konu ara (ör. 2025, arcsin, Riemann)..."
            className="math-search-input"
          />
        </div>

        <div className="math-section-select">
          <Select
            value={sectionId}
            onChange={(val) => {
              setSectionId(val);
              setFocusIdx(0);
            }}
            options={sectionOptions}
            searchable
          />
        </div>

        <div className="math-filter-pills" role="tablist" aria-label="Soru filtreleri">
          {(
            [
              { id: "all", label: "Tümü", count: counts.total },
              { id: "finals", label: "Finaller", count: counts.finals },
              { id: "unsolved", label: "Kalan", count: counts.unsolved },
              { id: "flagged", label: "Takıldım", count: counts.flagged }
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              className={`math-filter-pill${filter === tab.id ? " is-active" : ""}`}
              onClick={() => {
                setFilter(tab.id);
                setFocusIdx(0);
              }}
            >
              <span>{tab.label}</span>
              <span className="math-filter-count">{tab.count}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Questions Content */}
      {filtered.length === 0 ? (
        <div className="math-empty-card">
          <div>Seçili filtreye uygun soru bulunamadı.</div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setSearch("");
              setFilter("all");
              setSectionId("all");
            }}
          >
            Filtreleri Temizle
          </Button>
        </div>
      ) : viewMode === "focus" && currentFocusQuestion ? (
        <div className="math-focus-wrap">
          <div className="math-focus-nav">
            <Button
              variant="secondary"
              size="sm"
              disabled={focusIdx <= 0}
              onClick={() => setFocusIdx((i) => Math.max(0, i - 1))}
            >
              <ChevronLeft size={14} />
              Önceki
            </Button>
            <span className="math-focus-counter">
              Soru {focusIdx + 1} / {filtered.length}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={focusIdx >= filtered.length - 1}
              onClick={() => setFocusIdx((i) => Math.min(filtered.length - 1, i + 1))}
            >
              Sonraki
              <ChevronRight size={14} />
            </Button>
          </div>

          <QuestionCard
            question={currentFocusQuestion}
            solved={solvedSet.has(currentFocusQuestion.id)}
            flagged={flaggedSet.has(currentFocusQuestion.id)}
            onToggleSolved={() => void mathActions.toggleSolved(currentFocusQuestion.id)}
            onToggleFlagged={() => void mathActions.toggleFlagged(currentFocusQuestion.id)}
            onCopy={() => void handleCopyQuestion(currentFocusQuestion.rawText, currentFocusQuestion.id)}
          />
          <div className="math-focus-hint">İpucu: Klavyeden ← ve → ok tuşlarıyla sorular arasında gezebilirsin.</div>
        </div>
      ) : (
        <div className="math-questions-list">
          {filtered.map((q) => (
            <QuestionCard
              key={q.id}
              question={q}
              solved={solvedSet.has(q.id)}
              flagged={flaggedSet.has(q.id)}
              onToggleSolved={() => void mathActions.toggleSolved(q.id)}
              onToggleFlagged={() => void mathActions.toggleFlagged(q.id)}
              onCopy={() => void handleCopyQuestion(q.rawText, q.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function QuestionCard({
  question,
  solved,
  flagged,
  onToggleSolved,
  onToggleFlagged,
  onCopy
}: {
  question: {
    id: number;
    sectionCode: string;
    sectionTitle: string;
    source: string;
    isFinal: boolean;
    html: string;
  };
  solved: boolean;
  flagged: boolean;
  onToggleSolved: () => void;
  onToggleFlagged: () => void;
  onCopy: () => void;
}) {
  return (
    <article
      className={`math-q-card${solved ? " is-solved" : ""}${flagged ? " is-flagged" : ""}`}
    >
      <header className="math-q-head">
        <div className="math-q-meta">
          <span className="math-q-num">#{String(question.id).padStart(2, "0")}</span>
          <Badge variant={question.isFinal ? "warning" : "neutral"}>
            {question.isFinal && <Sparkles size={11} strokeWidth={2} />}
            {question.source}
          </Badge>
          <span className="math-q-section">
            {question.sectionCode} · {question.sectionTitle}
          </span>
        </div>

        <div className="math-q-actions">
          <button
            type="button"
            className={`math-q-btn${solved ? " is-solved" : ""}`}
            onClick={onToggleSolved}
            aria-pressed={solved}
          >
            <Check size={13} strokeWidth={2.2} />
            <span>{solved ? "Çözüldü" : "Çözdüm"}</span>
          </button>
          <button
            type="button"
            className={`math-q-btn${flagged ? " is-flagged" : ""}`}
            onClick={onToggleFlagged}
            aria-pressed={flagged}
          >
            <Flag size={13} strokeWidth={2} />
            <span>{flagged ? "Takıldım" : "İşaretle"}</span>
          </button>
          <button
            type="button"
            className="math-q-btn"
            onClick={onCopy}
            aria-label={`Soru ${question.id} metnini kopyala`}
          >
            <Copy size={13} strokeWidth={1.9} />
          </button>
        </div>
      </header>

      <div className="math-q-body">
        <MathRichText content={question.html} />
      </div>
    </article>
  );
}
