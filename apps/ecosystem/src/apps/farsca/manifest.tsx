import { lazy } from "react";
import {
  Cog,
  Home,
  Layers,
  List,
  MessageSquare,
  Mic,
  PenTool
} from "lucide-react";
import type { EcosystemAppDefinition } from "../../core/types";
import { FarscaLogo } from "./logo";
import { FarscaSettingsPage } from "./pages/FarscaSettingsPage";
import "@fontsource-variable/vazirmatn";
import "./farsca.css";

const loadDashboardPage = () => import("./pages/DashboardPage");
const loadAlphabetPage = () => import("./pages/AlphabetPage");
const loadVocabPage = () => import("./pages/VocabPage");
const loadPracticePage = () => import("./pages/PracticePage");
const loadReaderPage = () => import("./pages/ReaderPage");
const loadVerbsPage = () => import("./pages/VerbsPage");
const loadSpeakingPage = () => import("./pages/SpeakingPage");

const DashboardPage = lazy(async () => ({ default: (await loadDashboardPage()).DashboardPage }));
const AlphabetPage = lazy(async () => ({ default: (await loadAlphabetPage()).AlphabetPage }));
const VocabPage = lazy(async () => ({ default: (await loadVocabPage()).VocabPage }));
const PracticePage = lazy(async () => ({ default: (await loadPracticePage()).PracticePage }));
const ReaderPage = lazy(async () => ({ default: (await loadReaderPage()).ReaderPage }));
const VerbsPage = lazy(async () => ({ default: (await loadVerbsPage()).VerbsPage }));
const SpeakingPage = lazy(async () => ({ default: (await loadSpeakingPage()).SpeakingPage }));

const farscaApp: EcosystemAppDefinition = {
  id: "farsca",
  name: "Farsça Stüdyosu",
  subtitle: "Kelime & Pratik",
  description: "Yapay zeka destekli kişisel sözlük, SM-2 aralıklı tekrar, 32 harf yazım tahtası, diyaloglar ve İran Farsçası ses stüdyosu",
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
          description: "Tekrar bekleyen kartların, günün kelimesi ve zayıf noktaların",
          icon: <Home size={16} strokeWidth={1.7} className="nav-icon" />
        }
      ]
    },
    {
      id: "learn",
      label: "TEMEL",
      items: [
        {
          id: "vocab",
          label: "Sözlük",
          description: "Yapay zeka ile eklediğin kişisel Farsça kelimeler, seviye, tür ve SM-2 durumu",
          icon: <List size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "alphabet",
          label: "Harf & Yazım",
          description: "32 harflik Fars alfabesi, 4 yazılış formu ve çizim tahtası",
          icon: <PenTool size={16} strokeWidth={1.7} className="nav-icon" />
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
          description: "SM-2 akıllı tekrar kartları ve etkileşimli test modları",
          icon: <Layers size={16} strokeWidth={1.7} className="nav-icon" />
        },
        {
          id: "reader",
          label: "Okuma & Diyalog",
          description: "Kendi kelimelerinden AI ile üretilen sesli Farsça diyaloglar",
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
    }
  ],
  preloadPages() {
    void Promise.allSettled([
      loadDashboardPage(),
      loadAlphabetPage(),
      loadVocabPage(),
      loadPracticePage(),
      loadReaderPage(),
      loadVerbsPage(),
      loadSpeakingPage()
    ]);
  },
  renderSettingsPage(ctx) {
    return <FarscaSettingsPage ctx={ctx} />;
  },
  renderPage(routeId, ctx) {
    switch (routeId) {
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
      default:
        return <DashboardPage ctx={ctx} />;
    }
  }
};

export default farscaApp;
