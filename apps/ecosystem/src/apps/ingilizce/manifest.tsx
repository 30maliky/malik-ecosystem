import { lazy } from "react";
import { Home, Layers, List, Zap } from "lucide-react";
import type { EcosystemAppDefinition, EcosystemNavSection } from "../../core/types";
import { EngLogo } from "./logo";
import "./ingilizce.css";

const loadDashboardPage = () => import("./pages/DashboardPage");
const loadFlashcardsPage = () => import("./pages/FlashcardsPage");
const loadPracticePage = () => import("./pages/PracticePage");
const loadWordsPage = () => import("./pages/WordsPage");

const DashboardPage = lazy(async () => ({ default: (await loadDashboardPage()).DashboardPage }));
const FlashcardsPage = lazy(async () => ({ default: (await loadFlashcardsPage()).FlashcardsPage }));
const PracticePage = lazy(async () => ({ default: (await loadPracticePage()).PracticePage }));
const WordsPage = lazy(async () => ({ default: (await loadWordsPage()).WordsPage }));

const NAV_SECTIONS: EcosystemNavSection[] = [
  {
    id: "general",
    label: "GENEL",
    items: [
      {
        id: "dashboard",
        label: "Genel Bakış",
        description: "Günlük hedef, seri, SM-2 bekleyen kartlar ve zayıf kelimeler",
        icon: <Home size={16} strokeWidth={1.7} className="nav-icon" />
      }
    ]
  },
  {
    id: "practice",
    label: "TEKRAR & ALIŞTIRMA",
    items: [
      {
        id: "flashcards",
        label: "SM-2 Kart Tekrarı",
        description: "Aralıklı tekrar kartları, IPA telaffuz ve klavye kısayolları",
        icon: <Layers size={16} strokeWidth={1.7} className="nav-icon" />
      },
      {
        id: "practice",
        label: "Alıştırma Atölyesi",
        description: "EN↔TR test, boşluk doldurma (Cloze), yazarak hatırlama ve hızlı eşleştirme",
        icon: <Zap size={16} strokeWidth={1.7} className="nav-icon" />
      }
    ]
  },
  {
    id: "bank",
    label: "KELİME BANKASI",
    items: [
      {
        id: "words",
        label: "Kelime Bankası",
        description: "B1–C1 kelimeler, sesli telaffuz ve kendi kelimelerini ekleme",
        icon: <List size={16} strokeWidth={1.7} className="nav-icon" />
      }
    ]
  }
];

const ingilizceApp: EcosystemAppDefinition = {
  id: "ingilizce",
  name: "İngilizce Stüdyosu",
  subtitle: "Kelime & Alıştırma",
  description:
    "SM-2 aralıklı kelime tekrarı, 5 aktif alıştırma modu, telaffuz ve kişisel kelime bankası",
  order: 4,
  searchPlaceholder: "Kelime veya alıştırma ara...",
  icon: <EngLogo size={18} />,
  defaultRoute: "dashboard",
  navSections: NAV_SECTIONS,
  preloadPages() {
    void Promise.allSettled([
      loadDashboardPage(),
      loadFlashcardsPage(),
      loadPracticePage(),
      loadWordsPage()
    ]);
  },
  renderPage(routeId, ctx) {
    switch (routeId) {
      case "flashcards":
        return <FlashcardsPage />;
      case "practice":
        return <PracticePage />;
      case "words":
        return <WordsPage />;
      case "dashboard":
      default:
        return <DashboardPage ctx={ctx} />;
    }
  }
};

export default ingilizceApp;
