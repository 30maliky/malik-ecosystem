/**
 * Fizik Stüdyosu brand mark: crisp dual orbital ellipses around a central nucleus.
 * Pure currentColor so it inherits the accent tone in Hub, Sidebar and Command Palette.
 */
export function FizikLogo({ size = 18 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
      <ellipse cx="12" cy="12" rx="9.2" ry="3.9" transform="rotate(35 12 12)" />
      <ellipse cx="12" cy="12" rx="9.2" ry="3.9" transform="rotate(-35 12 12)" />
    </svg>
  );
}
