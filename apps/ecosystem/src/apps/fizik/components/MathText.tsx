import { createContext, useContext, type ReactNode } from "react";
import {
  MathExpression,
  RichText,
  type MathGlossaryEntry
} from "@malik/ui";
import type { FizikTopic } from "../types";
import { getTopicAllBlocks } from "../store";

const MathGlossaryContext = createContext<MathGlossaryEntry[] | undefined>(undefined);

export function MathGlossaryProvider({
  entries,
  children
}: {
  entries: MathGlossaryEntry[];
  children: ReactNode;
}) {
  return (
    <MathGlossaryContext.Provider value={entries}>
      {children}
    </MathGlossaryContext.Provider>
  );
}

/**
 * Extracts a merged glossary from a topic's explicit glossary, formulas, and formula block variables
 * so every matching LaTeX symbol/equation on the page automatically displays its meaning on hover.
 */
export function buildTopicGlossary(topic?: FizikTopic): MathGlossaryEntry[] {
  if (!topic) return [];
  const entries: MathGlossaryEntry[] = [];

  if (topic.glossary) {
    entries.push(...topic.glossary);
  }

  for (const block of getTopicAllBlocks(topic)) {
    if (block.type === "formula") {
      if (block.intuition) {
        entries.push({
          symbol: block.latex,
          label: block.title,
          meaning: block.intuition
        });
      }
      if (block.variables) {
        for (const v of block.variables) {
          entries.push({
            symbol: v.symbol,
            meaning: v.meaning,
            unit: v.unit
          });
        }
      }
    }
  }

  if (topic.formulas) {
    for (const f of topic.formulas) {
      entries.push({
        symbol: f.latex,
        label: f.name,
        meaning: f.meaning
      });
      if (f.variables) {
        for (const v of f.variables) {
          entries.push({
            symbol: v.symbol,
            meaning: v.meaning,
            unit: v.unit
          });
        }
      }
    }
  }

  return entries;
}

export function MathBlock({
  latex,
  label,
  meaning,
  unit,
  copyable = false,
  className
}: {
  latex: string;
  label?: string;
  meaning?: string;
  unit?: string;
  copyable?: boolean;
  className?: string;
}) {
  const glossary = useContext(MathGlossaryContext);
  return (
    <MathExpression
      latex={latex}
      display
      label={label}
      meaning={meaning}
      unit={unit}
      copyable={copyable}
      glossary={glossary}
      className={className}
    />
  );
}

export function MathText({
  text,
  mathVariant = "inline",
  className
}: {
  text: string;
  mathVariant?: "inline" | "pill";
  className?: string;
}) {
  const glossary = useContext(MathGlossaryContext);
  return (
    <RichText
      text={text}
      glossary={glossary}
      mathVariant={mathVariant}
      className={className}
    />
  );
}
