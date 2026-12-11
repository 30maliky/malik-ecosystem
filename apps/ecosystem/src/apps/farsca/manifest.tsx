import { lazy } from "react";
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
          icon: (
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" className="nav-icon">
              <path
                d="M3.5 9.2L10 3.8l6.5 5.4v6.8a1 1 0 01-1 1h-3.8v-4.4a1 1 0 00-1-1H9.3a1 1 0 00-1 1V17H4.5a1 1 0 01-1-1V9.2z"
                strokeLinejoin="round"
              />
            </svg>
          )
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
          icon: (
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" className="nav-icon">
              <path d="M4.5 4h9.5a2 2 0 012 2v10H6.5a2 2 0 00-2 2V4z" strokeLinejoin="round" />
              <path d="M4.5 16a2 2 0 012-2H16" strokeLinecap="round" />
            </svg>
          )
        },
        {
          id: "alphabet",
          label: "Harf & Yazım",
          description: "32 harflik Fars alfabesi, 4 yazılış formu ve çizim tahtası",
          icon: (
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" className="nav-icon">
              <path d="M13.8 3.6l2.6 2.6-8.6 8.6-3.6 1 1-3.6 8.6-8.6z" strokeLinejoin="round" />
            </svg>
          )
        },
        {
          id: "vocab",
          label: "Sözlük",
          description: "Öğrendiğin tüm Farsça kelimeler, kategoriler ve SM-2 durumu",
          icon: (
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" className="nav-icon">
              <path d="M4 5.5h12M4 10h12M4 14.5h8" strokeLinecap="round" />
            </svg>
          )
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
          icon: (
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" className="nav-icon">
              <path d="M10 3.5l7 3.8-7 3.8-7-3.8 7-3.8z" strokeLinejoin="round" />
              <path d="M3 10.6l7 3.8 7-3.8M3 13.8l7 3.8 7-3.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )
        },
        {
          id: "reader",
          label: "Okuma & Diyalog",
          description: "Tıklanabilir kelimeler ve sesli mini Farsça diyaloglar",
          icon: (
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" className="nav-icon">
              <path d="M4 5a1.5 1.5 0 011.5-1.5h9A1.5 1.5 0 0116 5v7a1.5 1.5 0 01-1.5 1.5H9l-3.5 3v-3H5.5A1.5 1.5 0 014 12V5z" strokeLinejoin="round" />
            </svg>
          )
        },
        {
          id: "verbs",
          label: "Fiil Makinesi",
          description: "Kitap dili ve günlük konuşma karşılaştırmalı fiil çekimleri",
          icon: (
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" className="nav-icon">
              <circle cx="10" cy="10" r="3" />
              <path d="M10 3.5v2M10 14.5v2M3.5 10h2M14.5 10h2M5.4 5.4l1.4 1.4M13.2 13.2l1.4 1.4M14.6 5.4l-1.4 1.4M6.8 13.2l-1.4 1.4" strokeLinecap="round" />
            </svg>
          )
        },
        {
          id: "speaking",
          label: "Konuşma Stüdyosu",
          description: "Orijinal telaffuzu dinle, sesini kaydet, kıyasla ve fa-IR ile test et",
          icon: (
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" className="nav-icon">
              <rect x="7" y="3" width="6" height="9" rx="3" />
              <path d="M4.5 9.8a5.5 5.5 0 0011 0M10 15.3V18M7.5 18h5" strokeLinecap="round" />
            </svg>
          )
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
          icon: (
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" className="nav-icon">
              <path d="M4 6h12M4 14h12" strokeLinecap="round" />
              <circle cx="8" cy="6" r="2" />
              <circle cx="13" cy="14" r="2" />
            </svg>
          )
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
