import { lazy, useMemo } from "react";
import { BookOpen, CheckCircle2, HelpCircle, Home, Sigma } from "lucide-react";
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
        icon: <Home size={16} strokeWidth={1.7} className="nav-icon" />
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
        icon: <HelpCircle size={16} strokeWidth={1.7} className="nav-icon" />
      },
      {
        id: "formulas",
        label: "Formüller & SM-2",
        description: "Aranabilir formül ve birim tablosu ile aralıklı tekrar kartları",
        icon: <Sigma size={16} strokeWidth={1.7} className="nav-icon" />
      }
    ]
  }
];

function TopicIcon({ completed }: { completed: boolean }) {
  if (completed) {
    return <CheckCircle2 size={16} strokeWidth={1.75} className="nav-icon" />;
  }
  return <BookOpen size={16} strokeWidth={1.7} className="nav-icon" />;
}

function useFizikNavSections(): EcosystemNavSection[] {
  const { index, topics, progress } = useFizikStore();

  return useMemo(() => {
    const groups = getGroupedUnits(index, topics).filter((u) => u.topicIds.length > 0);
    const allSingleTopicUnits = groups.length > 0 && groups.every((u) => u.topicIds.length === 1);

    if (allSingleTopicUnits) {
      const flatTopics = groups
        .flatMap((u) => u.topicIds)
        .map((tid) => topics[tid])
        .filter((t): t is NonNullable<typeof t> => Boolean(t))
        .map((t) => ({
          id: `topic:${t.id}`,
          label: t.title,
          description: t.summary.replace(/\$+/g, ""),
          icon: <TopicIcon completed={isTopicCompleted(t, progress)} />
        }));

      return [
        BASE_NAV_SECTIONS[0]!,
        BASE_NAV_SECTIONS[1]!,
        {
          id: "topics",
          label: "KONULAR",
          items: flatTopics
        }
      ];
    }

    const unitSections: EcosystemNavSection[] = groups.map((unit) => ({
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
