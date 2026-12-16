import { lazy } from "react";
import { BookOpen, Box, HelpCircle, Home } from "lucide-react";
import type { EcosystemAppDefinition, EcosystemNavSection } from "../../core/types";
import { AeroLogo } from "./logo";
import "./aero101.css";

const loadDashboardPage = () => import("./pages/DashboardPage");
const loadEnginesStudyPage = () => import("./pages/EnginesStudyPage");
const loadEngineLabPage = () => import("./pages/EngineLabPage");
const loadQuestionsPage = () => import("./pages/QuestionsPage");

const DashboardPage = lazy(async () => ({ default: (await loadDashboardPage()).DashboardPage }));
const EnginesStudyPage = lazy(async () => ({
  default: (await loadEnginesStudyPage()).EnginesStudyPage
}));
const EngineLabPage = lazy(async () => ({ default: (await loadEngineLabPage()).EngineLabPage }));
const QuestionsPage = lazy(async () => ({ default: (await loadQuestionsPage()).QuestionsPage }));

const NAV_SECTIONS: EcosystemNavSection[] = [
  {
    id: "general",
    label: "GENEL",
    items: [
      {
        id: "dashboard",
        label: "Genel Bakış",
        description: "Bölüm 7: Engines ilerlemesi, 9 alt başlık haritası ve hızlı erişim",
        icon: <Home size={16} strokeWidth={1.7} className="nav-icon" />
      },
      {
        id: "lab",
        label: "3D Motor Laboratuvarı",
        description: "Three.js ile 6 gerçek zamanlı 3D uçak motoru kesiti ve istasyon profili",
        icon: <Box size={16} strokeWidth={1.7} className="nav-icon" />
      }
    ]
  },
  {
    id: "units",
    label: "ÜNİTELER",
    items: [
      {
        id: "study",
        label: "Bölüm 7: Engines",
        description: "L07-Engines.pdf (75 slayt) — Pistonlu, Turbofan, Ramjet, Roket ve VTOL",
        icon: <BookOpen size={16} strokeWidth={1.7} className="nav-icon" />
      }
    ]
  },
  {
    id: "practice",
    label: "PRATİK",
    items: [
      {
        id: "questions",
        label: "Soru Atölyesi",
        description: "Bölüm 7 sınav odaklı çoktan seçmeli sorular ve adım adım açıklamalar",
        icon: <HelpCircle size={16} strokeWidth={1.7} className="nav-icon" />
      }
    ]
  }
];

const aero101App: EcosystemAppDefinition = {
  id: "aero101",
  name: "AERO 101",
  subtitle: "Uçak Mühendisliğine Giriş",
  description:
    "Bölüm 7: Engines (Uçak Motorları) — Three.js 3D etkileşimli motor laboratuvarı, konu anlatımı ve soru atölyesi",
  order: 3,
  searchPlaceholder: "Motor, ünite veya sayfa ara...",
  icon: <AeroLogo size={18} />,
  defaultRoute: "dashboard",
  navSections: NAV_SECTIONS,
  preloadPages() {
    void Promise.allSettled([
      loadDashboardPage(),
      loadEnginesStudyPage(),
      loadQuestionsPage()
    ]);
  },
  renderPage(routeId, ctx) {
    switch (routeId) {
      case "study":
        return <EnginesStudyPage ctx={ctx} />;
      case "lab":
        return <EngineLabPage />;
      case "questions":
        return <QuestionsPage />;
      case "dashboard":
      default:
        return <DashboardPage ctx={ctx} />;
    }
  }
};

export default aero101App;
