import { cn } from '@/lib/utils';
import { assetUrl } from '../../js/clubs.js';

/** Competition logo from public/logos (Premier League or Women's Super League and the Women's Championship). */
export function LeagueLogo({
  league,
  className,
}: {
  league: { logo?: string | null; name?: string };
  className?: string;
}) {
  if (!league || !league.logo) return null;
  return (
    <img
      src={assetUrl(league.logo)}
      alt=""
      aria-hidden="true"
      decoding="async"
      draggable={false}
      className={cn('shrink-0 object-contain', className)}
    />
  );
}
