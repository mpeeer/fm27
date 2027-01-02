import { useId } from 'react';
import { cn } from '@/lib/utils';

const SIZES: Record<string, string> = {
  xs: 'w-6',
  sm: 'w-8',
  md: 'w-10',
  lg: 'w-14',
  xl: 'w-20',
};

type CrestTeam = {
  id?: string;
  short: string;
  primary: string;
  secondary: string;
  pattern?: string;
};

/** Original fictional club crest generated from the club's colours and kit pattern. */
export function ClubCrest({ team, size = 'md', className }: { team: CrestTeam; size?: keyof typeof SIZES; className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const clipId = `crest-clip-${uid}`;
  const shadeId = `crest-shade-${uid}`;
  const pattern = team.pattern || 'solid';
  const shield = 'M32 3 58 11v22c0 14-11 24-26 31C17 57 6 47 6 33V11L32 3Z';
  return (
    <svg
      viewBox="0 0 64 68"
      className={cn('shrink-0', SIZES[size] || SIZES.md, className)}
      style={{ height: 'auto' }}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          <path d={shield} />
        </clipPath>
        <linearGradient id={shadeId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgba(255,255,255,0.22)" />
          <stop offset="38%" stopColor="rgba(255,255,255,0)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0.22)" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <rect width="64" height="68" fill={team.primary} />
        {pattern === 'stripes' && [10, 26, 42].map((x) => (
          <rect key={x} x={x} y="0" width="8" height="68" fill={team.secondary} />
        ))}
        {pattern === 'hoops' && [12, 29, 46].map((y) => (
          <rect key={y} x="0" y={y} width="64" height="7" fill={team.secondary} />
        ))}
        {pattern === 'halves' && <rect x="32" y="0" width="32" height="68" fill={team.secondary} />}
        {pattern === 'sash' && <path d="M-6 48 44 -8h20L14 68Z" fill={team.secondary} />}
        <rect width="64" height="68" fill={`url(#${shadeId})`} />
        <rect x="0" y="42" width="64" height="26" fill="rgba(10,22,17,0.82)" />
        <text
          x="32"
          y="61.5"
          textAnchor="middle"
          fontFamily="'Barlow Condensed', 'Arial Narrow', sans-serif"
          fontWeight="800"
          fontSize="19"
          letterSpacing="1"
          fill="#ffffff"
        >
          {team.short}
        </text>
      </g>
      <path d={shield} fill="none" stroke="rgba(10,22,17,0.6)" strokeWidth="2.4" strokeLinejoin="round" />
      <path d={shield} fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="0.9" strokeLinejoin="round" transform="translate(32 34.5) scale(0.93) translate(-32 -34.5)" />
    </svg>
  );
}
