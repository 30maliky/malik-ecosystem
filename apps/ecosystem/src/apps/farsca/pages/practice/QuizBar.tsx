import { Button, Tooltip } from "@malik/ui";
import { ArrowLeftIcon } from "../../icons";

export interface QuizBarProps {
  modeLabel: string;
  score: number;
  index: number;
  totalQ: number;
  pct: number;
  onExit: () => void;
}

/** Sade ve dikkati dağıtmayan test üst çubuğu. */
export function QuizBar({ modeLabel, score, index, totalQ, pct, onExit }: QuizBarProps) {
  return (
    <div className="fa-session-bar">
      <div className="fa-session-bar-inner">
        <div className="fa-toolbar-group">
          <Tooltip content="Alıştırmalara dön" shortcut={["Esc"]} placement="bottom">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<ArrowLeftIcon size={14} />}
              onClick={onExit}
            >
              Geri
            </Button>
          </Tooltip>
          <span className="fa-session-title">{modeLabel}</span>
        </div>
        <div className="fa-toolbar-group">
          {score > 0 && <span className="fa-note">{score} doğru</span>}
          <span className="fa-session-pct">
            {index + 1} / {totalQ}
          </span>
        </div>
      </div>
      <div className="fa-session-rail" aria-hidden="true">
        <div className="fa-session-rail-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
