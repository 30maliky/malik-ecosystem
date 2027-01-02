import { useSyncExternalStore } from "react";

export type ShortcutGroupId = "ecosystem" | "navigation";

export type ShortcutActionId =
  | "commandPalette"
  | "goHub"
  | "openShortcuts"
  | "toggleSidebar"
  | "toggleTheme";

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
    title: "Arayüz",
    desc: "Kenar çubuğu ve görünüm kontrolü kısayolları."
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
    id: "openShortcuts",
    group: "ecosystem",
    label: "Klavye Kısayolları Penceresi",
    description: "Tüm aktif klavye kısayollarını gösteren hızlı pencereyi açar/kapatır.",
    defaultKeys: ["Ctrl", "/"]
  },

  // Arayüz
  {
    id: "toggleSidebar",
    group: "navigation",
    label: "Kenar Çubuğunu Aç / Gizle",
    description: "Uygulama içindeyken sol kenar çubuğunu açar veya gizler.",
    defaultKeys: ["Ctrl", "B"]
  },
  {
    id: "toggleTheme",
    group: "navigation",
    label: "Karanlık / Açık Tema",
    description: "Dairesel geçiş animasyonuyla temayı anında değiştirir.",
    defaultKeys: ["Alt", "T"]
  }
];

export const DEFAULT_SHORTCUTS: ShortcutMap = SHORTCUT_DEFINITIONS.reduce((acc, def) => {
  acc[def.id] = [...def.defaultKeys];
  return acc;
}, {} as ShortcutMap);

export function mergeShortcuts(saved: Partial<ShortcutMap> | null | undefined): ShortcutMap {
  if (!saved || typeof saved !== "object") return { ...DEFAULT_SHORTCUTS };
  const raw = saved as Record<string, unknown>;
  const isLegacySnapshot =
    "sidebarOpen" in raw ||
    "routePrev" in raw ||
    "focusSearch" in raw ||
    "studyPrev" in raw ||
    "studyHint" in raw;
  const merged = { ...DEFAULT_SHORTCUTS };
  for (const def of SHORTCUT_DEFINITIONS) {
    const val = saved[def.id];
    if (Array.isArray(val) && val.length > 0) {
      if (isLegacySnapshot && def.id === "toggleTheme" && val.length === 1 && val[0] === "K") {
        continue;
      }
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
  // On non-US keyboards (e.g. Turkish Q), punctuation like `/` requires Shift+7.
  // Allow Shift implicitly when matching a non-alphanumeric symbol if Shift isn't explicitly required.
  const isPunctuationSymbol = primary.length === 1 && !/^[a-zA-Z0-9]$/.test(primary);
  if (!isPunctuationSymbol && Boolean(event.shiftKey) !== needShift) return false;
  if (isPunctuationSymbol && needShift && !event.shiftKey) return false;

  return normalizeEventKey(event.key) === primary;
}

export function formatShortcutLabel(combo: string[]): string {
  return combo.join("+");
}
