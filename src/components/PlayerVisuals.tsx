import { ATTR_KEYS, ATTR_LABELS, hashString, playerOverall } from '../game/player';
import { groupForPosition } from '../game/data';
import type { AttrKey, Player, PositionCode } from '../game/types';

export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const parts = name.trim().split(/\s+/);
  const text = ((parts[0]?.[0] ?? '') + (parts[parts.length - 1]?.[0] ?? '')).toUpperCase();
  const tone = hashString(name) % 6;
  return (
    <span
      className={`avatar avatar-tone-${tone}`}
      style={{ width: size, height: size, fontSize: Math.max(10, size * 0.34) }}
      aria-hidden="true"
    >
      {text}
    </span>
  );
}

export function OverallBadge({ value, size = 'md' }: { value: number; size?: 'sm' | 'md' | 'lg' }) {
  const tone = value >= 80 ? 'elite' : value >= 75 ? 'good' : value >= 70 ? 'mid' : 'low';
  return <span className={`ovr ovr-${tone} ovr-${size}`}>{value}</span>;
}

export function PosBadge({ pos }: { pos: PositionCode }) {
  const group = groupForPosition(pos);
  return <span className={`pos-badge pos-${group.toLowerCase()}`}>{pos}</span>;
}

export function FormPill({ form }: { form: number }) {
  const tone = form >= 7.3 ? 'hot' : form >= 6.5 ? 'steady' : 'cold';
  return <span className={`form-pill form-${tone}`}>{form.toFixed(1)}</span>;
}

export function FormDot({ result }: { result: 'W' | 'D' | 'L' }) {
  return <span className={`form-dot form-dot-${result.toLowerCase()}`}>{result}</span>;
}

export function moraleLabel(morale: number): string {
  if (morale >= 82) return 'Excellent';
  if (morale >= 68) return 'Good';
  if (morale >= 52) return 'Okay';
  if (morale >= 38) return 'Low';
  return 'Very low';
}

export function MoraleMeter({ morale }: { morale: number }) {
  const label = moraleLabel(morale);
  const tone = morale >= 68 ? 'good' : morale >= 48 ? 'mid' : 'low';
  return (
    <span className="morale-inline">
      <span className={`morale-dot morale-${tone}`} />
      {label}
    </span>
  );
}

export function attrTone(value: number): string {
  if (value >= 82) return 'elite';
  if (value >= 74) return 'good';
  if (value >= 65) return 'mid';
  return 'low';
}

export function AttributeBars({ player }: { player: Player }) {
  return (
    <div className="attr-bars">
      {ATTR_KEYS.map((key) => {
        const value = player.attrs[key];
        return (
          <div className="attr-row" key={key}>
            <span className="attr-name">{ATTR_LABELS[key]}</span>
            <span className="attr-track" aria-hidden="true">
              <span className={`attr-fill attr-fill-${attrTone(value)}`} style={{ width: `${Math.max(4, Math.min(100, value))}%` }} />
            </span>
            <span className="attr-value">{value}</span>
          </div>
        );
      })}
    </div>
  );
}

export function RadarChart({
  player,
  size = 224,
  highlight = 'defending',
}: {
  player: Player;
  size?: number;
  highlight?: AttrKey;
}) {
  const keys = ATTR_KEYS;
  const cx = size / 2;
  const cy = size / 2 + 2;
  const radius = size * 0.31;
  const point = (index: number, value: number) => {
    const angle = (Math.PI * 2 * index) / keys.length - Math.PI / 2;
    const r = radius * value;
    return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r] as const;
  };
  const rings = [0.25, 0.5, 0.75, 1];
  const dataPoints = keys.map((key, i) => point(i, Math.max(0.1, Math.min(1, player.attrs[key] / 100))));
  const polygon = dataPoints.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="radar-svg" role="img" aria-label={`${player.name} attribute radar`}>
      {rings.map((ring) => (
        <polygon
          key={ring}
          points={keys.map((_, i) => point(i, ring).map((n) => n.toFixed(1)).join(',')).join(' ')}
          fill={ring === 1 ? 'rgba(246,199,63,0.04)' : 'none'}
          stroke="rgba(236,242,232,0.16)"
          strokeWidth="1"
        />
      ))}
      {keys.map((key, i) => {
        const [x, y] = point(i, 1);
        return <line key={key} x1={cx} y1={cy} x2={x} y2={y} stroke="rgba(236,242,232,0.12)" strokeWidth="1" />;
      })}
      <polygon points={polygon} fill="rgba(246,199,63,0.22)" stroke="#f6c73f" strokeWidth="2" strokeLinejoin="round" />
      {keys.map((key, i) => {
        const [x, y] = dataPoints[i];
        return <circle key={key} cx={x} cy={y} r={key === highlight ? 3.4 : 2.4} fill={key === highlight ? '#ff7a4d' : '#f6c73f'} />;
      })}
      {keys.map((key, i) => {
        const angle = (Math.PI * 2 * i) / keys.length - Math.PI / 2;
        const lx = cx + Math.cos(angle) * (radius + 23);
        const ly = cy + Math.sin(angle) * (radius + 19);
        return (
          <text
            key={key}
            x={lx}
            y={ly + 3}
            textAnchor="middle"
            fontSize="9.5"
            fontWeight="700"
            fill={key === highlight ? '#ffd75a' : '#9fb0a4'}
          >
            {ATTR_LABELS[key].slice(0, 3).toUpperCase()}
          </text>
        );
      })}
    </svg>
  );
}

export function Stars({ value }: { value: number }) {
  const full = Math.round(value);
  return (
    <span className="stars" aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={n <= full ? 'star on' : 'star off'}>
          ★
        </span>
      ))}
    </span>
  );
}

export function PlayerRating({ player }: { player: Player }) {
  return <span className="player-rating-mini">{playerOverall(player)}</span>;
}
