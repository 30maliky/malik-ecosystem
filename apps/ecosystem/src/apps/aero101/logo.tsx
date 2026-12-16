/**
 * AERO 101 brand mark: minimalist turbofan intake ring + central spinner + 6 swept blades.
 * Pure currentColor so it inherits the accent tone in Hub, Sidebar and Command Palette.
 */
export function AeroLogo({ size = 18 }: { size?: number }) {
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
      <circle cx="12" cy="12" r="9.2" />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
      <path d="M12 9.8C12.8 7.6 14.3 5.5 16.4 4.1" />
      <path d="M13.9 10.9C16.2 10.7 18.6 11.2 20.6 12.6" />
      <path d="M13.9 13.1C15.1 15.1 15.6 17.5 15.1 19.9" />
      <path d="M12 14.2C11.2 16.4 9.7 18.5 7.6 19.9" />
      <path d="M10.1 13.1C7.8 13.3 5.4 12.8 3.4 11.4" />
      <path d="M10.1 10.9C8.9 8.9 8.4 6.5 8.9 4.1" />
    </svg>
  );
}
