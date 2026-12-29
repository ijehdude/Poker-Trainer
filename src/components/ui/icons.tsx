const stroke = {
  width: 20,
  height: 20,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

export const CloseIcon = () => (
  <svg {...stroke}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);
export const SettingsIcon = () => (
  <svg {...stroke}>
    <path d="M4 7h9M19 7h1M4 17h1M11 17h9" />
    <circle cx="16" cy="7" r="2.6" />
    <circle cx="8" cy="17" r="2.6" />
  </svg>
);
export const ArrowIcon = ({ back = false }: { back?: boolean }) => (
  <svg {...stroke} className={back ? 'rotate-180' : undefined}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

/** Drawn, not typed: the ♠♥♦♣ characters turn into emoji on some phones. */
export function SuitIcon({ suit, className }: { suit: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      {suit === 0 && (
        <>
          <circle cx="12" cy="6.8" r="4.7" />
          <circle cx="6.8" cy="13.6" r="4.7" />
          <circle cx="17.2" cy="13.6" r="4.7" />
          <path d="M10.6 11h2.8c-.1 4.8.9 8 3 11H7.6c2.1-3 3.1-6.2 3-11Z" />
        </>
      )}
      {suit === 1 && <path d="M12 1.5 20.5 12 12 22.5 3.5 12Z" />}
      {suit === 2 && (
        <path d="M12 21.5C5 16 1.8 12.3 1.8 8.3 1.8 5.2 4.1 2.9 7 2.9c2 0 3.9 1.1 5 3 1.1-1.9 3-3 5-3 2.9 0 5.2 2.3 5.2 5.4 0 4-3.2 7.7-10.2 13.2Z" />
      )}
      {suit === 3 && (
        <path d="M12 1.5c4 4.7 9.7 7.7 9.7 12.3 0 2.8-2 4.7-4.5 4.7-1.5 0-2.9-.7-3.8-1.9.2 2.2 1 3.9 2.7 5.9H7.9c1.7-2 2.5-3.7 2.7-5.9-.9 1.2-2.3 1.9-3.8 1.9-2.5 0-4.5-1.9-4.5-4.7C2.3 9.2 8 6.2 12 1.5Z" />
      )}
    </svg>
  );
}
