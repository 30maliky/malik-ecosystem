import { lazy } from "react";
import {
  Clock,
  Home,
  LayoutGrid,
  List,
  MousePointerClick,
  PanelTop,
  Search,
  SlidersHorizontal,
  Table2
} from "lucide-react";
import { Tooltip } from "@malik/ui";
import { getShortcutsSnapshot } from "../../core/shortcuts";
import type { EcosystemAppDefinition } from "../../core/types";

const loadAllComponentsPage = () => import("./pages/AllComponentsPage");
const loadOverviewPage = () => import("./pages/OverviewPage");
const loadActionsPage = () => import("./pages/ActionsPage");
const loadInputsPage = () => import("./pages/InputsPage");
const loadFormsPrefsPage = () => import("./pages/FormsPrefsPage");
const loadOverlaysPage = () => import("./pages/OverlaysPage");
const loadDataLayoutPage = () => import("./pages/DataLayoutPage");
const loadSystemInfraPage = () => import("./pages/SystemInfraPage");

const AllComponentsPage = lazy(async () => ({
  default: (await loadAllComponentsPage()).AllComponentsPage
}));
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
  hiddenFromHub: false,
  searchPlaceholder: "Bileşen veya sayfa ara...",
  icon: <LayoutGrid size={16} strokeWidth={1.7} />,
  defaultRoute: "all",
  navSections: [
    {
      id: "general",
      label: "GENEL",
      items: [
        {
          id: "all",
          label: "Tüm Bileşenler (#01–#30)",
          description: "30 bileşenin tamamı tek sayfada canlı önizleme",
          icon: <LayoutGrid size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "overview",
          label: "Genel Bakış",
          description: "Tasarım kuralları, renk tokenları ve tipografi ölçeği",
          icon: <Home size={16} strokeWidth={1.7} className="nav-icon" />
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
          icon: <MousePointerClick size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "inputs",
          label: "Girdi & Seçim",
          description: "Metin, seçim, onay, sayısal, tarih/saat ve dosya girdileri",
          icon: <SlidersHorizontal size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "forms-prefs",
          label: "Form & Tercihler",
          description: "Zod form doğrulama, SettingsRow, ShortcutRecorder, ColorSwatches, Rating",
          icon: <List size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "overlays",
          label: "Pencere & Bildirim",
          description: "Modal, useConfirm ve 6 konumlu Toast bildirimleri",
          icon: <PanelTop size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "data-layout",
          label: "Veri & Düzen",
          description: "Card (header, summary, outline), DataTable, Tabs ve Accordion",
          icon: <Table2 size={16} strokeWidth={1.7} className="nav-icon" />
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
          description: "LogoLoader, CommandPalette (Ctrl+K) ve Scroll",
          icon: <Clock size={16} strokeWidth={1.7} className="nav-icon" />
        }
      ]
    }
  ],
  preloadPages() {
    void Promise.allSettled([
      loadAllComponentsPage(),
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
      case "all":
        return <AllComponentsPage />;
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
            <Search size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Komutlar</span>
          </button>
        </Tooltip>
      </div>
    );
  }
};

export default uiKitApp;
