import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Flag,
  Play,
  RefreshCw,
  Search,
  Sparkles
} from "lucide-react";
import { Badge, Button, Input, Progress, useToast } from "@malik/ui";
import { MathRichText } from "../MathText";
import { mathActions, useMathStore } from "../store";
import "../math101.css";

type FilterKind = "all" | "finals" | "unsolved" | "flagged";

export function QuestionsPage({ onOpenFormulas }: { onOpenFormulas: () => void }) {
  const { ready, loadingContent, content, progress } = useMathStore();
  const { toast } = useToast();

  // "overview" = professional landing dashboard; "solve" = focused single-question desk + right rail
  const [stage, setStage] = useState<"overview" | "solve">("overview");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterKind>("all");
  const [sectionId, setSectionId] = useState<number | "all">("all");
  const [activeIdx, setActiveIdx] = useState(0);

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
      return { ...sec, total: qs.length, solved, finals, pct: qs.length ? Math.round((solved / qs.length) * 100) : 0 };
    });
  }, [allSections, allQuestions, solvedSet]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allQuestions.filter((item) => {
      if (sectionId !== "all" && item.section !== sectionId) return false;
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
    if (activeIdx >= filtered.length) {
      setActiveIdx(Math.max(0, filtered.length - 1));
    }
  }, [filtered.length, activeIdx]);

  useEffect(() => {
    if (stage !== "solve") return undefined;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight") {
        setActiveIdx((i) => Math.min(filtered.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        setActiveIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stage, filtered.length]);

  const startSolving = (opts?: { filter?: FilterKind; section?: number | "all" }) => {
    const nextFilter = opts?.filter ?? "all";
    const nextSection = opts?.section ?? "all";
    setFilter(nextFilter);
    setSectionId(nextSection);
    setSearch("");

    // Pick the first unsolved question in the target subset
    const subset = allQuestions.filter((item) => {
      if (nextSection !== "all" && item.section !== nextSection) return false;
      if (nextFilter === "finals" && !item.isFinal) return false;
      if (nextFilter === "unsolved" && solvedSet.has(item.id)) return false;
      if (nextFilter === "flagged" && !flaggedSet.has(item.id)) return false;
      return true;
    });
    const firstUnsolvedIdx = subset.findIndex((q) => !solvedSet.has(q.id));
    setActiveIdx(firstUnsolvedIdx >= 0 ? firstUnsolvedIdx : 0);
    setStage("solve");
  };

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
      <div className="math-shell">
        <div className="math-empty-card">
          <RefreshCw size={20} strokeWidth={1.75} className="math-spin" />
          <div>MATH 101 soru bankası buluttan yükleniyor...</div>
        </div>
      </div>
    );
  }

  if (allQuestions.length === 0) {
    return (
      <div className="math-shell">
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

  // =========================================================================
  // VIEW 1: PROFESSIONAL OVERVIEW DASHBOARD + RIGHT SECTION RAIL
  // =========================================================================
  if (stage === "overview") {
    return (
      <div className="math-layout">
        <div className="math-main-col">
          <section className="math-overview-hero">
            <div className="math-overview-top">
              <div>
                <div className="math-eyebrow">MATH 101 · FİNAL ÇALIŞMA MASASI</div>
                <h1 className="math-title">
                  {counts.solved === 0
                    ? "Final hazırlığına başla"
                    : counts.unsolved === 0
                      ? "Tüm 118 soruyu tamamladın"
                      : `${counts.unsolved} soru kaldı`}
                </h1>
                <p className="math-subtitle">
                  12 bölüm, {counts.total} derlenmiş soru ({counts.finals} geçmiş final sorusu) ve
                  interaktif görsel formül rehberi.
                </p>
              </div>
              <div className="math-overview-cta">
                <Button variant="primary" onClick={() => startSolving({ filter: "all", section: "all" })}>
                  <Play size={14} strokeWidth={2.2} />
                  {counts.solved > 0 ? "Kaldığın Yerden Devam Et" : "Soru Çözmeye Başla"}
                </Button>
                <Button variant="secondary" onClick={onOpenFormulas}>
                  <BookOpen size={14} strokeWidth={1.8} />
                  Formül Rehberi
                </Button>
              </div>
            </div>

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
                <span className="math-kpi-hint">Sadece final sorularıyla başla →</span>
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
          </section>

          <section className="math-sections-wrap">
            <div className="math-section-heading">
              <span>BÖLÜMLER (12)</span>
              <span className="math-section-sub">Bir bölüme tıklayarak doğrudan o konudan soru çözmeye başla</span>
            </div>
            <div className="math-section-grid">
              {sectionStats.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  className={`math-sec-card${sec.solved === sec.total && sec.total > 0 ? " is-done" : ""}`}
                  onClick={() => startSolving({ filter: "all", section: sec.id })}
                >
                  <div className="math-sec-top">
                    <span className="math-sec-code">{sec.code}</span>
                    {sec.finals > 0 && <Badge variant="warning">{sec.finals} final</Badge>}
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

        {/* Right Rail: Section Outline (Farsca LessonsPage DNA) */}
        <aside className="math-right-rail" aria-label="Ders çizelgesi">
          <div className="math-rail-head">
            <span>DERS ÇİZELGESİ</span>
            <span className="math-rail-pct">%{pct}</span>
          </div>
          <div className="math-rail-list">
            {sectionStats.map((sec) => {
              const done = sec.total > 0 && sec.solved === sec.total;
              return (
                <button
                  key={sec.id}
                  type="button"
                  className={`math-rail-item${done ? " is-done" : ""}`}
                  onClick={() => startSolving({ filter: "all", section: sec.id })}
                >
                  <span className="math-rail-dot" aria-hidden="true" />
                  <span className="math-rail-label">
                    <b>{sec.code}</b> · {sec.title}
                  </span>
                  <span className="math-rail-count">
                    {sec.solved}/{sec.total}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: FOCUSED SINGLE-QUESTION WORKSPACE + RIGHT QUESTION MATRIX RAIL
  // =========================================================================
  const currentQ = filtered[activeIdx];

  return (
    <div className="math-layout">
      <div className="math-main-col">
        {/* Top Control Bar */}
        <div className="math-solve-topbar">
          <div className="math-solve-left">
            <Button variant="secondary" size="sm" onClick={() => setStage("overview")}>
              <ArrowLeft size={14} strokeWidth={1.9} />
              Ana Sayfa
            </Button>
            <div className="math-filter-pills" role="tablist" aria-label="Soru filtreleri">
              {(
                [
                  { id: "all", label: "Tümü" },
                  { id: "finals", label: "Finaller" },
                  { id: "unsolved", label: "Kalan" },
                  { id: "flagged", label: "Takıldım" }
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === tab.id}
                  className={`math-pill${filter === tab.id ? " is-active" : ""}`}
                  onClick={() => {
                    setFilter(tab.id);
                    setActiveIdx(0);
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="math-solve-right">
            <Button variant="secondary" size="sm" onClick={onOpenFormulas}>
              <BookOpen size={14} strokeWidth={1.8} />
              Formül Rehberi
            </Button>
          </div>
        </div>

        {/* Single Focused Question Card */}
        {!currentQ ? (
          <div className="math-empty-card">
            <div>Bu filtrede gösterilecek soru kalmadı.</div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setFilter("all");
                setSectionId("all");
                setSearch("");
              }}
            >
              Tüm Sorulara Dön
            </Button>
          </div>
        ) : (
          <article
            className={`math-focus-card${solvedSet.has(currentQ.id) ? " is-solved" : ""}${flaggedSet.has(currentQ.id) ? " is-flagged" : ""}`}
          >
            <header className="math-focus-head">
              <div className="math-q-meta">
                <span className="math-q-num">SORU #{String(currentQ.id).padStart(2, "0")}</span>
                <Badge variant={currentQ.isFinal ? "warning" : "neutral"}>
                  {currentQ.isFinal && <Sparkles size={11} strokeWidth={2} />}
                  {currentQ.source}
                </Badge>
                <span className="math-q-sec-label">
                  {currentQ.sectionCode} · {currentQ.sectionTitle}
                </span>
              </div>
              <span className="math-focus-pos">
                {activeIdx + 1} / {filtered.length}
              </span>
            </header>

            <div className="math-focus-body">
              <MathRichText content={currentQ.html} />
            </div>

            <footer className="math-focus-foot">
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
                  onClick={() => void handleCopyQuestion(currentQ.rawText, currentQ.id)}
                >
                  <Copy size={14} strokeWidth={1.9} />
                  <span>Kopyala</span>
                </button>
              </div>

              <div className="math-nav-pair">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={activeIdx <= 0}
                  onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
                >
                  <ChevronLeft size={14} />
                  Önceki
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={activeIdx >= filtered.length - 1}
                  onClick={() => setActiveIdx((i) => Math.min(filtered.length - 1, i + 1))}
                >
                  Sonraki
                  <ChevronRight size={14} />
                </Button>
              </div>
            </footer>
          </article>
        )}
      </div>

      {/* Right Rail: Search + Section Filter + Question Number Matrix */}
      <aside className="math-right-rail" aria-label="Soru çizelgesi">
        <div className="math-rail-head">
          <span>SORU ÇİZELGESİ</span>
          <span className="math-rail-pct">
            {counts.solved}/{counts.total}
          </span>
        </div>

        <div className="math-rail-search">
          <Search size={13} strokeWidth={1.8} className="math-rail-search-icon" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setActiveIdx(0);
            }}
            placeholder="Ara (2025, arcsin...)"
            className="math-rail-search-input"
          />
        </div>

        <div className="math-rail-sections-mini">
          <button
            type="button"
            className={`math-mini-sec${sectionId === "all" ? " is-active" : ""}`}
            onClick={() => {
              setSectionId("all");
              setActiveIdx(0);
            }}
          >
            Tümü
          </button>
          {allSections.map((sec) => (
            <button
              key={sec.id}
              type="button"
              className={`math-mini-sec${sectionId === sec.id ? " is-active" : ""}`}
              onClick={() => {
                setSectionId(sec.id);
                setActiveIdx(0);
              }}
            >
              {sec.code}
            </button>
          ))}
        </div>

        <div className="math-matrix">
          {filtered.map((q, idx) => {
            const isActive = idx === activeIdx;
            const isSolved = solvedSet.has(q.id);
            const isFlagged = flaggedSet.has(q.id);
            return (
              <button
                key={q.id}
                type="button"
                className={`math-cell${isActive ? " is-active" : ""}${isSolved ? " is-solved" : ""}${isFlagged ? " is-flagged" : ""}`}
                onClick={() => setActiveIdx(idx)}
              >
                {q.id}
              </button>
            );
          })}
        </div>
      </aside>
    </div>
  );
}
