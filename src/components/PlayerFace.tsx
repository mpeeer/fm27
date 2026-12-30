import { useState } from 'react';
import { assetUrl } from '../game/clubs';
import { playerFace } from '../game/faces';

interface PlayerFaceProps {
  /** Player name, matched against the imported face cards. */
  name: string;
}

function initials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Real player portrait from public/faces, or a monogram tile for players without a
 * free photo. The portrait fills its positioned parent, so each caller sets the size,
 * shape and ring.
 */
export function PlayerFace({ name }: PlayerFaceProps) {
  const face = playerFace(name);
  const [failedFile, setFailedFile] = useState<string | null>(null);
  if (!face || failedFile === face.file) {
    return (
      <span className="player-face is-fallback" role="img" aria-label={`${name} monogram`}>
        <span aria-hidden="true">{initials(name)}</span>
      </span>
    );
  }
  return (
    <img
      className="player-face"
      src={assetUrl(`faces/${face.file}`)}
      alt={name}
      loading="lazy"
      decoding="async"
      onError={() => setFailedFile(face.file)}
    />
  );
}
