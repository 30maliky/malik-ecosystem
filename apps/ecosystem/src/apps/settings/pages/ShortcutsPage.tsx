import { useEffect } from "react";
import { Button, SettingsList, SettingsRow, ShortcutRecorder, useToast } from "@malik/ui";
import {
  broadcastShortcuts,
  DEFAULT_SHORTCUTS,
  formatShortcutLabel,
  SHORTCUT_DEFINITIONS,
  SHORTCUT_GROUP_LABELS,
  setShortcutsSnapshot,
  useShortcuts,
  type ShortcutActionId,
  type ShortcutGroupId,
  type ShortcutMap
} from "../../../core/shortcuts";
import type { AppRuntimeContext } from "../../../core/types";
import "../settings.css";

interface ShortcutsPageProps {
  ctx: AppRuntimeContext;
}

const FIXED_SHORTCUTS: Array<{ keys: string[]; label: string; detail: string }> = [
  {
    keys: ["Alt", "1..9"],
    label: "Hızlı Uygulama Değiştir",
    detail: "Hub'daki sıraya göre ilgili uygulamayı doğrudan açar."
  },
  {
    keys: ["Ctrl", "Tekerlek"],
    label: "Yakınlaştır / Uzaklaştır",
    detail: "Ctrl + / Ctrl − ile de çalışır, Ctrl 0 sıfırlar. Seviye hatırlanır."
  },
  {
    keys: ["1..4"],
    label: "SM-2 Değerlendir / Şık Seç",
    detail: "Aktif kart oturumlarında 1–4 arası puan verir veya çoktan seçmeli testte şık seçer."
  },
  {
    keys: ["Esc"],
    label: "Kapat / Oturumu Bitir",
    detail: "Arama metnini sıfırlar, açık pencereyi kapatır veya aktif oturumu özet ekranına taşır."
  }
];

const GROUP_ORDER: ShortcutGroupId[] = ["ecosystem", "navigation", "study"];

export function ShortcutsPage({ ctx }: ShortcutsPageProps) {
  const { toast } = useToast();
  const shortcuts = useShortcuts();

  useEffect(() => {
    void ctx.services.db
      .getPref<Partial<ShortcutMap>>("custom-shortcuts")
      .then((saved) => setShortcutsSnapshot(saved));
  }, [ctx.services.db]);

  async function updateShortcut(id: ShortcutActionId, keys: string[]) {
    const resolved = keys.length > 0 ? keys : DEFAULT_SHORTCUTS[id];
    const targetDef = SHORTCUT_DEFINITIONS.find((d) => d.id === id);
    const label = formatShortcutLabel(resolved);

    // Check for conflicts within active overlapping groups (ecosystem + navigation overlap inside apps)
    if (targetDef) {
      const globalGroups = new Set(["ecosystem", "navigation"]);
      const conflict = SHORTCUT_DEFINITIONS.find(
        (d) =>
          d.id !== id &&
          (d.group === targetDef.group ||
            (globalGroups.has(d.group) && globalGroups.has(targetDef.group))) &&
          formatShortcutLabel(shortcuts[d.id]) === label
      );
      if (conflict) {
        toast({
          title: "Kısayol çakışması tespit edildi",
          description: `${label} zaten "${conflict.label}" için atanmış. Farklı bir kombinasyon seç.`,
          variant: "warning",
          durationMs: 3000
        });
        return;
      }
    }

    const next: ShortcutMap = { ...shortcuts, [id]: resolved };
    broadcastShortcuts(next);
    await ctx.services.db.setPref("custom-shortcuts", next);
    toast({
      title: "Kısayol tüm ekosistemde güncellendi",
      description: `${targetDef?.label ?? id}: ${label}`,
      variant: "success",
      durationMs: 1800
    });
  }

  async function resetAll() {
    const fresh = { ...DEFAULT_SHORTCUTS };
    broadcastShortcuts(fresh);
    await ctx.services.db.setPref("custom-shortcuts", fresh);
    toast({
      title: "Kısayollar sıfırlandı",
      description: "Tüm klavye kısayolları varsayılan değerlerine döndürüldü.",
      variant: "info",
      durationMs: 2000
    });
  }

  return (
    <div className="stg-page">
      <header className="stg-head">
        <div className="stg-head-copy">
          <span className="stg-kicker">AYARLAR · KLAVYE</span>
          <h1 className="stg-title">Klavye Kısayolları</h1>
          <p className="stg-lead">
            Ekosistem, gezinme ve çalışma oturumlarındaki tüm kısayolları buradan özelleştirebilirsin;
            değişiklikler anında <code>malik.db</code> içine kaydedilir ve tüm sayfalarda, menülerde ve
            ipucu balonlarında canlı güncellenir.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void resetAll()}>
          Varsayılanlara Sıfırla
        </Button>
      </header>

      {GROUP_ORDER.map((groupId) => {
        const defs = SHORTCUT_DEFINITIONS.filter((d) => d.group === groupId);
        const meta = SHORTCUT_GROUP_LABELS[groupId];
        return (
          <section key={groupId} className="stg-section" aria-label={meta.title}>
            <div className="stg-section-head">
              <div>
                <h2 className="stg-section-title">{meta.title}</h2>
                <p className="stg-section-desc">{meta.desc}</p>
              </div>
            </div>

            <div className="stg-body">
              <SettingsList>
                {defs.map((def) => (
                  <SettingsRow
                    key={def.id}
                    label={def.label}
                    description={def.description}
                    control={
                      <ShortcutRecorder
                        value={shortcuts[def.id]}
                        onChange={(keys) => void updateShortcut(def.id, keys)}
                      />
                    }
                  />
                ))}
              </SettingsList>
            </div>
          </section>
        );
      })}

      {/* Fixed System Shortcuts */}
      <section className="stg-section" aria-label="Sabit sistem kısayolları">
        <div className="stg-section-head">
          <div>
            <h2 className="stg-section-title">Sabit Sistem Kısayolları</h2>
            <p className="stg-section-desc">
              Uygulama sırası, yakınlaştırma ve hızlı kapatma için sistem genelinde sabit tuşlar.
            </p>
          </div>
        </div>

        <div className="sys-shortcut-list" style={{ border: "none", borderRadius: 0 }}>
          {FIXED_SHORTCUTS.map((item) => (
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
  );
}
