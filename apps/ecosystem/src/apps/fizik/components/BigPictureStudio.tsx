import { useMemo, useRef, useState } from "react";
import { Badge, Button, Input } from "@malik/ui";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Compass,
  GitBranch,
  HelpCircle,
  RotateCcw,
  Search,
  Sparkles,
  Tag,
  X
} from "lucide-react";
import rawDecisionTrees from "../data/decisionTrees.json";

interface DecisionEquation {
  lbl: string;
  why: string;
  html: string;
}

interface DecisionLeaf {
  id: string;
  short: string;
  event: string;
  asks: string;
  signals: string[];
  equations: DecisionEquation[];
  legend: [string, string][];
  dos: string[];
  donts: string[];
}

interface DecisionBranch {
  id: string;
  num: string;
  title: string;
  leaves: DecisionLeaf[];
}

interface WizardOption {
  label: string;
  sub: string;
  next?: string;
  leaf?: [number, number];
}

interface WizardNode {
  step: number;
  total: number;
  q: string;
  hint: string;
  cols?: number;
  opts: WizardOption[];
}

export interface DecisionTreeDataset {
  chapterLabel: string;
  title: string;
  schemas: Record<string, string>;
  tree: DecisionBranch[];
  wizard: Record<string, WizardNode>;
}

const DATASETS = rawDecisionTrees as unknown as Record<string, DecisionTreeDataset>;

export function hasNativeDecisionTree(fileName: string): boolean {
  return Boolean(DATASETS[fileName]);
}

interface BigPictureStudioProps {
  file: string;
  title?: string;
  caption?: string;
}

export function BigPictureStudio({ file, title, caption }: BigPictureStudioProps) {
  const dataset = DATASETS[file];
  const [mode, setMode] = useState<"tree" | "wizard">("tree");
  const [openBranch, setOpenBranch] = useState<number>(0);
  const [activeLeaf, setActiveLeaf] = useState<[number, number]>([0, 0]);
  const [searchQuery, setSearchQuery] = useState("");
  const [diagnosedFromWizard, setDiagnosedFromWizard] = useState(false);
  const [wizHistory, setWizHistory] = useState<Array<{ node: string; label?: string }>>([
    { node: "start" }
  ]);
  const detailRef = useRef<HTMLDivElement | null>(null);

  const flatLeaves = useMemo(() => {
    if (!dataset) return [];
    const list: Array<{ bi: number; li: number; branch: DecisionBranch; leaf: DecisionLeaf }> = [];
    dataset.tree.forEach((branch, bi) => {
      branch.leaves.forEach((leaf, li) => {
        list.push({ bi, li, branch, leaf });
      });
    });
    return list;
  }, [dataset]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredTree = useMemo(() => {
    if (!dataset) return [];
    return dataset.tree
      .map((branch, bi) => {
        const matchedLeaves = branch.leaves
          .map((leaf, li) => ({ leaf, li }))
          .filter(({ leaf }) => {
            if (!normalizedQuery) return true;
            const hay = [
              branch.title,
              leaf.short,
              leaf.event,
              leaf.asks,
              ...leaf.signals
            ]
              .join(" ")
              .toLowerCase();
            return hay.includes(normalizedQuery);
          });
        return { branch, bi, matchedLeaves };
      })
      .filter((entry) => entry.matchedLeaves.length > 0);
  }, [dataset, normalizedQuery]);

  if (!dataset) return null;

  const totalMatches = filteredTree.reduce((sum, entry) => sum + entry.matchedLeaves.length, 0);

  // Resolve current leaf safely
  const safeBi = dataset.tree[activeLeaf[0]] ? activeLeaf[0] : 0;
  const safeLi = dataset.tree[safeBi]?.leaves[activeLeaf[1]] ? activeLeaf[1] : 0;
  const currentBranch = dataset.tree[safeBi]!;
  const currentLeaf = currentBranch.leaves[safeLi]!;
  const currentSvg = dataset.schemas[currentLeaf.id] || "";

  const currentFlatIndex = flatLeaves.findIndex(
    (item) => item.bi === safeBi && item.li === safeLi
  );
  const prevFlat = currentFlatIndex > 0 ? flatLeaves[currentFlatIndex - 1] : null;
  const nextFlat =
    currentFlatIndex >= 0 && currentFlatIndex < flatLeaves.length - 1
      ? flatLeaves[currentFlatIndex + 1]
      : null;

  const selectLeaf = (bi: number, li: number, fromWizard = false) => {
    setOpenBranch(bi);
    setActiveLeaf([bi, li]);
    setDiagnosedFromWizard(fromWizard);
    setMode("tree");
    if (typeof window !== "undefined" && window.innerWidth <= 960) {
      window.requestAnimationFrame(() => {
        detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  };

  // Wizard state
  const currentWizEntry = wizHistory[wizHistory.length - 1] ?? { node: "start" };
  const currentWizNode = dataset.wizard[currentWizEntry.node] ?? dataset.wizard.start!;
  const wizProgressPct = Math.round((currentWizNode.step / Math.max(1, currentWizNode.total)) * 100);

  const handleWizardOption = (opt: WizardOption) => {
    if (opt.leaf) {
      selectLeaf(opt.leaf[0], opt.leaf[1], true);
      return;
    }
    if (opt.next && dataset.wizard[opt.next]) {
      setWizHistory((prev) => [...prev, { node: opt.next!, label: opt.label }]);
    }
  };

  const resetWizard = () => {
    setWizHistory([{ node: "start" }]);
    setDiagnosedFromWizard(false);
    setMode("wizard");
  };

  return (
    <section className="bp-root" aria-label={title || dataset.title}>
      {/* Top Studio Header */}
      <header className="bp-header">
        <div className="bp-header-copy">
          <div className="bp-kicker-row">
            <span className="bp-kicker">{dataset.chapterLabel}</span>
            <Badge variant="neutral">{flatLeaves.length} Soru Tipi</Badge>
          </div>
          <h3 className="bp-title">{title || dataset.title}</h3>
          {caption && <p className="bp-caption">{caption}</p>}
        </div>

        <div className="bp-mode-switch" role="tablist" aria-label="Görünüm modu">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "tree"}
            className={`bp-mode-btn ${mode === "tree" ? "is-active" : ""}`}
            onClick={() => setMode("tree")}
          >
            <GitBranch size={14} strokeWidth={1.8} />
            <span>Karar Haritası</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "wizard"}
            className={`bp-mode-btn ${mode === "wizard" ? "is-active" : ""}`}
            onClick={() => {
              setMode("wizard");
              if (diagnosedFromWizard) {
                setWizHistory([{ node: "start" }]);
                setDiagnosedFromWizard(false);
              }
            }}
          >
            <Compass size={14} strokeWidth={1.8} />
            <span>Soru Teşhis Sihirbazı</span>
          </button>
        </div>
      </header>

      {mode === "wizard" ? (
        <div className="bp-wizard">
          {/* Progress & Breadcrumbs */}
          <div className="bp-wiz-meta">
            <div className="bp-wiz-step-row">
              <span className="bp-wiz-step-badge">
                Adım {currentWizNode.step} / {currentWizNode.total}
              </span>
              {wizHistory.length > 1 && (
                <div className="bp-wiz-actions">
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={<ArrowLeft size={13} strokeWidth={1.8} />}
                    onClick={() => setWizHistory((prev) => prev.slice(0, -1))}
                  >
                    Geri
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={<RotateCcw size={13} strokeWidth={1.8} />}
                    onClick={() => setWizHistory([{ node: "start" }])}
                  >
                    Baştan
                  </Button>
                </div>
              )}
            </div>
            <div className="bp-wiz-bar" aria-hidden="true">
              <div className="bp-wiz-bar-fill" style={{ width: `${wizProgressPct}%` }} />
            </div>
            {wizHistory.length > 1 && (
              <div className="bp-wiz-trail">
                {wizHistory.slice(1).map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className="bp-wiz-crumb"
                    onClick={() => setWizHistory((prev) => prev.slice(0, idx + 1))}
                  >
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Question Prompt */}
          <div className="bp-wiz-prompt">
            <h4 className="bp-wiz-q">{currentWizNode.q}</h4>
            <p className="bp-wiz-hint">{currentWizNode.hint}</p>
          </div>

          {/* Option Cards */}
          <div
            className={`bp-wiz-grid ${currentWizNode.cols === 3 ? "is-cols-3" : ""}`}
          >
            {currentWizNode.opts.map((opt, idx) => (
              <button
                key={idx}
                type="button"
                className="bp-wiz-opt"
                onClick={() => handleWizardOption(opt)}
              >
                <div className="bp-wiz-opt-copy">
                  <span className="bp-wiz-opt-title">{opt.label}</span>
                  <span className="bp-wiz-opt-sub">{opt.sub}</span>
                </div>
                <ArrowRight size={15} strokeWidth={1.8} className="bp-wiz-opt-arrow" />
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="bp-explorer">
          {/* Left Rail: Search + Branch Accordion */}
          <aside className="bp-rail" aria-label="Soru tipleri ağacı">
            <div className="bp-rail-search">
              <Input
                size="sm"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Soru veya İngilizce kelime ara..."
                aria-label="Karar ağacında ara"
                leftAddon={<Search size={13} strokeWidth={1.8} />}
                rightAddon={
                  searchQuery ? (
                    <button
                      type="button"
                      className="bp-search-clear"
                      onClick={() => setSearchQuery("")}
                      aria-label="Aramayı temizle"
                    >
                      <X size={12} strokeWidth={1.9} />
                    </button>
                  ) : undefined
                }
              />
              {normalizedQuery && (
                <span className="bp-search-count">{totalMatches} eşleşme</span>
              )}
            </div>

            <div className="bp-branch-list">
              {filteredTree.length === 0 ? (
                <div className="bp-empty">
                  <p>"{searchQuery}" ile eşleşen soru tipi bulunamadı.</p>
                  <Button variant="secondary" size="sm" onClick={() => setSearchQuery("")}>
                    Aramayı Temizle
                  </Button>
                </div>
              ) : (
                filteredTree.map(({ branch, bi, matchedLeaves }) => {
                  const isOpen = normalizedQuery ? true : bi === openBranch;
                  const hasActive = bi === safeBi;
                  return (
                    <div
                      key={branch.id}
                      className={`bp-branch ${hasActive ? "has-active" : ""}`}
                    >
                      <button
                        type="button"
                        className="bp-branch-head"
                        aria-expanded={isOpen}
                        onClick={() => setOpenBranch(isOpen && !normalizedQuery ? -1 : bi)}
                      >
                        <span className="bp-branch-num">{branch.num}</span>
                        <span className="bp-branch-title">{branch.title}</span>
                        <span className="bp-branch-count">{matchedLeaves.length}</span>
                        {isOpen ? (
                          <ChevronDown size={13} strokeWidth={1.8} className="bp-branch-chev" />
                        ) : (
                          <ChevronRight size={13} strokeWidth={1.8} className="bp-branch-chev" />
                        )}
                      </button>

                      {isOpen && (
                        <div className="bp-leaf-list">
                          {matchedLeaves.map(({ leaf, li }) => {
                            const isActive = bi === safeBi && li === safeLi;
                            return (
                              <button
                                key={leaf.id}
                                type="button"
                                className={`bp-leaf-btn ${isActive ? "is-active" : ""}`}
                                aria-current={isActive ? "true" : undefined}
                                onClick={() => selectLeaf(bi, li, false)}
                              >
                                <span className="bp-leaf-dot" aria-hidden="true" />
                                <span className="bp-leaf-name">{leaf.short}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right Detail Canvas */}
          <div ref={detailRef} className="bp-detail" style={{ scrollMarginTop: 72 }}>
            {diagnosedFromWizard && (
              <div className="bp-diagnosed-bar">
                <div className="bp-diagnosed-left">
                  <Sparkles size={14} strokeWidth={1.9} />
                  <span>Teşhis Sihirbazı bu soru tipini eşleştirdi</span>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<RotateCcw size={12} strokeWidth={1.8} />}
                  onClick={resetWizard}
                >
                  Yeni Soru Teşhis Et
                </Button>
              </div>
            )}

            {/* Leaf Title & Signals */}
            <div className="bp-detail-head">
              <div className="bp-detail-kicker">
                <Badge variant="accent">
                  {currentBranch.num} · {currentBranch.title}
                </Badge>
                <span className="bp-detail-pos">
                  {currentFlatIndex + 1} / {flatLeaves.length}
                </span>
              </div>
              <h4 className="bp-detail-title">{currentLeaf.short}</h4>
              {currentLeaf.signals.length > 0 && (
                <div className="bp-signals">
                  <Tag size={12} strokeWidth={1.8} className="bp-signals-icon" />
                  {currentLeaf.signals.map((sig, i) => (
                    <span key={i} className="bp-signal-chip">
                      {sig}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Visual Diagram + Situation Split */}
            <div className="bp-overview-grid">
              {currentSvg && (
                <div
                  className="bp-schema-box"
                  aria-label={`${currentLeaf.short} teknik şeması`}
                  dangerouslySetInnerHTML={{ __html: currentSvg }}
                />
              )}
              <div className="bp-situation-stack">
                <div className="bp-info-card">
                  <div className="bp-info-label">
                    <Sparkles size={13} strokeWidth={1.8} />
                    <span>Ne Oluyor?</span>
                  </div>
                  <p className="bp-info-text">{currentLeaf.event}</p>
                </div>
                <div className="bp-info-card">
                  <div className="bp-info-label">
                    <HelpCircle size={13} strokeWidth={1.8} />
                    <span>Soru Neyi İster?</span>
                  </div>
                  <p className="bp-info-text">{currentLeaf.asks}</p>
                </div>
              </div>
            </div>

            {/* Equations */}
            <div className="bp-section">
              <div className="bp-section-label">KULLANILACAK DENKLEMLER</div>
              <div className="bp-eq-grid">
                {currentLeaf.equations.map((eq, idx) => (
                  <div key={idx} className="bp-eq-card">
                    <div className="bp-eq-top">
                      <Badge variant="accent">{eq.lbl}</Badge>
                      <span className="bp-eq-why">{eq.why}</span>
                    </div>
                    <div
                      className="bp-eq-math"
                      dangerouslySetInnerHTML={{ __html: eq.html }}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Legend */}
            {currentLeaf.legend.length > 0 && (
              <div className="bp-legend-row" aria-label="Sembol açıklamaları">
                {currentLeaf.legend.map(([sym, meaning], idx) => (
                  <span key={idx} className="bp-legend-chip">
                    <strong
                      className="bp-legend-sym"
                      dangerouslySetInnerHTML={{ __html: sym }}
                    />
                    <span className="bp-legend-mean">{meaning}</span>
                  </span>
                ))}
              </div>
            )}

            {/* Do / Don't 2-Column Grid */}
            <div className="bp-rules-grid">
              <div className="bp-rule-card is-do">
                <div className="bp-rule-head">
                  <CheckCircle2 size={14} strokeWidth={1.9} />
                  <span>Yapılacaklar</span>
                </div>
                <ul className="bp-rule-list">
                  {currentLeaf.dos.map((item, idx) => (
                    <li
                      key={idx}
                      dangerouslySetInnerHTML={{ __html: item }}
                    />
                  ))}
                </ul>
              </div>

              <div className="bp-rule-card is-dont">
                <div className="bp-rule-head">
                  <AlertTriangle size={14} strokeWidth={1.9} />
                  <span>Tuzaklar · Yapma</span>
                </div>
                <ul className="bp-rule-list">
                  {currentLeaf.donts.map((item, idx) => (
                    <li
                      key={idx}
                      dangerouslySetInnerHTML={{ __html: item }}
                    />
                  ))}
                </ul>
              </div>
            </div>

            {/* Footer Prev / Next */}
            <footer className="bp-detail-footer">
              <Button
                variant="secondary"
                size="sm"
                disabled={!prevFlat}
                leftIcon={<ArrowLeft size={13} strokeWidth={1.8} />}
                onClick={() => {
                  if (prevFlat) selectLeaf(prevFlat.bi, prevFlat.li, false);
                }}
              >
                {prevFlat ? prevFlat.leaf.short : "İlk Durum"}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={!nextFlat}
                rightIcon={<ArrowRight size={13} strokeWidth={1.8} />}
                onClick={() => {
                  if (nextFlat) selectLeaf(nextFlat.bi, nextFlat.li, false);
                }}
              >
                {nextFlat ? nextFlat.leaf.short : "Son Durum"}
              </Button>
            </footer>
          </div>
        </div>
      )}
    </section>
  );
}
