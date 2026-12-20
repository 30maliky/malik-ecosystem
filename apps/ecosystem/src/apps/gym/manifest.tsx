import { lazy } from "react";
import {
  BarChart3,
  CalendarDays,
  Dumbbell,
  Home,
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
const loadStatsPage = () => import("./pages/GymStatsPage");
const loadProfilePage = () => import("./pages/GymProfilePage");
const loadExercisesPage = () => import("./pages/GymExercisesPage");

const GymDashboardPage = lazy(async () => ({
  default: (await loadDashboardPage()).GymDashboardPage
}));
const GymWorkoutPage = lazy(async () => ({
  default: (await loadWorkoutPage()).GymWorkoutPage
}));
const GymRoutinesPage = lazy(async () => ({
  default: (await loadRoutinesPage()).GymRoutinesPage
}));
const GymStatsPage = lazy(async () => ({
  default: (await loadStatsPage()).GymStatsPage
}));
const GymProfilePage = lazy(async () => ({
  default: (await loadProfilePage()).GymProfilePage
}));
const GymExercisesPage = lazy(async () => ({
  default: (await loadExercisesPage()).GymExercisesPage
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
          description: "Haftalık hedef ve bugünkü antrenman",
          icon: <Home size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "workout",
          label: "Canlı Antrenman",
          description: "Odak modu, set girişi, swap, süperset ve dinlenme sayacı",
          icon: <Play size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "routines",
          label: "Programlar",
          description: "Hazır başlangıç şablonları ve kendi rutinlerin",
          icon: <CalendarDays size={16} strokeWidth={1.7} className="nav-icon" />
        }
      ]
    },
    {
      id: "analytics",
      label: "ANALİZ & PROFİL",
      items: [
        {
          id: "stats",
          label: "İstatistikler",
          description: "52 haftalık ısı haritası, kas analitiği, yapısal denge ve PR",
          icon: <BarChart3 size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "profile",
          label: "Profil & Vücut",
          description: "Vücut ölçümleri, gelişim fotoğrafları, plaka aracı ve kılavuz",
          icon: <User size={16} strokeWidth={1.7} className="nav-icon" />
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
          description: "Kasları keşfet haritası ve 6.554 video rehberli hareket",
          icon: <Library size={16} strokeWidth={1.7} className="nav-icon" />
        }
      ]
    }
  ],
  preloadPages() {
    void Promise.allSettled([
      loadDashboardPage(),
      loadWorkoutPage(),
      loadRoutinesPage(),
      loadStatsPage(),
      loadProfilePage(),
      loadExercisesPage()
    ]);
  },
  renderPage(routeId, ctx) {
    switch (routeId) {
      case "workout":
        return <GymWorkoutPage ctx={ctx} />;
      case "routines":
        return <GymRoutinesPage ctx={ctx} />;
      case "stats":
      case "history":
        return <GymStatsPage ctx={ctx} />;
      case "profile":
        return <GymProfilePage />;
      case "exercises":
        return <GymExercisesPage ctx={ctx} />;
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
