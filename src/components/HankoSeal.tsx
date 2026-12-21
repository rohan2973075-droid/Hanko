import type { Verdict } from '../types/review';
import { VERDICT_META } from '../types/review';

interface HankoSealProps {
  verdict: Verdict;
  size?: number;
  animateKey?: string;
}

/**
 * Round vermilion hanko seal stamp representing the PR verdict.
 * Uses subtle SVG turbulence displacement to evoke traditional stamped ink.
 */
export function HankoSeal({ verdict, size = 104, animateKey }: HankoSealProps) {
  const meta = VERDICT_META[verdict];
  const filterId = `hanko-ink-${verdict}`;

  return (
    <div
      key={animateKey ?? verdict}
      className="hanko-seal-animate relative shrink-0 select-none"
      style={{ width: size, height: size }}
      aria-label={`Verdict seal: ${meta.label} (${meta.kanji})`}
      role="img"
      data-testid="hanko-seal"
      data-verdict={verdict}
    >
      <svg
        viewBox="0 0 120 120"
        width={size}
        height={size}
        className="block overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <filter id={filterId} x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.65"
              numOctaves="2"
              seed={verdict === 'looks_good' ? 3 : verdict === 'needs_attention' ? 7 : 11}
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="1.6"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>

        <g filter={`url(#${filterId})`}>
          {/* Subtle translucent ink wash inside the stamp */}
          <circle cx="60" cy="60" r="52" fill="#d93829" fillOpacity="0.09" />
          {/* Outer heavy ring */}
          <circle
            cx="60"
            cy="60"
            r="52"
            fill="none"
            stroke="#d93829"
            strokeWidth="4.2"
          />
          {/* Inner hairline ring */}
          <circle
            cx="60"
            cy="60"
            r="45.5"
            fill="none"
            stroke="#d93829"
            strokeWidth="1.2"
            strokeOpacity="0.72"
          />

          {/* Vertical kanji seal mark */}
          <text
            x="60"
            y="49"
            textAnchor="middle"
            fill="#e54839"
            fontFamily="var(--font-seal)"
            fontSize="28"
            fontWeight="900"
            letterSpacing="0"
          >
            {meta.kanji[0]}
          </text>
          <text
            x="60"
            y="78"
            textAnchor="middle"
            fill="#e54839"
            fontFamily="var(--font-seal)"
            fontSize="28"
            fontWeight="900"
            letterSpacing="0"
          >
            {meta.kanji[1]}
          </text>

          {/* Compact English mark below */}
          <text
            x="60"
            y="95"
            textAnchor="middle"
            fill="#e54839"
            fontFamily="var(--font-mono)"
            fontSize="7.5"
            fontWeight="600"
            letterSpacing="1.6"
          >
            {meta.subtext}
          </text>
        </g>
      </svg>
    </div>
  );
}
