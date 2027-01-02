import { useMemo } from "react";
import { Home, Settings } from "lucide-react";
import type { ThemeMode } from "@malik/shared";
import type { CommandItem } from "@malik/ui";
import { isAppDisabledOnRuntime } from "../core/registry";
import { formatShortcutLabel, type ShortcutMap } from "../core/shortcuts";
import type { EcosystemAppDefinition } from "../core/types";
import type { ClientRuntime } from "../lib/runtime";

export interface UseCommandItemsOptions {
  apps: EcosystemAppDefinition[];
  hubApps: EcosystemAppDefinition[];
  activeApp: EcosystemAppDefinition | undefined;
  runtime: ClientRuntime;
  theme: ThemeMode;
  sidebarOpen: boolean;
  shortcuts: ShortcutMap;
  onOpenHub: () => void;
  onOpenApp: (appId: string, routeId?: string | null) => void;
  onToggleTheme: () => void;
  onOpenShortcutsModal: () => void;
  onToggleSidebar: () => void;
}

/** CommandPalette için uygulama, sayfa ve ekosistem komut öğelerini üretir. */
export function useCommandItems({
  apps,
  hubApps,
  activeApp,
  runtime,
  theme,
  sidebarOpen,
  shortcuts,
  onOpenHub,
  onOpenApp,
  onToggleTheme,
  onOpenShortcutsModal,
  onToggleSidebar
}: UseCommandItemsOptions): CommandItem[] {
  return useMemo<CommandItem[]>(() => {
    const list: CommandItem[] = [
      {
        id: "nav:hub",
        label: "Anasayfa (Hub)",
        description: "Tüm uygulamalara dön",
        group: "Uygulamalar",
        keywords: ["home", "hub", "başlangıç", "anasayfa"],
        icon: <Home size={15} strokeWidth={1.75} />,
        shortcut: formatShortcutLabel(shortcuts.goHub),
        onSelect: onOpenHub
      }
    ];

    const pageHubs = hubApps.filter((h) => h.kind !== "tool");

    apps.forEach((app) => {
      if (isAppDisabledOnRuntime(app, runtime)) return;
      const pageIdx = pageHubs.findIndex((h) => h.id === app.id);
      const itemShortcut =
        app.kind === "tool"
          ? runtime.kind === "desktop"
            ? app.globalShortcut
            : undefined
          : pageIdx >= 0 && pageIdx < 9
            ? `Alt+${pageIdx + 1}`
            : undefined;
      list.push({
        id: `app:${app.id}`,
        label: app.name,
        description: app.description,
        group: app.kind === "tool" ? "Araçlar & Kod" : "Uygulamalar",
        keywords: [app.id, app.subtitle ?? "", app.kind === "tool" ? "kod araç makro" : ""],
        icon: app.icon,
        shortcut: itemShortcut,
        onSelect: () => onOpenApp(app.id)
      });

      for (const section of app.navSections) {
        for (const item of section.items) {
          list.push({
            id: `route:${app.id}:${item.id}`,
            label: `${app.name} → ${item.label}`,
            description: item.description,
            group: "Sayfalar",
            keywords: [app.name, section.label, item.label, item.id],
            icon: item.icon,
            onSelect: () => onOpenApp(app.id, item.id)
          });
        }
      }

      if (app.renderSettingsPage) {
        list.push({
          id: `page:${app.id}:settings`,
          label: `${app.name} › Ayarlar`,
          description: `${app.name} ayar penceresini aç`,
          group: "Sayfalar",
          keywords: [app.name, "ayarlar", "settings", "tercihler"],
          icon: <Settings size={15} strokeWidth={1.75} />,
          onSelect: () => {
            onOpenApp(app.id);
            window.setTimeout(() => {
              window.dispatchEvent(new CustomEvent("malik:open-app-settings", { detail: app.id }));
            }, 40);
          }
        });
      }
    });

    list.push(
      {
        id: "cmd:theme",
        label: theme === "dark" ? "Açık Temaya Geç" : "Karanlık Temaya Geç",
        description: "Görünüm modunu anında değiştir",
        group: "Ekosistem",
        keywords: ["tema", "dark", "light", "karanlık", "aydınlık"],
        shortcut: formatShortcutLabel(shortcuts.toggleTheme),
        onSelect: onToggleTheme
      },
      {
        id: "cmd:shortcuts",
        label: "Klavye Kısayolları",
        description: "Tüm sistem kısayollarını görüntüle",
        group: "Ekosistem",
        keywords: ["kısayol", "klavye", "shortcut"],
        shortcut: formatShortcutLabel(shortcuts.openShortcuts),
        onSelect: onOpenShortcutsModal
      }
    );

    if (activeApp) {
      list.push({
        id: "cmd:sidebar",
        label: sidebarOpen ? "Kenar Çubuğunu Gizle" : "Kenar Çubuğunu Göster",
        group: "Ekosistem",
        keywords: ["sidebar", "menü", "kenar"],
        shortcut: formatShortcutLabel(shortcuts.toggleSidebar),
        onSelect: onToggleSidebar
      });
    }

    return list;
  }, [
    apps,
    hubApps,
    activeApp,
    runtime,
    theme,
    sidebarOpen,
    shortcuts,
    onOpenHub,
    onOpenApp,
    onToggleTheme,
    onOpenShortcutsModal,
    onToggleSidebar
  ]);
}
