import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Keyboard, RotateCcw, Settings2 } from "lucide-react";
import { Badge, Button, Modal, Tooltip, useToast } from "@malik/ui";
import { ecosystemServices } from "../../core/services";
import {
  broadcastShortcuts,
  DEFAULT_SHORTCUTS,
  formatShortcutLabel,
  SHORTCUT_DEFINITIONS,
  SHORTCUT_GROUP_LABELS,
  useShortcuts,
  type ShortcutActionId,
  type ShortcutGroupId,
  type ShortcutMap
} from "../../core/shortcuts";

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const FIXED_SYSTEM_ITEMS: Array<{ keys: string[]; label: string; detail: string }> = [
  {
    keys: ["Alt", "1..9"],
    label: "Hızlı Uygulama Değiştir",
    detail: "Hub'daki sıraya göre ilgili uygulamayı doğrudan açar."
  },
  {
    keys: ["Ctrl", "Alt", "Z/X/C/V"],
    label: "Hızlı Araçlar (Her Yerden)",
    detail: "Makro (Z), İndirici (X), Aktarım (C) ve Hafıza (V) araçlarını anında açar."
  },
  {
    keys: ["Ctrl", "Tekerlek"],
    label: "Yakınlaştır / Uzaklaştır",
    detail: "Ctrl + / − ile çalışır, Ctrl 0 sıfırlar."
  },
  {
    keys: ["F5"],
    label: "Önbelleksiz Yenile",
    detail: "Masaüstü uygulamasında sayfayı temiz önbellekle yeniler (Ctrl + R)."
  },
  {
    keys: ["Esc"],
    label: "Pencereyi / Menüyü Kapat",
    detail: "Açık modal, palet veya açılır menüyü kapatır."
  }
];

const MODIFIER_KEYS = new Set(["Control", "Shift", "Alt", "Meta"]);

function normalizeRecordedKey(key: string): string {
  if (key === " ") return "Space";
  if (key === "ArrowUp") return "↑";
  if (key === "ArrowDown") return "↓";
  if (key === "ArrowLeft") return "←";
  if (key === "ArrowRight") return "→";
  if (key.length === 1) return key.toUpperCase();
  return key;
}

const GROUP_ORDER: ShortcutGroupId[] = ["ecosystem", "navigation"];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  const { toast } = useToast();
  const shortcuts = useShortcuts();
  const [editMode, setEditMode] = useState(false);
  const [recordingId, setRecordingId] = useState<ShortcutActionId | null>(null);

  const hasCustomOverrides = useMemo(
    () =>
      SHORTCUT_DEFINITIONS.some(
        (def) => formatShortcutLabel(shortcuts[def.id]) !== formatShortcutLabel(DEFAULT_SHORTCUTS[def.id])
      ),
    [shortcuts]
  );

  // Reset inline edit mode whenever the modal closes
  useEffect(() => {
    if (!open) {
      setEditMode(false);
      setRecordingId(null);
    }
  }, [open]);

  const applyShortcut = useCallback(
    async (id: ShortcutActionId, keys: string[]) => {
      const resolved = keys.length > 0 ? keys : DEFAULT_SHORTCUTS[id];
      const targetDef = SHORTCUT_DEFINITIONS.find((d) => d.id === id);
      const label = formatShortcutLabel(resolved);

      if (targetDef) {
        const globalGroups = new Set<ShortcutGroupId>(["ecosystem", "navigation"]);
        const conflict = SHORTCUT_DEFINITIONS.find(
          (d) =>
            d.id !== id &&
            (d.group === targetDef.group ||
              (globalGroups.has(d.group) && globalGroups.has(targetDef.group))) &&
            formatShortcutLabel(shortcuts[d.id]) === label
        );
        if (conflict) {
          toast({
            title: "Kısayol çakışması",
            description: `${label} zaten "${conflict.label}" için atanmış. Farklı bir kombinasyon seç.`,
            variant: "warning",
            durationMs: 2800
          });
          return;
        }
      }

      const next: ShortcutMap = { ...shortcuts, [id]: resolved };
      broadcastShortcuts(next);
      await ecosystemServices.db.setPref("custom-shortcuts", next);
      toast({
        title: "Kısayol güncellendi",
        description: `${targetDef?.label ?? id}: ${label}`,
        variant: "success",
        durationMs: 1800
      });
    },
    [shortcuts, toast]
  );

  const resetAll = useCallback(async () => {
    const fresh = { ...DEFAULT_SHORTCUTS };
    setRecordingId(null);
    broadcastShortcuts(fresh);
    await ecosystemServices.db.setPref("custom-shortcuts", fresh);
    toast({
      title: "Kısayollar sıfırlandı",
      description: "Tüm kısayollar varsayılan değerlerine döndürüldü.",
      variant: "info",
      durationMs: 2000
    });
  }, [toast]);

  // Capture-phase key recorder: intercepts Esc and global shortcuts cleanly while recording
  useEffect(() => {
    if (!recordingId) return;

    function handleKeyDown(event: KeyboardEvent) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();

      if (event.key === "Escape") {
        setRecordingId(null);
        return;
      }

      if (MODIFIER_KEYS.has(event.key)) return;

      const combo: string[] = [];
      if (event.ctrlKey || event.metaKey) combo.push("Ctrl");
      if (event.altKey) combo.push("Alt");
      if (event.shiftKey) combo.push("Shift");
      combo.push(normalizeRecordedKey(event.key));

      const targetId = recordingId;
      setRecordingId(null);
      if (targetId) {
        void applyShortcut(targetId, combo);
      }
    }

    function handleBlur() {
      setRecordingId(null);
    }

    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("blur", handleBlur);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("blur", handleBlur);
    };
  }, [recordingId, applyShortcut]);

  return (
    <Modal
      open={open}
      title="Klavye Kısayolları"
      icon={<Keyboard size={16} strokeWidth={1.8} />}
      maxWidth={960}
      onClose={() => {
        setRecordingId(null);
        setEditMode(false);
        onClose();
      }}
    >
      <div className={`sys-modal-body sys-shortcuts-modal${editMode ? " is-editing" : ""}`}>
        <div className="sys-shortcuts-bar">
          <p className="sys-shortcuts-intro">
            {editMode
              ? "Değiştirmek istediğin kısayol tuşuna tıkla ve yeni tuş kombinasyonuna bas."
              : "Özelleştirilebilir kısayollar değiştirildiğinde tüm ekosistemde anında güncellenir."}
          </p>
          <div className="sys-shortcuts-actions">
            {editMode ? (
              <>
                {hasCustomOverrides && (
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<RotateCcw size={13} strokeWidth={1.8} />}
                    onClick={() => void resetAll()}
                  >
                    Varsayılanlar
                  </Button>
                )}
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Check size={14} strokeWidth={2} />}
                  onClick={() => {
                    setRecordingId(null);
                    setEditMode(false);
                  }}
                >
                  Bitti
                </Button>
              </>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Settings2 size={13} strokeWidth={1.8} />}
                onClick={() => setEditMode(true)}
              >
                Özelleştir
              </Button>
            )}
          </div>
        </div>

        <div className="sys-shortcut-grid">
          <section
            className={`sys-shortcut-card sys-shortcut-card--fixed${editMode ? " is-fixed-dimmed" : ""}`}
          >
            <header className="sys-shortcut-card-head">
              <span className="sys-shortcut-group-title">Sabit Sistem</span>
              {editMode ? (
                <Badge variant="neutral">Sabit</Badge>
              ) : (
                <span className="sys-shortcut-count">{FIXED_SYSTEM_ITEMS.length}</span>
              )}
            </header>
            <div className="sys-shortcut-list">
              {FIXED_SYSTEM_ITEMS.map((item) => (
                <div key={item.label} className="sys-shortcut-row">
                  <div className="sys-shortcut-copy">
                    <strong>{item.label}</strong>
                    <span>{item.detail}</span>
                  </div>
                  <div className="sys-shortcut-keys">
                    {item.keys.map((k) => (
                      <kbd key={k} className="sys-keycap">
                        {k}
                      </kbd>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {GROUP_ORDER.map((groupId) => {
            const defs = SHORTCUT_DEFINITIONS.filter((d) => d.group === groupId);
            return (
              <section key={groupId} className="sys-shortcut-card">
                <header className="sys-shortcut-card-head">
                  <span className="sys-shortcut-group-title">
                    {SHORTCUT_GROUP_LABELS[groupId].title}
                  </span>
                  <span className="sys-shortcut-count">{defs.length}</span>
                </header>
                <div className="sys-shortcut-list">
                  {defs.map((def) => {
                    const currentKeys = shortcuts[def.id];
                    const isRecording = recordingId === def.id;
                    const isModified =
                      formatShortcutLabel(currentKeys) !==
                      formatShortcutLabel(DEFAULT_SHORTCUTS[def.id]);

                    return (
                      <div
                        key={def.id}
                        className={`sys-shortcut-row${isRecording ? " is-recording" : ""}`}
                      >
                        <div className="sys-shortcut-copy">
                          <strong>{def.label}</strong>
                          <span>{def.description}</span>
                        </div>

                        {editMode ? (
                          <div className="sys-shortcut-edit-group">
                            {isModified && !isRecording && (
                              <Tooltip content="Varsayılana dön" placement="top">
                                <button
                                  type="button"
                                  className="sys-shortcut-reset-btn"
                                  aria-label={`${def.label} kısayolunu varsayılana döndür`}
                                  onClick={() => void applyShortcut(def.id, DEFAULT_SHORTCUTS[def.id])}
                                >
                                  <RotateCcw size={12} strokeWidth={1.8} aria-hidden="true" />
                                </button>
                              </Tooltip>
                            )}
                            <button
                              type="button"
                              className={`sys-shortcut-key-btn${isRecording ? " is-recording" : ""}`}
                              onClick={() =>
                                setRecordingId((prev) => (prev === def.id ? null : def.id))
                              }
                            >
                              {isRecording ? (
                                <span className="sys-shortcut-listening">Tuşa bas… (Esc)</span>
                              ) : (
                                currentKeys.map((k) => (
                                  <kbd key={k} className="sys-keycap">
                                    {k}
                                  </kbd>
                                ))
                              )}
                            </button>
                          </div>
                        ) : (
                          <div className="sys-shortcut-keys">
                            {currentKeys.map((k) => (
                              <kbd key={k} className="sys-keycap">
                                {k}
                              </kbd>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
