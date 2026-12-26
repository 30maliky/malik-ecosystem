import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Eraser, Eye, EyeOff, Undo2 } from "lucide-react";
import { Badge, Button, Card, EmptyState, SegmentedControl, Tooltip } from "@malik/ui";
import { FarscaPanel } from "../FarscaPanel";
import { curriculum, farscaActions, useFarscaStore } from "../store";
import { ArrowLeftIcon, ArrowRightIcon, SpeakerIcon } from "../icons";
import type { LetterForms } from "../types";

const PERSIAN_ONLY_IDS = new Set(["pe", "ce", "je", "gaf"]);

type AlphaFilter = "all" | "nonconnecting" | "persian" | "homophones";
type FormKey = keyof LetterForms;

interface Stroke {
  width: number;
  points: Array<{ x: number; y: number }>;
}

export function AlphabetPage() {
  const { progress, selectedLetterId, curriculumVersion } = useFarscaStore();
  const [filter, setFilter] = useState<AlphaFilter>("all");
  const [traceForm, setTraceForm] = useState<FormKey>("isolated");
  const [showGhost, setShowGhost] = useState(true);
  const [brushWidth, setBrushWidth] = useState(5);
  const [strokeCount, setStrokeCount] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<Stroke[]>([]);
  const activeStrokeRef = useRef<Stroke | null>(null);

  const allLetters = curriculum.letters;
  const homophoneCount = useMemo(
    () => allLetters.filter((l) => Boolean(l.homophoneGroup)).length,
    [allLetters, curriculumVersion]
  );

  const visibleLetters = useMemo(() => {
    if (filter === "nonconnecting") return allLetters.filter((l) => l.nonConnecting);
    if (filter === "persian") {
      return allLetters.filter((l) => l.persianOnly || PERSIAN_ONLY_IDS.has(l.id));
    }
    if (filter === "homophones") return allLetters.filter((l) => Boolean(l.homophoneGroup));
    return allLetters;
  }, [allLetters, filter, curriculumVersion]);

  const selected =
    visibleLetters.find((l) => l.id === selectedLetterId) ?? visibleLetters[0] ?? allLetters[0];
  const selIdx = selected ? visibleLetters.findIndex((l) => l.id === selected.id) : -1;
  const prevLetter = selIdx > 0 ? visibleLetters[selIdx - 1] : null;
  const nextLetter =
    selIdx >= 0 && selIdx < visibleLetters.length - 1 ? visibleLetters[selIdx + 1] : null;
  const traceChar = selected ? selected.forms?.[traceForm] || selected.char : "";

  const redrawStrokes = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);

    const accent =
      getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#FF9000";
    ctx.strokeStyle = accent;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const drawOne = (stroke: Stroke) => {
      if (stroke.points.length === 0) return;
      ctx.lineWidth = stroke.width;
      ctx.beginPath();
      const first = stroke.points[0]!;
      ctx.moveTo(first.x, first.y);
      if (stroke.points.length === 1) {
        ctx.lineTo(first.x + 0.01, first.y + 0.01);
      } else {
        for (let i = 1; i < stroke.points.length; i += 1) {
          const p = stroke.points[i]!;
          ctx.lineTo(p.x, p.y);
        }
      }
      ctx.stroke();
    };

    for (const s of strokesRef.current) drawOne(s);
    if (activeStrokeRef.current) drawOne(activeStrokeRef.current);
  }, []);

  const clearCanvas = useCallback(() => {
    strokesRef.current = [];
    activeStrokeRef.current = null;
    setStrokeCount(0);
    redrawStrokes();
  }, [redrawStrokes]);

  const undoStroke = useCallback(() => {
    if (strokesRef.current.length === 0) return;
    strokesRef.current = strokesRef.current.slice(0, -1);
    setStrokeCount(strokesRef.current.length);
    redrawStrokes();
  }, [redrawStrokes]);

  // Reset board cleanly when switching letter or form
  useEffect(() => {
    strokesRef.current = [];
    activeStrokeRef.current = null;
    setStrokeCount(0);
    redrawStrokes();
  }, [selected?.id, traceForm, redrawStrokes]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const setupCanvas = () => {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      redrawStrokes();
    };

    setupCanvas();

    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(() => setupCanvas());
      ro.observe(canvas);
      return () => ro.disconnect();
    }
    return undefined;
  }, [selected?.id, traceForm, redrawStrokes]);

  if (!selected) {
    return (
      <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
        <EmptyState
          title="Harf verisi yükleniyor"
          description="32 harflik Fars alfabesi bulut veritabanından çekildiğinde burada görünecek."
        />
      </div>
    );
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore if unsupported
    }
    const rect = canvas.getBoundingClientRect();
    activeStrokeRef.current = {
      width: brushWidth,
      points: [{ x: e.clientX - rect.left, y: e.clientY - rect.top }]
    };
    redrawStrokes();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeStrokeRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    activeStrokeRef.current.points.push({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    });
    redrawStrokes();
  };

  const stopDrawing = () => {
    if (!activeStrokeRef.current) return;
    strokesRef.current = [...strokesRef.current, activeStrokeRef.current];
    activeStrokeRef.current = null;
    setStrokeCount(strokesRef.current.length);
  };

  const formButtons: Array<{ key: FormKey; label: string; ch: string }> = [
    { key: "isolated", label: "Yalın", ch: selected.forms.isolated },
    { key: "initial", label: "Başta", ch: selected.forms.initial },
    { key: "medial", label: "Ortada", ch: selected.forms.medial },
    { key: "final", label: "Sonda", ch: selected.forms.final }
  ];

  const activeFormLabel =
    formButtons.find((f) => f.key === traceForm)?.label ?? "Yalın";

  return (
    <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
      <Card
        variant="header"
        kicker="FARS ALFABESİ · 32 HARF"
        title="Harf & Yazım Stüdyosu"
        description="32 Farsça harfin başta, ortada ve sonda birleşme formlarını incele ve yazım tahtasında pratik yap."
        actions={
          <SegmentedControl
            value={filter}
            onChange={(v) => setFilter(v as AlphaFilter)}
            options={[
              { value: "all", label: `Tümü (${allLetters.length})` },
              {
                value: "nonconnecting",
                label: `Birleşmeyen (${allLetters.filter((l) => l.nonConnecting).length})`
              },
              { value: "persian", label: "Farsça Özel (4)" },
              ...(homophoneCount > 0
                ? [{ value: "homophones", label: `Eşsesli (${homophoneCount})` }]
                : [])
            ]}
          />
        }
      />

      <div className="fa-grid-12">
        <FarscaPanel
          className="fa-col-7"
          title={`Harf Haritası (${visibleLetters.length})`}
          description="Kırmızı nokta sola birleşmeyen 7 harfi gösterir"
          action={
            <div className="fa-actions">
              <Tooltip content="Önceki harf" placement="top">
                <Button
                  variant="secondary"
                  size="sm"
                  iconOnly
                  disabled={!prevLetter}
                  onClick={() => prevLetter && farscaActions.setSelectedLetter(prevLetter.id)}
                  aria-label="Önceki harf"
                >
                  <ArrowLeftIcon size={14} />
                </Button>
              </Tooltip>
              <Tooltip content="Sonraki harf" placement="top">
                <Button
                  variant="secondary"
                  size="sm"
                  iconOnly
                  disabled={!nextLetter}
                  onClick={() => nextLetter && farscaActions.setSelectedLetter(nextLetter.id)}
                  aria-label="Sonraki harf"
                >
                  <ArrowRightIcon size={14} />
                </Button>
              </Tooltip>
            </div>
          }
        >
          <div className="fa-alpha-grid">
            {visibleLetters.map((l) => {
              const isSel = l.id === selected.id;
              return (
                <button
                  key={l.id}
                  type="button"
                  className={`fa-alpha-tile${isSel ? " is-selected" : ""}`}
                  onClick={() => farscaActions.setSelectedLetter(l.id)}
                >
                  {l.nonConnecting && <span className="fa-nonconnect-dot" />}
                  <div className="fa-text fa-sz-lg" lang="fa">
                    {l.char}
                  </div>
                  <div className="fa-alpha-sound">{l.sound.split(" ")[0]}</div>
                </button>
              );
            })}
          </div>
        </FarscaPanel>

        <div className="fa-col-5 fa-sticky fa-stack">
          <FarscaPanel
            title={selected.name}
            description={selected.groupLabel || `Ders ${selected.lessonId.replace("ders-", "")}`}
            action={
              <Badge variant={selected.nonConnecting ? "danger" : "accent"} dot>
                {selected.nonConnecting ? "Birleşmez (2 Form)" : "İki Yandan Birleşir"}
              </Badge>
            }
          >
            <div className="fa-stack">
              <div className="fa-letter-stage">
                <div className="fa-text fa-sz-hero" lang="fa">
                  {selected.altChar ? `${selected.altChar} / ${selected.char}` : selected.char}
                </div>
                <div className="fa-letter-sound-pill">
                  <span>{selected.name}</span>
                  <strong>
                    {selected.sound}
                    {selected.ipa ? ` · /${selected.ipa}/` : ""}
                  </strong>
                </div>
              </div>

              {(selected.persianOnly || selected.homophoneGroup) && (
                <div className="fa-row" style={{ flexWrap: "wrap", gap: 6 }}>
                  {selected.persianOnly && <Badge variant="accent">Farsça&apos;ya Özgü</Badge>}
                  {selected.homophoneGroup && (
                    <Badge variant="warning">Eşsesli: {selected.homophoneGroup}</Badge>
                  )}
                </div>
              )}

              <div className="fa-forms-strip" role="group" aria-label="Yazılış formları">
                {formButtons.map((fb) => {
                  const active = traceForm === fb.key;
                  return (
                    <button
                      key={fb.key}
                      type="button"
                      className={`fa-form-seg${active ? " is-selected" : ""}`}
                      onClick={() => setTraceForm(fb.key)}
                    >
                      <span className="fa-form-label">{fb.label}</span>
                      <span className="fa-text fa-sz-md" lang="fa">
                        {fb.ch}
                      </span>
                    </button>
                  );
                })}
              </div>

              <p className="fa-letter-tip">{selected.tip}</p>
              {selected.joinNote && <p className="fa-note">{selected.joinNote}</p>}

              {(selected.examples || []).length > 0 && (
                <div className="fa-example-grid">
                  {selected.examples!.map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      className="fa-example-chip"
                      onClick={() => farscaActions.speak(ex)}
                    >
                      <SpeakerIcon size={14} />
                      <span className="fa-text fa-sz-sm" lang="fa">
                        {ex}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </FarscaPanel>

          {/* Sade & Profesyonel Yazım Tahtası */}
          <FarscaPanel
            title="Yazım Tahtası"
            description={`${selected.name} · ${activeFormLabel} formu`}
            action={
              <div className="fa-pad-tools">
                <div className="fa-pad-widths" role="group" aria-label="Fırça kalınlığı">
                  {[3, 5, 8].map((w) => (
                    <Tooltip
                      key={w}
                      content={w === 3 ? "İnce uç" : w === 5 ? "Orta uç" : "Kalın uç"}
                      placement="top"
                    >
                      <button
                        type="button"
                        className={`fa-pad-dot-btn${brushWidth === w ? " is-active" : ""}`}
                        onClick={() => setBrushWidth(w)}
                        aria-label={`Fırça kalınlığı ${w}`}
                      >
                        <span
                          className="fa-pad-dot"
                          style={{ width: w + 3, height: w + 3 }}
                        />
                      </button>
                    </Tooltip>
                  ))}
                </div>

                <Tooltip content={showGhost ? "Kılavuzu gizle" : "Kılavuzu göster"} placement="top">
                  <Button
                    variant="secondary"
                    size="sm"
                    iconOnly
                    aria-label={showGhost ? "Kılavuzu gizle" : "Kılavuzu göster"}
                    onClick={() => setShowGhost((g) => !g)}
                  >
                    {showGhost ? <Eye size={14} /> : <EyeOff size={14} />}
                  </Button>
                </Tooltip>

                <Tooltip content="Son çizgiyi geri al" placement="top">
                  <Button
                    variant="secondary"
                    size="sm"
                    iconOnly
                    aria-label="Geri al"
                    disabled={strokeCount === 0}
                    onClick={undoStroke}
                  >
                    <Undo2 size={14} />
                  </Button>
                </Tooltip>

                <Tooltip content="Tahtayı temizle" placement="top">
                  <Button
                    variant="secondary"
                    size="sm"
                    iconOnly
                    aria-label="Temizle"
                    disabled={strokeCount === 0}
                    onClick={clearCanvas}
                  >
                    <Eraser size={14} />
                  </Button>
                </Tooltip>
              </div>
            }
          >
            <div className="fa-drawing-board">
              {showGhost && (
                <>
                  <div className="fa-drawing-baseline" aria-hidden="true" />
                  <div className="fa-drawing-ghost fa-text" lang="fa">
                    {traceChar}
                  </div>
                </>
              )}
              <canvas
                ref={canvasRef}
                className="fa-drawing-canvas"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={stopDrawing}
                onPointerCancel={stopDrawing}
                onPointerLeave={stopDrawing}
              />
            </div>
          </FarscaPanel>
        </div>
      </div>
    </div>
  );
}
