import { lazy } from "react";
import {
  BookOpen,
  Cog,
  Home,
  Layers,
  List,
  MessageSquare,
  Mic,
  PenTool,
  SlidersHorizontal
} from "lucide-react";
import type { EcosystemAppDefinition } from "../../core/types";
import { FarscaLogo } from "./logo";
import "./farsca.css";

const loadDashboardPage = () => import("./pages/DashboardPage");
const loadLessonsPage = () => import("./pages/LessonsPage");
const loadAlphabetPage = () => import("./pages/AlphabetPage");
const loadVocabPage = () => import("./pages/VocabPage");
const loadPracticePage = () => import("./pages/PracticePage");
const loadReaderPage = () => import("./pages/ReaderPage");
const loadVerbsPage = () => import("./pages/VerbsPage");
const loadSpeakingPage = () => import("./pages/SpeakingPage");
const loadFarscaSettingsPage = () => import("./pages/FarscaSettingsPage");

const DashboardPage = lazy(async () => ({ default: (await loadDashboardPage()).DashboardPage }));
const LessonsPage = lazy(async () => ({ default: (await loadLessonsPage()).LessonsPage }));
const AlphabetPage = lazy(async () => ({ default: (await loadAlphabetPage()).AlphabetPage }));
const VocabPage = lazy(async () => ({ default: (await loadVocabPage()).VocabPage }));
const PracticePage = lazy(async () => ({ default: (await loadPracticePage()).PracticePage }));
const ReaderPage = lazy(async () => ({ default: (await loadReaderPage()).ReaderPage }));
const VerbsPage = lazy(async () => ({ default: (await loadVerbsPage()).VerbsPage }));
const SpeakingPage = lazy(async () => ({ default: (await loadSpeakingPage()).SpeakingPage }));
const FarscaSettingsPage = lazy(async () => ({ default: (await loadFarscaSettingsPage()).FarscaSettingsPage }));

const farscaApp: EcosystemAppDefinition = {
  id: "farsca",
  name: "Farsça Stüdyosu",
  subtitle: "Dil Öğrenme",
  description: "32 harf, SM-2 aralıklı tekrar, etkileşimli diyaloglar, fiil makinesi ve İran Farsçası ses stüdyosu",
  order: 1,
  searchPlaceholder: "Sayfa ara...",
  icon: <FarscaLogo size={18} />,
  defaultRoute: "dashboard",
  navSections: [
    {
      id: "general",
      label: "GENEL",
      items: [
        {
          id: "dashboard",
          label: "Genel Bakış",
          description: "İlerlemen, tekrar bekleyen kartların ve zayıf noktaların",
          icon: <Home size={16} strokeWidth={1.7} className="nav-icon" />
        }
      ]
    },
    {
      id: "learn",
      label: "ÖĞRENME",
      items: [
        {
          id: "lessons",
          label: "Ders Defteri",
          description: "Birbiriyle bağlantılı dersler, dilbilgisi kuralları ve kelimeler",
          icon: <BookOpen size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "alphabet",
          label: "Harf & Yazım",
          description: "32 harflik Fars alfabesi, 4 yazılış formu ve çizim tahtası",
          icon: <PenTool size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "vocab",
          label: "Sözlük",
          description: "Öğrendiğin tüm Farsça kelimeler, kategoriler ve SM-2 durumu",
          icon: <List size={16} strokeWidth={1.7} className="nav-icon" />
        }
      ]
    },
    {
      id: "practice",
      label: "PRATİK",
      items: [
        {
          id: "srs",
          label: "Alıştırmalar",
          description: "SM-2 akıllı tekrar kartları ve 6 etkileşimli test modu",
          icon: <Layers size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "reader",
          label: "Okuma & Diyalog",
          description: "Tıklanabilir kelimeler ve sesli mini Farsça diyaloglar",
          icon: <MessageSquare size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "verbs",
          label: "Fiil Makinesi",
          description: "Kitap dili ve günlük konuşma karşılaştırmalı fiil çekimleri",
          icon: <Cog size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "speaking",
          label: "Konuşma Stüdyosu",
          description: "Orijinal telaffuzu dinle, sesini kaydet, kıyasla ve fa-IR ile test et",
          icon: <Mic size={16} strokeWidth={1.7} className="nav-icon" />
        }
      ]
    },
    {
      id: "studio",
      label: "STÜDYO",
      items: [
        {
          id: "studio-settings",
          label: "Stüdyo Ayarları",
          description: "Farsça yazı boyutu, Dilara/Farid sesi, hız ve ilerleme yedeği",
          icon: <SlidersHorizontal size={16} strokeWidth={1.7} className="nav-icon" />
        }
      ]
    }
  ],
  preloadPages() {
    void Promise.allSettled([
      loadDashboardPage(),
      loadLessonsPage(),
      loadAlphabetPage(),
      loadVocabPage(),
      loadPracticePage(),
      loadReaderPage(),
      loadVerbsPage(),
      loadSpeakingPage(),
      loadFarscaSettingsPage()
    ]);
  },
  renderPage(routeId, ctx) {
    switch (routeId) {
      case "lessons":
        return <LessonsPage ctx={ctx} />;
      case "alphabet":
        return <AlphabetPage />;
      case "vocab":
        return <VocabPage ctx={ctx} />;
      case "srs":
        return <PracticePage />;
      case "reader":
        return <ReaderPage />;
      case "verbs":
        return <VerbsPage />;
      case "speaking":
        return <SpeakingPage />;
      case "studio-settings":
        return <FarscaSettingsPage ctx={ctx} />;
      case "dashboard":
      default:
        return <DashboardPage ctx={ctx} />;
    }
  }
};

export default farscaApp;
