import { useMemo } from "react";
import { Badge, Button, OutlineTree, SectionCard } from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import { MathText } from "../components/MathText";
import {
  fizikActions,
  getAllFormulas,
  getGroupedUnits,
  getTopicSections,
  isTopicCompleted,
  useFizikStore
} from "../store";

export function DashboardPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { index, topics, progress } = useFizikStore();

  const topicList = useMemo(() => Object.values(topics), [topics]);
  const allFormulas = useMemo(() => getAllFormulas(topics), [topics]);
  const allQuestions = useMemo(
    () =>
      topicList.flatMap((t) =>
        (t.questions || []).map((q) => ({ ...q, topicId: t.id, topicTitle: t.title }))
      ),
    [topicList]
  );

  const solvedCount = Object.keys(progress.questionStatus).length;
  const wrongQuestions = allQuestions.filter((q) => progress.questionStatus[q.id] === "wrong");
  const completedCount = topicList.filter((t) => isTopicCompleted(t, progress)).length;
  const overallPct = topicList.length ? Math.round((completedCount / topicList.length) * 100) : 0;

  const ringRadius = 23;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc - (overallPct / 100) * ringCirc;

  const openTopic = (topicId: string) => {
    fizikActions.selectTopic(topicId);
    ctx.navigate(`topic:${topicId}`);
  };

  return (
    <div className="fz-page">
      <section className="fz-hero" aria-label="Fizik Stüdyosu durumu">
        <div className="fz-hero-left">
          <div className="fz-ring-wrap" aria-label={`Tamamlanma %${overallPct}`}>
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
            <span className="fz-ring-pct">%{overallPct}</span>
          </div>
          <div>
            <h1 className="fz-hero-title">{index.course || "PHYS 121 — Fizik Stüdyosu"}</h1>
            <p className="fz-hero-sub">
              {index.units.length} ünite · {topicList.length} konu · {allQuestions.length} soru ·{" "}
              {allFormulas.length} formül
            </p>
          </div>
        </div>

        <div className="fz-hero-right">
          <div className="fz-capsule">
            <div className="fz-cap-cell">
              <span className="fz-cap-lbl">Konu</span>
              <span className="fz-cap-val is-accent">
                {completedCount}/{topicList.length}
              </span>
            </div>
            <div className="fz-cap-cell">
              <span className="fz-cap-lbl">Çözülen</span>
              <span className="fz-cap-val is-ok">
                {solvedCount}/{allQuestions.length}
              </span>
            </div>
            <div className="fz-cap-cell">
              <span className="fz-cap-lbl">Formül</span>
              <span className="fz-cap-val">{allFormulas.length}</span>
            </div>
          </div>
        </div>
      </section>

      <SectionCard
        title={`Üniteler & Konular (${topicList.length})`}
        description="Antigravity yeni konu anlattığında bu yol haritası otomatik güncellenir"
        empty={topicList.length === 0}
        emptyTitle="Henüz PHYS 121 konusu eklenmedi"
        emptyDescription="Antigravity'de PHYS121 projesini açıp bir konuyu anlatmasını söylediğinde burada canlı olarak belirecek."
      >
        <div className="fz-stack">
          {getGroupedUnits(index, topics)
            .filter((unit) => unit.topicIds.length > 0)
            .map((unit) => (
              <OutlineTree
                key={unit.id}
                title={
                  unit.id === "__orphans__"
                    ? "Diğer Konular"
                    : `Ünite ${unit.number} · ${unit.title}`
                }
                badge={`${unit.topicIds.length} Konu`}
                items={unit.topicIds
                  .map((tid) => topics[tid])
                  .filter((t): t is NonNullable<typeof t> => Boolean(t))
                  .map((t) => {
                    const isDone = isTopicCompleted(t, progress);
                    const qCount = t.questions?.length || 0;
                    const solvedInTopic = (t.questions || []).filter(
                      (q) => progress.questionStatus[q.id]
                    ).length;
                    const sections = getTopicSections(t);
                    return {
                      id: t.id,
                      label: t.title,
                      description: `${sections.length} kısım · ${solvedInTopic}/${qCount} soru · ${t.formulas?.length || 0} formül`,
                      status: isDone ? "done" : "upcoming",
                      meta: (
                        <Badge variant={isDone ? "success" : "accent"} dot>
                          {isDone ? "Tamamlandı" : "Çalışılıyor"}
                        </Badge>
                      ),
                      onClick: () => openTopic(t.id)
                    };
                  })}
              />
            ))}
        </div>
      </SectionCard>

      {wrongQuestions.length > 0 && (
        <SectionCard
          title={`Yanlış Yapılan Sorular (${wrongQuestions.length})`}
          description="Yanlış olarak işaretlenen sorular"
          action={
            <Button variant="danger" size="sm" onClick={() => ctx.navigate("questions")}>
              Soru Atölyesine Git
            </Button>
          }
          noPadding
        >
          <div className="fz-hairline-list">
            {wrongQuestions.slice(0, 5).map((q) => (
              <button
                key={q.id}
                type="button"
                className="fz-hairline-row"
                onClick={() => {
                  fizikActions.selectTopic(q.topicId);
                  ctx.navigate("questions");
                }}
              >
                <div className="fz-hairline-copy">
                  <span className="fz-hairline-title">
                    <MathText text={q.title || q.topicTitle} />
                  </span>
                  <span className="fz-hairline-sub">{q.topicTitle}</span>
                </div>
                <Badge variant="danger" dot>
                  {q.type}
                </Badge>
              </button>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
