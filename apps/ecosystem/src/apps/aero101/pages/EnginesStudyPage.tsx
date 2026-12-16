import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Circle,
  Sparkles
} from "lucide-react";
import {
  Button,
  MathExpression,
  OutlineTree,
  PageHeader,
  RichText,
  SectionCard
} from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import { ENGINES_META, ENGINES_SECTIONS } from "../data/enginesUnit";
import { aeroActions, useAeroStore } from "../store";
import type { AeroBlock } from "../types";

const Engine3DLab = lazy(async () => ({
  default: (await import("../components/Engine3DLab")).Engine3DLab
}));

function renderParagraph(text: string, key: number) {
  return (
    <p key={key} className="aero-para">
      <RichText text={text} />
    </p>
  );
}

function AeroBlockRenderer({
  block,
  checkpointAnswers
}: {
  block: AeroBlock;
  checkpointAnswers: Record<string, number>;
}) {
  switch (block.type) {
    case "text":
      return (
        <div className="aero-text-block">
          {block.paragraphs.map((p, idx) => renderParagraph(p, idx))}
        </div>
      );

    case "callout":
      return (
        <div className={`aero-callout is-${block.tone}`}>
          <div className="aero-callout-title">{block.title}</div>
          <div className="aero-callout-body">
            <RichText text={block.body} />
          </div>
        </div>
      );

    case "formula":
      return (
        <div className="aero-formula-card">
          <div className="aero-formula-label">{block.label}</div>
          <div className="aero-formula-math">
            <MathExpression latex={block.latex} display />
          </div>
          {block.variables && block.variables.length > 0 && (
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
          {block.note && <p className="aero-formula-note">{block.note}</p>}
        </div>
      );

    case "compare":
      return (
        <div className="aero-table-wrap">
          {block.title && <div className="aero-table-title">{block.title}</div>}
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
        <div className="aero-steps-card">
          <div className="aero-steps-title">{block.title}</div>
          <div className="aero-steps-list">
            {block.items.map((item, idx) => (
              <div key={idx} className="aero-step-row">
                <div className="aero-step-badge">{item.badge || String(idx + 1)}</div>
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
              <div className="aero-3d-fallback">
                3D Three.js motor sahnesi yükleniyor...
              </div>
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
              <strong>{isCorrect ? "Doğru · " : "Not · "}</strong>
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

  // Scroll to top when switching section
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
    <div className="page-shell aero-page">
      <PageHeader
        kicker={`${ENGINES_META.courseCode} · BÖLÜM 7 ENGINES · ${section.slideRange}`}
        title={`${section.number} · ${section.title}`}
        description={section.englishTitle}
        actions={
          <Button
            size="sm"
            variant={isCompleted ? "secondary" : "primary"}
            onClick={() => aeroActions.toggleSectionCompleted(section.id)}
          >
            {isCompleted ? <CheckCircle2 size={14} /> : <Circle size={14} />}
            {isCompleted ? "Tamamlandı" : "Tamamlandı İşaretle"}
          </Button>
        }
      />

      {/* Mobile collapsible section map */}
      <div className="aero-mobile-map">
        <button
          type="button"
          className="aero-mobile-map-toggle"
          onClick={() => setMobileMapOpen((v) => !v)}
          aria-expanded={mobileMapOpen}
        >
          <span>
            Bölüm Haritası ({currentIdx + 1}/{ENGINES_SECTIONS.length})
          </span>
          <ChevronDown
            size={16}
            className={`aero-chevron ${mobileMapOpen ? "is-open" : ""}`}
          />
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

      <div className="aero-study-layout">
        {/* Main study column */}
        <div className="aero-study-main">
          <SectionCard title="Kilit Çıkarımlar">
            <ul className="aero-takeaways">
              {section.keyTakeaways.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          </SectionCard>

          <div className="aero-blocks-stack">
            {section.blocks.map((block, idx) => (
              <AeroBlockRenderer
                key={`${section.id}-${idx}`}
                block={block}
                checkpointAnswers={progress.checkpointAnswers}
              />
            ))}
          </div>

          {/* Bottom navigation */}
          <div className="aero-bottom-nav">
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
          </div>
        </div>

        {/* Desktop sticky outline */}
        <aside className="aero-study-aside">
          <div className="aero-aside-card">
            <OutlineTree
              title="Bölüm 7 · Engines"
              badge={`${progress.completedSections.length}/${ENGINES_SECTIONS.length}`}
              items={outlineItems}
              compact
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
