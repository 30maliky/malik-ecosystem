import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Play,
  RotateCcw,
  XCircle
} from "lucide-react";
import {
  Badge,
  Button,
  DataTable,
  Progress,
  type DataTableColumn
} from "@malik/ui";
import { AERO_UNITS, ALL_AERO_QUESTIONS, ALL_AERO_SECTIONS } from "../data/units";
import { aeroActions, useAeroStore } from "../store";
import type { AeroQuestion } from "../types";

type SectionQuestionRow = {
  id: string;
  unitId: "engines" | "ethics";
  unitBadge: string;
  orderNum: number;
  title: string;
  subtitle: string;
  totalCount: number;
  solvedCount: number;
  correctCount: number;
  wrongCount: number;
  activeQuestions: AeroQuestion[];
} & Record<string, unknown>;

type QuestionScope = "all" | "engines" | "ethics" | "wrong";

export function QuestionsPage() {
  const { progress } = useAeroStore();

  const [mode, setMode] = useState<"lobby" | "solve">("lobby");
  const [scope, setScope] = useState<QuestionScope>("all");
  const [queue, setQueue] = useState<AeroQuestion[]>([]);
  const [idx, setIdx] = useState(0);

  const sectionMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of ALL_AERO_SECTIONS) map.set(s.id, `${s.number} · ${s.title}`);
    return map;
  }, []);

  const totalCount = ALL_AERO_QUESTIONS.length;
  const correctCount = ALL_AERO_QUESTIONS.filter(
    (q) => progress.questionStatus[q.id] === "correct"
  ).length;
  const wrongQuestions = useMemo(
    () => ALL_AERO_QUESTIONS.filter((q) => progress.questionStatus[q.id] === "wrong"),
    [progress.questionStatus]
  );
  const wrongCount = wrongQuestions.length;
  const solvedCount = Object.keys(progress.questionStatus).length;
  const accuracyPct = totalCount ? Math.round((correctCount / totalCount) * 100) : 0;

  // Lock shell arrow shortcuts while solving
  useEffect(() => {
    if (mode !== "solve") return;
    document.documentElement.dataset.studySession = "true";
    return () => {
      delete document.documentElement.dataset.studySession;
    };
  }, [mode]);

  const sectionRows = useMemo<SectionQuestionRow[]>(() => {
    let seq = 0;
    const rows: SectionQuestionRow[] = [];
    for (const unit of AERO_UNITS) {
      if (scope === "engines" && unit.id !== "engines") continue;
      if (scope === "ethics" && unit.id !== "ethics") continue;
      for (const sec of unit.sections) {
        const qs = unit.questions.filter((q) => q.sectionId === sec.id);
        if (qs.length === 0) continue;
        const wrongQs = qs.filter((q) => progress.questionStatus[q.id] === "wrong");
        const activeQuestions = scope === "wrong" ? wrongQs : qs;
        if (scope === "wrong" && activeQuestions.length === 0) continue;
        rows.push({
          id: sec.id,
          unitId: unit.id,
          unitBadge: `Bölüm ${unit.number}`,
          orderNum: ++seq,
          title: `${sec.number} · ${sec.title}`,
          subtitle: sec.englishTitle,
          totalCount: qs.length,
          solvedCount: qs.filter((q) => q.id in progress.questionStatus).length,
          correctCount: qs.filter((q) => progress.questionStatus[q.id] === "correct").length,
          wrongCount: wrongQs.length,
          activeQuestions
        });
      }
    }
    return rows;
  }, [progress.questionStatus, scope]);

  const startSession = (list: AeroQuestion[], startIndex = 0) => {
    if (list.length === 0) return;
    const safeIdx = Math.max(0, Math.min(list.length - 1, startIndex));
    setQueue(list);
    setIdx(safeIdx);
    setMode("solve");
  };

  const columns = useMemo<DataTableColumn<SectionQuestionRow>[]>(
    () => [
      {
        key: "orderNum",
        header: "#",
        width: "52px",
        sortable: true,
        render: (row) => <span className="aero-table-num">{String(row.orderNum).padStart(2, "0")}</span>
      },
      {
        key: "unitBadge",
        header: "Ünite",
        width: "100px",
        sortable: true,
        render: (row) => (
          <Badge variant={row.unitId === "ethics" ? "accent" : "neutral"}>
            {row.unitBadge}
          </Badge>
        )
      },
      {
        key: "title",
        header: "Kısım",
        sortable: true,
        render: (row) => (
          <div className="aero-dt-title-cell">
            <span className="aero-dt-title">{row.title}</span>
            <span className="aero-dt-sub">{row.subtitle}</span>
          </div>
        )
      },
      {
        key: "solvedCount",
        header: "İlerleme",
        align: "center",
        width: "120px",
        sortable: true,
        render: (row) => (
          <span className="aero-table-mono">
            {row.solvedCount}/{row.totalCount}
          </span>
        )
      },
      {
        key: "correctCount",
        header: "Doğru / Yanlış",
        align: "center",
        width: "140px",
        render: (row) => (
          <span className="aero-table-mono">
            <span className="aero-txt-ok">{row.correctCount}D</span>
            {" · "}
            <span className={row.wrongCount > 0 ? "aero-txt-bad" : "aero-muted"}>
              {row.wrongCount}Y
            </span>
          </span>
        )
      },
      {
        key: "status",
        header: "Durum",
        align: "right",
        width: "150px",
        sortable: true,
        sortValue: (row) =>
          row.solvedCount === row.totalCount
            ? "done"
            : row.wrongCount > 0
              ? "wrong"
              : row.solvedCount > 0
                ? "progress"
                : "pending",
        render: (row) => {
          if (row.solvedCount === row.totalCount && row.totalCount > 0) {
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
          if (row.solvedCount > 0) {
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
    []
  );

  // ===== MODE 2: FOCUSED SINGLE-QUESTION SOLVER =====
  const current = mode === "solve" ? queue[idx] : undefined;
  if (mode === "solve" && current) {
    const chosen = progress.questionAnswers[current.id];
    const status = progress.questionStatus[current.id];
    const answered = chosen !== undefined;
    const progressPct = Math.round(((idx + (answered ? 1 : 0.35)) / Math.max(1, queue.length)) * 100);
    const queueSolved = queue.filter((q) => Boolean(progress.questionStatus[q.id])).length;
    const queueCorrect = queue.filter((q) => progress.questionStatus[q.id] === "correct").length;

    return (
      <div className="aero-page">
        <div className="aero-solve-topbar">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<ArrowLeft size={14} strokeWidth={1.8} />}
            onClick={() => setMode("lobby")}
          >
            Atölyeye Dön
          </Button>

          <div className="aero-solve-progress">
            <Progress value={progressPct} size="sm" variant="accent" showValue={false} />
          </div>

          <span className="aero-solve-counter">
            <span>
              {idx + 1} / {queue.length}
            </span>
            {queueSolved > 0 && (
              <>
                <span className="aero-muted">·</span>
                <span>
                  {queueCorrect}/{queueSolved} doğru
                </span>
              </>
            )}
          </span>
        </div>

        <article className="aero-q-stage">
          <header className="aero-q-stage-head">
            <div className="aero-q-head-left">
              <span className="aero-q-num-pill">Soru {idx + 1}</span>
              <Badge variant="neutral">{current.questionType}</Badge>
              <Badge variant={current.difficulty === "sınav" ? "accent" : "neutral"}>
                {current.difficulty}
              </Badge>
              {status && (
                <Badge variant={status === "correct" ? "success" : "danger"} dot>
                  {status === "correct" ? "Doğru" : "Yanlış"}
                </Badge>
              )}
            </div>

            {answered && (
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<RotateCcw size={13} strokeWidth={1.8} />}
                onClick={() => aeroActions.resetQuestion(current.id)}
              >
                Tekrar Dene
              </Button>
            )}
          </header>

          <div className="aero-q-section-tag">{sectionMap.get(current.sectionId) ?? ""}</div>

          <p className="aero-q-prompt-lg">{current.prompt}</p>

          <div className="aero-quiz-options">
            {current.options.map((opt, optIdx) => {
              const isSelected = chosen === optIdx;
              const isCorrectOpt = optIdx === current.correctIndex;
              let cls = "aero-quiz-option";
              if (answered) {
                if (isCorrectOpt) cls += " is-correct";
                else if (isSelected) cls += " is-wrong";
              }
              return (
                <button
                  key={optIdx}
                  type="button"
                  className={cls}
                  disabled={answered}
                  onClick={() => aeroActions.answerQuestion(current.id, optIdx)}
                >
                  <span className="aero-option-letter">
                    {String.fromCharCode(65 + optIdx)}
                  </span>
                  <span className="aero-option-text">{opt}</span>
                  {answered && isCorrectOpt && (
                    <CheckCircle2 size={16} className="aero-opt-icon is-ok" />
                  )}
                  {answered && isSelected && !isCorrectOpt && (
                    <XCircle size={16} className="aero-opt-icon is-bad" />
                  )}
                </button>
              );
            })}
          </div>

          {answered && (
            <div className={`aero-quiz-explain ${status === "correct" ? "is-ok" : "is-bad"}`}>
              <strong>{status === "correct" ? "Doğru · " : "Açıklama · "}</strong>
              {current.explanation}
            </div>
          )}

          <footer className="aero-q-stage-foot">
            <Button
              variant="secondary"
              disabled={idx === 0}
              leftIcon={<ArrowLeft size={14} strokeWidth={1.75} />}
              onClick={() => setIdx((i) => Math.max(0, i - 1))}
            >
              Önceki Soru
            </Button>

            {idx < queue.length - 1 ? (
              <Button
                variant="primary"
                rightIcon={<ArrowRight size={14} strokeWidth={1.75} />}
                onClick={() => setIdx((i) => Math.min(queue.length - 1, i + 1))}
              >
                Sonraki Soru
              </Button>
            ) : (
              <Button variant="primary" onClick={() => setMode("lobby")}>
                Oturumu Bitir
              </Button>
            )}
          </footer>
        </article>
      </div>
    );
  }

  // ===== MODE 1: DATATABLE LOBBY =====
  const ringRadius = 23;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc - (accuracyPct / 100) * ringCirc;

  return (
    <div className="aero-page">
      <section className="aero-hero" aria-label="Soru Atölyesi özeti">
        <div className="aero-hero-left">
          <div className="aero-ring-wrap" aria-label={`Başarı %${accuracyPct}`}>
            <svg width="56" height="56" className="aero-ring-svg">
              <circle cx="28" cy="28" r={ringRadius} strokeWidth="4.5" className="aero-ring-track" />
              <circle
                cx="28"
                cy="28"
                r={ringRadius}
                strokeWidth="4.5"
                strokeDasharray={ringCirc}
                strokeDashoffset={ringOffset}
                className="aero-ring-fill"
              />
            </svg>
            <span className="aero-ring-pct">%{accuracyPct}</span>
          </div>
          <div className="aero-hero-copy">
            <h1 className="aero-hero-title">Soru Atölyesi — AERO 101</h1>
            <p className="aero-hero-sub">
              Bir satıra tıklayarak o kısmın sorularını tek tek çöz; tüm sorular çözüldüğünde kısım otomatik tamamlanır.
            </p>
          </div>
        </div>

        <div className="aero-hero-right">
          <div className="aero-capsule">
            <div className="aero-cap-cell">
              <span className="aero-cap-lbl">Çözülen</span>
              <span className="aero-cap-val is-accent">
                {solvedCount}/{totalCount}
              </span>
            </div>
            <div className="aero-cap-cell">
              <span className="aero-cap-lbl">Doğru</span>
              <span className="aero-cap-val is-ok">{correctCount}</span>
            </div>
            <div className="aero-cap-cell">
              <span className="aero-cap-lbl">Yanlış</span>
              <span className="aero-cap-val">{wrongCount}</span>
            </div>
          </div>

          <div className="aero-hero-actions">
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Play size={13} strokeWidth={1.9} />}
              onClick={() => startSession(ALL_AERO_QUESTIONS)}
            >
              Tümünü Çöz
            </Button>
            {wrongCount > 0 && (
              <Button
                variant="danger"
                size="sm"
                onClick={() => startSession(wrongQuestions)}
              >
                Yanlışları Çöz ({wrongCount})
              </Button>
            )}
          </div>
        </div>
      </section>

      <DataTable<SectionQuestionRow>
        data={sectionRows}
        columns={columns}
        rowKey={(row) => row.id}
        searchable
        searchPlaceholder="Kısım ara..."
        searchFilter={(row, rawQuery) => {
          const needle = rawQuery.toLowerCase();
          return `${row.title} ${row.subtitle}`.toLowerCase().includes(needle);
        }}
        toggle={{
          value: scope,
          onChange: (val) => setScope(val as QuestionScope),
          options: [
            { value: "all", label: `Tümü (${ALL_AERO_SECTIONS.length})` },
            { value: "engines", label: "Bölüm 7 · Engines" },
            { value: "ethics", label: "Bölüm 8 · Ethics" },
            { value: "wrong", label: `Yanlışlarım (${wrongCount})` }
          ]
        }}
        onRowClick={(row) => startSession(row.activeQuestions)}
        emptyTitle={scope === "wrong" ? "Yanlış soru yok" : "Soru bulunamadı"}
        emptyDescription={
          scope === "wrong"
            ? "Harika! Şu an yanlış işaretlediğin hiçbir soru bulunmuyor."
            : "Arama filtreni temizleyip tekrar dene."
        }
      />
    </div>
  );
}
