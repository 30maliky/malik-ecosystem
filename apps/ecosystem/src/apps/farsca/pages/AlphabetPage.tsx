import { useEffect, useRef, useState } from "react";
import {
  Card,
  Badge,
  Button,
  SegmentedControl,
  Tooltip
} from "@malik/ui";
import { FarscaPanel } from "../FarscaPanel";
import { curriculum, farscaActions, useFarscaStore } from "../store";
import { ArrowLeftIcon, ArrowRightIcon, SpeakerIcon } from "../icons";
import type { LetterForms } from "../types";

const PERSIAN_ONLY_IDS = new Set(["pe", "ce", "je", "gaf"]);

type AlphaFilter = "all" | "nonconnecting" | "persian";
type FormKey = keyof LetterForms;

export function AlphabetPage() {
  const { progress, selectedLetterId } = useFarscaStore();
  const [filter, setFilter] = useState<AlphaFilter>("all");
  const [traceForm, setTraceForm] = useState<FormKey>("isolated");
  const [showGhost, setShowGhost] = useState(true);
  const [brushWidth, setBrushWidth] = useState(5);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const allLetters = curriculum.letters;
  const visibleLetters =
    filter === "nonconnecting"
      ? allLetters.filter((l) => l.nonConnecting)
      : filter === "persian"
        ? allLetters.filter((l) => PERSIAN_ONLY_IDS.has(l.id))
        : allLetters;

  const selected =
    visibleLetters.find((l) => l.id === selectedLetterId) ?? visibleLetters[0] ?? allLetters[0];
  const selIdx = selected ? visibleLetters.findIndex((l) => l.id === selected.id) : -1;
  const prevLetter = selIdx > 0 ? visibleLetters[selIdx - 1] : null;
  const nextLetter = selIdx >= 0 && selIdx < visibleLetters.length - 1 ? visibleLetters[selIdx + 1] : null;
  const traceChar = selected ? selected.forms?.[traceForm] || selected.char : "";

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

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
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
    };

    setupCanvas();

    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(() => setupCanvas());
      ro.observe(canvas);
      return () => ro.disconnect();
    }
    return undefined;
  }, [selected?.id, traceForm]);

  if (!selected) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawingRef.current = true;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore if unsupported
    }
    const rect = canvas.getBoundingClientRect();
    const accent =
      getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#FF9000";
    ctx.lineWidth = brushWidth;
    ctx.strokeStyle = accent;
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const stopDrawing = () => {
    drawingRef.current = false;
  };

  const formButtons: Array<{ key: FormKey; label: string; ch: string }> = [
    { key: "isolated", label: "Yalın", ch: selected.forms.isolated },
    { key: "initial", label: "Başta", ch: selected.forms.initial },
    { key: "medial", label: "Ortada", ch: selected.forms.medial },
    { key: "final", label: "Sonda", ch: selected.forms.final }
  ];

  return (
    <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
      <Card
        variant="header"
        kicker="FARS ALFABESİ"
        title="Harf & Yazım Stüdyosu"
        description="Tüm Farsça harflerin başta, ortada ve sonda birleşme formlarını incele ve çizim tahtasında pratik yap."
        badges={<Badge variant="neutral">{allLetters.length}/32 harf</Badge>}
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
              { value: "persian", label: "Farsçaya Özel (4)" }
            ]}
          />
        }
      />

      <div className="fa-grid-12">
        <FarscaPanel
          className="fa-col-7"
          title={`Harf Haritası (${visibleLetters.length})`}
          description="Kırmızı nokta sonraki harfe birleşmeyen (sağdan kopan) harfleri gösterir"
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
            description={`Ders ${selected.lessonId.replace("ders-", "")}`}
            action={
              <Badge variant={selected.nonConnecting ? "danger" : "accent"} dot>
                {selected.nonConnecting ? "Birleşmez" : "İki Yandan Birleşir"}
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
                  <strong>{selected.sound}</strong>
                </div>
              </div>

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

          <FarscaPanel
            title="Yazım Tahtası"
            action={
              <div className="fa-row">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setBrushWidth((w) => (w > 5 ? 4 : 8))}
                >
                  {brushWidth > 5 ? "Kalın" : "İnce"}
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setShowGhost((g) => !g)}>
                  {showGhost ? "Şablon Açık" : "Şablon Kapalı"}
                </Button>
                <Button variant="secondary" size="sm" onClick={clearCanvas}>
                  Temizle
                </Button>
              </div>
            }
          >
            <div className="fa-drawing-board">
              {showGhost && (
                <div className="fa-drawing-ghost fa-text" lang="fa">
                  {traceChar}
                </div>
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
