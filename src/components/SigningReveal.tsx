import type { CSSProperties } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { getClub } from '../game/career';
import { moneyShort } from '../game/format';
import { playerOverall } from '../game/player';
import type { Career } from '../game/types';

export interface SigningRevealData {
  playerId: string;
  fee: number;
  bonus: number;
  installments: number;
  wage: number;
  years: number;
  source: 'market' | 'freeAgent';
}

interface SigningRevealProps {
  career: Career;
  data: SigningRevealData;
  onClose: () => void;
}

/** Short welcome showcase after a transfer: club shirt, squad number and the agreed terms. */
export function SigningReveal({ career, data, onClose }: SigningRevealProps) {
  const player = career.players[data.playerId];
  if (!player) return null;
  const club = getClub(career);
  const ovr = playerOverall(player);
  const style = {
    '--club-primary': club.colors.primary,
    '--club-secondary': club.colors.secondary,
    '--club-accent': club.colors.accent,
  } as CSSProperties;

  return (
    <div className="signing-reveal" role="dialog" aria-modal="true" aria-label={`New signing: ${player.name}`}>
      <div className="sr-card" style={style}>
        <span className="sr-kicker">
          <Sparkles size={14} /> New signing
        </span>
        <div className="sr-stage">
          <div className="sr-shirt" aria-hidden="true">
            <svg viewBox="0 0 200 200" focusable="false">
              <path
                className="sr-shirt-body"
                d="M70 22 L46 32 L20 64 L44 86 L62 68 L62 180 L138 180 L138 68 L156 86 L180 64 L154 32 L130 22 C120 38 80 38 70 22 Z"
              />
              <path className="sr-shirt-cuff" d="M46 32 L20 64 L30 73 L55 42 Z" />
              <path className="sr-shirt-cuff" d="M154 32 L180 64 L170 73 L145 42 Z" />
              <path className="sr-shirt-collar" d="M70 22 C80 38 120 38 130 22 L122 18 C114 28 86 28 78 18 Z" />
            </svg>
            <b className="sr-shirt-number">{player.number}</b>
            <span className="sr-shirt-name">{player.name.split(' ').slice(-1)[0].toUpperCase()}</span>
          </div>
          <div className="sr-player">
            <span className="sr-ovr">
              <b>{ovr}</b> OVR
            </span>
            <h2>{player.name}</h2>
            <p>
              #{player.number} · {player.position} · {player.age} yrs · {player.nationality}
            </p>
            <div className="sr-terms">
              <div>
                <span>Club</span>
                <strong>{club.shortName}</strong>
              </div>
              <div>
                <span>Contract</span>
                <strong>{data.years} years</strong>
              </div>
              <div>
                <span>Wage</span>
                <strong>{moneyShort(data.wage)}/wk</strong>
              </div>
              <div>
                <span>{data.source === 'market' ? 'Fee' : 'Signing bonus'}</span>
                <strong>
                  {data.source === 'market'
                    ? moneyShort(data.fee + data.bonus)
                    : data.bonus > 0
                      ? moneyShort(data.bonus)
                      : 'Free'}
                </strong>
              </div>
            </div>
            {data.source === 'market' && data.installments > 0 && (
              <p className="sr-note">
                {moneyShort(data.fee)} fee agreed over {data.installments + 1} years
                {data.bonus > 0 ? ` · ${moneyShort(data.bonus)} bonus` : ''}.
              </p>
            )}
          </div>
        </div>
        <button type="button" className="btn btn-primary btn-lg sr-continue" onClick={onClose} autoFocus>
          Welcome to {club.shortName} <ArrowRight size={17} />
        </button>
      </div>
    </div>
  );
}
