import { lazy } from "react";
import {
  Activity,
  CalendarDays,
  Dumbbell,
  Home,
  Library,
  Play,
  Search
} from "lucide-react";
import { Tooltip } from "@malik/ui";
import { getShortcutsSnapshot } from "../../core/shortcuts";
import type { EcosystemAppDefinition } from "../../core/types";

const loadFoundationPage = () => import("./pages/GymFoundationPage");
const loadExercisesPage = () => import("./pages/GymExercisesPage");

const GymFoundationPage = lazy(async () => ({
  default: (await loadFoundationPage()).GymFoundationPage
}));
const GymExercisesPage = lazy(async () => ({
  default: (await loadExercisesPage()).GymExercisesPage
}));

const gymApp: EcosystemAppDefinition = {
  id: "gym",
  name: "Spor Stüdyosu",
  subtitle: "Antrenman & Takip",
  description: "6.554 egzersiz, video rehber, canlı antrenman sayacı ve PC ↔ Mobil senkronizasyon",
  order: 2,
  hiddenFromHub: false,
  searchPlaceholder: "Sayfa veya egzersiz ara...",
  icon: <Dumbbell size={16} strokeWidth={1.7} />,
  defaultRoute: "dashboard",
  navSections: [
    {
      id: "main",
      label: "ANTRENMAN",
      items: [
        {
          id: "dashboard",
          label: "Genel Bakış",
          description: "Haftalık hedef, sıradaki antrenman ve kas dağılımı",
          icon: <Home size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "workout",
          label: "Canlı Antrenman",
          description: "Salonda tek elle set/kg girişi ve dinlenme sayacı",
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
      id: "library",
      label: "KÜTÜPHANE & TAKİP",
      items: [
        {
          id: "exercises",
          label: "Egzersizler",
          description: "6.554 hareket, Türkçe yapılış ve video önizleme",
          icon: <Library size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "history",
          label: "Geçmiş & Vücut",
          description: "Antrenman günlüğü, PR gelişimi ve kilo takibi",
          icon: <Activity size={16} strokeWidth={1.7} className="nav-icon" />
        }
      ]
    }
  ],
  preloadPages() {
    void Promise.allSettled([loadFoundationPage(), loadExercisesPage()]);
  },
  renderPage(routeId, ctx) {
    switch (routeId) {
      case "workout":
        return (
          <GymFoundationPage
            ctx={ctx}
            sectionTitle="Canlı Antrenman"
            sectionDesc="Adım 4'te salonda tek elle set girişi, dinlenme sayacı ve anlık PR takibi eklenecek."
          />
        );
      case "routines":
        return (
          <GymFoundationPage
            ctx={ctx}
            sectionTitle="Programlar"
            sectionDesc="Adım 3'te hazır şablonlar (PPL, Upper/Lower, Full Body, 5×5) ve rutin düzenleyici eklenecek."
          />
        );
      case "exercises":
        return <GymExercisesPage />;
      case "history":
        return (
          <GymFoundationPage
            ctx={ctx}
            sectionTitle="Geçmiş & Vücut"
            sectionDesc="Adım 5'te antrenman günlüğü, 1RM gelişimi ve vücut ağırlığı takibi eklenecek."
          />
        );
      case "dashboard":
      default:
        return (
          <GymFoundationPage
            ctx={ctx}
            sectionTitle="Spor Stüdyosu"
            sectionDesc="Adım 1 altyapısı hazır: 6.554 Türkçe egzersiz kataloğu, yerel .mp4 video köprüsü ve Firebase eşitleme."
          />
        );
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
