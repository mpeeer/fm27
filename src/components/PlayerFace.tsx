import { useState } from 'react';
import { cn } from '@/lib/utils';
import { assetUrl } from '../../js/clubs.js';

const SIZES: Record<string, { box: string; text: string }> = {
  xs: { box: 'size-7 rounded-[6px]', text: 'text-[0.58rem]' },
  sm: { box: 'size-9 rounded-[8px]', text: 'text-[0.68rem]' },
  md: { box: 'size-12 rounded-[9px]', text: 'text-[0.84rem]' },
  lg: { box: 'size-[72px] rounded-[11px]', text: 'text-[1.15rem]' },
  xl: { box: 'size-28 rounded-[14px]', text: 'text-[1.7rem]' },
};

export function initialsOf(name: string) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const faceUrl = (face?: string | null) => (face ? assetUrl(`faces/${face}.webp`) : null);

/** Player portrait: the player's free Wikimedia Commons photo, or an initials card when no photo exists. */
export function PlayerFace({
  name,
  face,
  size = 'sm',
  className,
  onPhotoFail,
}: {
  name: string;
  face?: string | null;
  size?: keyof typeof SIZES;
  className?: string;
  /** Called when the photo file is missing or fails to load; the initials card is shown instead. */
  onPhotoFail?: () => void;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const s = SIZES[size] || SIZES.sm;
  const src = faceUrl(face);

  if (src && failedSrc !== src) {
    return (
      <span
        className={cn(
          'relative block shrink-0 overflow-hidden border-[1.5px] border-ink/25 bg-paper-3',
          s.box,
          className,
        )}
      >
        <img
          src={src}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => { setFailedSrc(src); onPhotoFail?.(); }}
          className="h-full w-full object-cover object-[50%_18%]"
        />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative flex shrink-0 items-center justify-center overflow-hidden border-[1.5px] border-ink/30 bg-ink font-display font-extrabold leading-none tracking-wide text-paper-2',
        s.box,
        s.text,
        className,
      )}
      style={{
        backgroundImage:
          'repeating-linear-gradient(135deg, rgba(245,246,242,0.13) 0 2px, rgba(245,246,242,0) 2px 7px)',
      }}
    >
      {initialsOf(name)}
    </span>
  );
}
