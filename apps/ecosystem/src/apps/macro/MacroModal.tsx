import { useEffect, useState } from "react";
import {
  Badge,
  Button,
  Modal,
  SegmentedControl,
  Switch,
  Tooltip,
  useToast
} from "@malik/ui";
import { MousePointerClick, Play, RotateCcw, Square } from "lucide-react";
import type { MacroChannelConfig } from "@malik/shared";
import type { ToolModalProps } from "../../core/types";
import {
  keyEventToWindowsVKey,
  macroActions,
  useMacroStore,
  type MacroChannelId
} from "./store";
import "./macro.css";

const DEFAULT_MIN_CPS = 14;
const DEFAULT_MAX_CPS = 18;
const MIN_CPS_BOUND = 1;
const MAX_CPS_BOUND = 50;

function clampCps(val: number): number {
  if (!Number.isFinite(val)) return DEFAULT_MIN_CPS;
  return Math.max(MIN_CPS_BOUND, Math.min(MAX_CPS_BOUND, Math.round(val)));
}

function mouseButtonToVKey(button: number): { label: string; vKey: number } | null {
  if (button === 1) return { label: "Orta Tık", vKey: 0x04 };
  if (button === 3) return { label: "Mouse4", vKey: 0x05 };
  if (button === 4) return { label: "Mouse5", vKey: 0x06 };
  return null;
}

interface ChannelCardProps {
  channel: MacroChannelId;
  title: string;
  tag: string;
  config: MacroChannelConfig;
  running: boolean;
  active: boolean;
  recording: boolean;
  onToggleRecord: () => void;
}

function ChannelCard({
  channel,
  title,
  tag,
  config,
  running,
  active,
  recording,
  onToggleRecord
}: ChannelCardProps) {
  const [minDraft, setMinDraft] = useState(String(config.minCps));
  const [maxDraft, setMaxDraft] = useState(String(config.maxCps));

  useEffect(() => {
    setMinDraft(String(config.minCps));
    setMaxDraft(String(config.maxCps));
  }, [config.minCps, config.maxCps]);

  const selfVKey = channel === "left" ? 0x01 : 0x02;
  const isSelfClick = config.vKey === selfVKey;
  const isCustomSpeed =
    config.minCps !== DEFAULT_MIN_CPS || config.maxCps !== DEFAULT_MAX_CPS;

  const commitSpeed = (rawMin: string, rawMax: string) => {
    const parsedMin = clampCps(Number(rawMin));
    const parsedMax = clampCps(Number(rawMax));
    const nextMin = Math.min(parsedMin, parsedMax);
    const nextMax = Math.max(parsedMin, parsedMax);
    setMinDraft(String(nextMin));
    setMaxDraft(String(nextMax));
    if (nextMin !== config.minCps || nextMax !== config.maxCps) {
      void macroActions.updateChannel(channel, { minCps: nextMin, maxCps: nextMax });
    }
  };

  const statusBadge = !config.enabled
    ? { variant: "neutral" as const, label: "Kapalı" }
    : active
      ? { variant: "accent" as const, label: "Tıklıyor" }
      : running
        ? { variant: "success" as const, label: "Hazır" }
        : { variant: "neutral" as const, label: "Beklemede" };

  return (
    <section
      className={`mc-channel-card${!config.enabled ? " is-disabled" : ""}${active ? " is-firing" : ""}`}
    >
      <header className="mc-channel-head">
        <div className="mc-channel-title-row">
          <span className="mc-channel-tag">{tag}</span>
          <strong className="mc-channel-title">{title}</strong>
          <Badge variant={statusBadge.variant} dot>
            {statusBadge.label}
          </Badge>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={config.enabled}
          aria-label={`${title} kanalını ${config.enabled ? "kapat" : "aç"}`}
          className={`mc-toggle${config.enabled ? " is-on" : ""}`}
          onClick={() => void macroActions.updateChannel(channel, { enabled: !config.enabled })}
        >
          <span className="mc-toggle-thumb" />
        </button>
      </header>

      <div className="mc-channel-body">
        <div className={`mc-field${!config.enabled ? " is-locked" : ""}`}>
          <span className="mc-field-label">Tetikleme Modu</span>
          <SegmentedControl
            value={isSelfClick ? "hold" : config.mode}
            onChange={(val) => {
              if (!config.enabled) return;
              if (isSelfClick && val === "toggle") return;
              void macroActions.updateChannel(channel, { mode: val as "toggle" | "hold" });
            }}
            options={[
              { value: "hold", label: "Basılı Tut" },
              { value: "toggle", label: isSelfClick ? "Aç / Kapa (Kilitli)" : "Aç / Kapa" }
            ]}
          />
        </div>

        {/* Side-by-Side: Trigger Key + Custom Min–Max CPS */}
        <div className={`mc-inline-grid${!config.enabled ? " is-locked" : ""}`}>
          <div className="mc-field">
            <span className="mc-field-label">
              {config.mode === "hold" ? "Tetik Tuşu" : "Aç / Kapa Tuşu"}
            </span>
            <Tooltip
              content="Klavye tuşu veya yan fare tuşu (M3/M4/M5) atamak için tıkla"
              placement="top"
            >
              <button
                type="button"
                disabled={!config.enabled}
                className={`mc-key-recorder${recording ? " is-recording" : ""}`}
                onClick={onToggleRecord}
              >
                {recording ? "Tuşa bas…" : config.toggleKey}
              </button>
            </Tooltip>
          </div>

          <div className="mc-field">
            <div className="mc-field-head">
              <span className="mc-field-label">Hız (CPS)</span>
              {isCustomSpeed && config.enabled && (
                <Tooltip content="Varsayılan (14–18 CPS)" placement="top">
                  <button
                    type="button"
                    className="mc-speed-reset"
                    aria-label="Hızı varsayılana döndür"
                    onClick={() =>
                      void macroActions.updateChannel(channel, {
                        minCps: DEFAULT_MIN_CPS,
                        maxCps: DEFAULT_MAX_CPS
                      })
                    }
                  >
                    <RotateCcw size={11} strokeWidth={2} aria-hidden="true" />
                  </button>
                </Tooltip>
              )}
            </div>

            <div className="mc-cps-box">
              <input
                type="number"
                inputMode="numeric"
                min={MIN_CPS_BOUND}
                max={MAX_CPS_BOUND}
                disabled={!config.enabled}
                aria-label={`${title} minimum CPS`}
                className="mc-cps-input"
                value={minDraft}
                onChange={(e) => setMinDraft(e.target.value)}
                onBlur={() => commitSpeed(minDraft, maxDraft)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    commitSpeed(minDraft, maxDraft);
                    e.currentTarget.blur();
                  }
                }}
              />
              <span className="mc-cps-sep" aria-hidden="true">–</span>
              <input
                type="number"
                inputMode="numeric"
                min={MIN_CPS_BOUND}
                max={MAX_CPS_BOUND}
                disabled={!config.enabled}
                aria-label={`${title} maksimum CPS`}
                className="mc-cps-input"
                value={maxDraft}
                onChange={(e) => setMaxDraft(e.target.value)}
                onBlur={() => commitSpeed(minDraft, maxDraft)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    commitSpeed(minDraft, maxDraft);
                    e.currentTarget.blur();
                  }
                }}
              />
              <span className="mc-cps-unit">CPS</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function MacroModal({ open, onClose, ctx }: ToolModalProps) {
  const { running, leftActive, rightActive, config, error } = useMacroStore();
  const { toast } = useToast();
  const [recordingChannel, setRecordingChannel] = useState<MacroChannelId | null>(null);

  const isDesktop = ctx.runtime.kind === "desktop";
  const anyEnabled = config.left.enabled || config.right.enabled;
  const anyFiring = leftActive || rightActive;
  const sameKeyShared =
    config.left.enabled && config.right.enabled && config.left.vKey === config.right.vKey;

  useEffect(() => {
    if (!open) setRecordingChannel(null);
  }, [open]);

  useEffect(() => {
    if (!recordingChannel) return;

    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      if (e.key === "Escape") {
        setRecordingChannel(null);
        return;
      }
      const mapped = keyEventToWindowsVKey(e);
      if (!mapped) {
        toast({
          variant: "warning",
          title: "Desteklenmeyen tuş",
          description: "A–Z, 0–9, F1–F12, CapsLock, Tab, Shift, Ctrl, Alt veya M3/M4/M5 seçebilirsin."
        });
        return;
      }
      const ch = recordingChannel;
      setRecordingChannel(null);
      void macroActions.updateChannel(ch, { toggleKey: mapped.label, vKey: mapped.vKey });
      toast({
        variant: "success",
        title: `${ch === "left" ? "Sol Tık" : "Sağ Tık"} tuşu: ${mapped.label}`,
        durationMs: 1800
      });
    };

    const onMouseDown = (e: MouseEvent) => {
      const mapped = mouseButtonToVKey(e.button);
      if (!mapped) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      const ch = recordingChannel;
      setRecordingChannel(null);
      void macroActions.updateChannel(ch, { toggleKey: mapped.label, vKey: mapped.vKey });
      toast({
        variant: "success",
        title: `${ch === "left" ? "Sol Tık" : "Sağ Tık"} tuşu: ${mapped.label}`,
        durationMs: 1800
      });
    };

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("mousedown", onMouseDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("mousedown", onMouseDown, true);
    };
  }, [recordingChannel, toast]);

  const activeKeysSummary = [
    config.left.enabled
      ? `Sol: ${config.left.toggleKey} (${config.left.minCps}–${config.left.maxCps} CPS)`
      : null,
    config.right.enabled
      ? `Sağ: ${config.right.toggleKey} (${config.right.minCps}–${config.right.maxCps} CPS)`
      : null
  ]
    .filter(Boolean)
    .join("  ·  ");

  const statusBadge = anyFiring
    ? { variant: "accent" as const, label: "Makro Tıklıyor" }
    : running
      ? { variant: "success" as const, label: "Dinlemede" }
      : { variant: "neutral" as const, label: "Durduruldu" };

  return (
    <Modal
      open={open}
      title="Fare Makrosu"
      icon={<MousePointerClick size={17} strokeWidth={1.75} />}
      maxWidth={740}
      onClose={onClose}
    >
      <div className="mc-body">
        {/* Master Control Strip */}
        <div className={`mc-hero${anyFiring ? " is-firing" : running ? " is-ready" : ""}`}>
          <div className="mc-hero-copy">
            <div className="mc-hero-row">
              <Badge variant={statusBadge.variant} dot>
                {statusBadge.label}
              </Badge>
              {activeKeysSummary && <span className="mc-key-pill">{activeKeysSummary}</span>}
            </div>
            <p className="mc-hero-desc">
              {running
                ? "Arka plan motoru aktif. Kanalları kendi tuşlarıyla ayrı ayrı veya aynı anda tetikleyebilirsin."
                : "Sol Tık, Sağ Tık veya ikisini birden bağımsız tuş ve özel CPS aralığıyla çalıştır."}
            </p>
          </div>

          <div className="mc-hero-action">
            {running ? (
              <Button
                variant="danger"
                size="md"
                leftIcon={<Square size={13} strokeWidth={2.2} />}
                onClick={async () => {
                  await macroActions.stop();
                  toast({ variant: "info", title: "Fare makro servisi durduruldu" });
                }}
              >
                Durdur
              </Button>
            ) : (
              <Button
                variant="primary"
                size="md"
                disabled={!isDesktop || !anyEnabled}
                leftIcon={<Play size={13} strokeWidth={2.2} />}
                onClick={async () => {
                  const res = await macroActions.start();
                  if (res.running) {
                    toast({
                      variant: "success",
                      title: `Makro servisi hazır (${activeKeysSummary})`
                    });
                  }
                }}
              >
                Başlat
              </Button>
            )}
          </div>
        </div>

        {!isDesktop && (
          <div className="mc-notice">
            Bu kod aracı Windows <code>user32.dll</code> API&apos;lerini kullandığı için yalnızca{" "}
            <strong>Malik Ecosystem Masaüstü</strong> uygulamasında çalışır.
          </div>
        )}

        {error && <div className="mc-notice is-error">{error}</div>}

        {/* Independent Left & Right Click Channels */}
        <div className="mc-channels-grid">
          <ChannelCard
            channel="left"
            title="Sol Tık"
            tag="LMB"
            config={config.left}
            running={running}
            active={leftActive}
            recording={recordingChannel === "left"}
            onToggleRecord={() =>
              setRecordingChannel((cur) => (cur === "left" ? null : "left"))
            }
          />
          <ChannelCard
            channel="right"
            title="Sağ Tık"
            tag="RMB"
            config={config.right}
            running={running}
            active={rightActive}
            recording={recordingChannel === "right"}
            onToggleRecord={() =>
              setRecordingChannel((cur) => (cur === "right" ? null : "right"))
            }
          />
        </div>

        {sameKeyShared && (
          <div className="mc-notice">
            Her iki kanalda da <strong>{config.left.toggleKey}</strong> seçili — tuşa tek basışta
            Sol ve Sağ Tık birlikte açılıp kapanır.
          </div>
        )}

        {/* Shared Beep Preference */}
        <Switch
          label="Sesli Bildirim (Beep)"
          description="Aç / Kapa modunda sol ve sağ tık tetiklendiğinde kısa uyarı verir."
          checked={config.beepEnabled}
          onChange={(checked) => void macroActions.setBeepEnabled(checked)}
        />
      </div>
    </Modal>
  );
}
