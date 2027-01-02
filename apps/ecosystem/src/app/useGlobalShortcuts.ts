import { useEffect } from "react";
import type { EcosystemAppDefinition } from "../core/types";
import type { ClientRuntime } from "../lib/runtime";
import { matchesShortcut, type ShortcutMap } from "../core/shortcuts";

export interface UseGlobalShortcutsOptions {
  isAuthenticated: boolean;
  runtime: ClientRuntime;
  hubApps: EcosystemAppDefinition[];
  shortcuts: ShortcutMap;
  commandOpen: boolean;
  shortcutsModalOpen: boolean;
  onToggleCommand: () => void;
  onToggleShortcutsModal: () => void;
  onOpenHub: () => void;
  onOpenApp: (appId: string, routeId?: string | null) => void;
  onToggleTheme: () => void;
}

/** Ekosistem genelindeki özelleştirilebilir klavye kısayollarını dinler. */
export function useGlobalShortcuts({
  isAuthenticated,
  runtime,
  hubApps,
  shortcuts,
  commandOpen,
  shortcutsModalOpen,
  onToggleCommand,
  onToggleShortcutsModal,
  onOpenHub,
  onOpenApp,
  onToggleTheme
}: UseGlobalShortcutsOptions) {
  useEffect(() => {
    if (!isAuthenticated) return undefined;
    function handleKeyDown(event: KeyboardEvent) {
      const hasOpenOverlay = Boolean(
        document.documentElement.dataset.overlayLock === "true" ||
          document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]')
      );

      if (runtime.kind !== "mobile" && matchesShortcut(event, shortcuts.commandPalette)) {
        if (!commandOpen && hasOpenOverlay) return;
        event.preventDefault();
        onToggleCommand();
        return;
      }

      const target = event.target as HTMLElement | null;
      const isTyping =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      if (matchesShortcut(event, shortcuts.openShortcuts)) {
        if (!shortcutsModalOpen && hasOpenOverlay) return;
        if (isTyping && shortcuts.openShortcuts.length === 1) return;
        event.preventDefault();
        onToggleShortcutsModal();
        return;
      }

      if (hasOpenOverlay) return;

      if (matchesShortcut(event, shortcuts.goHub)) {
        if (isTyping && shortcuts.goHub.length === 1) return;
        event.preventDefault();
        onOpenHub();
        return;
      }

      if (matchesShortcut(event, shortcuts.toggleTheme)) {
        if (isTyping && shortcuts.toggleTheme.length === 1) return;
        event.preventDefault();
        onToggleTheme();
        return;
      }

      if (event.altKey && !event.ctrlKey && !event.metaKey && /^[1-9]$/.test(event.key)) {
        const pageHubs = hubApps.filter((a) => a.kind !== "tool");
        const targetApp = pageHubs[Number(event.key) - 1];
        if (targetApp) {
          event.preventDefault();
          onOpenApp(targetApp.id);
        }
        return;
      }

      if (
        runtime.kind === "web" &&
        (event.ctrlKey || event.metaKey) &&
        event.altKey &&
        !event.shiftKey &&
        event.key.length === 1
      ) {
        const pressedCombo = `Ctrl+Alt+${event.key.toUpperCase()}`;
        const matchedTool = hubApps.find(
          (a) => a.kind === "tool" && a.globalShortcut === pressedCombo
        );
        if (matchedTool) {
          event.preventDefault();
          onOpenApp(matchedTool.id);
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    isAuthenticated,
    runtime.kind,
    hubApps,
    commandOpen,
    shortcutsModalOpen,
    shortcuts,
    onToggleCommand,
    onToggleShortcutsModal,
    onOpenHub,
    onOpenApp,
    onToggleTheme
  ]);
}
