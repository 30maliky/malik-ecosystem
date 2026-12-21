import { Badge, Button } from "@malik/ui";
import { ArrowLeftIcon } from "../../icons";

export interface QuizBarProps {
  modeLabel: string;
  score: number;
  index: number;
  totalQ: number;
  pct: number;
  onExit: () => void;
}

/** Etkileşimli test sırasında üstte duran ilerleme çubuğu (builder + seçmeli ortak). */
export function QuizBar({ modeLabel, score, index, totalQ, pct, onExit }: QuizBarProps) {
  return (
    <div className="fa-session-bar">
      <div className="fa-session-bar-inner">
        <div className="fa-toolbar-group">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<ArrowLeftIcon size={13} />}
            onClick={onExit}
          >
            Alıştırmalar
          </Button>
          <span className="fa-session-title">{modeLabel}</span>
        </div>
        <div className="fa-toolbar-group">
          <Badge variant="success">{score} doğru</Badge>
          <Badge variant="neutral">
            {index + 1} / {totalQ}
          </Badge>
          <span className="fa-session-pct">%{pct}</span>
        </div>
      </div>
      <div className="fa-session-rail" aria-hidden="true">
        <div className="fa-session-rail-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
