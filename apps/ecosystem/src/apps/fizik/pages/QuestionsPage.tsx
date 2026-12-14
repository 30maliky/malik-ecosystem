import { useEffect, useMemo, useState } from "react";
import {
  Badge,
  Button,
  DataTable,
  Progress,
  useToast,
  type DataTableColumn
} from "@malik/ui";
import { ArrowLeft, ArrowRight, Check, Eye, HelpCircle, RotateCcw } from "lucide-react";
import { formatShortcutLabel, matchesShortcut, useShortcuts } from "../../../core/shortcuts";
import type { AppRuntimeContext } from "../../../core/types";
import { buildTopicGlossary, MathGlossaryProvider, MathText } from "../components/MathText";
import { AnimationEmbed, MediaEmbed } from "../components/PhysicsBlocks";
import { fizikActions, useFizikStore } from "../store";
import type { FizikQuestion, QuestionStatus } from "../types";

type TopicQuestionRow = {
  id: string;
  orderNum: number;
  title: string;
  subtitle: string;
  totalCount: number;
  correctCount: number;
  wrongCount: number;
  activeQuestions: FizikQuestion[];
} & Record<string, unknown>;

export function QuestionsPage({ ctx: _ctx }: { ctx: AppRuntimeContext }) {
  const { topics, progress, revision } = useFizikStore();
  const { toast } = useToast();
  const shortcuts = useShortcuts();

  // Active solve session state
  const [mode, setMode] = useState<"lobby" | "solve">("lobby");
  const [queue, setQueue] = useState<FizikQuestion[]>([]);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  const [showSolution, setShowSolution] = useState(false);

  const [scope, setScope] = useState<"all" | "wrong">("all");
  const topicList = useMemo(() => Object.values(topics), [topics]);
  const topicGlossary = useMemo(
    () => topicList.flatMap((t) => buildTopicGlossary(t)),
    [topicList]
  );

  const allQuestions = useMemo<FizikQuestion[]>(
    () => topicList.flatMap((t) => t.questions || []),
    [topicList]
  );

  const correctCount = allQuestions.filter(
    (q) => progress.questionStatus[q.id] === "correct"
  ).length;
  const wrongCount = allQuestions.filter(
    (q) => progress.questionStatus[q.id] === "wrong"
  ).length;
  const accuracyPct = allQuestions.length
    ? Math.round((correctCount / allQuestions.length) * 100)
    : 0;

  const topicRows = useMemo<TopicQuestionRow[]>(() => {
    let seq = 0;
    const rows: TopicQuestionRow[] = [];
    for (const t of topicList) {
      const qs = t.questions || [];
      if (qs.length === 0) continue;
      const wrongQs = qs.filter((q) => progress.questionStatus[q.id] === "wrong");
      const activeQuestions = scope === "wrong" ? wrongQs : qs;
      if (scope === "wrong" && activeQuestions.length === 0) continue;
      rows.push({
        id: t.id,
        orderNum: ++seq,
        title: t.title,
        subtitle: t.subtitle || t.summary || "",
        totalCount: qs.length,
        correctCount: qs.filter((q) => progress.questionStatus[q.id] === "correct").length,
        wrongCount: wrongQs.length,
        activeQuestions
      });
    }
    return rows;
  }, [topicList, progress.questionStatus, scope]);

  // Lock global shell arrow shortcuts while in active solve mode
  useEffect(() => {
    if (mode !== "solve") return;
    document.documentElement.dataset.studySession = "true";
    return () => {
      delete document.documentElement.dataset.studySession;
    };
  }, [mode]);

  const hydrateQuestionState = (q: FizikQuestion | undefined) => {
    if (!q) {
      setPicked(null);
      setGaveUp(false);
      setShowSolution(false);
      return;
    }
    const saved = progress.questionAttempts?.[q.id];
    const validPick =
      typeof saved?.pickedOption === "number" &&
      q.options &&
      saved.pickedOption >= 0 &&
      saved.pickedOption < q.options.length
        ? saved.pickedOption
        : null;
    setPicked(validPick);
    setGaveUp(Boolean(saved?.gaveUp));
    setShowSolution(Boolean(saved?.showSolution));
  };

  const startSession = (list: FizikQuestion[], startIndex = 0) => {
    if (list.length === 0) return;
    const nextIdx = Math.max(0, Math.min(list.length - 1, startIndex));
    setQueue(list);
    setIdx(nextIdx);
    hydrateQuestionState(list[nextIdx]);
    setMode("solve");
  };

  const current = mode === "solve" ? queue[idx] : undefined;
  const hasOptions = Boolean(current?.options && current.options.length > 0);
  const isAnswered = picked !== null || gaveUp;

  const recordSessionResult = async (q: FizikQuestion, result: QuestionStatus) => {
    await fizikActions.recordQuestionResult(q.id, result);
  };

  const handlePickOption = (q: FizikQuestion, optIdx: number) => {
    if (picked !== null || gaveUp) return;
    setPicked(optIdx);
    const status: QuestionStatus | undefined =
      typeof q.correctOption === "number"
        ? optIdx === q.correctOption
          ? "correct"
          : "wrong"
        : undefined;
    void fizikActions.submitQuestionAnswer(q.id, { pickedOption: optIdx, gaveUp: false }, status);
  };

  const handleGiveUp = (q: FizikQuestion) => {
    if (picked !== null || gaveUp) return;
    setGaveUp(true);
    setShowSolution(true);
    void fizikActions.submitQuestionAnswer(
      q.id,
      { pickedOption: null, gaveUp: true, showSolution: true },
      "wrong"
    );
  };

  const handleRetryQuestion = (q: FizikQuestion) => {
    setPicked(null);
    setGaveUp(false);
    setShowSolution(false);
    void fizikActions.clearQuestionAttempt(q.id);
  };

  const handleToggleSolution = (q: FizikQuestion) => {
    const nextShow = !showSolution;
    setShowSolution(nextShow);
    void fizikActions.saveQuestionAttempt(q.id, { showSolution: nextShow });
  };

  const goToIndex = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= queue.length) return;
    setIdx(nextIdx);
    hydrateQuestionState(queue[nextIdx]);
  };

  const finishSession = () => {
    setMode("lobby");
  };

  const handleNext = () => {
    if (idx + 1 < queue.length) {
      goToIndex(idx + 1);
    }
  };

  useEffect(() => {
    if (mode !== "solve" || !current) return;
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

      const key = e.key.toLowerCase();

      if (e.key === "Escape") {
        e.preventDefault();
        finishSession();
        return;
      }

      if (matchesShortcut(e, shortcuts.studyPrev) && idx > 0) {
        e.preventDefault();
        goToIndex(idx - 1);
        return;
      }

      if (matchesShortcut(e, shortcuts.studyNext)) {
        e.preventDefault();
        handleNext();
        return;
      }

      if (e.key === "Enter" && (isAnswered || showSolution)) {
        e.preventDefault();
        handleNext();
        return;
      }

      if (matchesShortcut(e, shortcuts.studySolution)) {
        e.preventDefault();
        handleToggleSolution(current);
        return;
      }

      if (hasOptions && !isAnswered && current.options) {
        const keyMap: Record<string, number> = {
          "1": 0, "2": 1, "3": 2, "4": 3,
          a: 0, b: 1, c: 2, d: 3
        };
        const optIdx = keyMap[key];
        if (typeof optIdx === "number" && optIdx < current.options.length) {
          e.preventDefault();
          handlePickOption(current, optIdx);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mode, current, idx, queue.length, picked, gaveUp, isAnswered, showSolution, hasOptions, shortcuts]);

  const columns = useMemo<DataTableColumn<TopicQuestionRow>[]>(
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
          <div className="fz-stack-sm" style={{ gap: 3 }}>
            <strong className="fz-hairline-title">
              <MathText text={row.title} />
            </strong>
            {row.subtitle && <span className="fz-q-table-preview">{row.subtitle}</span>}
            <span className="fz-mobile-sub-meta">
              {row.totalCount} soru · {row.correctCount}/{row.totalCount} doğru
              {row.wrongCount > 0 ? ` · ${row.wrongCount} yanlış` : ""}
            </span>
          </div>
        )
      },
      {
        key: "totalCount",
        header: "Soru",
        sortable: true,
        sortValue: (row) => row.activeQuestions.length,
        render: (row) => (
          <Badge variant={scope === "wrong" ? "danger" : "neutral"}>
            {scope === "wrong"
              ? `${row.wrongCount} yanlış`
              : `${row.totalCount} soru`}
          </Badge>
        )
      },
      {
        key: "correctCount",
        header: "İlerleme",
        sortable: true,
        sortValue: (row) => row.correctCount,
        render: (row) => (
          <span className="fz-hairline-sub">
            {row.correctCount}/{row.totalCount} doğru
            {row.wrongCount > 0 ? ` · ${row.wrongCount} yanlış` : ""}
          </span>
        )
      },
      {
        key: "status",
        header: "Durum",
        align: "right",
        sortable: true,
        sortValue: (row) =>
          row.correctCount === row.totalCount
            ? "done"
            : row.wrongCount > 0
              ? "wrong"
              : row.correctCount > 0
                ? "progress"
                : "pending",
        render: (row) => {
          if (row.correctCount === row.totalCount && row.totalCount > 0) {
            return (
              <Badge variant="success" dot>
                Tamamlandı
              </Badge>
            );
          }
          if (row.wrongCount > 0) {
            return (
              <Badge variant="danger" dot>
                Yanlış Var
              </Badge>
            );
          }
          if (row.correctCount > 0) {
            return (
              <Badge variant="accent" dot>
                Devam Ediyor
              </Badge>
            );
          }
          return (
            <Badge variant="neutral" dot>
              Bekliyor
            </Badge>
          );
        }
      }
    ],
    [scope]
  );

  const ringRadius = 23;
  const ringCirc = 2 * Math.PI * ringRadius;

  // ===== MODE 2: FOCUSED SINGLE-QUESTION SOLVE STAGE =====
  if (mode === "solve" && current) {
    const progressPct = Math.round(((idx + (isAnswered ? 1 : 0.35)) / Math.max(1, queue.length)) * 100);
    const queueSolved = queue.filter((q) => Boolean(progress.questionStatus[q.id])).length;
    const queueCorrect = queue.filter((q) => progress.questionStatus[q.id] === "correct").length;
    const currentStatus = progress.questionStatus[current.id];

    return (
      <MathGlossaryProvider entries={topicGlossary}>
        <div className="fz-page">
          <div className="fz-sm2-topbar">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<ArrowLeft size={14} strokeWidth={1.8} />}
              onClick={finishSession}
            >
              Atölyeye Dön
            </Button>

            <div className="fz-sm2-progress-wrap">
              <Progress value={progressPct} size="sm" variant="accent" showValue={false} />
            </div>

            <span className="fz-sm2-counter">
              <span>
                {idx + 1} / {queue.length}
              </span>
              {queueSolved > 0 && (
                <>
                  <span className="fz-sm2-sep" aria-hidden="true">·</span>
                  <span>
                    {queueCorrect}/{queueSolved} doğru
                  </span>
                </>
              )}
            </span>
          </div>

          <article className="fz-q-stage">
            <header className="fz-q-stage-head">
              <div className="fz-row">
                <span className="fz-q-num-pill">Soru {idx + 1}</span>
                {currentStatus && (
                  <Badge variant={currentStatus === "correct" ? "success" : "danger"} dot>
                    {currentStatus === "correct" ? "Doğru" : "Yanlış"}
                  </Badge>
                )}
              </div>

              <div className="fz-actions">
                <Button
                  variant="ghost"
                  size="sm"
                  leftIcon={<Eye size={13} strokeWidth={1.8} />}
                  onClick={() => handleToggleSolution(current)}
                >
                  {showSolution ? "Çözümü Gizle" : "Çözüm"}
                </Button>
              </div>
            </header>

            <div className="fz-q-stage-body">
              <div className="fz-q-prompt">
                <MathText text={current.prompt} />
              </div>

              {current.mediaFile && (
                <MediaEmbed file={current.mediaFile} title="Soru Görseli" reloadKey={revision} />
              )}
              {current.animationFile && (
                <AnimationEmbed
                  file={current.animationFile}
                  title="Soru Simülasyonu"
                  height={300}
                  reloadKey={revision}
                />
              )}

              {hasOptions ? (
                <>
                  <div className="fz-checkpoint-opts">
                    {current.options!.map((opt, optIdx) => {
                      let cls = "fz-opt-btn";
                      if (isAnswered && typeof current.correctOption === "number") {
                        if (optIdx === current.correctOption) cls += " is-correct";
                        else if (picked !== null && optIdx === picked) cls += " is-wrong";
                        else cls += " is-dim";
                      }
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          className={cls}
                          disabled={isAnswered}
                          onClick={() => handlePickOption(current, optIdx)}
                        >
                          <span className="fz-opt-key">{String.fromCharCode(65 + optIdx)}</span>
                          <span className="fz-opt-text">
                            <MathText text={opt} />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {!isAnswered && !currentStatus ? (
                    <div className="fz-actions">
                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<HelpCircle size={14} strokeWidth={1.8} />}
                        onClick={() => handleGiveUp(current)}
                      >
                        Çözemedim
                      </Button>
                    </div>
                  ) : isAnswered ? (
                    <div className="fz-actions">
                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<RotateCcw size={14} strokeWidth={1.8} />}
                        onClick={() => handleRetryQuestion(current)}
                      >
                        Tekrar Dene
                      </Button>
                    </div>
                  ) : null}
                </>
              ) : !currentStatus ? (
                <div className="fz-actions">
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Check size={14} strokeWidth={2} />}
                    onClick={async () => {
                      await recordSessionResult(current, "correct");
                      toast({ variant: "success", title: "Doğru olarak kaydedildi" });
                    }}
                  >
                    Doğru
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={async () => {
                      await recordSessionResult(current, "wrong");
                      toast({ variant: "warning", title: "Yanlış olarak kaydedildi" });
                    }}
                  >
                    Yanlış
                  </Button>
                </div>
              ) : null}

              {showSolution && (
                <div className="fz-solution-box">
                  <div className="fz-callout-head">
                    <span className="fz-callout-title">Adım Adım Çözüm</span>
                    <Badge variant="accent">Çözüm</Badge>
                  </div>
                  {current.solutionSteps.map((step, i) => (
                    <div key={i} className="fz-solution-step">
                      <span className="fz-step-num">{String(i + 1).padStart(2, "0")}</span>
                      <span>
                        <MathText text={step} />
                      </span>
                    </div>
                  ))}
                  {current.answerText && (
                    <div className="fz-q-answer-bar">
                      <strong>Sonuç:</strong> <MathText text={current.answerText} />
                    </div>
                  )}
                </div>
              )}
            </div>
          </article>

          <div className="fz-section-pager">
            <Button
              variant="secondary"
              size="md"
              disabled={idx === 0}
              leftIcon={<ArrowLeft size={14} strokeWidth={1.8} />}
              onClick={() => goToIndex(idx - 1)}
            >
              Önceki
            </Button>

            <span className="fz-q-kbd-hint">
              {hasOptions && (
                <>
                  <kbd className="fz-kbd">A–D</kbd> Şık ·{" "}
                </>
              )}
              <kbd className="fz-kbd">{formatShortcutLabel(shortcuts.studySolution)}</kbd> Çözüm ·{" "}
              <kbd className="fz-kbd">{formatShortcutLabel(shortcuts.studyPrev)}</kbd>{" "}
              <kbd className="fz-kbd">{formatShortcutLabel(shortcuts.studyNext)}</kbd> Gezin ·{" "}
              <kbd className="fz-kbd">Esc</kbd> Bitir
            </span>

            <Button
              variant="primary"
              size="md"
              disabled={idx + 1 >= queue.length}
              rightIcon={<ArrowRight size={14} strokeWidth={1.8} />}
              onClick={handleNext}
            >
              Sonraki Soru
            </Button>
          </div>
        </div>
      </MathGlossaryProvider>
    );
  }

  // ===== MODE 1: QUESTION WORKSHOP LOBBY (DataTable) =====
  return (
    <MathGlossaryProvider entries={topicGlossary}>
      <div className="fz-page">
        <section className="fz-hero" aria-label="Soru Atölyesi özeti">
          <div className="fz-hero-left">
            <div className="fz-ring-wrap" aria-label={`Başarı %${accuracyPct}`}>
              <svg width="56" height="56" className="fz-ring-svg">
                <circle cx="28" cy="28" r={ringRadius} strokeWidth="4.5" className="fz-ring-track" />
                <circle
                  cx="28"
                  cy="28"
                  r={ringRadius}
                  strokeWidth="4.5"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringCirc - (accuracyPct / 100) * ringCirc}
                  className="fz-ring-fill"
                />
              </svg>
              <span className="fz-ring-pct">%{accuracyPct}</span>
            </div>
            <div>
              <h1 className="fz-hero-title">Soru Atölyesi</h1>
              <p className="fz-hero-sub">
                {topicList.length} konu · {allQuestions.length} soru · {correctCount} doğru ·{" "}
                {wrongCount} yanlış
              </p>
            </div>
          </div>

          <div className="fz-hero-right">
            <div className="fz-capsule">
              <div className="fz-cap-cell">
                <span className="fz-cap-lbl">Soru</span>
                <span className="fz-cap-val">{allQuestions.length}</span>
              </div>
              <div className="fz-cap-cell">
                <span className="fz-cap-lbl">Doğru</span>
                <span className="fz-cap-val is-ok">{correctCount}</span>
              </div>
              <div className="fz-cap-cell">
                <span className="fz-cap-lbl">Yanlış</span>
                <span className="fz-cap-val is-accent">{wrongCount}</span>
              </div>
            </div>
          </div>
        </section>

        <div className="fz-lobby-table">
          <DataTable<TopicQuestionRow>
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
            onChange: (val) => setScope(val === "wrong" ? "wrong" : "all"),
            ariaLabel: "Soru kapsamı",
            options: [
              { value: "all", label: "Tümü", count: allQuestions.length },
              { value: "wrong", label: "Yanlışlarım", count: wrongCount }
            ]
          }}
          selectable
          paginated
          defaultPageSize={10}
          pageSizeOptions={[10, 20, 50]}
          onRowClick={(row) => startSession(row.activeQuestions, 0)}
          toolbarActions={[
            {
              id: "start",
              variant: "primary",
              label: (filteredRows) =>
                `Çözmeye Başla (${filteredRows.reduce((sum, r) => sum + r.activeQuestions.length, 0)})`,
              rightIcon: <ArrowRight size={14} strokeWidth={1.8} />,
              disabled: (filteredRows) =>
                filteredRows.every((r) => r.activeQuestions.length === 0),
              onClick: (filteredRows) => {
                const visibleQuestions = filteredRows.flatMap((r) => r.activeQuestions);
                startSession(visibleQuestions, 0);
              }
            }
          ]}
          bulkAction={{
            variant: "primary",
            label: (selectedRows) =>
              `Seçilen Konuları Çöz (${selectedRows.reduce((sum, r) => sum + r.activeQuestions.length, 0)})`,
            rightIcon: <ArrowRight size={14} strokeWidth={1.8} />,
            disabled: (selectedRows) =>
              selectedRows.every((r) => r.activeQuestions.length === 0),
            onClick: (selectedRows, clearSelection) => {
              const pickedQuestions = selectedRows.flatMap((r) => r.activeQuestions);
              clearSelection();
              startSession(pickedQuestions, 0);
            }
          }}
          emptyTitle={
            scope === "wrong" ? "Yanlış yapılan soru bulunmuyor" : "Henüz soru eklenmedi"
          }
          emptyDescription={
            scope === "wrong"
              ? "Yanlış işaretlediğin bir soru yok; Tümü sekmesinden konulara devam edebilirsin."
              : "Antigravity'ye 'Bu konudan yeni bir soru yaz' dediğinde anında burada canlı olarak listelenir."
          }
        />
        </div>
      </div>
    </MathGlossaryProvider>
  );
}
