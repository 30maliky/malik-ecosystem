import { lazy } from "react";
import { Home } from "lucide-react";
import { Tooltip } from "@malik/ui";
import { getShortcutsSnapshot } from "../../core/shortcuts";
import type { EcosystemAppDefinition } from "../../core/types";

const loadOverviewPage = () => import("./pages/OverviewPage");
const loadActionsPage = () => import("./pages/ActionsPage");
const loadInputsPage = () => import("./pages/InputsPage");
const loadFormsPrefsPage = () => import("./pages/FormsPrefsPage");
const loadOverlaysPage = () => import("./pages/OverlaysPage");
const loadDataLayoutPage = () => import("./pages/DataLayoutPage");
const loadSystemInfraPage = () => import("./pages/SystemInfraPage");

const OverviewPage = lazy(async () => ({ default: (await loadOverviewPage()).OverviewPage }));
const ActionsPage = lazy(async () => ({ default: (await loadActionsPage()).ActionsPage }));
const InputsPage = lazy(async () => ({ default: (await loadInputsPage()).InputsPage }));
const FormsPrefsPage = lazy(async () => ({ default: (await loadFormsPrefsPage()).FormsPrefsPage }));
const OverlaysPage = lazy(async () => ({ default: (await loadOverlaysPage()).OverlaysPage }));
const DataLayoutPage = lazy(async () => ({ default: (await loadDataLayoutPage()).DataLayoutPage }));
const SystemInfraPage = lazy(async () => ({ default: (await loadSystemInfraPage()).SystemInfraPage }));

const uiKitApp: EcosystemAppDefinition = {
  id: "ui-kit",
  name: "UI Kit",
  subtitle: "Tasarım Sistemi",
  description: "Ortak @malik/ui bileşen kütüphanesi canlı sergi ve test alanı",
  order: 99,
  hiddenFromHub: true,
  searchPlaceholder: "Bileşen veya sayfa ara...",
  icon: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" width="16" height="16">
      <rect x="3" y="3" width="6" height="6" rx="1.5" />
      <rect x="11" y="3" width="6" height="6" rx="1.5" />
      <rect x="3" y="11" width="6" height="6" rx="1.5" />
      <rect x="11" y="11" width="6" height="6" rx="1.5" />
    </svg>
  ),
  defaultRoute: "overview",
  navSections: [
    {
      id: "general",
      label: "GENEL",
      items: [
        {
          id: "overview",
          label: "Genel Bakış",
          description: "Tasarım kuralları, renk tokenları ve tipografi ölçeği",
          icon: (
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" className="nav-icon">
              <path
                d="M3.5 9.2L10 3.8l6.5 5.4v6.8a1 1 0 01-1 1h-3.8v-4.4a1 1 0 00-1-1H9.3a1 1 0 00-1 1V17H4.5a1 1 0 01-1-1V9.2z"
                strokeLinejoin="round"
              />
            </svg>
          )
        }
      ]
    },
    {
      id: "components",
      label: "BİLEŞENLER",
      items: [
        {
          id: "actions",
          label: "Buton & Aksiyon",
          description: "Button, DropdownMenu ve Tooltip bileşenleri",
          icon: (
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" className="nav-icon">
              <rect x="3" y="5" width="14" height="10" rx="2.2" />
              <path d="M7.5 10h5" strokeLinecap="round" />
            </svg>
          )
        },
        {
          id: "inputs",
          label: "Girdi & Seçim",
          description: "Metin, seçim, onay, sayısal, tarih/saat ve dosya girdileri",
          icon: (
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" className="nav-icon">
              <path d="M4 6h12M4 14h12" strokeLinecap="round" />
              <circle cx="8" cy="6" r="2" />
              <circle cx="13" cy="14" r="2" />
            </svg>
          )
        },
        {
          id: "forms-prefs",
          label: "Form & Tercihler",
          description: "Zod form doğrulama, SettingsRow, ShortcutRecorder, ColorSwatches, Rating",
          icon: (
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" className="nav-icon">
              <path d="M4 5.5h12M4 10h12M4 14.5h8" strokeLinecap="round" />
            </svg>
          )
        },
        {
          id: "overlays",
          label: "Pencere & Bildirim",
          description: "Modal, useConfirm ve 6 konumlu Toast bildirimleri",
          icon: (
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" className="nav-icon">
              <rect x="3" y="4" width="14" height="12" rx="2" />
              <path d="M6.5 8.5h7M6.5 11.8h4" strokeLinecap="round" />
            </svg>
          )
        },
        {
          id: "data-layout",
          label: "Veri & Düzen",
          description: "DataTable, Tabs, Accordion, OutlineTree, MathExpression, SpecialTerm ve RichText",
          icon: (
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" className="nav-icon">
              <rect x="3" y="4" width="14" height="12" rx="2" />
              <path d="M3 8.5h14M8.5 8.5V16" />
            </svg>
          )
        }
      ]
    },
    {
      id: "system",
      label: "SİSTEM",
      items: [
        {
          id: "system-infra",
          label: "Altyapı & Geçişler",
          description: "LogoLoader, CommandPalette (Ctrl+K) ve ScrollArea",
          icon: (
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" className="nav-icon">
              <circle cx="10" cy="10" r="6.5" />
              <path d="M10 6.8v3.4l2.2 1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )
        }
      ]
    }
  ],
  preloadPages() {
    void Promise.allSettled([
      loadOverviewPage(),
      loadActionsPage(),
      loadInputsPage(),
      loadFormsPrefsPage(),
      loadOverlaysPage(),
      loadDataLayoutPage(),
      loadSystemInfraPage()
    ]);
  },
  renderPage(routeId, ctx) {
    switch (routeId) {
      case "actions":
        return <ActionsPage />;
      case "inputs":
        return <InputsPage />;
      case "forms-prefs":
        return <FormsPrefsPage />;
      case "overlays":
        return <OverlaysPage />;
      case "data-layout":
        return <DataLayoutPage />;
      case "system-infra":
        return <SystemInfraPage />;
      case "overview":
      default:
        return <OverviewPage ctx={ctx} />;
    }
  },
  renderSidebarBottom(ctx) {
    const sc = getShortcutsSnapshot();
    return (
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px", width: "100%", height: "100%" }}>
        <Tooltip content="Ekosistem Ana Ekranı" shortcut={sc.goHub} placement="top">
          <button
            type="button"
            className="panel sidebar-action-btn"
            style={{ width: "100%", height: "100%" }}
            onClick={ctx.goToHub}
          >
            <Home size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Anasayfa</span>
          </button>
        </Tooltip>

        <Tooltip content="Hızlı Komut Paleti" shortcut={sc.commandPalette} placement="top">
          <button
            type="button"
            className="panel sidebar-action-btn"
            style={{ width: "100%", height: "100%" }}
            onClick={() => {
              window.dispatchEvent(new CustomEvent("malik:open-command-palette"));
            }}
          >
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" width="14" height="14" aria-hidden="true">
              <circle cx="9" cy="9" r="5.2" />
              <path d="M13.2 13.2L16.8 16.8" strokeLinecap="round" />
            </svg>
            <span>Komutlar</span>
          </button>
        </Tooltip>
      </div>
    );
  }
};

export default uiKitApp;
