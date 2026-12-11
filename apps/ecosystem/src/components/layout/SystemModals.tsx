import { Settings2 } from "lucide-react";
import { Button, Modal } from "@malik/ui";
import {
  SHORTCUT_DEFINITIONS,
  SHORTCUT_GROUP_LABELS,
  useShortcuts,
  type ShortcutGroupId
} from "../../core/shortcuts";

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
  onCustomize?: () => void;
}

const FIXED_SYSTEM_ITEMS: Array<{ keys: string[]; label: string; detail: string }> = [
  {
    keys: ["Alt", "1..9"],
    label: "Hızlı Uygulama Değiştir",
    detail: "Hub'daki sıraya göre ilgili uygulamayı doğrudan açar."
  },
  {
    keys: ["Ctrl", "Tekerlek"],
    label: "Yakınlaştır / Uzaklaştır",
    detail: "Ctrl + / − ile çalışır, Ctrl 0 sıfırlar."
  },
  {
    keys: ["1..4"],
    label: "SM-2 Değerlendir / Şık Seç",
    detail: "1 Tekrar, 2 Zor, 3 İyi, 4 Kolay veya şık seçimi."
  },
  {
    keys: ["Esc"],
    label: "Kapat / Oturumu Bitir",
    detail: "Açık pencereyi kapatır veya çalışma oturumunu bitirir."
  }
];

/** Balanced 2×2 bento order: top row (7 + 7), bottom row (4 + 4) — zero wasted space. */
const GROUP_ORDER: ShortcutGroupId[] = ["ecosystem", "study", "navigation"];

export function ShortcutsModal({ open, onClose, onCustomize }: ShortcutsModalProps) {
  const shortcuts = useShortcuts();

  return (
    <Modal open={open} title="Klavye Kısayolları" maxWidth={960} onClose={onClose}>
      <div className="sys-modal-body sys-shortcuts-modal">
        <div className="sys-shortcuts-bar">
          <p className="sys-shortcuts-intro">
            Özelleştirilebilir kısayollar değiştirildiğinde tüm ekosistemde anında güncellenir.
          </p>
          {onCustomize && (
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Settings2 size={13} />}
              onClick={() => {
                onClose();
                onCustomize();
              }}
            >
              Özelleştir
            </Button>
          )}
        </div>

        <div className="sys-shortcut-grid">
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
                  {defs.map((def) => (
                    <div key={def.id} className="sys-shortcut-row">
                      <div className="sys-shortcut-copy">
                        <strong>{def.label}</strong>
                        <span>{def.description}</span>
                      </div>
                      <div className="sys-shortcut-keys">
                        {shortcuts[def.id].map((k) => (
                          <kbd key={k} className="sys-keycap">
                            {k}
                          </kbd>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}

          <section className="sys-shortcut-card">
            <header className="sys-shortcut-card-head">
              <span className="sys-shortcut-group-title">Sabit Sistem</span>
              <span className="sys-shortcut-count">{FIXED_SYSTEM_ITEMS.length}</span>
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
        </div>
      </div>
    </Modal>
  );
}
