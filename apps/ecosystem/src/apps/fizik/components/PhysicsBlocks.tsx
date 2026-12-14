import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Badge, Button, Modal, Tooltip } from "@malik/ui";
import { Maximize2, SlidersHorizontal } from "lucide-react";
import { ecosystemServices } from "../../../core/services";
import { SEED_ANIMATIONS } from "../seedData";
import type { AnimationPredict } from "../types";
import { MathText } from "./MathText";

function buildThemedSrcDoc(
  rawHtml: string,
  isDark: boolean,
  channelId: string,
  expanded: boolean,
  targetHeight?: number
): string {
  const stageH = targetHeight ?? (expanded ? 420 : 356);
  const panelW = expanded ? 304 : 276;
  const dotColor = isDark ? "rgba(255,255,255,0.055)" : "rgba(0,0,0,0.065)";

  const themeStyle = `<style id="malik-lab-theme">
    :root {
      --bg: ${isDark ? "#111110" : "#f4f4f1"} !important;
      --surface: ${isDark ? "#181816" : "#ffffff"} !important;
      --surface-elevated: ${isDark ? "#20201d" : "#f0f0ec"} !important;
      --border: ${isDark ? "rgba(255,255,255,0.09)" : "rgba(0,0,0,0.09)"} !important;
      --border-strong: ${isDark ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.16)"} !important;
      --text: ${isDark ? "#f2f2ef" : "#171716"} !important;
      --text-muted: ${isDark ? "#9b9a94" : "#64635e"} !important;
      --accent: #FF9000 !important;
      --accent-soft: rgba(255, 144, 0, 0.14) !important;
      --success: #22c55e !important;
      --danger: #ef4444 !important;
      color-scheme: ${isDark ? "dark" : "light"};
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      width: 100% !important;
      height: ${stageH}px !important;
      min-height: 0 !important;
      background: var(--surface) !important;
      color: var(--text) !important;
      font-family: "Inter Variable", Inter, system-ui, -apple-system, sans-serif !important;
      font-size: 13px !important;
      overflow: hidden !important;
      overscroll-behavior: none !important;
      -webkit-font-smoothing: antialiased;
    }
    .wrap {
      display: grid !important;
      grid-template-columns: minmax(0, 1fr) ${panelW}px !important;
      gap: 0 !important;
      width: 100% !important;
      height: ${stageH}px !important;
      margin: 0 !important;
      padding: 0 !important;
    }
    .stage {
      background-color: var(--bg) !important;
      background-image: radial-gradient(${dotColor} 1px, transparent 1px) !important;
      background-size: 18px 18px !important;
      border: none !important;
      border-radius: 0 !important;
      position: relative !important;
      overflow: hidden !important;
      height: 100% !important;
    }
    .panel {
      background: var(--surface) !important;
      border: none !important;
      border-left: 1px solid var(--border) !important;
      border-radius: 0 !important;
      padding: ${expanded ? "14px 16px" : "12px 14px"} !important;
      display: flex !important;
      flex-direction: column !important;
      justify-content: flex-start !important;
      gap: 8px !important;
      height: 100% !important;
      overflow-y: auto !important;
    }
    .ctrl {
      margin-bottom: 8px !important;
    }
    .ctrl label {
      display: flex !important;
      align-items: center !important;
      justify-content: space-between !important;
      font-size: 11.5px !important;
      font-weight: 500 !important;
      color: var(--text-muted) !important;
      margin-bottom: 5px !important;
    }
    .ctrl label b {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
      font-size: 11.5px !important;
      font-weight: 700 !important;
      font-variant-numeric: tabular-nums !important;
      color: var(--text) !important;
    }
    input[type="range"] {
      -webkit-appearance: none !important;
      appearance: none !important;
      width: 100% !important;
      height: 5px !important;
      border-radius: 999px !important;
      background: var(--surface-elevated) !important;
      border: 1px solid var(--border) !important;
      outline: none !important;
      cursor: pointer !important;
    }
    input[type="range"]::-webkit-slider-thumb {
      -webkit-appearance: none !important;
      appearance: none !important;
      width: 14px !important;
      height: 14px !important;
      border-radius: 50% !important;
      background: #FF9000 !important;
      border: 2px solid var(--surface) !important;
      cursor: pointer !important;
      transition: transform 0.12s ease !important;
    }
    input[type="range"]::-webkit-slider-thumb:hover {
      transform: scale(1.14) !important;
    }
    .readout {
      background: var(--surface-elevated) !important;
      border: 1px solid var(--border) !important;
      border-radius: 10px !important;
      padding: 8px 10px !important;
      font-size: 11px !important;
      line-height: 1.55 !important;
    }
    .readout .row {
      display: flex !important;
      align-items: center !important;
      justify-content: space-between !important;
      gap: 8px !important;
    }
    .readout .row > span:first-child {
      white-space: nowrap !important;
      overflow: hidden !important;
      text-overflow: ellipsis !important;
      min-width: 0 !important;
    }
    .readout .val, .val {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
      font-variant-numeric: tabular-nums !important;
      font-weight: 700 !important;
      white-space: nowrap !important;
      flex-shrink: 0 !important;
    }
    .cards {
      display: flex !important;
      flex-direction: column !important;
      gap: 6px !important;
      margin-top: 8px !important;
    }
    .card {
      background: var(--surface-elevated) !important;
      border: 1px solid var(--border) !important;
      border-radius: 9px !important;
      padding: 7px 10px !important;
      font-size: 11.5px !important;
    }
    .bar, .track {
      height: 5px !important;
      border-radius: 999px !important;
      background: var(--bg) !important;
      border: 1px solid var(--border) !important;
      overflow: hidden !important;
    }
    .legend {
      font-size: 11px !important;
      color: var(--text-muted) !important;
      margin-top: 6px !important;
    }
    .btns {
      display: flex !important;
      gap: 7px !important;
      margin-top: 12px !important;
      padding-top: 2px !important;
    }
    button {
      flex: 1 !important;
      height: 32px !important;
      padding: 0 12px !important;
      border-radius: 8px !important;
      border: 1px solid var(--border-strong) !important;
      background: var(--surface-elevated) !important;
      color: var(--text) !important;
      font-family: inherit !important;
      font-size: 12px !important;
      font-weight: 650 !important;
      cursor: pointer !important;
      transition: border-color 0.14s ease, background-color 0.14s ease, opacity 0.14s ease !important;
    }
    button:hover {
      border-color: var(--accent) !important;
    }
    button.primary {
      background: #FF9000 !important;
      border-color: #FF9000 !important;
      color: #ffffff !important;
    }
    button.primary:hover {
      opacity: 0.92 !important;
    }
    @media (max-width: 620px) {
      html, body {
        height: auto !important;
        overflow-y: auto !important;
        overflow-x: hidden !important;
      }
      .wrap {
        grid-template-columns: 1fr !important;
        height: auto !important;
      }
      .stage { height: 224px !important; }
      .panel {
        height: auto !important;
        overflow: visible !important;
        border-left: none !important;
        border-top: 1px solid var(--border) !important;
        padding: 12px !important;
      }
      button {
        height: 38px !important;
        font-size: 13px !important;
      }
    }
  </style>`;

  const heightScript = `<script>
    (function () {
      var id = ${JSON.stringify(channelId)};
      var lastW = 0;
      var lastH = 0;
      function report() {
        var wrap = document.querySelector(".wrap");
        var h = wrap ? Math.ceil(wrap.getBoundingClientRect().height) : ${stageH};
        if (h > 80) {
          parent.postMessage({ type: "fz-anim-height", id: id, height: h }, "*");
        }
      }
      function ensureCanvasPainted(force) {
        var canvases = document.querySelectorAll("canvas");
        if (!canvases.length) return;
        var needRedraw = Boolean(force);
        for (var i = 0; i < canvases.length; i++) {
          var cv = canvases[i];
          var cw = cv.clientWidth;
          var ch = cv.clientHeight;
          if (cw > 0 && ch > 0) {
            if (cv.width === 0 || cv.height === 0 || cw !== lastW || ch !== lastH) {
              lastW = cw;
              lastH = ch;
              needRedraw = true;
            }
          }
        }
        if (needRedraw) {
          window.dispatchEvent(new Event("resize"));
          try {
            if (typeof draw === "function") draw();
          } catch (e) {}
        }
      }
      if (typeof ResizeObserver !== "undefined") {
        var ro = new ResizeObserver(function () {
          report();
          ensureCanvasPainted(false);
        });
        if (document.body) ro.observe(document.body);
        var stage = document.querySelector(".stage");
        if (stage) ro.observe(stage);
      }
      function findScrollable(node) {
        var el = node && node.nodeType === 1 ? node : node && node.parentElement;
        while (el && el !== document.documentElement) {
          var oy = window.getComputedStyle(el).overflowY;
          if ((oy === "auto" || oy === "scroll") && el.scrollHeight > el.clientHeight + 1) {
            return el;
          }
          el = el.parentElement;
        }
        return null;
      }
      window.addEventListener("wheel", function (e) {
        var p = findScrollable(e.target);
        if (!p) return;
        var atTop = p.scrollTop <= 0 && e.deltaY < 0;
        var atBot = p.scrollTop + p.clientHeight >= p.scrollHeight - 1 && e.deltaY > 0;
        if (atTop || atBot) e.preventDefault();
      }, { passive: false });
      window.addEventListener("load", function () {
        report();
        requestAnimationFrame(function () {
          ensureCanvasPainted(true);
          setTimeout(function () { ensureCanvasPainted(false); report(); }, 120);
          setTimeout(function () { ensureCanvasPainted(false); }, 320);
        });
      });
      setTimeout(function () { report(); ensureCanvasPainted(false); }, 40);
    })();
  </script>`;

  let doc = rawHtml;
  if (doc.includes("</head>")) {
    doc = doc.replace("</head>", `${themeStyle}</head>`);
  } else {
    doc = `<!doctype html><html data-theme="${isDark ? "dark" : "light"}"><head><meta charset="utf-8" />${themeStyle}</head><body>${doc}</body></html>`;
  }
  if (doc.includes("</body>")) {
    doc = doc.replace("</body>", `${heightScript}</body>`);
  } else {
    doc += heightScript;
  }
  return doc;
}

function useIsDarkTheme(): boolean {
  const [dark, setDark] = useState(
    () => typeof document !== "undefined" && document.documentElement.dataset.theme === "dark"
  );
  useEffect(() => {
    const obs = new MutationObserver(() => {
      setDark(document.documentElement.dataset.theme === "dark");
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

export function AnimationEmbed({
  file,
  title,
  caption,
  predict,
  savedPredict,
  onSelectPredict,
  height = 300,
  reloadKey = 0
}: {
  file: string;
  title?: string;
  caption?: string;
  predict?: AnimationPredict;
  savedPredict?: number | null;
  onSelectPredict?: (idx: number | null) => void;
  height?: number;
  reloadKey?: number;
}) {
  const isDark = useIsDarkTheme();
  const inlineChannelId = useId();
  const modalChannelId = `${inlineChannelId}-modal`;
  const [rawHtml, setRawHtml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [localPredict, setLocalPredict] = useState<number | null>(null);
  const pickedPredict = onSelectPredict ? (typeof savedPredict === "number" ? savedPredict : null) : localPredict;
  const setPickedPredict = (idx: number | null) => {
    if (onSelectPredict) onSelectPredict(idx);
    else setLocalPredict(idx);
  };
  const [poeDismissed, setPoeDismissed] = useState(false);
  const computeModalFitHeight = () => {
    if (typeof window === "undefined") return 420;
    if (window.innerWidth <= 640) {
      return Math.max(420, Math.min(640, window.innerHeight - 190));
    }
    const reserve = caption ? 350 : 280;
    return Math.max(356, Math.min(440, window.innerHeight - reserve));
  };

  const [inlineHeight, setInlineHeight] = useState<number>(356);
  const [modalHeight, setModalHeight] = useState<number>(computeModalFitHeight);

  useEffect(() => {
    setInlineHeight(356);
    setModalHeight(computeModalFitHeight());
  }, [height, file]);

  useEffect(() => {
    if (!expanded) return;
    const onResize = () => setModalHeight(computeModalFitHeight());
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [expanded, caption]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (
        e.data &&
        typeof e.data === "object" &&
        e.data.type === "fz-anim-height" &&
        typeof e.data.height === "number"
      ) {
        const clamped = Math.max(180, Math.min(1100, Math.ceil(e.data.height)));
        if (e.data.id === inlineChannelId) {
          setInlineHeight(clamped);
        } else if (e.data.id === modalChannelId) {
          setModalHeight(clamped);
        }
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [inlineChannelId, modalChannelId]);

  useEffect(() => {
    let active = true;
    setError(null);
    void ecosystemServices.fizik.readAnimation(file).then((res) => {
      if (!active) return;
      if (res.ok && res.html) {
        setRawHtml(res.html);
      } else if (SEED_ANIMATIONS[file]) {
        setRawHtml(SEED_ANIMATIONS[file]!);
      } else {
        setError(res.error || "Animasyon dosyası bulunamadı.");
      }
    });
    return () => {
      active = false;
    };
  }, [file, reloadKey]);

  const inlineSrcDoc = useMemo(
    () => (rawHtml ? buildThemedSrcDoc(rawHtml, isDark, inlineChannelId, false, 356) : ""),
    [rawHtml, isDark, inlineChannelId]
  );

  const initialModalHeightRef = useRef(modalHeight);
  const modalSrcDoc = useMemo(
    () =>
      rawHtml
        ? buildThemedSrcDoc(rawHtml, isDark, modalChannelId, true, initialModalHeightRef.current)
        : "",
    [rawHtml, isDark, modalChannelId]
  );

  return (
    <section className="fz-lab-card" aria-label={title || "Etkileşimli Simülasyon"}>
      <header className="fz-lab-head">
        <div className="fz-lab-head-left">
          <span className="fz-lab-dot" aria-hidden="true" />
          <span className="fz-lab-title">
            <MathText text={title || "Etkileşimli Simülasyon"} />
          </span>
          <span className="fz-lab-kind">Simülasyon</span>
        </div>
        <div className="fz-lab-actions">
          <Tooltip content="Geniş pencerede aç" placement="top">
            <Button
              variant="secondary"
              size="sm"
              iconOnly
              aria-label="Geniş pencerede aç"
              onClick={() => setExpanded(true)}
            >
              <Maximize2 size={14} strokeWidth={1.8} />
            </Button>
          </Tooltip>
        </div>
      </header>

      {predict && !poeDismissed && (
        <div className="fz-poe-bar">
          <div className="fz-poe-head">
            <div className="fz-poe-prompt">
              <Badge variant="accent">Önce Tahmin Et</Badge>
              <span>
                <MathText text={predict.prompt} />
              </span>
            </div>
            <button
              type="button"
              className="fz-poe-skip"
              onClick={() => setPoeDismissed(true)}
            >
              {pickedPredict !== null ? "Gizle" : "Atla"}
            </button>
          </div>
          <div className="fz-poe-opts">
            {predict.options.map((opt, idx) => {
              const isPicked = pickedPredict === idx;
              const isCorrect = idx === predict.correctIndex;
              const cls =
                pickedPredict === null
                  ? "fz-poe-opt"
                  : isCorrect
                    ? "fz-poe-opt is-correct"
                    : isPicked
                      ? "fz-poe-opt is-wrong"
                      : "fz-poe-opt is-dim";
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={pickedPredict !== null}
                  className={cls}
                  onClick={() => setPickedPredict(idx)}
                >
                  <MathText text={opt} />
                </button>
              );
            })}
          </div>
          {pickedPredict !== null && (
            <div className="fz-poe-reveal">
              <strong>
                {pickedPredict === predict.correctIndex ? "Doğru tahmin!" : "Şimdi simülasyonda gör:"}
              </strong>{" "}
              <MathText text={predict.revealNote} />
            </div>
          )}
        </div>
      )}

      <div className="fz-lab-stage">
        {error ? (
          <div className="fz-media-error">{error}</div>
        ) : inlineSrcDoc ? (
          <iframe
            key={`${file}-${isDark ? "d" : "l"}-${reloadKey}`}
            title={title || file}
            srcDoc={inlineSrcDoc}
            sandbox="allow-scripts"
            className="fz-lab-frame"
            style={{ height: inlineHeight }}
          />
        ) : (
          <div className="fz-media-loading" style={{ height: 220 }}>
            Simülasyon hazırlanıyor...
          </div>
        )}
      </div>

      {caption && (
        <footer className="fz-lab-caption">
          <MathText text={caption} />
        </footer>
      )}

      <Modal
        open={expanded}
        title={title || "Etkileşimli Simülasyon"}
        icon={<SlidersHorizontal size={16} strokeWidth={1.8} />}
        maxWidth={960}
        onClose={() => setExpanded(false)}
      >
        <div className="fz-lab-modal-body">
          {modalSrcDoc && (
            <div className="fz-lab-modal-stage">
              <iframe
                key={`modal-${file}-${isDark ? "d" : "l"}-${reloadKey}`}
                title={`${title || file}-full`}
                srcDoc={modalSrcDoc}
                sandbox="allow-scripts"
                className="fz-lab-frame is-modal"
                style={{ height: modalHeight }}
              />
            </div>
          )}
          {caption && (
            <p className="fz-lab-modal-caption">
              <MathText text={caption} />
            </p>
          )}
        </div>
      </Modal>
    </section>
  );
}

export function MediaEmbed({
  file,
  title,
  caption,
  reloadKey = 0
}: {
  file: string;
  title?: string;
  caption?: string;
  reloadKey?: number;
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setError(null);
    void ecosystemServices.fizik.readMedia(file).then((res) => {
      if (!active) return;
      if (res.ok && res.dataUrl) {
        setDataUrl(res.dataUrl);
      } else {
        setError(res.error || "Görsel bulunamadı.");
      }
    });
    return () => {
      active = false;
    };
  }, [file, reloadKey]);

  return (
    <div className="fz-media-card">
      <div className="fz-media-head">
        <div className="fz-media-head-left">
          <Badge variant="neutral">Görsel</Badge>
          {title && (
            <span className="fz-media-title">
              <MathText text={title} />
            </span>
          )}
        </div>
      </div>

      {error ? (
        <div className="fz-media-error">{error}</div>
      ) : dataUrl ? (
        <div className="fz-image-stage">
          <img src={dataUrl} alt={title || file} className="fz-image" />
        </div>
      ) : (
        <div className="fz-media-loading" style={{ height: 220 }}>
          Görsel yükleniyor...
        </div>
      )}

      {caption && (
        <div className="fz-media-caption">
          <MathText text={caption} />
        </div>
      )}
    </div>
  );
}

export function CheckpointCard({
  prompt,
  options,
  correctIndex,
  explanation,
  savedChoice,
  onSelectChoice
}: {
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  savedChoice?: number | null;
  onSelectChoice?: (idx: number | null) => void;
}) {
  const [localPicked, setLocalPicked] = useState<number | null>(null);
  const picked = onSelectChoice ? (typeof savedChoice === "number" ? savedChoice : null) : localPicked;
  const setPicked = (idx: number | null) => {
    if (onSelectChoice) onSelectChoice(idx);
    else setLocalPicked(idx);
  };

  return (
    <div className="fz-checkpoint">
      <div className="fz-checkpoint-head">
        <div className="fz-row">
          <Badge variant="accent">Anladın mı? Mini Kontrol</Badge>
          {picked !== null && (
            <Badge variant={picked === correctIndex ? "success" : "danger"} dot>
              {picked === correctIndex ? "Doğru" : "Tekrar İncele"}
            </Badge>
          )}
        </div>
        {picked !== null && (
          <Button variant="ghost" size="sm" onClick={() => setPicked(null)}>
            Tekrar Dene
          </Button>
        )}
      </div>

      <div className="fz-checkpoint-prompt">
        <MathText text={prompt} />
      </div>

      <div className="fz-checkpoint-opts">
        {options.map((opt, idx) => {
          let cls = "fz-opt-btn";
          if (picked !== null) {
            if (idx === correctIndex) cls += " is-correct";
            else if (idx === picked) cls += " is-wrong";
            else cls += " is-dim";
          }
          return (
            <button
              key={idx}
              type="button"
              className={cls}
              disabled={picked !== null}
              onClick={() => setPicked(idx)}
            >
              <span className="fz-opt-key">{String.fromCharCode(65 + idx)}</span>
              <span className="fz-opt-text">
                <MathText text={opt} />
              </span>
            </button>
          );
        })}
      </div>

      {picked !== null && (
        <div className="fz-checkpoint-exp">
          <MathText text={explanation} />
        </div>
      )}
    </div>
  );
}
