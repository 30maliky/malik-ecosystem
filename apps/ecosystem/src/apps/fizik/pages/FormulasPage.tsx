import { useEffect, useMemo, useRef, useState } from "react";
import {
  Badge,
  Button,
  DataTable,
  MathExpression,
  Progress,
  SpecialTerm,
  type DataTableColumn
} from "@malik/ui";
import { ArrowLeft, ArrowRight, Eye } from "lucide-react";
import { formatShortcutLabel, matchesShortcut, useShortcuts } from "../../../core/shortcuts";
import { buildTopicGlossary, MathBlock, MathGlossaryProvider, MathText } from "../components/MathText";
import { applyFormulaSm2, fizikActions, getAllFormulas, useFizikStore } from "../store";
import type { FizikFormula, FormulaSrsRecord } from "../types";

type FormulaItem = FizikFormula & {
  topicId: string;
  topicTitle: string;
};

type TopicFormulaRow = {
  id: string;
  orderNum: number;
  title: string;
  subtitle: string;
  totalCount: number;
  dueCount: number;
  masteredCount: number;
  activeFormulas: FormulaItem[];
} & Record<string, unknown>;

function formatIntervalPreview(rec: FormulaSrsRecord | undefined, quality: 1 | 2 | 3 | 4): string {
  if (quality === 1) return "10 dk";
  const next = applyFormulaSm2(rec, quality);
  if (next.intervalDays < 1) return `${Math.round(next.intervalDays * 24)} sa`;
  return `${Math.round(next.intervalDays)} gün`;
}

export function FormulasPage() {
  const { topics, progress } = useFizikStore();
  const shortcuts = useShortcuts();

  const [mode, setMode] = useState<"lobby" | "practice">("lobby");
  const [scope, setScope] = useState<"all" | "due">("all");
  const [deck, setDeck] = useState<FormulaItem[]>([]);
  const [cardIdx, setCardIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);

  const topicList = useMemo(() => Object.values(topics), [topics]);
  const allFormulas = useMemo<FormulaItem[]>(() => getAllFormulas(topics), [topics]);
  const allGlossary = useMemo(
    () => topicList.flatMap((t) => buildTopicGlossary(t)),
    [topicList]
  );

  const nowRef = useRef(Date.now());
  nowRef.current = Date.now();
  const isRatingRef = useRef(false);
  const isDue = (id: string) => {
    const rec = progress.formulaCards[id];
    return !rec || rec.dueAt <= nowRef.current;
  };
  const isMastered = (id: string) => {
    const rec = progress.formulaCards[id];
    return Boolean(rec && rec.intervalDays >= 3);
  };

  const dueCount = useMemo(
    () => allFormulas.filter((f) => isDue(f.id)).length,
    [allFormulas, progress.formulaCards]
  );

  const masteredCount = useMemo(
    () => allFormulas.filter((f) => isMastered(f.id)).length,
    [allFormulas, progress.formulaCards]
  );

  const topicRows = useMemo<TopicFormulaRow[]>(() => {
    let seq = 0;
    const rows: TopicFormulaRow[] = [];
    for (const t of topicList) {
      const list: FormulaItem[] = (t.formulas || []).map((f) => ({
        ...f,
        topicId: t.id,
        topicTitle: t.title
      }));
      if (list.length === 0) continue;
      const dueList = list.filter((f) => isDue(f.id));
      const mastered = list.filter((f) => isMastered(f.id)).length;
      const activeFormulas = scope === "due" ? dueList : list;
      if (scope === "due" && activeFormulas.length === 0) continue;
      rows.push({
        id: t.id,
        orderNum: ++seq,
        title: t.title,
        subtitle: t.subtitle || t.summary || "",
        totalCount: list.length,
        dueCount: dueList.length,
        masteredCount: mastered,
        activeFormulas
      });
    }
    return rows;
  }, [topicList, progress.formulaCards, scope]);

  const startPractice = (list: FormulaItem[], startIndex = 0) => {
    if (list.length === 0) return;
    isRatingRef.current = false;
    setDeck(list);
    setCardIdx(Math.max(0, Math.min(list.length - 1, startIndex)));
    setRevealed(false);
    setMode("practice");
  };

  const activeCard = mode === "practice" ? deck[cardIdx] : undefined;

  const rateCurrent = async (quality: 1 | 2 | 3 | 4) => {
    if (!activeCard || isRatingRef.current) return;
    isRatingRef.current = true;
    try {
      await fizikActions.reviewFormula(activeCard.id, quality);
      if (cardIdx + 1 < deck.length) {
        setRevealed(false);
        setCardIdx((i) => i + 1);
      } else {
        setRevealed(false);
        setMode("lobby");
      }
    } finally {
      isRatingRef.current = false;
    }
  };

  const goToCard = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= deck.length) return;
    setCardIdx(nextIdx);
    setRevealed(false);
  };

  useEffect(() => {
    if (mode !== "practice") return;
    document.documentElement.dataset.studySession = "true";
    return () => {
      delete document.documentElement.dataset.studySession;
    };
  }, [mode]);

  useEffect(() => {
    if (mode !== "practice") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (
        document.documentElement.dataset.overlayLock === "true" ||
        document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]')
      ) {
        return;
      }
      const tag = (document.activeElement?.tagName || "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key === "Escape") {
        e.preventDefault();
        setMode("lobby");
        return;
      }
      if (matchesShortcut(e, shortcuts.studyPrev) && cardIdx > 0) {
        e.preventDefault();
        goToCard(cardIdx - 1);
        return;
      }
      if (matchesShortcut(e, shortcuts.studyNext) && cardIdx + 1 < deck.length) {
        e.preventDefault();
        goToCard(cardIdx + 1);
        return;
      }
      if (!activeCard) return;
      if (matchesShortcut(e, shortcuts.studyReveal)) {
        e.preventDefault();
        setRevealed((v) => !v);
      } else if (revealed && ["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        void rateCurrent(Number(e.key) as 1 | 2 | 3 | 4);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mode, activeCard, revealed, cardIdx, deck.length, shortcuts]);

  const columns = useMemo<DataTableColumn<TopicFormulaRow>[]>(
    () => [
      {
        key: "orderNum",
        header: "#",
        width: "56px",
        sortable: true,
        sortValue: (row) => row.orderNum,
        render: (row) => <span className="fz-q-num-pill">{String(row.orderNum).padStart(2, "0")}</span>
      },
      {
        key: "title",
        header: "Konu",
        sortable: true,
        sortValue: (row) => row.title,
        render: (row) => (
          <div className="fz-stack-sm" style={{ gap: 2 }}>
            <strong className="fz-hairline-title">
              <MathText text={row.title} />
            </strong>
            {row.subtitle && <span className="fz-q-table-preview">{row.subtitle}</span>}
            <span className="fz-mobile-sub-meta">
              {row.totalCount} formül · {row.masteredCount}/{row.totalCount} kalıcı
              {row.dueCount > 0 ? ` · ${row.dueCount} bekliyor` : ""}
            </span>
          </div>
        )
      },
      {
        key: "totalCount",
        header: "Formül",
        sortable: true,
        sortValue: (row) => (scope === "due" ? row.dueCount : row.totalCount),
        render: (row) => (
          <Badge variant={scope === "due" ? "accent" : "neutral"}>
            {scope === "due" ? `${row.dueCount} bekliyor` : `${row.totalCount} formül`}
          </Badge>
        )
      },
      {
        key: "masteredCount",
        header: "İlerleme",
        sortable: true,
        sortValue: (row) => row.masteredCount,
        render: (row) => (
          <span className="fz-hairline-sub">
            {row.masteredCount}/{row.totalCount} kalıcı
            {row.dueCount > 0 ? ` · ${row.dueCount} tekrar bekliyor` : ""}
          </span>
        )
      },
      {
        key: "status",
        header: "Durum",
        align: "right",
        sortable: true,
        sortValue: (row) =>
          row.masteredCount === row.totalCount
            ? "done"
            : row.dueCount > 0
              ? "due"
              : "learning",
        render: (row) => {
          if (row.masteredCount === row.totalCount && row.totalCount > 0) {
            return (
              <Badge variant="success" dot>
                Kalıcı
              </Badge>
            );
          }
          if (row.dueCount > 0) {
            return (
              <Badge variant="accent" dot>
                Tekrar Bekliyor
              </Badge>
            );
          }
          return (
            <Badge variant="neutral" dot>
              Çalışılıyor
            </Badge>
          );
        }
      }
    ],
    [scope]
  );

  const masteredPct = allFormulas.length
    ? Math.round((masteredCount / allFormulas.length) * 100)
    : 0;
  const ringRadius = 23;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc - (masteredPct / 100) * ringCirc;

  // ===== SM-2 Active Study Stage =====
  if (mode === "practice" && activeCard) {
    const rec = progress.formulaCards[activeCard.id];
    const progressPct = Math.round(((cardIdx + (revealed ? 0.5 : 0)) / Math.max(1, deck.length)) * 100);

    return (
      <MathGlossaryProvider entries={allGlossary}>
        <div className="fz-page">
          <div className="fz-sm2-topbar">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<ArrowLeft size={14} strokeWidth={1.8} />}
              onClick={() => setMode("lobby")}
            >
              Formüllere Dön
            </Button>

            <div className="fz-sm2-progress-wrap">
              <Progress value={progressPct} size="sm" variant="accent" showValue={false} />
            </div>

            <span className="fz-sm2-counter">
              <span>
                {cardIdx + 1} / {deck.length}
              </span>
            </span>
          </div>

          <section className="fz-sm2-card" aria-label="SM-2 Formül Kartı">
            <div className="fz-sm2-card-head">
              <span className="fz-q-num-pill">Formül {cardIdx + 1}</span>
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Eye size={13} strokeWidth={1.8} />}
                onClick={() => setRevealed((v) => !v)}
              >
                {revealed ? "Formülü Gizle" : "Formülü Göster"}
              </Button>
            </div>

            <div
              className={`fz-sm2-stage${revealed ? " is-revealed" : ""}`}
              onClick={() => {
                if (!revealed) setRevealed(true);
              }}
            >
              <h2 className="fz-sm2-title">
                <MathText text={activeCard.name} />
              </h2>
              <p className="fz-sm2-meaning">
                <MathText text={activeCard.meaning} />
              </p>

              {revealed && (
                <div className="fz-sm2-answer">
                  <div className="fz-sm2-answer-math">
                    <MathBlock latex={activeCard.latex} copyable />
                  </div>

                  {activeCard.variables && activeCard.variables.length > 0 && (
                    <div className="fz-var-list is-centered">
                      {activeCard.variables.map((v, i) => (
                        <span key={i} className="fz-var-chip">
                          <MathExpression latex={v.symbol} variant="pill" meaning={v.meaning} unit={v.unit} />
                          <span>
                            <MathText text={v.meaning} />
                          </span>
                          {v.unit && <SpecialTerm kind="unit">{v.unit}</SpecialTerm>}
                        </span>
                      ))}
                    </div>
                  )}

                  {activeCard.whenToUse && (
                    <div className="fz-sm2-when">
                      <strong>Ne zaman kullanılır?</strong> <MathText text={activeCard.whenToUse} />
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {revealed && (
            <div className="fz-rate-strip">
              {(
                [
                  { q: 1 as const, label: "Tekrar", key: "1" },
                  { q: 2 as const, label: "Zor", key: "2" },
                  { q: 3 as const, label: "İyi", key: "3" },
                  { q: 4 as const, label: "Kolay", key: "4" }
                ] as const
              ).map((item) => (
                <button
                  key={item.q}
                  type="button"
                  className={`fz-rate-seg is-r${item.q}`}
                  onClick={() => void rateCurrent(item.q)}
                >
                  <span className="fz-rate-top">
                    <kbd className="fz-kbd fz-q-kbd-hint">{item.key}</kbd>
                    <span>{item.label}</span>
                  </span>
                  <span className="fz-rate-sub">{formatIntervalPreview(rec, item.q)}</span>
                </button>
              ))}
            </div>
          )}

          <div className="fz-section-pager">
            <Button
              variant="secondary"
              size="md"
              disabled={cardIdx === 0}
              leftIcon={<ArrowLeft size={14} strokeWidth={1.8} />}
              onClick={() => goToCard(cardIdx - 1)}
            >
              Önceki
            </Button>

            <span className="fz-q-kbd-hint">
              <kbd className="fz-kbd">{formatShortcutLabel(shortcuts.studyReveal)}</kbd> Göster ·{" "}
              <kbd className="fz-kbd">1–4</kbd> Puanla ·{" "}
              <kbd className="fz-kbd">{formatShortcutLabel(shortcuts.studyPrev)}</kbd>{" "}
              <kbd className="fz-kbd">{formatShortcutLabel(shortcuts.studyNext)}</kbd> Gezin ·{" "}
              <kbd className="fz-kbd">Esc</kbd> Bitir
            </span>

            <Button
              variant="primary"
              size="md"
              disabled={cardIdx + 1 >= deck.length}
              rightIcon={<ArrowRight size={14} strokeWidth={1.8} />}
              onClick={() => goToCard(cardIdx + 1)}
            >
              Sonraki Formül
            </Button>
          </div>
        </div>
      </MathGlossaryProvider>
    );
  }

  // ===== Main Topic-Based Formula Lobby (DataTable) =====
  return (
    <MathGlossaryProvider entries={allGlossary}>
      <div className="fz-page">
        <section className="fz-hero" aria-label="Formül ve SM-2 özeti">
          <div className="fz-hero-left">
            <div className="fz-ring-wrap" aria-label={`Kalıcı oran %${masteredPct}`}>
              <svg width="56" height="56" className="fz-ring-svg">
                <circle cx="28" cy="28" r={ringRadius} strokeWidth="4.5" className="fz-ring-track" />
                <circle
                  cx="28"
                  cy="28"
                  r={ringRadius}
                  strokeWidth="4.5"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                  className="fz-ring-fill"
                />
              </svg>
              <span className="fz-ring-pct">%{masteredPct}</span>
            </div>
            <div>
              <h1 className="fz-hero-title">Formüller &amp; SM-2</h1>
              <p className="fz-hero-sub">
                {topicRows.length} konu · {allFormulas.length} formül · {dueCount} tekrar bekliyor ·{" "}
                {masteredCount} kalıcı
              </p>
            </div>
          </div>

          <div className="fz-hero-right">
            <div className="fz-capsule">
              <div className="fz-cap-cell">
                <span className="fz-cap-lbl">Formül</span>
                <span className="fz-cap-val">{allFormulas.length}</span>
              </div>
              <div className="fz-cap-cell">
                <span className="fz-cap-lbl">Bekleyen</span>
                <span className="fz-cap-val is-accent">{dueCount}</span>
              </div>
              <div className="fz-cap-cell">
                <span className="fz-cap-lbl">Kalıcı</span>
                <span className="fz-cap-val is-ok">{masteredCount}</span>
              </div>
            </div>
          </div>
        </section>

        <div className="fz-lobby-table">
          <DataTable<TopicFormulaRow>
          data={topicRows}
          columns={columns}
          rowKey={(row) => row.id}
          searchable
          searchPlaceholder="Konu ara..."
          searchFilter={(row, rawQuery) => {
            const needle = rawQuery.toLowerCase();
            return `${row.title} ${row.subtitle}`.toLowerCase().includes(needle);
          }}
          toggle={{
            value: scope,
            onChange: (val) => setScope(val === "due" ? "due" : "all"),
            ariaLabel: "Formül kapsamı",
            options: [
              { value: "all", label: "Tümü", count: allFormulas.length },
              { value: "due", label: "Tekrar Bekleyenler", count: dueCount }
            ]
          }}
          selectable
          paginated
          defaultPageSize={10}
          pageSizeOptions={[10, 20, 50]}
          onRowClick={(row) => startPractice(row.activeFormulas, 0)}
          toolbarActions={[
            {
              id: "start",
              variant: "primary",
              label: (filteredRows) =>
                `Çalışmaya Başla (${filteredRows.reduce((sum, r) => sum + r.activeFormulas.length, 0)})`,
              rightIcon: <ArrowRight size={14} strokeWidth={1.8} />,
              disabled: (filteredRows) =>
                filteredRows.every((r) => r.activeFormulas.length === 0),
              onClick: (filteredRows) => {
                const list = filteredRows.flatMap((r) => r.activeFormulas);
                startPractice(list, 0);
              }
            }
          ]}
          bulkAction={{
            variant: "primary",
            label: (selectedRows) =>
              `Seçilen Konuları Çalış (${selectedRows.reduce((sum, r) => sum + r.activeFormulas.length, 0)})`,
            rightIcon: <ArrowRight size={14} strokeWidth={1.8} />,
            disabled: (selectedRows) =>
              selectedRows.every((r) => r.activeFormulas.length === 0),
            onClick: (selectedRows, clearSelection) => {
              const list = selectedRows.flatMap((r) => r.activeFormulas);
              clearSelection();
              startPractice(list, 0);
            }
          }}
          emptyTitle={
            scope === "due" ? "Tekrar bekleyen formül yok" : "Henüz formül eklenmedi"
          }
          emptyDescription={
            scope === "due"
              ? "Tüm formüllerin güncel; istersen Tümü görünümünden baştan tekrar edebilirsin."
              : "Konular eklendikçe formüller burada otomatik listelenir."
          }
        />
        </div>
      </div>
    </MathGlossaryProvider>
  );
}
