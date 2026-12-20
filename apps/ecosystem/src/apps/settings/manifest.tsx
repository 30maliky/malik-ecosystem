import { lazy } from "react";
import { BookOpen, CloudDownload, Cpu, Database, Dumbbell, Home, Keyboard, Settings, SlidersHorizontal } from "lucide-react";
import { Tooltip } from "@malik/ui";
import { getShortcutsSnapshot } from "../../core/shortcuts";
import type { EcosystemAppDefinition, EcosystemNavSection } from "../../core/types";
import { getClientRuntime } from "../../lib/runtime";

const loadAppearancePage = () => import("./pages/AppearancePage");
const loadDatabasePage = () => import("./pages/DatabasePage");
const loadSystemPage = () => import("./pages/SystemPage");
const loadShortcutsPage = () => import("./pages/ShortcutsPage");
const loadFarscaSettingsPage = () => import("../farsca/pages/FarscaSettingsPage");
const loadGymSettingsPage = () => import("../gym/pages/GymSettingsPage");
const loadDownloaderSettingsPage = () => import("../downloader/pages/HistoryPage");

const AppearancePage = lazy(async () => ({ default: (await loadAppearancePage()).AppearancePage }));
const DatabasePage = lazy(async () => ({ default: (await loadDatabasePage()).DatabasePage }));
const SystemPage = lazy(async () => ({ default: (await loadSystemPage()).SystemPage }));
const ShortcutsPage = lazy(async () => ({ default: (await loadShortcutsPage()).ShortcutsPage }));
const FarscaSettingsPage = lazy(async () => ({ default: (await loadFarscaSettingsPage()).FarscaSettingsPage }));
const GymSettingsPage = lazy(async () => ({ default: (await loadGymSettingsPage()).GymSettingsPage }));
const DownloaderSettingsPage = lazy(async () => ({ default: (await loadDownloaderSettingsPage()).HistoryPage }));

const isMobileRuntime = getClientRuntime().kind === "mobile";

const SETTINGS_NAV_SECTIONS: EcosystemNavSection[] = [
  {
    id: "general",
    label: "GENEL",
    items: [
      {
        id: "appearance",
        label: "Genel & Görünüm",
        description: "Tema, başlangıç ekranı, geçiş animasyonları ve kenar çubuğu",
        icon: <SlidersHorizontal size={16} strokeWidth={1.7} className="nav-icon" />
      },
      {
        id: "farsca",
        label: "Farsça Stüdyosu",
        description: "Yazı boyutu, seslendirme, hız ve çalışma tercihleri",
        icon: <BookOpen size={16} strokeWidth={1.7} className="nav-icon" />
      },
      {
        id: "gym",
        label: "Spor Stüdyosu",
        description: "Antrenman hedefi, dinlenme sayacı, birim ve medya ayarları",
        icon: <Dumbbell size={16} strokeWidth={1.7} className="nav-icon" />
      },
      {
        id: "downloader",
        label: "Hızlı İndirici",
        description: "İndirme geçmişi, varsayılan kalite, altyazı ve motor ayarları",
        icon: <CloudDownload size={16} strokeWidth={1.7} className="nav-icon" />
      }
    ]
  },
  {
    id: "data-system",
    label: "VERİ & SİSTEM",
    items: [
      {
        id: "database",
        label: "Hesap & Bulut",
        description: "Google hesabı, Firebase eşitleme durumu ve hub ilerlemeleri",
        icon: <Database size={16} strokeWidth={1.7} className="nav-icon" />
      },
      {
        id: "system",
        label: isMobileRuntime ? "Sistem Bilgileri" : "Sistem & Motorlar",
        description: isMobileRuntime
          ? "Sürüm, istemci ve kayıtlı uygulamalar"
          : "Python motoru, sürüm, istemci ve kayıtlı uygulamalar",
        icon: <Cpu size={16} strokeWidth={1.7} className="nav-icon" />
      },
      ...(isMobileRuntime
        ? []
        : [
            {
              id: "shortcuts",
              label: "Klavye Kısayolları",
              description: "Ekosistem ve uygulama içi tüm kısayol tuşları",
              icon: <Keyboard size={16} strokeWidth={1.7} className="nav-icon" />
            }
          ])
    ]
  }
];

const settingsApp: EcosystemAppDefinition = {
  id: "settings",
  name: "Ayarlar",
  subtitle: "Kontrol Merkezi",
  description: isMobileRuntime
    ? "Tema, Firebase bulut senkronizasyonu ve sistem bilgileri"
    : "Tema, Firebase bulut senkronizasyonu, Python motoru ve kısayollar",
  order: 98,
  hiddenFromHub: true,
  searchPlaceholder: "Ayarlarda ara...",
  icon: <Settings size={16} strokeWidth={1.7} />,
  defaultRoute: "appearance",
  navSections: SETTINGS_NAV_SECTIONS,
  preloadPages() {
    void Promise.allSettled([
      loadAppearancePage(),
      loadDatabasePage(),
      loadSystemPage(),
      loadShortcutsPage(),
      loadFarscaSettingsPage(),
      loadGymSettingsPage(),
      loadDownloaderSettingsPage()
    ]);
  },
  renderPage(routeId, ctx) {
    switch (routeId) {
      case "farsca":
        return <FarscaSettingsPage ctx={ctx} />;
      case "gym":
        return <GymSettingsPage ctx={ctx} />;
      case "downloader":
        return <DownloaderSettingsPage ctx={ctx} />;
      case "database":
        return <DatabasePage ctx={ctx} />;
      case "system":
        return <SystemPage ctx={ctx} />;
      case "shortcuts":
        return isMobileRuntime ? <AppearancePage ctx={ctx} /> : <ShortcutsPage ctx={ctx} />;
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
