import { lazy } from "react";
import {
  BarChart3,
  BookOpen,
  Camera,
  Dumbbell,
  History,
  Home,
  Layers,
  Library,
  Play,
  Search,
  User
} from "lucide-react";
import { Tooltip } from "@malik/ui";
import { getShortcutsSnapshot } from "../../core/shortcuts";
import type { EcosystemAppDefinition } from "../../core/types";

const loadDashboardPage = () => import("./pages/GymDashboardPage");
const loadWorkoutPage = () => import("./pages/GymWorkoutPage");
const loadRoutinesPage = () => import("./pages/GymRoutinesPage");
const loadHistoryPage = () => import("./pages/GymHistoryPage");
const loadStatsPage = () => import("./pages/GymStatsPage");
const loadProfilePage = () => import("./pages/GymProfilePage");
const loadPhotosPage = () => import("./pages/GymPhotosPage");
const loadExercisesPage = () => import("./pages/GymExercisesPage");
const loadGuidePage = () => import("./pages/GymGuidePage");

const GymDashboardPage = lazy(async () => ({
  default: (await loadDashboardPage()).GymDashboardPage
}));
const GymWorkoutPage = lazy(async () => ({
  default: (await loadWorkoutPage()).GymWorkoutPage
}));
const GymRoutinesPage = lazy(async () => ({
  default: (await loadRoutinesPage()).GymRoutinesPage
}));
const GymHistoryPage = lazy(async () => ({
  default: (await loadHistoryPage()).GymHistoryPage
}));
const GymStatsPage = lazy(async () => ({
  default: (await loadStatsPage()).GymStatsPage
}));
const GymProfilePage = lazy(async () => ({
  default: (await loadProfilePage()).GymProfilePage
}));
const GymPhotosPage = lazy(async () => ({
  default: (await loadPhotosPage()).GymPhotosPage
}));
const GymExercisesPage = lazy(async () => ({
  default: (await loadExercisesPage()).GymExercisesPage
}));
const GymGuidePage = lazy(async () => ({
  default: (await loadGuidePage()).GymGuidePage
}));

const gymApp: EcosystemAppDefinition = {
  id: "gym",
  name: "Spor Stüdyosu",
  subtitle: "Antrenman & Takip",
  description: "6.554 egzersiz, odak modu, anatomik kas analizi ve PC ↔ Mobil senkronizasyon",
  order: 2,
  hiddenFromHub: false,
  searchPlaceholder: "Sayfa veya egzersiz ara...",
  icon: <Dumbbell size={16} strokeWidth={1.7} />,
  defaultRoute: "dashboard",
  navSections: [
    {
      id: "training",
      label: "ANTRENMAN",
      items: [
        {
          id: "dashboard",
          label: "Genel Bakış",
          description: "Haftalık özet ve hızlı antrenman başlatma",
          icon: <Home size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "workout",
          label: "Canlı Antrenman",
          description: "Program seç, odak modu, set girişi, swap ve dinlenme sayacı",
          icon: <Play size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "routines",
          label: "Programlar",
          description: "Hazır ve kişisel antrenman programların",
          icon: <Layers size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "history",
          label: "Geçmiş",
          description: "Tamamlanan antrenmanlar, PR ve 1RM ilerlemesi",
          icon: <History size={16} strokeWidth={1.7} className="nav-icon" />
        }
      ]
    },
    {
      id: "analytics",
      label: "ANALİZ & VÜCUT",
      items: [
        {
          id: "stats",
          label: "İstatistikler",
          description: "52 haftalık harita, yapısal denge ve kas analitiği",
          icon: <BarChart3 size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "profile",
          label: "Profil & Vücut",
          description: "Boy, hedef kilo, ölçümler ve 7 günlük trend",
          icon: <User size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "photos",
          label: "Gelişim Fotoğrafları",
          description: "Öncesi / Sonrası karşılaştırma ve bulut galeri",
          icon: <Camera size={16} strokeWidth={1.7} className="nav-icon" />
        }
      ]
    },
    {
      id: "library",
      label: "KÜTÜPHANE",
      items: [
        {
          id: "exercises",
          label: "Egzersizler",
          description: "Kas haritası ve 6.554 video rehberli hareket",
          icon: <Library size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "guide",
          label: "Spor Kılavuzu",
          description: "Antrenman terimleri ve bilimsel set aralıkları",
          icon: <BookOpen size={16} strokeWidth={1.7} className="nav-icon" />
        }
      ]
    }
  ],
  preloadPages() {
    void Promise.allSettled([
      loadDashboardPage(),
      loadWorkoutPage(),
      loadRoutinesPage(),
      loadHistoryPage(),
      loadStatsPage(),
      loadProfilePage(),
      loadPhotosPage(),
      loadExercisesPage(),
      loadGuidePage()
    ]);
  },
  renderPage(routeId, ctx) {
    switch (routeId) {
      case "workout":
        return <GymWorkoutPage ctx={ctx} />;
      case "routines":
        return <GymRoutinesPage ctx={ctx} />;
      case "history":
        return <GymHistoryPage ctx={ctx} />;
      case "stats":
        return <GymStatsPage />;
      case "profile":
        return <GymProfilePage />;
      case "photos":
        return <GymPhotosPage />;
      case "exercises":
        return <GymExercisesPage ctx={ctx} />;
      case "guide":
        return <GymGuidePage />;
      case "dashboard":
      default:
        return <GymDashboardPage ctx={ctx} />;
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

export default gymApp;
