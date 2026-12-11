import { useEffect, useState } from "react";
import {
  Badge,
  Button,
  Modal,
  SegmentedControl,
  Switch,
  useToast
} from "@malik/ui";
import { MousePointerClick, Play, Square } from "lucide-react";
import type { MacroChannelConfig } from "@malik/shared";
import type { ToolModalProps } from "../../core/types";
import {
  keyEventToWindowsVKey,
  macroActions,
  useMacroStore,
  type MacroChannelId
} from "./store";
import "./macro.css";

const CPS_PRESETS = [
  { id: "slow", label: "6–9", min: 6, max: 9 },
  { id: "std", label: "10–14", min: 10, max: 14 },
  { id: "fast", label: "14–18", min: 14, max: 18 },
  { id: "ultra", label: "20–25", min: 20, max: 25 }
] as const;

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
  const currentPreset =
    CPS_PRESETS.find((p) => p.min === config.minCps && p.max === config.maxCps)?.id ?? "std";
  const selfVKey = channel === "left" ? 0x01 : 0x02;
  const selfLabel = channel === "left" ? "Sol Tık" : "Sağ Tık";
  const selfShort = channel === "left" ? "M1" : "M2";
  const isSelfClick = config.vKey === selfVKey;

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

        <div className="mc-field">
          <span className="mc-field-label">
            {config.mode === "hold" ? "Basılı Tutulacak Tuş" : "Aç / Kapa Tuşu"}
          </span>
          <div className="mc-key-controls">
            <button
              type="button"
              disabled={!config.enabled}
              className={`mc-key-recorder${recording ? " is-recording" : ""}`}
              onClick={onToggleRecord}
            >
              {recording ? "Tuşa bas..." : config.toggleKey}
            </button>
            <Button
              variant={isSelfClick ? "primary" : "secondary"}
              size="sm"
              disabled={!config.enabled}
              onClick={() =>
                void macroActions.updateChannel(channel, {
                  toggleKey: selfLabel,
                  vKey: selfVKey,
                  mode: "hold"
                })
              }
            >
              {selfShort}
            </Button>
            <Button
              variant={config.vKey === 0x04 ? "primary" : "secondary"}
              size="sm"
              disabled={!config.enabled}
              onClick={() =>
                void macroActions.updateChannel(channel, { toggleKey: "Orta Tık", vKey: 0x04 })
              }
            >
              M3
            </Button>
            <Button
              variant={config.vKey === 0x05 ? "primary" : "secondary"}
              size="sm"
              disabled={!config.enabled}
              onClick={() =>
                void macroActions.updateChannel(channel, { toggleKey: "Mouse4", vKey: 0x05 })
              }
            >
              M4
            </Button>
            <Button
              variant={config.vKey === 0x06 ? "primary" : "secondary"}
              size="sm"
              disabled={!config.enabled}
              onClick={() =>
                void macroActions.updateChannel(channel, { toggleKey: "Mouse5", vKey: 0x06 })
              }
            >
              M5
            </Button>
          </div>
        </div>

        <div className={`mc-field${!config.enabled ? " is-locked" : ""}`}>
          <span className="mc-field-label">Hız (Rastgele CPS)</span>
          <SegmentedControl
            value={currentPreset}
            onChange={(id) => {
              if (!config.enabled) return;
              const preset = CPS_PRESETS.find((p) => p.id === id);
              if (preset) {
                void macroActions.updateChannel(channel, { minCps: preset.min, maxCps: preset.max });
              }
            }}
            options={CPS_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
          />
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
      if (e.key === "Escape") {
        setRecordingChannel(null);
        return;
      }
      const mapped = keyEventToWindowsVKey(e);
      if (!mapped) {
        toast({
          variant: "warning",
          title: "Desteklenmeyen tuş",
          description: "A–Z, 0–9, F1–F12, CapsLock, Tab, Shift, Ctrl, Alt veya M4/M5 seçebilirsin."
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

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [recordingChannel, toast]);

  const activeKeysSummary = [
    config.left.enabled
      ? `Sol: ${config.left.toggleKey} (${config.left.mode === "hold" ? "Basılı Tut" : "Aç/Kapa"})`
      : null,
    config.right.enabled
      ? `Sağ: ${config.right.toggleKey} (${config.right.mode === "hold" ? "Basılı Tut" : "Aç/Kapa"})`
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
      maxWidth={760}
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
                : "Sol Tık, Sağ Tık veya ikisini birden bağımsız tuş ve CPS hızıyla çalıştır."}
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
