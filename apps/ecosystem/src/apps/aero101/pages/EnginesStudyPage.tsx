import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Circle,
  Sparkles,
  Target
} from "lucide-react";
import {
  Badge,
  Button,
  MathExpression,
  OutlineTree,
  RichText,
  SpecialTerm
} from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import { ENGINES_META, ENGINES_SECTIONS } from "../data/enginesUnit";
import { aeroActions, useAeroStore } from "../store";
import type { AeroBlock } from "../types";

const Engine3DLab = lazy(async () => ({
  default: (await import("../components/Engine3DLab")).Engine3DLab
}));

function AeroBlockRenderer({
  block,
  checkpointAnswers
}: {
  block: AeroBlock;
  checkpointAnswers: Record<string, number>;
}) {
  switch (block.type) {
    case "concept":
      return (
        <section className="aero-block-concept">
          {block.title && <h2 className="aero-block-title">{block.title}</h2>}
          {block.paragraphs.map((p, idx) => (
            <p key={idx} className="aero-prose">
              <RichText text={p} />
            </p>
          ))}
        </section>
      );

    case "callout":
      return (
        <aside className={`aero-callout is-${block.tone}`}>
          <div className="aero-callout-title">{block.title}</div>
          <div className="aero-callout-body">
            <RichText text={block.body} />
          </div>
        </aside>
      );

    case "formula":
      return (
        <div className="aero-block-formula">
          <div className="aero-formula-head">
            <span className="aero-formula-title">{block.label}</span>
            <Badge variant="accent">Formül</Badge>
          </div>
          <div className="aero-formula-stage">
            <MathExpression latex={block.latex} display />
          </div>
          <p className="aero-formula-intuition">{block.intuition}</p>
          {block.variables.length > 0 && (
            <div className="aero-formula-vars">
              {block.variables.map((v, i) => (
                <div key={i} className="aero-formula-var">
                  <span className="aero-formula-sym">
                    <MathExpression latex={v.symbol} />
                  </span>
                  <span className="aero-formula-meaning">{v.meaning}</span>
                  {v.unit && <span className="aero-formula-unit">{v.unit}</span>}
                </div>
              ))}
            </div>
          )}
        </div>
      );

    case "compare":
      return (
        <div className="aero-block-table">
          <div className="aero-table-head">{block.title}</div>
          <div className="aero-table-scroll">
            <table className="aero-table">
              <thead>
                <tr>
                  {block.columns.map((col, idx) => (
                    <th key={idx}>{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, rIdx) => (
                  <tr key={rIdx}>
                    {row.map((cell, cIdx) => (
                      <td key={cIdx}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );

    case "steps":
      return (
        <div className="aero-block-steps">
          <h3 className="aero-steps-title">{block.title}</h3>
          <div className="aero-hairline-list is-bordered">
            {block.items.map((item, idx) => (
              <div key={idx} className="aero-step-item">
                <span className="aero-step-badge">{item.badge}</span>
                <div className="aero-step-copy">
                  <div className="aero-step-name">{item.title}</div>
                  <div className="aero-step-detail">{item.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      );

    case "diagram3d":
      return (
        <div className="aero-inline-3d">
          <Suspense
            fallback={
              <div className="aero-3d-fallback">3D Three.js motor sahnesi hazırlanıyor...</div>
            }
          >
            <Engine3DLab
              key={`${block.preset.engine}-${block.preset.title}`}
              initialEngine={block.preset.engine}
              initialCutaway={block.preset.cutaway ?? true}
              initialAfterburner={block.preset.afterburner ?? false}
              initialReverser={block.preset.reverser ?? false}
              initialVtolAngle={block.preset.vtolAngle ?? 45}
              initialBypassRatio={block.preset.bypassRatio ?? 9}
              initialHighlightStation={block.preset.highlightStation}
              allowEngineSwitch={false}
              compact={true}
              title={block.preset.title}
              caption={block.preset.caption}
              experimentPrompt={block.preset.experimentPrompt}
            />
          </Suspense>
        </div>
      );

    case "checkpoint": {
      const chosen = checkpointAnswers[block.id];
      const answered = chosen !== undefined;
      const isCorrect = chosen === block.correctIndex;
      return (
        <div className="aero-checkpoint">
          <div className="aero-checkpoint-head">
            <Sparkles size={14} strokeWidth={1.85} />
            <span>Hızlı Kontrol</span>
          </div>
          <p className="aero-checkpoint-prompt">{block.prompt}</p>
          <div className="aero-quiz-options">
            {block.options.map((opt, idx) => {
              let cls = "aero-quiz-option";
              if (answered) {
                if (idx === block.correctIndex) cls += " is-correct";
                else if (idx === chosen) cls += " is-wrong";
              }
              return (
                <button
                  key={idx}
                  type="button"
                  className={cls}
                  onClick={() => aeroActions.answerCheckpoint(block.id, idx)}
                >
                  <span className="aero-option-letter">{String.fromCharCode(65 + idx)}</span>
                  <span className="aero-option-text">{opt}</span>
                </button>
              );
            })}
          </div>
          {answered && (
            <div className={`aero-quiz-explain ${isCorrect ? "is-ok" : "is-bad"}`}>
              <strong>{isCorrect ? "Doğru · " : "Açıklama · "}</strong>
              {block.explanation}
            </div>
          )}
        </div>
      );
    }
  }
}

export function EnginesStudyPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { activeSectionId, progress } = useAeroStore();
  const [mobileMapOpen, setMobileMapOpen] = useState(false);

  const currentIdx = Math.max(
    0,
    ENGINES_SECTIONS.findIndex((s) => s.id === activeSectionId)
  );
  const section = ENGINES_SECTIONS[currentIdx] ?? ENGINES_SECTIONS[0]!;
  const prevSection = currentIdx > 0 ? ENGINES_SECTIONS[currentIdx - 1] : null;
  const nextSection =
    currentIdx < ENGINES_SECTIONS.length - 1 ? ENGINES_SECTIONS[currentIdx + 1] : null;

  const isCompleted = progress.completedSections.includes(section.id);

  useEffect(() => {
    const main = document.querySelector(".main-scroll-area");
    if (main) main.scrollTop = 0;
  }, [section.id]);

  const outlineItems = useMemo(
    () =>
      ENGINES_SECTIONS.map((s) => ({
        id: s.id,
        label: `${s.number} ${s.title}`,
        meta: s.slideRange,
        status:
          s.id === section.id
            ? ("active" as const)
            : progress.completedSections.includes(s.id)
              ? ("done" as const)
              : ("default" as const),
        onClick: () => {
          aeroActions.setActiveSection(s.id);
          setMobileMapOpen(false);
        }
      })),
    [progress.completedSections, section.id]
  );

  return (
    <div className="aero-page">
      {/* Mobile Collapsible Section Map */}
      <div className="aero-mobile-map">
        <button
          type="button"
          className="aero-mobile-map-toggle"
          onClick={() => setMobileMapOpen((v) => !v)}
          aria-expanded={mobileMapOpen}
        >
          <span>
            Bölüm 7 Haritası ({currentIdx + 1}/{ENGINES_SECTIONS.length})
          </span>
          <ChevronDown size={16} className={`aero-chevron ${mobileMapOpen ? "is-open" : ""}`} />
        </button>
        {mobileMapOpen && (
          <div className="aero-mobile-map-body">
            <OutlineTree
              title="Bölüm 7 · Engines"
              badge={`${progress.completedSections.length}/${ENGINES_SECTIONS.length}`}
              items={outlineItems}
              compact
            />
          </div>
        )}
      </div>

      <div className="aero-study-split">
        {/* Single Clean Editorial Canvas (Matches Fizik StudyPage) */}
        <article className="aero-lesson-canvas">
          <header className="aero-lesson-head">
            <div className="aero-lesson-meta">
              <span className="aero-kicker">
                {ENGINES_META.courseCode} · BÖLÜM 7 · {section.slideRange}
              </span>
              <Button
                size="sm"
                variant={isCompleted ? "secondary" : "primary"}
                onClick={() => aeroActions.toggleSectionCompleted(section.id)}
              >
                {isCompleted ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                {isCompleted ? "Tamamlandı" : "Tamamlandı İşaretle"}
              </Button>
            </div>
            <h1 className="aero-lesson-title">
              {section.number} · {section.title}
            </h1>
            <p className="aero-lesson-sub">{section.englishTitle}</p>

            {/* Interactive @malik/ui SpecialTerm Glossary Pills */}
            {section.terms.length > 0 && (
              <div className="aero-terms-row">
                {section.terms.map((item) => (
                  <SpecialTerm key={item.term} meaning={item.meaning} kind="term">
                    {item.term}
                  </SpecialTerm>
                ))}
              </div>
            )}
          </header>

          {/* Why Learn + Exam Focus Strip (No Box-itis — Clean Editorial Hairline Grid) */}
          <div className="aero-pedagogy-strip">
            <div className="aero-pedagogy-col">
              <span className="aero-pedagogy-lbl">Neden Öğreniyoruz?</span>
              <p className="aero-pedagogy-text">{section.whyLearn}</p>
            </div>
            <div className="aero-pedagogy-col">
              <span className="aero-pedagogy-lbl is-accent">
                <Target size={12} strokeWidth={2} />
                Sınavda Ne Sorulabilir?
              </span>
              <ul className="aero-exam-list">
                {section.examFocus.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="aero-blocks-flow">
            {section.blocks.map((block, idx) => (
              <AeroBlockRenderer
                key={`${section.id}-${idx}`}
                block={block}
                checkpointAnswers={progress.checkpointAnswers}
              />
            ))}
          </div>

          <footer className="aero-bottom-nav">
            <Button
              variant="secondary"
              disabled={!prevSection}
              onClick={() => prevSection && aeroActions.setActiveSection(prevSection.id)}
            >
              <ArrowLeft size={14} strokeWidth={1.75} />
              Önceki Kısım
            </Button>

            <Button
              variant={isCompleted ? "secondary" : "primary"}
              onClick={() => {
                aeroActions.markSectionCompleted(section.id);
                if (nextSection) {
                  aeroActions.setActiveSection(nextSection.id);
                } else {
                  ctx.navigate("questions");
                }
              }}
            >
              {nextSection ? (
                <>
                  Tamamla & İlerle
                  <ArrowRight size={14} strokeWidth={1.75} />
                </>
              ) : (
                <>
                  Soru Atölyesine Geç
                  <ArrowRight size={14} strokeWidth={1.75} />
                </>
              )}
            </Button>
          </footer>
        </article>

        {/* Desktop Sticky Outline Rail */}
        <aside className="aero-study-rail">
          <OutlineTree
            title="Bölüm 7 · Engines"
            badge={`${progress.completedSections.length}/${ENGINES_SECTIONS.length}`}
            items={outlineItems}
            compact
          />
        </aside>
      </div>
    </div>
  );
}
