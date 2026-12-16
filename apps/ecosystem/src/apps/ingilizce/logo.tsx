export function EngLogo({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="16" rx="3.5" />
      <path d="M7.5 9.5h4.5M7.5 12h3.5M7.5 14.5h4.5M7.5 9.5v5" />
      <path d="M14.5 14.5v-5l3 5v-5" stroke="#FF9000" />
    </svg>
  );
}
