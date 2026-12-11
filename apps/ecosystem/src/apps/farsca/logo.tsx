/**
 * Farsça Stüdyosu brand mark: an open book (study) crowned with a single
 * nuqta dot — the signature diacritic of Persian script. Pure currentColor,
 * so it inherits the accent tone from the Hub card, Sidebar brand and Command Palette.
 * Kept in its own dependency-free file so the Hub manifest never pulls in icon libraries.
 */
export function FarscaLogo({ size = 18 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="3.6" r="1.5" fill="currentColor" stroke="none" />
      <path d="M12 8.4C10.4 7 8 6.5 4.2 6.7v11.1c3.8-.2 6.2.3 7.8 1.7" />
      <path d="M12 8.4c1.6-1.4 4-1.9 7.8-1.7v11.1c-3.8-.2-6.2.3-7.8 1.7" />
      <path d="M12 8.4v11.1" />
      <path d="M14.8 11.4c1-.3 1.9-.4 2.8-.4" strokeWidth="1.4" />
      <path d="M14.8 14.4c1-.3 1.9-.4 2.8-.4" strokeWidth="1.4" />
    </svg>
  );
}
