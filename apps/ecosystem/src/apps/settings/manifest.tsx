import { lazy } from "react";
import { Home, Settings, SlidersHorizontal } from "lucide-react";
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
          icon: (
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" className="nav-icon">
              <ellipse cx="10" cy="5.5" rx="6" ry="2.5" />
              <path d="M4 5.5v9c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-9" />
              <path d="M4 10c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5" />
            </svg>
          )
        },
        {
          id: "system",
          label: "Sistem & Motorlar",
          description: "Python motoru, sürüm, istemci ve kayıtlı uygulamalar",
          icon: (
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" className="nav-icon">
              <rect x="4" y="4" width="12" height="12" rx="2" />
              <path d="M8 8h4v4H8z" />
            </svg>
          )
        },
        {
          id: "shortcuts",
          label: "Klavye Kısayolları",
          description: "Ekosistem ve uygulama içi tüm kısayol tuşları",
          icon: (
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" className="nav-icon">
              <rect x="2.8" y="5" width="14.4" height="10" rx="2" />
              <path d="M5.8 8.5h1.4M9.3 8.5h1.4M12.8 8.5h1.4M6.5 11.8h7" strokeLinecap="round" />
            </svg>
          )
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
