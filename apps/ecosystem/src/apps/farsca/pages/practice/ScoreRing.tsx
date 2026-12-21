import { ringFillModifier, ringGeometry } from "./logic";

export interface ScoreRingProps {
  /** 0–100 arası yüzde. */
  pct: number;
  /** Henüz hiç veri yoksa (cevaplanmış soru/kart) kırmızı vurgu yapılmaz. */
  hasData: boolean;
  ariaLabel: string;
}

/** Oturum / test özetlerinde kullanılan doğruluk halkası. */
export function ScoreRing({ pct, hasData, ariaLabel }: ScoreRingProps) {
  const { radius, circumference, offset } = ringGeometry(pct);
  return (
    <div className="fa-ring-wrap" aria-label={ariaLabel}>
      <svg width="56" height="56" className="fa-ring-svg">
        <circle cx="28" cy="28" r={radius} strokeWidth="4.5" className="fa-ring-track" />
        <circle
          cx="28"
          cy="28"
          r={radius}
          strokeWidth="4.5"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={`fa-ring-fill${ringFillModifier(pct, hasData)}`}
        />
      </svg>
      <span className="fa-ring-pct">%{pct}</span>
    </div>
  );
}
