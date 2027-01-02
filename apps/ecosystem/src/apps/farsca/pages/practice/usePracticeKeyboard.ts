import { useEffect } from "react";
import { farscaActions } from "../../store";
import type { Quality } from "./logic";
import type { ActiveQuiz, QueuedCard } from "./types";

export interface UsePracticeKeyboardOptions {
  mode: "lobby" | "session" | "quiz";
  currentCard: QueuedCard | undefined;
  revealed: boolean;
  canUndo: boolean;
  quiz: ActiveQuiz | null;
  onEscapeSession: () => void;
  onEscapeQuiz: () => void;
  onUndo: () => void;
  onReveal: () => void;
  onRate: (quality: Quality) => void;
  onPopBuilderTile: () => void;
  onBuilderCheck: () => void;
  onChoicePick: (optionId: string) => void;
  onNextQuestion: () => void;
}

/**
 * SRS oturumu ve etkileşimli test sırasında yalnızca bu ekrana özgü yerel
 * klavye kısayollarını yönetir (Space, 1–4, R, Z, Enter, Backspace, Esc).
 */
export function usePracticeKeyboard({
  mode,
  currentCard,
  revealed,
  canUndo,
  quiz,
  onEscapeSession,
  onEscapeQuiz,
  onUndo,
  onReveal,
  onRate,
  onPopBuilderTile,
  onBuilderCheck,
  onChoicePick,
  onNextQuestion
}: UsePracticeKeyboardOptions) {
  useEffect(() => {
    if (mode === "lobby") return;
    document.documentElement.dataset.studySession = "true";
    return () => {
      delete document.documentElement.dataset.studySession;
    };
  }, [mode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (
        document.documentElement.dataset.overlayLock === "true" ||
        document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]')
      ) {
        return;
      }
      const tag = (document.activeElement?.tagName || "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key === "Escape" && mode !== "lobby") {
        e.preventDefault();
        if (mode === "session") {
          onEscapeSession();
        } else if (mode === "quiz" && quiz) {
          onEscapeQuiz();
        }
        return;
      }

      const lowerKey = e.key.toLowerCase();

      if (mode === "session") {
        if (lowerKey === "z" && canUndo) {
          e.preventDefault();
          onUndo();
          return;
        }
        if (!currentCard) return;
        if (e.code === "Space" || e.key === " ") {
          e.preventDefault();
          if (!revealed) onReveal();
        } else if (lowerKey === "r") {
          farscaActions.speakToggle(currentCard.speakText || currentCard.front);
        } else if (revealed && ["1", "2", "3", "4"].includes(e.key)) {
          onRate(Number(e.key) as Quality);
        }
        return;
      }

      if (mode === "quiz" && quiz && !quiz.finished) {
        const q = quiz.questions[quiz.index];
        if (!q) return;
        if (lowerKey === "r") {
          farscaActions.speakToggle(q.speakText);
          return;
        }
        if (q.kind === "builder") {
          if (!q.checked && e.key === "Backspace" && q.picked.length > 0) {
            e.preventDefault();
            onPopBuilderTile();
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (!q.checked) onBuilderCheck();
            else onNextQuestion();
          }
        } else {
          if (!quiz.answeredId && ["1", "2", "3", "4"].includes(e.key)) {
            const opt = q.options[Number(e.key) - 1];
            if (opt) {
              e.preventDefault();
              onChoicePick(opt.id);
            }
          } else if (quiz.answeredId && (e.key === "Enter" || e.code === "Space")) {
            e.preventDefault();
            onNextQuestion();
          }
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    mode,
    canUndo,
    onUndo,
    currentCard,
    revealed,
    onReveal,
    onRate,
    quiz,
    onEscapeSession,
    onEscapeQuiz,
    onPopBuilderTile,
    onBuilderCheck,
    onChoicePick,
    onNextQuestion
  ]);
}
