import { Badge, Button, Tooltip } from "@malik/ui";
import { ArrowLeftIcon, ShuffleIcon, UndoIcon } from "../../icons";
import type { SessionStats } from "./logic";

export interface SrsSessionBarProps {
  deckTitle: string;
  stats: SessionStats;
  totalRated: number;
  canUndo: boolean;
  total: number;
  srsIdx: number;
  pct: number;
  onFinish: () => void;
  onUndo: () => void;
  onShuffle: () => void;
}

/** SRS oturumunun üstündeki yapışkan ilerleme çubuğu. */
export function SrsSessionBar({
  deckTitle,
  stats,
  totalRated,
  canUndo,
  total,
  srsIdx,
  pct,
  onFinish,
  onUndo,
  onShuffle
}: SrsSessionBarProps) {
  return (
    <div className="fa-session-bar">
      <div className="fa-session-bar-inner">
        <div className="fa-toolbar-group">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<ArrowLeftIcon size={13} />}
            onClick={onFinish}
          >
            Bitir
          </Button>
          <span className="fa-session-title">{deckTitle}</span>
        </div>

        <div className="fa-toolbar-group">
          {totalRated > 0 && (
            <div className="fa-session-stats-pill">
              <span className="fa-c-danger">{stats[1]}</span>
              <span className="fa-c-warn">{stats[2]}</span>
              <span className="fa-c-accent">{stats[3]}</span>
              <span className="fa-c-ok">{stats[4]}</span>
            </div>
          )}
          {canUndo && (
            <Tooltip content="Önceki karta dön (Z)" placement="top">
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
          <Tooltip content="Desteyi karıştır" placement="top">
            <Button
              variant="secondary"
              size="sm"
              iconOnly
              onClick={onShuffle}
              aria-label="Karıştır"
            >
              <ShuffleIcon size={14} />
            </Button>
          </Tooltip>
          <Badge variant="neutral">
            {total ? `${Math.min(srsIdx + 1, total)} / ${total}` : "0 / 0"}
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
