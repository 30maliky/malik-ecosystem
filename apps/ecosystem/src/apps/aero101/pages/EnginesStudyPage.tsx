import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  HelpCircle,
  Sparkles,
  Target
} from "lucide-react";
import {
  Badge,
  Button,
  MathExpression,
  OutlineTree,
  PageHeader,
  RichText,
  SpecialTerm
} from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import { ENGINES_META } from "../data/enginesUnit";
import { getAeroUnit } from "../data/units";
import {
  aeroActions,
  getSectionQuestionStats,
  isSectionCompleted,
  useAeroStore
} from "../store";
import type { AeroBlock } from "../types";

const Engine3DLab = lazy(async () => ({
  default: (await import("../components/Engine3DLab")).Engine3DLab
}));

const Aero61Lab3D = lazy(async () => ({
  default: (await import("../components/Aero61Lab3D")).Aero61Lab3D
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
        <section className="aero-card-block aero-block-formula">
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
        </section>
      );

    case "compare":
      return (
        <section className="aero-block-table">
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
        </section>
      );

    case "steps":
      return (
        <section className="aero-block-steps">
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
        </section>
      );

    case "diagram3d":
      return (
        <section className="aero-inline-3d">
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
        </section>
      );

    case "aero3d":
      return (
        <section className="aero-inline-3d">
          <Suspense
            fallback={
              <div className="aero-3d-fallback">3D Three.js akışkanlar mekaniği sahnesi hazırlanıyor...</div>
            }
          >
            <Aero61Lab3D
              key={`${block.preset.scene}-${block.preset.title}`}
              scene={block.preset.scene}
              title={block.preset.title}
              caption={block.preset.caption}
              experimentPrompt={block.preset.experimentPrompt}
            />
          </Suspense>
        </section>
      );

    case "checkpoint": {
      const chosen = checkpointAnswers[block.id];
      const answered = chosen !== undefined;
      const isCorrect = chosen === block.correctIndex;
      return (
        <section className="aero-checkpoint">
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
        </section>
      );
    }
  }
}

export function EnginesStudyPage({
  ctx,
  unitId = "engines"
}: {
  ctx: AppRuntimeContext;
  unitId?: string;
}) {
  const { activeSectionId, progress } = useAeroStore();
  const [mobileMapOpen, setMobileMapOpen] = useState(false);

  const unit = getAeroUnit(unitId);
  const sections = unit.sections;

  // Ensure active section belongs to the currently opened unit
  useEffect(() => {
    if (!sections.some((s) => s.id === activeSectionId) && sections[0]) {
      aeroActions.setActiveSection(sections[0].id);
    }
  }, [unit.id, activeSectionId, sections]);

  const currentIdx = Math.max(
    0,
    sections.findIndex((s) => s.id === activeSectionId)
  );
  const section = sections[currentIdx] ?? sections[0]!;
  const prevSection = currentIdx > 0 ? sections[currentIdx - 1] : null;
  const nextSection = currentIdx < sections.length - 1 ? sections[currentIdx + 1] : null;

  const qStats = getSectionQuestionStats(section.id, progress);
  const isCompleted = isSectionCompleted(section.id, progress);
  const totalCompletedSections = sections.filter((s) =>
    isSectionCompleted(s.id, progress)
  ).length;

  useEffect(() => {
    const main = document.querySelector(".main-scroll-area");
    if (main) main.scrollTop = 0;
  }, [section.id]);

  const outlineItems = useMemo(
    () =>
      sections.map((s) => ({
        id: s.id,
        label: s.shortTitle,
        status:
          s.id === section.id
            ? ("active" as const)
            : isSectionCompleted(s.id, progress)
              ? ("done" as const)
              : ("default" as const),
        onClick: () => {
          aeroActions.setActiveSection(s.id);
          setMobileMapOpen(false);
        }
      })),
    [progress, section.id, sections]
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
            {unit.shortTitle} Haritası ({currentIdx + 1}/{sections.length})
          </span>
          <ChevronDown size={16} className={`aero-chevron ${mobileMapOpen ? "is-open" : ""}`} />
        </button>
        {mobileMapOpen && (
          <div className="aero-mobile-map-body">
            <OutlineTree
              title={unit.shortTitle}
              badge={`${totalCompletedSections}/${sections.length}`}
              items={outlineItems}
              compact
            />
          </div>
        )}
      </div>

      <div className="aero-study-split">
        {/* Frameless Editorial Flow — Plain prose sits directly on --bg; important sections sit in clean surface cards */}
        <article className="aero-lesson-flow">
          <PageHeader
            kicker={`${ENGINES_META.courseCode} · ${unit.shortTitle.toUpperCase()}`}
            title={`${section.number} · ${section.title}`}
            description={section.englishTitle}
            badges={
              <Badge variant={isCompleted ? "success" : "neutral"} dot>
                {isCompleted
                  ? "Tamamlandı"
                  : `${qStats.solved}/${qStats.total} soru çözüldü`}
              </Badge>
            }
            actions={
              !isCompleted ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => ctx.navigate("questions")}
                >
                  <HelpCircle size={13} strokeWidth={1.75} />
                  Soruları Çöz
                </Button>
              ) : undefined
            }
          />

          {section.terms.length > 0 && (
            <div className="aero-terms-row">
              {section.terms.map((item) => (
                <SpecialTerm key={item.term} meaning={item.meaning} kind="term">
                  {item.term}
                </SpecialTerm>
              ))}
            </div>
          )}

          {/* Standalone Important Card: Why Learn + Exam Focus */}
          <section className="aero-pedagogy-strip">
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
          </section>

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
              variant="primary"
              onClick={() => {
                if (nextSection) {
                  aeroActions.setActiveSection(nextSection.id);
                } else {
                  ctx.navigate("questions");
                }
              }}
            >
              {nextSection ? (
                <>
                  Sonraki Kısım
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
            title={unit.shortTitle}
            badge={`${totalCompletedSections}/${sections.length}`}
            items={outlineItems}
            compact
          />
        </aside>
      </div>
    </div>
  );
}
