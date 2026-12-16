import { ArrowRight, BookOpen, Box } from "lucide-react";
import { Badge, Button, OutlineTree, SectionCard } from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import { ENGINES_META, ENGINE_3D_CATALOG } from "../data/enginesUnit";
import {
  AERO_UNITS,
  ALL_AERO_QUESTIONS,
  ALL_AERO_SECTIONS,
  getUnitBySectionId
} from "../data/units";
import {
  aeroActions,
  getSectionQuestionStats,
  isSectionCompleted,
  useAeroStore
} from "../store";

export function DashboardPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { progress, activeSectionId } = useAeroStore();

  const totalSections = ALL_AERO_SECTIONS.length;
  const completedCount = ALL_AERO_SECTIONS.filter((s) =>
    isSectionCompleted(s.id, progress)
  ).length;
  const overallPct = Math.round((completedCount / Math.max(totalSections, 1)) * 100);

  const solvedCount = Object.keys(progress.questionStatus).length;
  const wrongQuestions = ALL_AERO_QUESTIONS.filter(
    (q) => progress.questionStatus[q.id] === "wrong"
  );

  const ringRadius = 23;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc - (overallPct / 100) * ringCirc;

  const activeSection =
    ALL_AERO_SECTIONS.find((s) => s.id === activeSectionId) ?? ALL_AERO_SECTIONS[0]!;
  const activeUnit = getUnitBySectionId(activeSection.id);

  return (
    <div className="aero-page">
      {/* Editorial Hero Strip */}
      <section className="aero-hero" aria-label="AERO 101 durumu">
        <div className="aero-hero-left">
          <div className="aero-ring-wrap" aria-label={`Tamamlanma %${overallPct}`}>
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
            <span className="aero-ring-pct">%{overallPct}</span>
          </div>
          <div className="aero-hero-copy">
            <h1 className="aero-hero-title">
              {ENGINES_META.courseCode} — Uçak Mühendisliğine Giriş
            </h1>
            <p className="aero-hero-sub">
              {AERO_UNITS.length} ünite · {totalSections} kısım · {ALL_AERO_QUESTIONS.length} sınav sorusu · {ENGINE_3D_CATALOG.length} interaktif 3D model
            </p>
          </div>
        </div>

        <div className="aero-hero-right">
          <div className="aero-capsule">
            <div className="aero-cap-cell">
              <span className="aero-cap-lbl">Kısım</span>
              <span className="aero-cap-val is-accent">
                {completedCount}/{totalSections}
              </span>
            </div>
            <div className="aero-cap-cell">
              <span className="aero-cap-lbl">Soru</span>
              <span className="aero-cap-val is-ok">
                {solvedCount}/{ALL_AERO_QUESTIONS.length}
              </span>
            </div>
            <div className="aero-cap-cell">
              <span className="aero-cap-lbl">3D Model</span>
              <span className="aero-cap-val">{ENGINE_3D_CATALOG.length}</span>
            </div>
          </div>

          <div className="aero-hero-actions">
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                aeroActions.setActiveSection(activeSection.id);
                ctx.navigate(`unit:${activeUnit.id}`);
              }}
            >
              <BookOpen size={14} strokeWidth={1.75} />
              Konuya Devam Et
            </Button>
            <Button variant="secondary" size="sm" onClick={() => ctx.navigate("lab")}>
              <Box size={14} strokeWidth={1.75} />
              3D Laboratuvar
            </Button>
          </div>
        </div>
      </section>

      {/* Architectural Unit Roadmaps using @malik/ui OutlineTree */}
      {AERO_UNITS.map((unit) => {
        const unitCompleted = unit.sections.filter((s) =>
          isSectionCompleted(s.id, progress)
        ).length;
        return (
          <SectionCard
            key={unit.id}
            title={`Ünite ${unit.number}: ${unit.title}`}
            description={unit.description}
          >
            <OutlineTree
              title={unit.shortTitle}
              badge={`${unitCompleted}/${unit.sections.length} Kısım`}
              items={unit.sections.map((sec) => {
                const qStats = getSectionQuestionStats(sec.id, progress);
                const isDone = isSectionCompleted(sec.id, progress);
                const has3d = sec.blocks.some(
                  (b) => b.type === "diagram3d" || b.type === "aero3d"
                );
                return {
                  id: sec.id,
                  label: sec.title,
                  description: `${qStats.solved}/${qStats.total} soru · ${sec.summary}`,
                  status: isDone ? "done" : sec.id === activeSectionId ? "active" : "upcoming",
                  meta: (
                    <div className="aero-outline-badges">
                      {has3d && <Badge variant="neutral">3D</Badge>}
                      <Badge variant={isDone ? "success" : "accent"} dot>
                        {isDone ? "Tamamlandı" : `${qStats.solved}/${qStats.total}`}
                      </Badge>
                    </div>
                  ),
                  onClick: () => {
                    aeroActions.setActiveSection(sec.id);
                    ctx.navigate(`unit:${unit.id}`);
                  }
                };
              })}
            />
          </SectionCard>
        );
      })}

      {/* Wrong Questions Review List */}
      {wrongQuestions.length > 0 && (
        <SectionCard
          title={`Tekrar Gereken Sorular (${wrongQuestions.length})`}
          description="Yanlış işaretlenen sınav soruları"
          action={
            <Button variant="danger" size="sm" onClick={() => ctx.navigate("questions")}>
              Soru Atölyesine Git
            </Button>
          }
          noPadding
        >
          <div className="aero-hairline-list">
            {wrongQuestions.slice(0, 5).map((q) => (
              <button
                key={q.id}
                type="button"
                className="aero-hairline-row"
                onClick={() => ctx.navigate("questions")}
              >
                <div className="aero-hairline-copy">
                  <span className="aero-hairline-title">{q.prompt}</span>
                  <span className="aero-hairline-sub">{q.questionType}</span>
                </div>
                <ArrowRight size={15} className="aero-hairline-arrow" />
              </button>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
