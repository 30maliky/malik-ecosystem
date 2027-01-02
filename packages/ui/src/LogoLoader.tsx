import { useEffect, useId } from "react";

export interface LogoLoaderProps {
  /** Pixel height of the animated logo mark (width scales proportionally). */
  size?: number;
  /** Whether the animation loops continuously (true) or plays one complete cycle (false). */
  loop?: boolean;
  /** Render inline inside a container instead of as a fullscreen fixed overlay. */
  inline?: boolean;
  /** Fires once the full draw + fill animation cycle has completed (when loop is false). */
  onComplete?: () => void;
  /** Accessible label for screen readers (not rendered visually). */
  label?: string;
  className?: string;
}

/**
 * Pixel-accurate vector path of assets/brand/logo-mark.png (816x1024).
 */
const LOGO_MARK_PATH =
  "M 0 0 L 154 0 L 408 549 L 662 0 L 816 0 L 816 748 L 662 748 L 662 360 L 485 748 L 485 868 L 816 868 L 816 1024 L 0 1024 L 0 868 L 331 868 L 331 748 L 154 360 L 154 748 L 0 748 Z";

/**
 * Exact symmetrical left & right contour halves starting from the center vertex of the M (408, 549)
 * and meeting cleanly at the bottom center (408, 1024).
 */
const HALF_LEFT_PATH =
  "M 408 549 L 154 0 L 0 0 L 0 748 L 154 748 L 154 360 L 331 748 L 331 868 L 0 868 L 0 1024 L 408 1024";
const HALF_RIGHT_PATH =
  "M 408 549 L 662 0 L 816 0 L 816 748 L 662 748 L 662 360 L 485 748 L 485 868 L 816 868 L 816 1024 L 408 1024";

/**
 * Signature brand monogram loader:
 * Starts at zero from the M center vertex (408, 549), traces both symmetrical halves
 * simultaneously around the border, fills smoothly from the meeting point, and finishes
 * with a subtle specular sheen.
 */
export function LogoLoader({
  size = 108,
  loop = true,
  inline = false,
  onComplete,
  label = "Yükleniyor",
  className = ""
}: LogoLoaderProps) {
  const uid = useId();
  const markClipId = `${uid}-mark`;
  const riseClipId = `${uid}-rise`;
  const sheenGradId = `${uid}-sheen`;
  const width = Math.round((size * 880) / 1088);

  useEffect(() => {
    if (loop || !onComplete || typeof window === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      const id = window.setTimeout(() => onComplete(), 16);
      return () => window.clearTimeout(id);
    }
  }, [loop, onComplete]);

  return (
    <div
      className={`ui-logo-loader ${loop ? "is-loop" : "is-once"} ${inline ? "is-inline" : ""} ${className}`.trim()}
      role="status"
      aria-label={label}
    >
      <svg
        className="ui-logo-loader-svg"
        viewBox="-32 -32 880 1088"
        width={width}
        height={size}
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <clipPath id={markClipId}>
            <path d={LOGO_MARK_PATH} />
          </clipPath>
          <clipPath id={riseClipId}>
            <rect
              className="ui-logo-fill-curtain"
              x="-24"
              y="-24"
              width="864"
              height="1072"
              onAnimationEnd={!loop ? onComplete : undefined}
            />
          </clipPath>
          <linearGradient id={sheenGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="48%" stopColor="#ffffff" stopOpacity="0.48" />
            <stop offset="56%" stopColor="#ffffff" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Bottom-to-top fill curtain + subtle specular sheen once the symmetrical border closes */}
        <g clipPath={`url(#${markClipId})`}>
          <path
            className="ui-logo-fill"
            d={LOGO_MARK_PATH}
            clipPath={`url(#${riseClipId})`}
          />
          <rect
            className="ui-logo-sheen"
            x="-520"
            y="-140"
            width="380"
            height="1320"
            fill={`url(#${sheenGradId})`}
          />
        </g>

        {/* Symmetrical dual-half border trace starting at 0 from M center vertex (408, 549) */}
        <path className="ui-logo-stroke" d={HALF_LEFT_PATH} pathLength={1000} />
        <path className="ui-logo-stroke" d={HALF_RIGHT_PATH} pathLength={1000} />
      </svg>
    </div>
  );
}
