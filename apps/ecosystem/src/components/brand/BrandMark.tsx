const LOGO_MARK_PATH =
  "M 0 0 L 154 0 L 408 549 L 662 0 L 816 0 L 816 748 L 662 748 L 662 360 L 485 748 L 485 868 L 816 868 L 816 1024 L 0 1024 L 0 868 L 331 868 L 331 748 L 154 360 L 154 748 L 0 748 Z";

interface BrandMarkProps {
  size?: number;
  className?: string;
}

/**
 * Self-contained vector brand badge (black disc + accent "M").
 * No network / relative-path dependency, so it always renders crisply
 * on every route, platform and OTA bundle.
 */
export function BrandMark({ size = 32, className = "" }: BrandMarkProps) {
  return (
    <svg
      className={`brand-mark ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label="Malik Ecosystem"
    >
      <circle cx="32" cy="32" r="31" fill="#000000" stroke="var(--border-strong)" strokeWidth="1" />
      <g transform="translate(21.6 15.2) scale(0.0204)">
        <path d={LOGO_MARK_PATH} fill="#FF9000" />
      </g>
    </svg>
  );
}
