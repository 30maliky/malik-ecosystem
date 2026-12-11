import { useSyncExternalStore } from "react";

export type ShortcutGroupId = "ecosystem" | "navigation" | "study";

export type ShortcutActionId =
  | "commandPalette"
  | "goHub"
  | "toggleTheme"
  | "openSettings"
  | "openUiKit"
  | "openShortcuts"
  | "focusSearch"
  | "sidebarOpen"
  | "sidebarClose"
  | "routePrev"
  | "routeNext"
  | "studyReveal"
  | "studyHint"
  | "studySolution"
  | "studySpeak"
  | "studyUndo"
  | "studyPrev"
  | "studyNext";

export type ShortcutMap = Record<ShortcutActionId, string[]>;

export interface ShortcutMeta {
  id: ShortcutActionId;
  group: ShortcutGroupId;
  label: string;
  description: string;
  defaultKeys: string[];
}

export const SHORTCUT_GROUP_LABELS: Record<ShortcutGroupId, { title: string; desc: string }> = {
  ecosystem: {
    title: "Ekosistem & Pencere",
    desc: "Tüm uygulamalar ve ana ekrandan her an tetiklenen genel kısayollar."
  },
  navigation: {
    title: "Arayüz & Gezinme",
    desc: "Kenar çubuğu ve aktif uygulama sayfaları arasında hızlı gezinme tuşları."
  },
  study: {
    title: "Çalışma, Pratik & Soru Oturumları",
    desc: "Fizik Soru Atölyesi, Formül SM-2 ve Farsça Alıştırmaları sırasında aktif çalışma tuşları."
  }
};

export const SHORTCUT_DEFINITIONS: ShortcutMeta[] = [
  // Ecosystem
  {
    id: "commandPalette",
    group: "ecosystem",
    label: "Komut Paleti",
    description: "Tüm uygulamalar, sayfalar ve komutlar arasında anında arama açar.",
    defaultKeys: ["Ctrl", "K"]
  },
  {
    id: "goHub",
    group: "ecosystem",
    label: "Ekosistem Ana Ekranı (Hub)",
    description: "Hangi uygulamada olursan ol tek hamlede ana ekrana döner.",
    defaultKeys: ["Alt", "H"]
  },
  {
    id: "toggleTheme",
    group: "ecosystem",
    label: "Karanlık / Açık Tema",
    description: "Dairesel geçiş animasyonuyla temayı anında değiştirir.",
    defaultKeys: ["K"]
  },
  {
    id: "openSettings",
    group: "ecosystem",
    label: "Ayarlar & Veritabanı",
    description: "Ekosistem Kontrol Merkezi'ni doğrudan açar.",
    defaultKeys: ["Ctrl", ","]
  },
  {
    id: "openUiKit",
    group: "ecosystem",
    label: "UI Kit (Tasarım Sistemi)",
    description: "Ortak @malik/ui bileşen sergisini doğrudan açar.",
    defaultKeys: ["Ctrl", "U"]
  },
  {
    id: "openShortcuts",
    group: "ecosystem",
    label: "Klavye Kısayolları Penceresi",
    description: "Tüm aktif klavye kısayollarını gösteren hızlı pencereyi açar/kapatır.",
    defaultKeys: ["Ctrl", "/"]
  },
  {
    id: "focusSearch",
    group: "ecosystem",
    label: "Menüde Hızlı Arama",
    description: "Aktif uygulamanın sol menü arama kutusuna odaklanır.",
    defaultKeys: ["/"]
  },

  // Navigation
  {
    id: "sidebarOpen",
    group: "navigation",
    label: "Kenar Çubuğunu Aç",
    description: "Uygulama içindeyken gizli olan sol kenar çubuğunu açar.",
    defaultKeys: ["→"]
  },
  {
    id: "sidebarClose",
    group: "navigation",
    label: "Kenar Çubuğunu Gizle",
    description: "Uygulama içindeyken sol kenar çubuğunu gizler.",
    defaultKeys: ["←"]
  },
  {
    id: "routePrev",
    group: "navigation",
    label: "Önceki Sayfa",
    description: "Aktif uygulamanın menüsünde bir üst sayfaya geçer.",
    defaultKeys: ["↑"]
  },
  {
    id: "routeNext",
    group: "navigation",
    label: "Sonraki Sayfa",
    description: "Aktif uygulamanın menüsünde bir alt sayfaya geçer.",
    defaultKeys: ["↓"]
  },

  // Study / Practice
  {
    id: "studyReveal",
    group: "study",
    label: "Kartı / Formülü Göster",
    description: "SM-2 kart oturumlarında cevabı açar; testlerde sonraki soruya geçer.",
    defaultKeys: ["Space"]
  },
  {
    id: "studyHint",
    group: "study",
    label: "İpucu Göster",
    description: "Soru Atölyesi ve SRS oturumlarında kademeli ipucu açar.",
    defaultKeys: ["H"]
  },
  {
    id: "studySolution",
    group: "study",
    label: "Çözümü Aç / Yavaş Ses",
    description: "Fizik sorularında adım adım çözümü açar; Farsça'da 0.75x yavaş okur.",
    defaultKeys: ["S"]
  },
  {
    id: "studySpeak",
    group: "study",
    label: "Tekrar Dinle",
    description: "Farsça oturumlarında aktif kartı veya soruyu tekrar seslendirir.",
    defaultKeys: ["R"]
  },
  {
    id: "studyUndo",
    group: "study",
    label: "Önceki Karta Geri Dön",
    description: "Farsça SRS oturumunda son değerlendirilen kartı geri alır.",
    defaultKeys: ["Z"]
  },
  {
    id: "studyPrev",
    group: "study",
    label: "Önceki Soru",
    description: "Aktif soru çözüm oturumunda bir önceki soruya geçer.",
    defaultKeys: ["←"]
  },
  {
    id: "studyNext",
    group: "study",
    label: "Sonraki Soru",
    description: "Aktif soru çözüm oturumunda bir sonraki soruya geçer.",
    defaultKeys: ["→"]
  }
];

export const DEFAULT_SHORTCUTS: ShortcutMap = SHORTCUT_DEFINITIONS.reduce((acc, def) => {
  acc[def.id] = [...def.defaultKeys];
  return acc;
}, {} as ShortcutMap);

export function mergeShortcuts(saved: Partial<ShortcutMap> | null | undefined): ShortcutMap {
  if (!saved || typeof saved !== "object") return { ...DEFAULT_SHORTCUTS };
  const merged = { ...DEFAULT_SHORTCUTS };
  for (const def of SHORTCUT_DEFINITIONS) {
    const val = saved[def.id];
    if (Array.isArray(val) && val.length > 0) {
      merged[def.id] = val;
    }
  }
  return merged;
}

// ===== Reactive Global Shortcut Store (Zero Stale UI Anywhere) =====
let currentShortcuts: ShortcutMap = { ...DEFAULT_SHORTCUTS };
const listeners = new Set<() => void>();

export function getShortcutsSnapshot(): ShortcutMap {
  return currentShortcuts;
}

export function setShortcutsSnapshot(next: Partial<ShortcutMap> | null | undefined): ShortcutMap {
  const merged = mergeShortcuts(next);
  currentShortcuts = merged;
  for (const listener of listeners) listener();
  return merged;
}

export function broadcastShortcuts(next: ShortcutMap): void {
  setShortcutsSnapshot(next);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("malik:shortcuts-changed", { detail: next }));
  }
}

export function useShortcuts(): ShortcutMap {
  return useSyncExternalStore(
    (onStoreChange) => {
      listeners.add(onStoreChange);
      return () => {
        listeners.delete(onStoreChange);
      };
    },
    getShortcutsSnapshot,
    getShortcutsSnapshot
  );
}

function normalizeEventKey(key: string): string {
  if (key === " ") return "Space";
  if (key === "ArrowUp") return "↑";
  if (key === "ArrowDown") return "↓";
  if (key === "ArrowLeft") return "←";
  if (key === "ArrowRight") return "→";
  if (key.length === 1) return key.toUpperCase();
  return key;
}

/**
 * Checks whether a KeyboardEvent matches a ShortcutRecorder combo like `["Ctrl", "K"]` or `["K"]`.
 */
export function matchesShortcut(event: KeyboardEvent, combo: string[]): boolean {
  if (combo.length === 0) return false;
  const needCtrl = combo.includes("Ctrl");
  const needAlt = combo.includes("Alt");
  const needShift = combo.includes("Shift");
  const primary = combo[combo.length - 1]!;

  if (Boolean(event.ctrlKey || event.metaKey) !== needCtrl) return false;
  if (Boolean(event.altKey) !== needAlt) return false;
  if (Boolean(event.shiftKey) !== needShift) return false;

  return normalizeEventKey(event.key) === primary;
}

export function formatShortcutLabel(combo: string[]): string {
  return combo.join("+");
}
