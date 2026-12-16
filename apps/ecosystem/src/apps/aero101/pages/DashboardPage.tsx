import { ArrowRight, BookOpen, Box } from "lucide-react";
import { Badge, Button, OutlineTree, SectionCard } from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import { ENGINES_META, ENGINES_QUESTIONS, ENGINES_SECTIONS, ENGINE_3D_CATALOG } from "../data/enginesUnit";
import { aeroActions, useAeroStore } from "../store";

export function DashboardPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { progress, activeSectionId } = useAeroStore();

  const totalSections = ENGINES_SECTIONS.length;
  const completedCount = progress.completedSections.length;
  const overallPct = Math.round((completedCount / Math.max(totalSections, 1)) * 100);

  const solvedCount = Object.keys(progress.questionStatus).length;
  const wrongQuestions = ENGINES_QUESTIONS.filter(
    (q) => progress.questionStatus[q.id] === "wrong"
  );

  const ringRadius = 23;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc - (overallPct / 100) * ringCirc;

  const activeSection =
    ENGINES_SECTIONS.find((s) => s.id === activeSectionId) ?? ENGINES_SECTIONS[0]!;

  return (
    <div className="aero-page">
      {/* Fizik-aligned Editorial Hero Strip */}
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
              {ENGINES_META.courseCode} — Bölüm {ENGINES_META.unitNumber}: {ENGINES_META.unitTitle}
            </h1>
            <p className="aero-hero-sub">
              {ENGINES_META.instructor} · {ENGINES_META.sourceFile} ({ENGINES_META.slideCount} slayt)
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
                {solvedCount}/{ENGINES_QUESTIONS.length}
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
                ctx.navigate("study");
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

      {/* Architectural Roadmap using @malik/ui OutlineTree */}
      <SectionCard
        title="Ünite 7: Engines — Ders Yol Haritası"
        description="Tüm 75 slayt sınav soru tiplerine ve 3D deneylere göre 6 yapılandırılmış kısımda toplandı."
      >
        <OutlineTree
          title={`Bölüm 7 · ${ENGINES_META.unitTitle}`}
          badge={`${completedCount}/${totalSections} Kısım`}
          items={ENGINES_SECTIONS.map((sec) => {
            const isDone = progress.completedSections.includes(sec.id);
            const has3d = sec.blocks.some((b) => b.type === "diagram3d");
            return {
              id: sec.id,
              label: `${sec.number} · ${sec.title}`,
              description: `${sec.slideRange} — ${sec.summary}`,
              status: isDone ? "done" : sec.id === activeSectionId ? "active" : "upcoming",
              meta: (
                <div className="aero-outline-badges">
                  {has3d && <Badge variant="neutral">3D</Badge>}
                  <Badge variant={isDone ? "success" : "accent"} dot>
                    {isDone ? "Tamamlandı" : "Çalış"}
                  </Badge>
                </div>
              ),
              onClick: () => {
                aeroActions.setActiveSection(sec.id);
                ctx.navigate("study");
              }
            };
          })}
        />
      </SectionCard>

      {/* Wrong Questions Review List (Matches Fizik Dashboard) */}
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
