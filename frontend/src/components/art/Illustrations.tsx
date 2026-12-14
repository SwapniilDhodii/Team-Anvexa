/**
 * Flat geometric inline SVG illustrations built strictly from BriefReady palette tokens.
 * No trophies, confetti, or third-party assets.
 */

interface ArtProps {
  className?: string;
}

export function BrandLogoMark({ className = "" }: ArtProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 28 28"
      width="28"
      height="28"
      fill="none"
      aria-hidden="true"
    >
      <rect x="1" y="1" width="26" height="26" rx="6" fill="var(--accent)" />
      <path
        d="M8 7.5h7.5l3.5 3.5V20a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V8.5a1 1 0 0 1 1-1Z"
        stroke="var(--ink-inverse)"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M10.2 13.5h6.2M10.2 17h4.2"
        stroke="var(--ink-inverse)"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Geometric message-to-brief transformation artwork for Welcome & Sign In hero.
 */
export function HeroWorkspaceArt({ className = "" }: ArtProps) {
  return (
    <svg
      className={`br-art-svg ${className}`.trim()}
      viewBox="0 0 320 200"
      width="320"
      height="200"
      fill="none"
      aria-hidden="true"
    >
      <rect x="14" y="24" width="128" height="72" rx="12" fill="var(--surface)" stroke="var(--line)" strokeWidth="1.5" />
      <rect x="28" y="40" width="68" height="8" rx="4" fill="var(--unclear-border)" opacity="0.7" />
      <rect x="28" y="56" width="96" height="7" rx="3.5" fill="var(--line)" />
      <rect x="28" y="70" width="80" height="7" rx="3.5" fill="var(--line)" />

      <circle cx="158" cy="60" r="14" fill="var(--accent-tint)" stroke="var(--accent)" strokeWidth="1.5" />
      <path d="M153 60h10m-4-4 4 4-4 4" stroke="var(--accent)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />

      <rect x="180" y="16" width="126" height="162" rx="12" fill="var(--surface)" stroke="var(--navy)" strokeWidth="1.5" />
      <rect x="196" y="34" width="66" height="10" rx="4" fill="var(--navy)" />
      <circle cx="203" cy="64" r="6" fill="var(--confirmed-bg)" stroke="var(--confirmed)" strokeWidth="1.5" />
      <path d="m200 64 2 2 4-4" stroke="var(--confirmed)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="216" y="60" width="70" height="8" rx="4" fill="var(--surface-subtle)" />

      <circle cx="203" cy="88" r="6" fill="var(--confirmed-bg)" stroke="var(--confirmed)" strokeWidth="1.5" />
      <path d="m200 88 2 2 4-4" stroke="var(--confirmed)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="216" y="84" width="58" height="8" rx="4" fill="var(--surface-subtle)" />

      <circle cx="203" cy="112" r="6" fill="var(--unclear-bg)" stroke="var(--unclear-border)" strokeWidth="1.5" />
      <rect x="216" y="108" width="64" height="8" rx="4" fill="var(--unclear-bg)" />

      <rect x="196" y="136" width="94" height="24" rx="8" fill="var(--accent)" />
      <rect x="212" y="145" width="62" height="6" rx="3" fill="var(--ink-inverse)" />

      <rect x="26" y="114" width="136" height="58" rx="12" fill="var(--surface-subtle)" stroke="var(--line)" strokeWidth="1.5" />
      <rect x="42" y="130" width="52" height="8" rx="4" fill="var(--confirmed)" />
      <rect x="42" y="146" width="98" height="7" rx="3.5" fill="var(--border-ui)" opacity="0.45" />
    </svg>
  );
}

/**
 * Structured brief plan geometry for Create Account right column.
 */
export function CreatePlanArt({ className = "" }: ArtProps) {
  return (
    <svg
      className={`br-art-svg ${className}`.trim()}
      viewBox="0 0 280 180"
      width="280"
      height="180"
      fill="none"
      aria-hidden="true"
    >
      <rect x="30" y="24" width="220" height="132" rx="12" fill="var(--surface)" stroke="var(--line)" strokeWidth="1.5" />
      <rect x="48" y="42" width="110" height="12" rx="5" fill="var(--navy)" />
      <rect x="48" y="68" width="184" height="22" rx="8" fill="var(--confirmed-bg)" stroke="var(--confirmed-border)" strokeWidth="1" />
      <rect x="62" y="76" width="108" height="6" rx="3" fill="var(--confirmed)" />
      <rect x="48" y="98" width="184" height="22" rx="8" fill="var(--unclear-bg)" stroke="var(--unclear-border)" strokeWidth="1" />
      <rect x="62" y="106" width="88" height="6" rx="3" fill="var(--unclear)" />
      <rect x="48" y="128" width="96" height="16" rx="6" fill="var(--accent)" />
      <circle cx="218" cy="48" r="16" fill="var(--accent-tint)" stroke="var(--accent)" strokeWidth="1.5" />
      <path d="M218 40v16m-5-11 5-5 5 5" stroke="var(--accent)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Dashboard workspace folder & brief overview motif.
 */
export function DashboardWelcomeArt({ className = "" }: ArtProps) {
  return (
    <svg
      className={`br-art-svg ${className}`.trim()}
      viewBox="0 0 220 130"
      width="220"
      height="130"
      fill="none"
      aria-hidden="true"
    >
      <rect x="16" y="26" width="128" height="88" rx="12" fill="var(--surface)" stroke="var(--line)" strokeWidth="1.5" />
      <rect x="30" y="42" width="54" height="8" rx="4" fill="var(--navy)" />
      <rect x="30" y="60" width="98" height="16" rx="6" fill="var(--confirmed-bg)" />
      <rect x="40" y="65" width="56" height="6" rx="3" fill="var(--confirmed)" />
      <rect x="30" y="84" width="98" height="16" rx="6" fill="var(--surface-subtle)" />
      <rect x="118" y="14" width="86" height="66" rx="12" fill="var(--accent-tint)" stroke="var(--accent)" strokeWidth="1.5" />
      <circle cx="140" cy="40" r="8" fill="var(--accent)" />
      <path d="M136 40h8m-4-4v8" stroke="var(--ink-inverse)" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="132" y="56" width="58" height="7" rx="3.5" fill="var(--navy)" />
    </svg>
  );
}

/**
 * Analysis inspection motif for Progress screen.
 */
export function AnalysingArt({ className = "" }: ArtProps) {
  return (
    <svg
      className={`br-art-svg ${className}`.trim()}
      viewBox="0 0 220 130"
      width="220"
      height="130"
      fill="none"
      aria-hidden="true"
    >
      <rect x="44" y="14" width="112" height="102" rx="12" fill="var(--surface)" stroke="var(--line)" strokeWidth="1.5" />
      <rect x="62" y="34" width="54" height="8" rx="4" fill="var(--navy)" />
      <rect x="62" y="52" width="76" height="6" rx="3" fill="var(--line)" />
      <rect x="62" y="66" width="64" height="6" rx="3" fill="var(--line)" />
      <rect x="62" y="80" width="72" height="6" rx="3" fill="var(--confirmed-bg)" stroke="var(--confirmed-border)" strokeWidth="1" />
      <circle cx="152" cy="78" r="24" fill="var(--accent-tint)" stroke="var(--accent)" strokeWidth="2.2" />
      <path d="m169 95 14 14" stroke="var(--navy)" strokeWidth="3" strokeLinecap="round" />
      <path d="m145 78 5 5 10-10" stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
