import { ENGINES_META, ENGINES_QUESTIONS, ENGINES_SECTIONS } from "./enginesUnit";
import { ETHICS_META, ETHICS_QUESTIONS, ETHICS_SECTIONS } from "./ethicsUnit";
import type { AeroQuestion, AeroSection } from "../types";

export interface AeroUnitDefinition {
  id: "engines" | "ethics";
  number: number;
  title: string;
  shortTitle: string;
  englishTitle: string;
  description: string;
  sections: AeroSection[];
  questions: AeroQuestion[];
}

export const AERO_UNITS: AeroUnitDefinition[] = [
  {
    id: "engines",
    number: ENGINES_META.unitNumber,
    title: ENGINES_META.unitTitle,
    shortTitle: "Bölüm 7: Engines",
    englishTitle: "Aircraft Propulsion & Engines",
    description: "Pistonlu, Turbofan, Turboprop, Ramjet, Roket ve VTOL konu anlatımı",
    sections: ENGINES_SECTIONS,
    questions: ENGINES_QUESTIONS
  },
  {
    id: "ethics",
    number: ETHICS_META.unitNumber,
    title: `${ETHICS_META.unitTitle} (Mühendislik Etiği)`,
    shortTitle: "Bölüm 8: Ethics",
    englishTitle: "Engineering & Aviation Ethics",
    description: ETHICS_META.unitSubtitle,
    sections: ETHICS_SECTIONS,
    questions: ETHICS_QUESTIONS
  }
];

export const ALL_AERO_SECTIONS: AeroSection[] = AERO_UNITS.flatMap((u) => u.sections);
export const ALL_AERO_QUESTIONS: AeroQuestion[] = AERO_UNITS.flatMap((u) => u.questions);

export function getAeroUnit(unitId?: string): AeroUnitDefinition {
  return AERO_UNITS.find((u) => u.id === unitId) ?? AERO_UNITS[0]!;
}

export function getUnitBySectionId(sectionId: string): AeroUnitDefinition {
  return (
    AERO_UNITS.find((u) => u.sections.some((s) => s.id === sectionId)) ?? AERO_UNITS[0]!
  );
}
