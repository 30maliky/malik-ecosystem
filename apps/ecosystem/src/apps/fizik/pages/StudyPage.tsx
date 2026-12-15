import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Badge, Button, MathExpression, OutlineTree, PageHeader, SectionCard, SpecialTerm } from "@malik/ui";
import { ArrowLeft, ArrowRight, ChevronDown, List } from "lucide-react";
import { ecosystemServices } from "../../../core/services";
import type { AppRuntimeContext } from "../../../core/types";
import { buildTopicGlossary, MathBlock, MathGlossaryProvider, MathText } from "../components/MathText";
import { BigPictureStudio, hasNativeDecisionTree } from "../components/BigPictureStudio";
import { AnimationEmbed, CheckpointCard, MediaEmbed } from "../components/PhysicsBlocks";
import { fizikActions, getTopicSections, useFizikStore } from "../store";
import type { LessonBlock } from "../types";

function DerivationCard({
  block
}: {
  block: Extract<LessonBlock, { type: "derivation" }>;
}) {
  const [open, setOpen] = useState(true);
  return (
    <SectionCard
      title={<MathText text={block.title} />}
      description={block.summary ? <MathText text={block.summary} /> : undefined}
      action={
        <Button variant="secondary" size="sm" onClick={() => setOpen((v) => !v)}>
          {open ? "Gizle" : "Adımları Gör"}
        </Button>
      }
      noPadding
    >
      {open && (
        <div className="fz-deriv-list">
          {block.steps.map((st, idx) => (
            <div key={idx} className="fz-deriv-step">
              <div className="fz-deriv-label">
                <MathText text={st.label} />
              </div>
              {st.latex && <MathBlock latex={st.latex} />}
              {st.note && (
                <p className="fz-prose">
                  <MathText text={st.note} />
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  );
}

export function StudyPage({ ctx, topicId }: { ctx: AppRuntimeContext; topicId?: string }) {
  const { topics, selectedTopicId, revision, progress } = useFizikStore();
  const resolvedId = topicId || selectedTopicId;
  const topic = topics[resolvedId] ?? Object.values(topics)[0];

  useEffect(() => {
    if (topicId && topics[topicId] && selectedTopicId !== topicId) {
      fizikActions.selectTopic(topicId);
    }
  }, [topicId, topics, selectedTopicId]);

  const topicGlossary = useMemo(() => buildTopicGlossary(topic), [topic]);
  const sections = useMemo(() => getTopicSections(topic), [topic]);
  const [activeSectionId, setActiveSectionId] = useState<string>("");
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const stageTopRef = useRef<HTMLDivElement | null>(null);
  const savedSectionsRef = useRef<Record<string, string>>({});

  useEffect(() => {
    const currentTopicId = topic?.id;
    if (!currentTopicId || sections.length === 0) {
      setActiveSectionId("");
      return;
    }
    let cancelled = false;
    void ecosystemServices.db
      .getPref<Record<string, string>>("fizik-last-sections")
      .then((savedMap) => {
        if (cancelled) return;
        if (savedMap && typeof savedMap === "object") {
          savedSectionsRef.current = savedMap;
        }
        const preferred = savedSectionsRef.current[currentTopicId];
        if (preferred && sections.some((s) => s.id === preferred)) {
          setActiveSectionId(preferred);
        } else if (!sections.some((s) => s.id === activeSectionId)) {
          setActiveSectionId(sections[0]!.id);
        }
      })
      .catch(() => {
        if (!cancelled && !sections.some((s) => s.id === activeSectionId)) {
          setActiveSectionId(sections[0]!.id);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [topic?.id, sections]);

  if (!topic) {
    return (
      <div className="fz-page">
        <PageHeader
          kicker="FİZİK STÜDYOSU"
          title="Henüz konu eklenmedi"
          description="Antigravity'ye bir PHYS 121 konusunu anlatmasını söyle; sol menüde ve burada canlı olarak belirecek."
        />
      </div>
    );
  }

  const questionCount = topic.questions?.length || 0;
  const activeIdx = Math.max(
    0,
    sections.findIndex((s) => s.id === activeSectionId)
  );
  const activeSection = sections[activeIdx] ?? sections[0];
  const prevSection = activeIdx > 0 ? sections[activeIdx - 1] : undefined;
  const nextSection = activeIdx < sections.length - 1 ? sections[activeIdx + 1] : undefined;

  const selectSection = (id: string) => {
    setActiveSectionId(id);
    if (topic?.id) {
      savedSectionsRef.current = { ...savedSectionsRef.current, [topic.id]: id };
      void ecosystemServices.db.setPref("fizik-last-sections", savedSectionsRef.current);
    }
    setMobileRailOpen(false);
    let node: HTMLElement | null = stageTopRef.current?.parentElement ?? null;
    while (node) {
      const style = window.getComputedStyle(node);
      if (
        (style.overflowY === "auto" || style.overflowY === "scroll") &&
        node.scrollHeight > node.clientHeight
      ) {
        node.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      node = node.parentElement;
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <MathGlossaryProvider entries={topicGlossary}>
    <div className="fz-page">
      <div ref={stageTopRef} className={sections.length > 1 ? "fz-study-split" : "fz-study-single"}>
        <div className="fz-study-main">
          <div className="fz-lesson-canvas">
            {(activeSection?.blocks || []).map((block) => {
          const renderBlock = (): ReactNode => {
            switch (block.type) {
              case "concept":
                return (
                  <div className="fz-block-concept">
                    {block.title && (
                      <h2 className="fz-block-title">
                        <MathText text={block.title} />
                      </h2>
                    )}
                    <p className="fz-prose">
                      <MathText text={block.body} />
                    </p>
                  </div>
                );

            case "formula":
              return (
                <div key={block.id} className="fz-block-formula">
                  <div className="fz-formula-head">
                    <span className="fz-media-title">
                      <MathText text={block.title} />
                    </span>
                    <Badge variant="accent">Formül</Badge>
                  </div>
                  <div className="fz-formula-stage">
                    <MathBlock latex={block.latex} copyable />
                  </div>
                  {block.intuition && (
                    <div className="fz-formula-intuition">
                      <MathText text={block.intuition} />
                    </div>
                  )}
                  {block.variables && block.variables.length > 0 && (
                    <div className="fz-var-list">
                      {block.variables.map((v, i) => (
                        <span key={i} className="fz-var-chip">
                          <MathExpression
                            latex={v.symbol}
                            variant="pill"
                            meaning={v.meaning}
                            unit={v.unit}
                          />
                          <span>
                            <MathText text={v.meaning} />
                          </span>
                          {v.unit && (
                            <SpecialTerm kind="unit" meaning={`${v.meaning} birimi`}>
                              {v.unit}
                            </SpecialTerm>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );

            case "derivation":
              return <DerivationCard key={block.id} block={block} />;

            case "analogy":
              return (
                <div key={block.id} className="fz-callout is-tip">
                  <div className="fz-callout-head">
                    <span className="fz-callout-title">
                      <MathText text={block.title} />
                    </span>
                    <Badge variant="success">Sezgisel Analoji</Badge>
                  </div>
                  <p className="fz-prose">
                    <MathText text={block.body} />
                  </p>
                </div>
              );

            case "compare":
              return (
                <SectionCard key={block.id} title={<MathText text={block.title} />} noPadding>
                  <div className="fz-table-scroll">
                    <table className="fz-compare-table">
                      <thead>
                        <tr>
                          {block.headers.map((h, i) => (
                            <th key={i}>
                              <MathText text={h} />
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {block.rows.map((row, rIdx) => (
                          <tr key={rIdx}>
                            {row.map((cell, cIdx) => (
                              <td key={cIdx}>
                                <MathText text={cell} mathVariant={cIdx > 0 ? "pill" : "inline"} />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </SectionCard>
              );

            case "steps":
              return (
                <SectionCard key={block.id} title={<MathText text={block.title} />} noPadding>
                  <ol className="fz-steps-list">
                    {block.items.map((item, idx) => (
                      <li key={idx} className="fz-steps-item">
                        <span className="fz-step-num">0{idx + 1}</span>
                        <span>
                          <MathText text={item} />
                        </span>
                      </li>
                    ))}
                  </ol>
                </SectionCard>
              );

            case "checkpoint":
              return (
                <CheckpointCard
                  key={block.id}
                  prompt={block.prompt}
                  options={block.options}
                  correctIndex={block.correctIndex}
                  explanation={block.explanation}
                  savedChoice={progress.checkpointAnswers?.[block.id] ?? null}
                  onSelectChoice={(choice) => void fizikActions.recordCheckpoint(block.id, choice)}
                />
              );

            case "animation":
              if (hasNativeDecisionTree(block.file)) {
                return (
                  <BigPictureStudio
                    key={block.id}
                    file={block.file}
                    title={block.title}
                    caption={block.caption}
                  />
                );
              }
              return (
                <AnimationEmbed
                  key={block.id}
                  file={block.file}
                  title={block.title}
                  caption={block.caption}
                  predict={block.predict}
                  savedPredict={progress.poeAnswers?.[block.id] ?? null}
                  onSelectPredict={(choice) => void fizikActions.recordPoe(block.id, choice)}
                  height={block.height}
                  reloadKey={revision}
                />
              );

            case "image":
              return (
                <MediaEmbed
                  key={block.id}
                  file={block.file}
                  title={block.title}
                  caption={block.caption}
                  reloadKey={revision}
                />
              );

            case "qa":
              return (
                <div key={block.id} className="fz-callout is-qa">
                  <div className="fz-callout-head">
                    <span className="fz-callout-title">
                      <MathText text={block.question} />
                    </span>
                    <Badge variant="accent">Soru & Derinleştirme</Badge>
                  </div>
                  <p className="fz-prose">
                    <MathText text={block.answer} />
                  </p>
                </div>
              );

            case "callout":
              return (
                <div
                  key={block.id}
                  className={`fz-callout${block.tone === "warning" ? " is-warning" : block.tone === "tip" ? " is-tip" : ""}`}
                >
                  <div className="fz-callout-head">
                    <span className="fz-callout-title">
                      <MathText text={block.title} />
                    </span>
                    <Badge
                      variant={
                        block.tone === "warning"
                          ? "warning"
                          : block.tone === "tip"
                            ? "success"
                            : "neutral"
                      }
                    >
                      {block.tone === "warning" ? "Dikkat" : block.tone === "tip" ? "İpucu" : "Not"}
                    </Badge>
                  </div>
                  <p className="fz-prose">
                    <MathText text={block.body} />
                  </p>
                </div>
              );

            default:
              return null;
          }
          };
          const content = renderBlock();
          if (!content) return null;
          return (
            <div key={block.id} id={`fz-block-${block.id}`} style={{ scrollMarginTop: 18 }}>
              {content}
            </div>
          );
        })}
          </div>

          {sections.length > 1 && (
            <div className="fz-section-pager">
              {prevSection ? (
                <Button
                  variant="secondary"
                  size="md"
                  leftIcon={<ArrowLeft size={14} strokeWidth={1.8} />}
                  onClick={() => selectSection(prevSection.id)}
                >
                  <MathText text={prevSection.title} />
                </Button>
              ) : (
                <span />
              )}

              {nextSection ? (
                <Button
                  variant="primary"
                  size="md"
                  rightIcon={<ArrowRight size={14} strokeWidth={1.8} />}
                  onClick={() => selectSection(nextSection.id)}
                >
                  <MathText text={nextSection.title} />
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="md"
                  rightIcon={<ArrowRight size={14} strokeWidth={1.8} />}
                  onClick={() => {
                    fizikActions.selectTopic(topic.id);
                    ctx.navigate("questions");
                  }}
                >
                  Soru Atölyesine Geç ({questionCount})
                </Button>
              )}
            </div>
          )}
        </div>

        {sections.length > 1 && (
          <aside className={`fz-study-rail${mobileRailOpen ? " is-mobile-open" : ""}`} aria-label="Konu kısımları">
            <button
              type="button"
              className="fz-rail-mobile-toggle"
              aria-expanded={mobileRailOpen}
              onClick={() => setMobileRailOpen((v) => !v)}
            >
              <span className="fz-rail-mobile-left">
                <List size={15} strokeWidth={1.8} />
                <span className="fz-rail-mobile-title">
                  Kısım {activeIdx + 1}/{sections.length}: <MathText text={activeSection?.title || ""} />
                </span>
              </span>
              <ChevronDown
                size={15}
                strokeWidth={1.8}
                className={`fz-rail-mobile-chev${mobileRailOpen ? " is-open" : ""}`}
              />
            </button>

            <div className="fz-rail-tree-wrap">
              <OutlineTree
                compact
                title="Bu Konuda Ne Göreceğiz?"
                badge={`${sections.length} Kısım`}
                items={sections.map((sec, idx) => ({
                  id: sec.id,
                  label: <MathText text={sec.title} />,
                  status:
                    sec.id === activeSection?.id
                      ? "active"
                      : idx > activeIdx
                        ? "upcoming"
                        : "default",
                  onClick: () => selectSection(sec.id)
                }))}
              />
            </div>
          </aside>
        )}
      </div>
    </div>
    </MathGlossaryProvider>
  );
}
