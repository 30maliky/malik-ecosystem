import { useMemo, useState } from "react";
import { CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { Badge, Button, PageHeader, SectionCard, SegmentedControl } from "@malik/ui";
import { ENGINES_QUESTIONS, ENGINES_SECTIONS } from "../data/enginesUnit";
import { aeroActions, useAeroStore } from "../store";

type FilterMode = "all" | "wrong" | "unanswered";

export function QuestionsPage() {
  const { progress } = useAeroStore();
  const [filter, setFilter] = useState<FilterMode>("all");

  const sectionMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of ENGINES_SECTIONS) map.set(s.id, `${s.number} · ${s.title}`);
    return map;
  }, []);

  const filteredQuestions = useMemo(() => {
    return ENGINES_QUESTIONS.filter((q) => {
      const status = progress.questionStatus[q.id];
      if (filter === "wrong") return status === "wrong";
      if (filter === "unanswered") return !status;
      return true;
    });
  }, [filter, progress.questionStatus]);

  const correctCount = Object.values(progress.questionStatus).filter((s) => s === "correct").length;
  const wrongCount = Object.values(progress.questionStatus).filter((s) => s === "wrong").length;

  return (
    <div className="aero-page">
      <PageHeader
        kicker="AERO 101 · BÖLÜM 7 ENGINES"
        title="Soru Atölyesi"
        description="5 sınav soru tipini (İstasyon Profili, Karşılaştırma, Sayısal Oran, Mekanizma Tuzağı ve Görev–Motor Seçimi) kapsayan çözümlü testler."
        badges={
          <>
            <Badge variant="accent">Doğru: {correctCount}/{ENGINES_QUESTIONS.length}</Badge>
            {wrongCount > 0 && <Badge variant="danger">Tekrar: {wrongCount}</Badge>}
          </>
        }
        actions={
          <SegmentedControl
            value={filter}
            onChange={(val) => setFilter(val as FilterMode)}
            options={[
              { value: "all", label: `Tümü (${ENGINES_QUESTIONS.length})` },
              { value: "wrong", label: `Yanlışlarım (${wrongCount})` },
              { value: "unanswered", label: "Çözülmemiş" }
            ]}
          />
        }
      />

      {filteredQuestions.length === 0 ? (
        <SectionCard
          empty
          emptyTitle="Bu filtrede soru yok"
          emptyDescription={
            filter === "wrong"
              ? "Harika! Yanlış işaretlediğin soru bulunmuyor."
              : "Tüm soruları çözdün."
          }
        />
      ) : (
        <div className="aero-quiz-list">
          {filteredQuestions.map((q, idx) => {
            const chosen = progress.questionAnswers[q.id];
            const status = progress.questionStatus[q.id];
            const answered = chosen !== undefined;

            return (
              <SectionCard
                key={q.id}
                title={`Soru ${idx + 1} · ${q.questionType}`}
                description={sectionMap.get(q.sectionId) ?? ""}
                action={
                  <div className="aero-quiz-badges">
                    <Badge variant={q.difficulty === "sınav" ? "accent" : "neutral"}>
                      {q.difficulty}
                    </Badge>
                    {answered && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => aeroActions.resetQuestion(q.id)}
                      >
                        <RotateCcw size={13} strokeWidth={1.75} />
                        Tekrar Dene
                      </Button>
                    )}
                  </div>
                }
              >
                <p className="aero-quiz-prompt">{q.prompt}</p>

                <div className="aero-quiz-options">
                  {q.options.map((opt, optIdx) => {
                    const isSelected = chosen === optIdx;
                    const isCorrectOpt = optIdx === q.correctIndex;
                    let cls = "aero-quiz-option";
                    if (answered) {
                      if (isCorrectOpt) cls += " is-correct";
                      else if (isSelected) cls += " is-wrong";
                    }
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        className={cls}
                        disabled={answered}
                        onClick={() => aeroActions.answerQuestion(q.id, optIdx)}
                      >
                        <span className="aero-option-letter">
                          {String.fromCharCode(65 + optIdx)}
                        </span>
                        <span className="aero-option-text">{opt}</span>
                        {answered && isCorrectOpt && (
                          <CheckCircle2 size={16} className="aero-opt-icon is-ok" />
                        )}
                        {answered && isSelected && !isCorrectOpt && (
                          <XCircle size={16} className="aero-opt-icon is-bad" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {answered && (
                  <div className={`aero-quiz-explain ${status === "correct" ? "is-ok" : "is-bad"}`}>
                    <strong>{status === "correct" ? "Doğru · " : "Açıklama · "}</strong>
                    {q.explanation}
                  </div>
                )}
              </SectionCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
