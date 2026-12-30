/** The app's mark, a bank vault door. Decorative: the wordmark beside it names the app. public/favicon.svg is its 16px version. */
export function VaultMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden>
      {/* Frame, with the locking bolts reaching into it from behind the door */}
      <circle cx="16" cy="16" r="14.5" className="stroke-ink" strokeWidth="3" />
      <path d="M2 16h28M23 3.88L9 28.12M9 3.88l14 24.24" className="stroke-ink" strokeWidth="3.5" />
      {/* Door */}
      <circle cx="16" cy="16" r="10.5" className="fill-ink" />
      {/* Wheel handle: spokes only outside the ring, because gaps inside it blur at 28px */}
      <path d="M16 7.75v16.5M23.14 11.87L8.86 20.13M8.86 11.87l14.28 8.26" className="stroke-canvas" strokeWidth="2" />
      <circle cx="16" cy="16" r="3.75" className="fill-ink stroke-canvas" strokeWidth="2.5" />
    </svg>
  );
}
