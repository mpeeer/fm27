import { useId, useEffect, useState } from 'react';
import type { ClubBrand, CrestPattern, CrestShape, LeagueId } from '../game/types';
import { subscribeLiveSync, useLiveAssets } from './LiveData';

interface CrestProps {
  club: ClubBrand;
  size?: number;
  className?: string;
}

function Shape({ shape, ...rest }: { shape: CrestShape } & React.SVGProps<SVGElement>) {
  if (shape === 'circle' || shape === 'roundel') {
    return <circle cx="32" cy="35" r="29" {...(rest as React.SVGProps<SVGCircleElement>)} />;
  }
  const d =
    shape === 'diamond'
      ? 'M32 2 L61 35 L32 69 L3 35 Z'
      : shape === 'hex'
        ? 'M32 3 L57 17 V51 L32 67 L7 51 V17 Z'
        : shape === 'banner'
          ? 'M8 6 H56 V54 L44 50 L32 69 L20 50 L8 54 Z'
          : 'M32 3 L58 9 V35 C58 50 46 61 32 69 C18 61 6 50 6 35 V9 Z';
  return <path d={d} {...(rest as React.SVGProps<SVGPathElement>)} />;
}

function Pattern({ pattern, secondary }: { pattern: CrestPattern; secondary: string }) {
  if (pattern === 'stripes') {
    return (
      <g fill={secondary}>
        <rect x="11" y="0" width="8" height="72" />
        <rect x="28" y="0" width="8" height="72" />
        <rect x="45" y="0" width="8" height="72" />
      </g>
    );
  }
  if (pattern === 'sash') {
    return <path d="M0 49 L0 31 L64 8 L64 26 Z" fill={secondary} />;
  }
  if (pattern === 'chevron') {
    return <path d="M0 49 L32 28 L64 49 V63 L32 42 L0 63 Z" fill={secondary} />;
  }
  if (pattern === 'halves') {
    return (
      <g fill={secondary}>
        <rect x="0" y="0" width="32" height="72" />
      </g>
    );
  }
  if (pattern === 'hoops') {
    return (
      <g fill={secondary}>
        <rect x="0" y="12" width="64" height="8" />
        <rect x="0" y="29" width="64" height="8" />
        <rect x="0" y="61" width="64" height="8" />
      </g>
    );
  }
  if (pattern === 'cross') {
    return (
      <g fill={secondary}>
        <rect x="27" y="0" width="10" height="72" />
        <rect x="0" y="14" width="64" height="9" />
      </g>
    );
  }
  if (pattern === 'star') {
    return (
      <path
        d="M32 9 L37.2 20.6 L49.8 22.2 L40.5 30.9 L43.2 43.4 L32 37.3 L20.8 43.4 L23.5 30.9 L14.2 22.2 L26.8 20.6 Z"
        fill={secondary}
      />
    );
  }
  return (
    <g fill={secondary}>
      <path d="M-4 15 Q12 5 32 15 T68 15 V27 Q52 37 32 27 T-4 27 Z" />
      <path d="M-4 31 Q12 21 32 31 T68 31 V41 Q52 51 32 41 T-4 41 Z" opacity="0.85" />
    </g>
  );
}

/** Original badge drawn in code. It shows when the official crest image is unavailable. */
function DrawnCrest({ club, size = 44, className = '' }: CrestProps) {
  const uid = useId().replace(/:/g, '');
  const clipId = `crest-${club.id}-${uid}`;
  const { shape, pattern } = club.crest;
  const bandY = shape === 'diamond' ? 42 : shape === 'hex' ? 41 : 43;
  const isRound = shape === 'circle' || shape === 'roundel';
  return (
    <svg
      width={size}
      height={size * 1.12}
      viewBox="0 0 64 72"
      className={`crest-svg ${className}`.trim()}
      role="img"
      aria-label={`${club.name} crest`}
    >
      <title>{club.name} crest</title>
      <defs>
        <clipPath id={clipId}>
          <Shape shape={shape} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y="0" width="64" height="72" fill={club.colors.primary} />
        <Pattern pattern={pattern} secondary={club.colors.secondary} />
        <rect x="0" y={bandY} width="64" height="15" fill={club.colors.secondary} />
        <rect x="0" y={bandY} width="64" height="1.6" fill={club.colors.accent} opacity="0.9" />
        <text
          x="32"
          y={bandY + 12.3}
          textAnchor="middle"
          fontFamily="'Barlow Condensed', 'Arial Narrow', sans-serif"
          fontWeight="800"
          fontSize="14.5"
          letterSpacing="0.6"
          fill={club.colors.primary}
        >
          {club.abbr}
        </text>
        {isRound ? (
          <circle cx="32" cy="35" r="29" fill="none" stroke={club.colors.accent} strokeWidth="2.6" />
        ) : (
          <Shape shape={shape} fill="none" stroke={club.colors.accent} strokeWidth="2.6" strokeLinejoin="round" />
        )}
      </g>
    </svg>
  );
}

/**
 * Club crest. Shows the official club image from the live data feed; if that image
 * cannot load, it falls back to the original badge drawn in code and tries the
 * official image again after the next successful live data check.
 */
export function Crest({ club, size = 44, className = '' }: CrestProps) {
  const { crests } = useLiveAssets();
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  useEffect(() => subscribeLiveSync(() => setFailedSrc(null)), []);
  const src = crests[club.id];
  if (src && failedSrc !== src) {
    return (
      <img
        src={src}
        width={size}
        height={size}
        className={`crest-svg crest-img ${className}`.trim()}
        alt={`${club.name} crest`}
        title={club.name}
        draggable={false}
        decoding="async"
        onError={() => setFailedSrc(src)}
      />
    );
  }
  return <DrawnCrest club={club} size={size} className={className} />;
}

/** Official competition logo from the live data feed. */
export function LeagueLogo({
  leagueId,
  height = 20,
  className = '',
}: {
  leagueId: LeagueId;
  height?: number;
  className?: string;
}) {
  const { logos } = useLiveAssets();
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  useEffect(() => subscribeLiveSync(() => setFailedSrc(null)), []);
  const src = logos[leagueId];
  // Every league name is also shown as text, so a missing logo simply leaves the text.
  if (!src || failedSrc === src) return null;
  const label = leagueId === 'men' ? 'Premier League' : "Women's Super League";
  return (
    <img
      src={src}
      alt={`${label} logo`}
      title={`${label} logo`}
      className={`league-logo ${className}`.trim()}
      style={{ height }}
      draggable={false}
      decoding="async"
      onError={() => setFailedSrc(src)}
    />
  );
}

export function MiniMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="brand-mark-svg">
      <rect x="1" y="1" width="38" height="38" rx="10" fill="#F4C84A" />
      <path d="M26 6 C32.5 9 36 14.5 36 20.5 C36 27 31.5 32 25.5 34" fill="none" stroke="#0E2C2B" strokeWidth="2" strokeLinecap="round" opacity="0.35" />
      <text
        x="19.5"
        y="27.5"
        textAnchor="middle"
        fontFamily="'Barlow Condensed', 'Arial Narrow', sans-serif"
        fontWeight="800"
        fontSize="23"
        letterSpacing="-0.5"
        fill="#0E2C2B"
      >
        27
      </text>
      <circle cx="31.5" cy="31.5" r="2.4" fill="#EF5B36" />
    </svg>
  );
}
