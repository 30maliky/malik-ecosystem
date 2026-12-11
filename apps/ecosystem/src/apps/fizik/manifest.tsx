import { lazy, useMemo } from "react";
import type { EcosystemAppDefinition, EcosystemNavSection } from "../../core/types";
import { FizikLogo } from "./logo";
import { getGroupedUnits, isTopicCompleted, useFizikStore } from "./store";
import "./fizik.css";

const loadDashboardPage = () => import("./pages/DashboardPage");
const loadStudyPage = () => import("./pages/StudyPage");
const loadQuestionsPage = () => import("./pages/QuestionsPage");
const loadFormulasPage = () => import("./pages/FormulasPage");

const DashboardPage = lazy(async () => ({ default: (await loadDashboardPage()).DashboardPage }));
const StudyPage = lazy(async () => ({ default: (await loadStudyPage()).StudyPage }));
const QuestionsPage = lazy(async () => ({ default: (await loadQuestionsPage()).QuestionsPage }));
const FormulasPage = lazy(async () => ({ default: (await loadFormulasPage()).FormulasPage }));

const BASE_NAV_SECTIONS: EcosystemNavSection[] = [
  {
    id: "general",
    label: "GENEL",
    items: [
      {
        id: "dashboard",
        label: "Genel Bakış",
        description: "Ünite ilerlemesi, canlı senkron durumu ve zayıf soru tipleri",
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
    id: "practice",
    label: "PRATİK",
    items: [
      {
        id: "questions",
        label: "Soru Atölyesi",
        description: "Konu bazlı tüm soru tipleri, kademeli ipuçları ve adım adım KaTeX çözümler",
        icon: (
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" className="nav-icon">
            <circle cx="10" cy="10" r="7" />
            <path d="M8.2 7.8a2 2 0 113.4 1.4c-.7.6-1.6 1-1.6 2.1M10 14h.01" strokeLinecap="round" />
          </svg>
        )
      },
      {
        id: "formulas",
        label: "Formüller & SM-2",
        description: "Aranabilir formül ve birim tablosu ile aralıklı tekrar kartları",
        icon: (
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" className="nav-icon">
            <path d="M5 4.5h10M5 15.5h10M6.5 4.5l4.2 5.5-4.2 5.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )
      }
    ]
  }
];

function TopicIcon({ completed }: { completed: boolean }) {
  if (completed) {
    return (
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" className="nav-icon">
        <circle cx="10" cy="10" r="6.8" />
        <path d="M7.2 10.2l1.9 1.9 3.8-4.1" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" className="nav-icon">
      <path d="M4.5 4h9.5a2 2 0 012 2v10H6.5a2 2 0 00-2 2V4z" strokeLinejoin="round" />
      <path d="M4.5 16a2 2 0 012-2H16" strokeLinecap="round" />
    </svg>
  );
}

function useFizikNavSections(): EcosystemNavSection[] {
  const { index, topics, progress } = useFizikStore();

  return useMemo(() => {
    const groups = getGroupedUnits(index, topics);
    const unitSections: EcosystemNavSection[] = groups
      .filter((u) => u.topicIds.length > 0)
      .map((unit) => ({
        id: `unit:${unit.id}`,
        label: unit.id === "__orphans__" ? "KONULAR" : `ÜNİTE ${unit.number} · ${unit.title.toUpperCase()}`,
        items: unit.topicIds
          .map((tid) => topics[tid])
          .filter((t): t is NonNullable<typeof t> => Boolean(t))
          .map((t) => ({
            id: `topic:${t.id}`,
            label: t.title,
            description: t.summary.replace(/\$+/g, ""),
            icon: <TopicIcon completed={isTopicCompleted(t, progress)} />
          }))
      }));

    return [BASE_NAV_SECTIONS[0]!, BASE_NAV_SECTIONS[1]!, ...unitSections];
  }, [index, topics, progress]);
}

const fizikApp: EcosystemAppDefinition = {
  id: "fizik",
  name: "Fizik Stüdyosu",
  subtitle: "PHYS 121",
  description: "Antigravity ile canlı senkronize konu anlatımı, etkileşimli animasyonlar, KaTeX formüller ve soru atölyesi",
  order: 2,
  searchPlaceholder: "Konu veya sayfa ara...",
  icon: <FizikLogo size={18} />,
  defaultRoute: "dashboard",
  navSections: BASE_NAV_SECTIONS,
  useNavSections: useFizikNavSections,
  preloadPages() {
    void Promise.allSettled([
      loadDashboardPage(),
      loadStudyPage(),
      loadQuestionsPage(),
      loadFormulasPage()
    ]);
  },
  renderPage(routeId, ctx) {
    if (routeId.startsWith("topic:")) {
      return <StudyPage ctx={ctx} topicId={routeId.slice(6)} />;
    }
    switch (routeId) {
      case "questions":
        return <QuestionsPage ctx={ctx} />;
      case "formulas":
        return <FormulasPage />;
      case "dashboard":
      default:
        return <DashboardPage ctx={ctx} />;
    }
  }
};

export default fizikApp;
