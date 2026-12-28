import { lazy } from "react";
import { BookOpen, Calculator, ListChecks } from "lucide-react";
import type { EcosystemAppDefinition } from "../../core/types";

const importQuestionsPage = () => import("./pages/QuestionsPage");
const importFormulaGuidePage = () => import("./pages/FormulaGuidePage");
const importMathSettingsPage = () => import("./pages/MathSettingsPage");

const QuestionsPage = lazy(() =>
  importQuestionsPage().then((m) => ({ default: m.QuestionsPage }))
);
const FormulaGuidePage = lazy(() =>
  importFormulaGuidePage().then((m) => ({ default: m.FormulaGuidePage }))
);
const MathSettingsPage = lazy(() =>
  importMathSettingsPage().then((m) => ({ default: m.MathSettingsPage }))
);

const math101App: EcosystemAppDefinition = {
  id: "math101",
  kind: "page",
  name: "MATH 101",
  subtitle: "Final Çalışma Masası",
  description: "118 final & alıştırma sorusu, odak modu ve interaktif görsel formül rehberi",
  order: 2.5,
  icon: <Calculator size={17} strokeWidth={1.75} />,
  defaultRoute: "questions",
  searchPlaceholder: "MATH 101 içinde ara...",
  navSections: [
    {
      id: "study",
      label: "ÇALIŞMA",
      items: [
        {
          id: "questions",
          label: "Soru Bankası (118)",
          description: "12 bölüm, finaller, odak modu ve ilerleme takibi",
          icon: <ListChecks size={16} strokeWidth={1.75} />
        },
        {
          id: "formulas",
          label: "Formül Rehberi",
          description: "Sin–Cos çarkı, Sihirli Üçgenler, 3 Kardeş ve LAPTE",
          icon: <BookOpen size={16} strokeWidth={1.75} />
        }
      ]
    }
  ],
  preloadPages() {
    void importQuestionsPage();
    void importFormulaGuidePage();
  },
  renderPage(routeId, ctx) {
    if (routeId === "formulas") {
      return <FormulaGuidePage />;
    }
    return <QuestionsPage onOpenFormulas={() => ctx.navigate("formulas")} />;
  },
  renderSettingsPage() {
    return <MathSettingsPage />;
  }
};

export default math101App;
