import { lazy } from "react";
import { Cpu, Database, Home, Keyboard, Settings, SlidersHorizontal } from "lucide-react";
import { Tooltip } from "@malik/ui";
import { getShortcutsSnapshot } from "../../core/shortcuts";
import type { EcosystemAppDefinition } from "../../core/types";

const loadAppearancePage = () => import("./pages/AppearancePage");
const loadDatabasePage = () => import("./pages/DatabasePage");
const loadSystemPage = () => import("./pages/SystemPage");
const loadShortcutsPage = () => import("./pages/ShortcutsPage");

const AppearancePage = lazy(async () => ({ default: (await loadAppearancePage()).AppearancePage }));
const DatabasePage = lazy(async () => ({ default: (await loadDatabasePage()).DatabasePage }));
const SystemPage = lazy(async () => ({ default: (await loadSystemPage()).SystemPage }));
const ShortcutsPage = lazy(async () => ({ default: (await loadShortcutsPage()).ShortcutsPage }));

const settingsApp: EcosystemAppDefinition = {
  id: "settings",
  name: "Ayarlar",
  subtitle: "Kontrol Merkezi",
  description: "Tema, yerel SQLite veritabanı, yedekleme, Python motoru ve kısayollar",
  order: 98,
  hiddenFromHub: true,
  searchPlaceholder: "Ayarlarda ara...",
  icon: <Settings size={16} strokeWidth={1.7} />,
  defaultRoute: "appearance",
  navSections: [
    {
      id: "general",
      label: "GENEL",
      items: [
        {
          id: "appearance",
          label: "Genel & Görünüm",
          description: "Tema, başlangıç ekranı, geçiş animasyonları ve kenar çubuğu",
          icon: <SlidersHorizontal size={16} strokeWidth={1.7} className="nav-icon" />
        }
      ]
    },
    {
      id: "data-system",
      label: "VERİ & SİSTEM",
      items: [
        {
          id: "database",
          label: "Veritabanı & Yedekleme",
          description: "Yerel malik.db konumu, yedekleme ve uygulama kayıtları",
          icon: <Database size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "system",
          label: "Sistem & Motorlar",
          description: "Python motoru, sürüm, istemci ve kayıtlı uygulamalar",
          icon: <Cpu size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "shortcuts",
          label: "Klavye Kısayolları",
          description: "Ekosistem ve uygulama içi tüm kısayol tuşları",
          icon: <Keyboard size={16} strokeWidth={1.7} className="nav-icon" />
        }
      ]
    }
  ],
  preloadPages() {
    void Promise.allSettled([
      loadAppearancePage(),
      loadDatabasePage(),
      loadSystemPage(),
      loadShortcutsPage()
    ]);
  },
  renderPage(routeId, ctx) {
    switch (routeId) {
      case "database":
        return <DatabasePage ctx={ctx} />;
      case "system":
        return <SystemPage ctx={ctx} />;
      case "shortcuts":
        return <ShortcutsPage ctx={ctx} />;
      case "appearance":
      default:
        return <AppearancePage ctx={ctx} />;
    }
  },
  renderSidebarBottom(ctx) {
    const sc = getShortcutsSnapshot();
    return (
      <Tooltip content="Ekosistem Ana Ekranı" shortcut={sc.goHub} placement="top">
        <button
          type="button"
          className="panel sidebar-action-btn"
          style={{ width: "100%", height: "100%" }}
          onClick={ctx.goToHub}
        >
          <Home size={14} strokeWidth={1.75} aria-hidden="true" />
          <span>Ekosisteme Dön</span>
        </button>
      </Tooltip>
    );
  }
};

export default settingsApp;
