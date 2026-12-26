import { Button, Tooltip } from "@malik/ui";
import { ArrowLeftIcon, UndoIcon } from "../../icons";

export interface SrsSessionBarProps {
  deckTitle: string;
  canUndo: boolean;
  total: number;
  srsIdx: number;
  pct: number;
  onFinish: () => void;
  onUndo: () => void;
}

/** Sade ve dikkati dağıtmayan SRS oturum üst çubuğu. */
export function SrsSessionBar({
  deckTitle,
  canUndo,
  total,
  srsIdx,
  pct,
  onFinish,
  onUndo
}: SrsSessionBarProps) {
  return (
    <div className="fa-session-bar">
      <div className="fa-session-bar-inner">
        <div className="fa-toolbar-group">
          <Tooltip content="Alıştırmalara dön" shortcut={["Esc"]} placement="bottom">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<ArrowLeftIcon size={14} />}
              onClick={onFinish}
            >
              Geri
            </Button>
          </Tooltip>
          <span className="fa-session-title">{deckTitle}</span>
        </div>

        <div className="fa-toolbar-group">
          {canUndo && (
            <Tooltip content="Önceki karta dön" shortcut={["Z"]} placement="bottom">
              <Button
                variant="secondary"
                size="sm"
                iconOnly
                onClick={onUndo}
                aria-label="Geri al"
              >
                <UndoIcon size={14} />
              </Button>
            </Tooltip>
          )}
          <span className="fa-session-pct">
            {total ? `${Math.min(srsIdx + 1, total)} / ${total}` : "0 / 0"}
          </span>
        </div>
      </div>
      <div className="fa-session-rail" aria-hidden="true">
        <div className="fa-session-rail-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
