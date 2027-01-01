import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Banknote,
  ExternalLink,
  Search,
  Shuffle,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { FORMATIONS, FORMATION_IDS, FORMATION_MAP, MAX_SQUAD, groupForPosition } from '../game/data';
import { getClub, getSaleOffer, userPlayers, wageRoom, wageSpend } from '../game/career';
import { ATTR_KEYS, ATTR_LABELS, playerOverall } from '../game/player';
import { playerFace } from '../game/faces';
import { moneyShort } from '../game/format';
import type { AttrKey, Career, FormationId, Mentality, PassingStyle, Player, Tactics } from '../game/types';
import { Crest } from '../components/Crest';
import { PlayerFace } from '../components/PlayerFace';

interface SquadPageProps {
  career: Career;
  onSell: (playerId: string) => void;
  onFormation: (formationId: FormationId) => void;
  onSwapSlots: (slotA: string, slotB: string) => void;
  onAssignSlot: (slotId: string, playerId: string) => void;
  onAutoPick: () => void;
  onUpdateTactics: (patch: Partial<Pick<Tactics, 'mentality' | 'pressing' | 'tempo' | 'width' | 'passing'>>) => void;
}

type GroupFilter = 'ALL' | 'GK' | 'DEF' | 'MID' | 'FWD';
type SortMode = 'rating' | 'position' | 'wage' | 'age';
type SquadView = 'overview' | 'tactics' | 'players';
type QuickMetric = 'stamina' | 'morale' | 'form';
type Tone = 'hi' | 'mid' | 'lo';

const VIEWS: { id: SquadView; label: string }[] = [
  { id: 'overview', label: 'Team overview' },
  { id: 'tactics', label: 'Tactics' },
  { id: 'players', label: 'Player list' },
];

const GROUPS: { id: GroupFilter; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'GK', label: 'GK' },
  { id: 'DEF', label: 'DEF' },
  { id: 'MID', label: 'MID' },
  { id: 'FWD', label: 'ATT' },
];

const ATTR_SHORT: Record<AttrKey, string> = {
  pace: 'PAC',
  shooting: 'SHO',
  passing: 'PAS',
  dribbling: 'DRI',
  defending: 'DEF',
  physical: 'PHY',
};

const QUICK_OPTIONS: { id: QuickMetric; label: string }[] = [
  { id: 'stamina', label: 'Stamina' },
  { id: 'morale', label: 'Morale' },
  { id: 'form', label: 'Form' },
];

const POS_ORDER = ['GK', 'RB', 'LB', 'CB', 'RWB', 'LWB', 'DM', 'CM', 'AM', 'RW', 'LW', 'ST'];
const MENTALITIES: Mentality[] = ['Defensive', 'Balanced', 'Attacking'];
const PASSING_STYLES: PassingStyle[] = ['Short', 'Mixed', 'Direct'];

function ovrTier(ovr: number): string {
  if (ovr >= 85) return 'elite';
  if (ovr >= 78) return 'gold';
  if (ovr >= 70) return 'silver';
  return 'bronze';
}

function attrTone(v: number): Tone {
  if (v >= 78) return 'hi';
  if (v >= 64) return 'mid';
  return 'lo';
}

function bandTone(v: number, hi: number, lo: number): Tone {
  return v >= hi ? 'hi' : v >= lo ? 'mid' : 'lo';
}

function toneForMorale(m: number): Tone {
  return bandTone(m, 75, 55);
}

function toneForFormDelta(d: number): Tone {
  return bandTone(d, 0.4, -0.4);
}

function formDelta(p: Player): number {
  return Math.round((p.form - 6.4) * 10) / 10;
}

function surname(name: string): string {
  return name.split(' ').slice(-1)[0];
}

// Maps a formation slot's y (14 = striker line, 93 = keeper) to a board percentage.
// The line gaps differ per formation (a back three stacks a centre-back above the keeper),
// so the map opens up the space in front of the keeper and keeps the top line inside the board.
function pitchTop(y: number): number {
  if (y >= 88) return 90.5;
  if (y <= 20) return 10.5 + (y - 14) * (5 / 6);
  if (y <= 55) return 15.5 + (y - 20) * (28.5 / 35);
  if (y <= 64) return 44 + (y - 55) * (10 / 9);
  if (y <= 82) return 54 + (y - 64) * (17.5 / 18);
  return 71.5 + (y - 82) * (1.1 / 3);
}

function sortPlayers(list: Player[], mode: SortMode): Player[] {
  const out = list.slice();
  if (mode === 'rating') out.sort((a, b) => playerOverall(b) - playerOverall(a) || a.name.localeCompare(b.name));
  else if (mode === 'position') out.sort((a, b) => POS_ORDER.indexOf(a.position) - POS_ORDER.indexOf(b.position) || playerOverall(b) - playerOverall(a));
  else if (mode === 'wage') out.sort((a, b) => b.wage - a.wage);
  else out.sort((a, b) => a.age - b.age || playerOverall(b) - playerOverall(a));
  return out;
}

function quickMetricFor(p: Player, quick: QuickMetric): { label: string; value: string; tone: Tone } {
  if (quick === 'stamina') {
    const v = Math.round(p.fitness);
    return { label: 'Stamina', value: `${v}%`, tone: attrTone(v) };
  }
  if (quick === 'morale') {
    return { label: 'Morale', value: `${p.morale}`, tone: toneForMorale(p.morale) };
  }
  const d = formDelta(p);
  return {
    label: 'Form',
    value: `${d >= 0 ? '+' : ''}${d.toFixed(1)}`,
    tone: toneForFormDelta(d),
  };
}

function statusWord(quick: QuickMetric, tone: Tone): string {
  if (quick === 'stamina') return tone === 'hi' ? 'Fresh' : tone === 'mid' ? 'Steady' : 'Tired';
  if (quick === 'morale') return tone === 'hi' ? 'High morale' : tone === 'mid' ? 'Steady' : 'Low morale';
  return tone === 'hi' ? 'Good form' : tone === 'mid' ? 'Steady' : 'Poor form';
}


const ROLE_BY_POS: Record<string, string> = {
  GK: 'Sweeper Keeper',
  CB: 'Ball Playing Defender',
  LB: 'Fullback',
  RB: 'Fullback',
  LWB: 'Wing Back',
  RWB: 'Wing Back',
  DM: 'Deep Lying Playmaker',
  CM: 'Box-to-Box Midfielder',
  AM: 'Playmaker',
  LW: 'Inside Forward',
  RW: 'Inside Forward',
  ST: 'Advanced Forward',
};

function roleForPosition(pos: string): string {
  return ROLE_BY_POS[pos] ?? 'Balanced Role';
}

function focusForMentality(m: Mentality): { word: string; line: string } {
  if (m === 'Attacking') return { word: 'ATTACK', line: 'Attack' };
  if (m === 'Defensive') return { word: 'DEFEND', line: 'Defend' };
  return { word: 'BALANCED', line: 'Balanced' };
}

export function SquadPage({ career, onSell, onFormation, onSwapSlots, onAssignSlot, onAutoPick, onUpdateTactics }: SquadPageProps) {
  const [view, setView] = useState<SquadView>('overview');
  const [quick, setQuick] = useState<QuickMetric>('stamina');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [moveFrom, setMoveFrom] = useState<string | null>(null);
  const [group, setGroup] = useState<GroupFilter>('ALL');
  const [sort, setSort] = useState<SortMode>('rating');
  const [query, setQuery] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [tacSlot, setTacSlot] = useState<string | null>(null);
  const pitchPanelRef = useRef<HTMLElement | null>(null);
  const club = getClub(career);
  const squad = useMemo(() => userPlayers(career), [career]);
  const rating = squad.length ? Math.round(squad.reduce((sum, p) => sum + playerOverall(p), 0) / squad.length) : 0;
  const avgAge = squad.length ? (squad.reduce((sum, p) => sum + p.age, 0) / squad.length).toFixed(1) : '0';
  const formation = FORMATION_MAP[career.tactics.formationId] ?? FORMATIONS[0];
  const avgMorale = squad.length ? Math.round(squad.reduce((sum, p) => sum + p.morale, 0) / squad.length) : 0;

  const tacSelectedSlot = tacSlot
    ? formation.slots.find((slot) => slot.id === tacSlot) ?? null
    : formation.slots.find((slot) => slot.position === 'ST') ?? formation.slots[0] ?? null;
  const tacSelectedPlayer = tacSelectedSlot ? career.players[career.tactics.lineup[tacSelectedSlot.id] ?? ''] ?? null : null;
  const tacFocus = focusForMentality(career.tactics.mentality);
  const radarVals: { label: string; value: number }[] = [
    {
      label: 'ATK',
      value: Math.min(100, (career.tactics.mentality === 'Attacking' ? 84 : career.tactics.mentality === 'Balanced' ? 64 : 42) + (career.tactics.tempo - 50) * 0.35),
    },
    {
      label: 'DEF',
      value: Math.min(100, (career.tactics.mentality === 'Defensive' ? 84 : career.tactics.mentality === 'Balanced' ? 66 : 46) + (career.tactics.pressing - 50) * 0.2),
    },
    { label: 'WID', value: Math.max(25, Math.min(100, 20 + career.tactics.width * 0.72)) },
    { label: 'END', value: Math.max(25, Math.min(100, 28 + career.tactics.tempo * 0.66)) },
    {
      label: 'LEN',
      value: career.tactics.passing === 'Direct' ? 84 : career.tactics.passing === 'Mixed' ? 62 : 42,
    },
    {
      label: 'BLD',
      value: career.tactics.passing === 'Short' ? 84 : career.tactics.passing === 'Mixed' ? 64 : 44,
    },
  ];
  const radarPoints = radarVals
    .map((axis, i) => {
      const angle = (-90 + i * 60) * (Math.PI / 180);
      const radius = 12 + (axis.value / 100) * 46;
      return `${(88 + Math.cos(angle) * radius).toFixed(1)},${(88 + Math.sin(angle) * radius).toFixed(1)}`;
    })
    .join(' ');

  const slotPlayers = formation.slots.map((slot) => ({
    slot,
    player: career.players[career.tactics.lineup[slot.id] ?? ''],
  }));
  const slotByPlayer = new Map<string, string>();
  for (const { slot, player } of slotPlayers) if (player) slotByPlayer.set(player.id, slot.id);

  const bench = useMemo(() => {
    const starters = new Set(Object.values(career.tactics.lineup));
    return squad.filter((p) => !starters.has(p.id)).sort((a, b) => playerOverall(b) - playerOverall(a));
  }, [squad, career.tactics.lineup]);

  // The profile shows the picked player, or the best starter when nothing is picked yet.
  const bestStarter = slotPlayers
    .map((s) => s.player)
    .filter((p): p is Player => Boolean(p))
    .sort((a, b) => playerOverall(b) - playerOverall(a))[0];
  const selected = (selectedId ? squad.find((p) => p.id === selectedId) : undefined) ?? bestStarter ?? squad[0] ?? null;
  const moving = moveFrom ? squad.find((p) => p.id === moveFrom) ?? null : null;
  const movingSlot = moving ? slotByPlayer.get(moving.id) : undefined;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = squad.filter((p) => {
      if (group !== 'ALL' && groupForPosition(p.position) !== group) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.position.toLowerCase().includes(q)) return false;
      return true;
    });
    return sortPlayers(filtered, sort);
  }, [squad, group, sort, query]);

  const switchView = (next: SquadView) => {
    setView(next);
    setMoveFrom(null);
    setConfirmId(null);
  };

  // Clicking a player card selects the player, or completes a move that was armed in the profile.
  const handleCardClick = (player: Player, slotId: string | null) => {
    if (!moving) {
      setSelectedId(player.id);
      return;
    }
    if (moving.id === player.id) {
      setMoveFrom(null);
      return;
    }
    const fromSlot = slotByPlayer.get(moving.id);
    if (slotId) {
      if (fromSlot) onSwapSlots(fromSlot, slotId);
      else onAssignSlot(slotId, moving.id);
      setSelectedId(moving.id);
    } else if (fromSlot) {
      onAssignSlot(fromSlot, player.id);
      setSelectedId(player.id);
    } else {
      // Another substitute was picked while a substitute is armed: switch the player coming on.
      setSelectedId(player.id);
      setMoveFrom(player.id);
      return;
    }
    setMoveFrom(null);
  };

  const handlePitchClick = (player: Player | undefined, slotId: string) => {
    if (player) {
      handleCardClick(player, slotId);
      return;
    }
    if (!moving) return;
    onAssignSlot(slotId, moving.id);
    setSelectedId(moving.id);
    setMoveFrom(null);
  };

  const toggleMove = (player: Player) => {
    setSelectedId(player.id);
    setMoveFrom((prev) => (prev === player.id ? null : player.id));
  };

  // Once a move is armed from the profile, put keyboard focus on a card the user can pick next:
  // the armed starter, or the first pitch card when bringing on a substitute.
  useEffect(() => {
    if (!moveFrom) return;
    const panel = pitchPanelRef.current;
    if (!panel) return;
    const target = slotByPlayer.has(moveFrom)
      ? panel.querySelector<HTMLButtonElement>('.pitch-card.is-moving')
      : panel.querySelector<HTMLButtonElement>('.pitch-card');
    target?.focus();
  }, [moveFrom]);

  const handleAutoPick = () => {
    setMoveFrom(null);
    setSelectedId(null);
    onAutoPick();
  };

  const pitchHint = moving
    ? movingSlot
      ? `Moving ${moving.name}. Pick another starter to swap positions, or a substitute to bring on.`
      : `Bringing on ${moving.name}. Pick the starter to replace, or pick the same card to cancel.`
    : 'Pick a face card to open the player profile.';

  return (
    <div className="page squad-page team-page">
      <header className="page-head team-head">
        <div className="page-title">
          <span className="section-kicker">Squad · {club.shortName}</span>
          <h1>
            <Crest club={club} size={42} /> Team Management
          </h1>
          <p>Open a face card for the player profile, swap players and set the tactics.</p>
        </div>
        <div className="team-view-tabs" role="tablist" aria-label="Team management views">
          {VIEWS.map((item) => (
            <button
              key={item.id}
              role="tab"
              aria-selected={view === item.id}
              className={`tab-btn${view === item.id ? ' active' : ''}`}
              onClick={() => switchView(item.id)}
            >
              {item.label}
              {item.id === 'players' && <span>{squad.length}</span>}
            </button>
          ))}
        </div>
      </header>

      <div className="team-meta-row">
        <div className="head-chips team-chips">
          <span className="chip">
            <Users size={14} /> Squad <b>{squad.length}</b>/{MAX_SQUAD}
          </span>
          <span className="chip chip-volt">
            <TrendingUp size={14} /> Rating <b>{rating}</b>
          </span>
          <span className="chip">
            <Banknote size={14} /> Wages <b>{moneyShort(wageSpend(career))}</b>/wk
          </span>
          <span className="chip">
            <Wallet size={14} /> Wage room <b>{moneyShort(wageRoom(career))}</b>/wk
          </span>
          <span className="chip chip-dim">Avg age {avgAge}</span>
          <span className="chip chip-dim">Avg morale {avgMorale}</span>
        </div>
        {view === 'players' && (
          <div className="attr-key" aria-label="Attribute colour key">
            <span className="attr-key-item attr-hi">Strong 78+</span>
            <span className="attr-key-item attr-mid">Steady 64–77</span>
            <span className="attr-key-item attr-lo">Below par</span>
          </div>
        )}
      </div>

      {view === 'overview' && selected && (
        <div className="team-layout ov-layout">
          <section className="pitch-panel ov-pitch-panel panel" aria-label="Starting XI and substitutes" ref={pitchPanelRef}>
            <header className="pitch-panel-head">
              <div>
                <h3>Starting XI · {formation.name}</h3>
                <p className="pitch-hint" aria-live="polite">
                  {pitchHint}
                </p>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleAutoPick}>
                <Shuffle size={14} /> Auto pick XI
              </button>
            </header>

            <div className="quick-row">
              <span className="quick-label">Card badge</span>
              <div className="seg-row" role="group" aria-label="Metric on the face cards">
                {QUICK_OPTIONS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`seg-btn${quick === m.id ? ' active' : ''}`}
                    aria-pressed={quick === m.id}
                    onClick={() => setQuick(m.id)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pitch-board">
              <div className="pitch-surface" aria-hidden="true" />
              <svg className="pitch-lines" viewBox="0 0 680 980" preserveAspectRatio="none" aria-hidden="true">
                <rect x="16" y="16" width="648" height="948" />
                <line x1="16" y1="490" x2="664" y2="490" />
                <circle cx="340" cy="490" r="92" />
                <circle className="pitch-spot" cx="340" cy="490" r="4" />
                <rect x="190" y="16" width="300" height="150" />
                <rect x="268" y="16" width="144" height="62" />
                <circle className="pitch-spot" cx="340" cy="128" r="4" />
                <rect x="190" y="814" width="300" height="150" />
                <rect x="268" y="902" width="144" height="62" />
                <circle className="pitch-spot" cx="340" cy="852" r="4" />
                <path d="M 292 166 A 86 86 0 0 0 388 166" />
                <path d="M 292 814 A 86 86 0 0 1 388 814" />
              </svg>
              {slotPlayers.map(({ slot, player }) => {
                const metric = player ? quickMetricFor(player, quick) : null;
                const ovr = player ? playerOverall(player) : 0;
                const isSelected = !!player && player.id === selected.id;
                const isMoving = !!player && player.id === moveFrom;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    className={`pitch-card${isSelected ? ' is-selected' : ''}${isMoving ? ' is-moving' : ''}${player ? '' : ' is-empty'}`}
                    style={{ left: `${slot.x}%`, top: `${pitchTop(slot.y)}%` }}
                    onClick={() => handlePitchClick(player, slot.id)}
                    aria-label={
                      player && metric
                        ? `${slot.position}: ${player.name}, ${ovr} overall, ${metric.label} ${metric.value}${isSelected ? ', selected' : ''}${isMoving ? ', moving' : ''}`
                        : `${slot.position}: empty`
                    }
                    aria-pressed={isSelected || isMoving}
                  >
                    {player && metric ? (
                      <>
                        <span className="pitch-card-top">
                          <em>{slot.position}</em>
                          <b>{ovr}</b>
                        </span>
                        <span className="pitch-card-face">
                          <PlayerFace name={player.name} />
                          <i className={`pitch-card-metric m-${metric.tone}`}>{metric.value}</i>
                        </span>
                        <span className="pitch-card-name">{surname(player.name)}</span>
                      </>
                    ) : (
                      <span className="pitch-card-empty">{slot.position}</span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="pitch-legend">
              <span>
                <i className="tone-dot tone-hi" /> {quick === 'form' ? 'Good form' : quick === 'morale' ? 'High morale' : 'Fresh'}
              </span>
              <span>
                <i className="tone-dot tone-mid" /> Steady
              </span>
              <span>
                <i className="tone-dot tone-lo" /> {quick === 'form' ? 'Poor form' : quick === 'morale' ? 'Low morale' : 'Tired'}
              </span>
              <span className="pitch-legend-note">{formation.summary}</span>
            </div>

            <div className="ov-bench">
              <div className="ov-bench-head">
                <h4>
                  Substitutes <span>{bench.length}</span>
                </h4>
                <p>Pick a substitute to open their face card, then use Bring into XI to bring them on.</p>
              </div>
              {bench.length === 0 ? (
                <p className="panel-empty">Every player in the squad is in the starting XI.</p>
              ) : (
                <div className="ov-bench-row">
                  {bench.map((p) => {
                    const ovr = playerOverall(p);
                    const isSelected = p.id === selected.id;
                    const isMoving = p.id === moveFrom;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        className={`bench-card${isSelected ? ' is-selected' : ''}${isMoving ? ' is-moving' : ''}`}
                        onClick={() => handleCardClick(p, null)}
                        aria-label={`Substitute: ${p.name}, ${ovr} overall, ${p.position}${isSelected ? ', selected' : ''}${isMoving ? ', moving' : ''}`}
                        aria-pressed={isSelected || isMoving}
                      >
                        <span className="bench-card-face">
                          <PlayerFace name={p.name} />
                          <b className={`bench-card-ovr tier-${ovrTier(ovr)}`}>{ovr}</b>
                        </span>
                        <strong>{surname(p.name)}</strong>
                        <small>{p.position}</small>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          <PlayerProfile
            player={selected}
            starter={slotByPlayer.has(selected.id)}
            isMoving={moving?.id === selected.id}
            onToggleMove={() => toggleMove(selected)}
          />
        </div>
      )}

      {view === 'tactics' && (
        <div className="fc-tac">
          <header className="fc-tac-top">
            <div className="fc-tac-title">
              <span className="fc-tac-logo" aria-hidden="true">
                FC<b>27</b>
              </span>
              <h2>Edit Tactic</h2>
              <span className="fc-tac-crumb">Team Tactics</span>
              <span className="fc-tac-crumb is-active">Player Roles</span>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleAutoPick}>
              <Shuffle size={14} /> Auto pick XI
            </button>
          </header>

          <div className="fc-tac-grid">
            <section className="fc-tac-board-wrap">
              <div className="fc-tac-board-head">
                <div>
                  <span className="fc-tac-board-kicker">Tactical view</span>
                  <h3>
                    {career.tactics.mentality === 'Defensive'
                      ? 'Without Ball'
                      : career.tactics.mentality === 'Attacking'
                        ? 'With Ball'
                        : 'In Possession'}
                  </h3>
                </div>
                <span className="fc-tac-formation">{formation.id}</span>
              </div>

              <div className="pitch-board fc-tac-pitch">
                <div className="pitch-surface" aria-hidden="true" />
                <svg className="pitch-lines" viewBox="0 0 680 980" preserveAspectRatio="none" aria-hidden="true">
                  <rect x="16" y="16" width="648" height="948" />
                  <line x1="16" y1="490" x2="664" y2="490" />
                  <circle cx="340" cy="490" r="92" />
                  <circle className="pitch-spot" cx="340" cy="490" r="4" />
                  <rect x="190" y="16" width="300" height="150" />
                  <rect x="268" y="16" width="144" height="62" />
                  <rect x="190" y="814" width="300" height="150" />
                  <rect x="268" y="902" width="144" height="62" />
                  <path d="M 292 166 A 86 86 0 0 0 388 166" />
                  <path d="M 292 814 A 86 86 0 0 1 388 814" />
                </svg>
                {formation.slots.map((slot) => {
                  const player = career.players[career.tactics.lineup[slot.id] ?? ''];
                  const isActive = tacSelectedSlot?.id === slot.id;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      className={`fc-tac-card${isActive ? ' is-active' : ''}`}
                      style={{ left: `${slot.x}%`, top: `${pitchTop(slot.y)}%` }}
                      onClick={() => setTacSlot(slot.id)}
                      aria-pressed={isActive}
                      aria-label={`${slot.position}: ${player ? player.name : 'empty'}`}
                    >
                      <strong>{player ? surname(player.name) : '—'}</strong>
                      <span>{roleForPosition(slot.position)}</span>
                      <small>{tacFocus.line}</small>
                      <em>{slot.position}</em>
                    </button>
                  );
                })}
              </div>

              <div className="fc-tac-controls">
                <div className="tactic-field">
                  <span className="tactic-label">Formation</span>
                  <div className="seg-row tactic-seg" role="group" aria-label="Formation">
                    {FORMATIONS.filter((f) => FORMATION_IDS.includes(f.id)).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className={`seg-btn${career.tactics.formationId === f.id ? ' active' : ''}`}
                        aria-pressed={career.tactics.formationId === f.id}
                        onClick={() => onFormation(f.id)}
                      >
                        {f.id}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="tactic-field">
                  <span className="tactic-label">Mentality</span>
                  <div className="seg-row tactic-seg" role="group" aria-label="Mentality">
                    {MENTALITIES.map((m) => (
                      <button
                        key={m}
                        type="button"
                        className={`seg-btn${career.tactics.mentality === m ? ' active' : ''}`}
                        aria-pressed={career.tactics.mentality === m}
                        onClick={() => onUpdateTactics({ mentality: m })}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="tactic-field">
                  <span className="tactic-label">Passing</span>
                  <div className="seg-row tactic-seg" role="group" aria-label="Passing style">
                    {PASSING_STYLES.map((ps) => (
                      <button
                        key={ps}
                        type="button"
                        className={`seg-btn${career.tactics.passing === ps ? ' active' : ''}`}
                        aria-pressed={career.tactics.passing === ps}
                        onClick={() => onUpdateTactics({ passing: ps })}
                      >
                        {ps}
                      </button>
                    ))}
                  </div>
                </div>
                {(
                  [
                    { key: 'pressing', label: 'Pressing', low: 'Drop off', high: 'Press high' },
                    { key: 'tempo', label: 'Tempo', low: 'Patient', high: 'Fast' },
                    { key: 'width', label: 'Width', low: 'Narrow', high: 'Wide' },
                  ] as const
                ).map((row) => (
                  <label className="tactic-slider fc-tac-slider" key={row.key}>
                    <span>
                      {row.label} <b>{career.tactics[row.key]}</b>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={career.tactics[row.key]}
                      onChange={(e) => onUpdateTactics({ [row.key]: Number(e.target.value) })}
                      aria-label={row.label}
                    />
                    <small>
                      <span>{row.low}</span>
                      <span>{row.high}</span>
                    </small>
                  </label>
                ))}
              </div>
            </section>

            <aside className="fc-tac-detail">
              {tacSelectedPlayer && tacSelectedSlot ? (
                <>
                  <div className="fc-tac-player">
                    <span className="fc-tac-face">
                      <PlayerFace name={tacSelectedPlayer.name} />
                    </span>
                    <div>
                      <span className="fc-tac-posline">
                        {[tacSelectedPlayer.position, ...tacSelectedPlayer.altPositions].slice(0, 5).join(' · ')}
                      </span>
                      <h3>
                        {tacSelectedPlayer.nationality} {tacSelectedPlayer.name}
                      </h3>
                    </div>
                    <span className="fc-tac-ovr">
                      <b>{playerOverall(tacSelectedPlayer)}</b>
                    </span>
                  </div>

                  <div className="fc-tac-block">
                    <span className="fc-tac-block-kicker">Role</span>
                    <h4>{roleForPosition(tacSelectedSlot.position)}</h4>
                    <p>
                      A {roleForPosition(tacSelectedSlot.position).toLowerCase()} who reads the game well, links play
                      with team-mates and follows the team instructions in and out of possession.
                    </p>
                  </div>

                  <div className="fc-tac-block">
                    <span className="fc-tac-block-kicker">Focus</span>
                    <h4>{tacFocus.word}</h4>
                    <p>
                      With a {tacFocus.line.toLowerCase()} focus, {surname(tacSelectedPlayer.name)} will concentrate on
                      the team plan, holding the shape and taking the chances that come in this area of the pitch.
                    </p>
                  </div>

                  <div className="fc-tac-analysis">
                    <ul className="fc-tac-notes">
                      <li className="is-good">{career.tactics.passing} passing game</li>
                      <li className="is-good">{career.tactics.mentality} mentality shape</li>
                      <li className={career.tactics.width < 45 ? 'is-warn' : 'is-good'}>
                        {career.tactics.width < 45 ? 'Narrow width' : 'Wide options'}
                      </li>
                      <li className={career.tactics.pressing > 70 ? 'is-warn' : 'is-good'}>
                        {career.tactics.pressing > 70 ? 'High pressing line' : 'Compact defensive shape'}
                      </li>
                    </ul>
                    <div className="fc-tac-radar">
                      <span className="fc-tac-radar-title">Team Tactical Analysis</span>
                      <svg viewBox="0 0 176 176" role="img" aria-label="Team tactical analysis radar">
                        <polygon points="88,30 138,59 138,117 88,146 38,117 38,59" className="fc-radar-grid" />
                        <polygon points="88,48 121,67 121,109 88,128 55,109 55,67" className="fc-radar-grid" />
                        <line x1="88" y1="88" x2="88" y2="30" className="fc-radar-spoke" />
                        <line x1="88" y1="88" x2="138" y2="59" className="fc-radar-spoke" />
                        <line x1="88" y1="88" x2="138" y2="117" className="fc-radar-spoke" />
                        <line x1="88" y1="88" x2="88" y2="146" className="fc-radar-spoke" />
                        <line x1="88" y1="88" x2="38" y2="117" className="fc-radar-spoke" />
                        <line x1="88" y1="88" x2="38" y2="59" className="fc-radar-spoke" />
                        <polygon points={radarPoints} className="fc-radar-shape" />
                        <text x="88" y="20" textAnchor="middle">ATK</text>
                        <text x="152" y="54" textAnchor="middle">DEF</text>
                        <text x="152" y="126" textAnchor="middle">WID</text>
                        <text x="88" y="164" textAnchor="middle">END</text>
                        <text x="24" y="126" textAnchor="middle">LEN</text>
                        <text x="24" y="54" textAnchor="middle">BLD</text>
                      </svg>
                    </div>
                  </div>
                </>
              ) : (
                <p className="panel-empty">Pick a player card on the pitch to see the role.</p>
              )}
            </aside>
          </div>
        </div>
      )}

      {view === 'players' && (
        <>
          <div className="toolbar">
            <div className="seg-row" role="group" aria-label="Position filter">
              {GROUPS.map((g) => (
                <button
                  key={g.id}
                  className={`seg-btn${group === g.id ? ' active' : ''}`}
                  onClick={() => setGroup(g.id)}
                  aria-pressed={group === g.id}
                >
                  {g.label}
                </button>
              ))}
            </div>
            <label className="search-box">
              <Search size={15} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search players"
                aria-label="Search players"
              />
            </label>
            <label className="sort-box">
              <span>Sort</span>
              <select value={sort} onChange={(e) => setSort(e.target.value as SortMode)} aria-label="Sort players">
                <option value="rating">Rating</option>
                <option value="position">Position</option>
                <option value="wage">Wage</option>
                <option value="age">Age</option>
              </select>
            </label>
          </div>

          {visible.length === 0 ? (
            <p className="panel-empty">No players match this filter.</p>
          ) : (
            <div className="squad-grid">
              {visible.map((p) => {
                const ovr = playerOverall(p);
                const offer = getSaleOffer(p);
                const delta = formDelta(p);
                return (
                  <article className="player-card" key={p.id}>
                    <div className="pc-top">
                      <div className={`pc-face tier-${ovrTier(ovr)}`}>
                        <PlayerFace name={p.name} />
                        <span className="pc-face-ovr">
                          <b>{ovr}</b>
                          <small>{p.position}</small>
                        </span>
                      </div>
                      <div className="pc-id">
                        <strong>{p.name}</strong>
                        <small>
                          #{p.number} · {p.age} yrs · {p.nationality}
                        </small>
                        <div className="pc-mods">
                          <span className={`pc-mod mod-${attrTone(Math.round(p.fitness))}`}>
                            Stamina <b>{p.fitness}%</b>
                          </span>
                          <span className={`pc-mod mod-${toneForMorale(p.morale)}`}>
                            Morale <b>{p.morale}</b>
                          </span>
                          <span className={`pc-mod mod-${toneForFormDelta(delta)}`}>
                            Form <b>{delta >= 0 ? '+' : ''}{delta.toFixed(1)}</b>
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="pc-attrs">
                      {ATTR_KEYS.map((k) => (
                        <div className={`pc-attr attr-${attrTone(p.attrs[k])}`} key={k} title={`${ATTR_LABELS[k]}: ${p.attrs[k]}`}>
                          <span>{ATTR_SHORT[k]}</span>
                          <b>{p.attrs[k]}</b>
                          <i>
                            <em style={{ width: `${p.attrs[k]}%` }} />
                          </i>
                        </div>
                      ))}
                    </div>
                    <div className="pc-foot">
                      <span className="pc-meta">
                        {moneyShort(p.wage)}/wk · {p.contractYears}y left
                      </span>
                      <button
                        className={`pc-sell${confirmId === p.id ? ' is-confirm' : ''}`}
                        onClick={() => {
                          if (confirmId === p.id) {
                            onSell(p.id);
                            setConfirmId(null);
                          } else {
                            setConfirmId(p.id);
                          }
                        }}
                        title={
                          confirmId === p.id
                            ? `Click again to confirm selling ${p.name}`
                            : `Sell ${p.name} for ${moneyShort(offer)}`
                        }
                      >
                        {confirmId === p.id ? 'Confirm sale' : `Sell ${moneyShort(offer)}`}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

interface PlayerProfileProps {
  player: Player;
  starter: boolean;
  isMoving: boolean;
  onToggleMove: () => void;
}

function PlayerProfile({ player, starter, isMoving, onToggleMove }: PlayerProfileProps) {
  const ovr = playerOverall(player);
  const delta = formDelta(player);
  const formTone: Tone = toneForFormDelta(delta);
  const moraleTone: Tone = toneForMorale(player.morale);
  const staminaTone = attrTone(Math.round(player.fitness));
  const face = playerFace(player.name);
  const positions = [player.position, ...player.altPositions];
  const status: { key: QuickMetric; label: string; value: string; tone: Tone }[] = [
    { key: 'form', label: 'Form', value: `${delta >= 0 ? '+' : ''}${delta.toFixed(1)}`, tone: formTone },
    { key: 'morale', label: 'Morale', value: `${player.morale}`, tone: moraleTone },
    { key: 'stamina', label: 'Stamina', value: `${player.fitness}%`, tone: staminaTone },
  ];

  return (
    <aside className="ov-profile panel" aria-label={`Player profile: ${player.name}`}>
      <div className="ovp-top">
        <div className={`ovp-face tier-${ovrTier(ovr)}`}>
          <PlayerFace name={player.name} />
        </div>
        <div className="ovp-id">
          <span className="ovp-pos">
            {positions.join(' · ')} <i>·</i> #{player.number}
          </span>
          <h3>{player.name}</h3>
          <p>
            {player.nationality} <i>·</i> {player.age} yrs <i>·</i> {player.foot} foot
          </p>
        </div>
        <div className={`ovp-ovr tier-${ovrTier(ovr)}`} aria-label={`Overall ${ovr}`}>
          <b>{ovr}</b>
          <small>OVR</small>
        </div>
      </div>

      <div className="ovp-sub">
        <span>
          Current <b>{ovr}</b>
        </span>
        <span>
          Potential <b>{player.potential}</b>
        </span>
        <span>
          Role <b>{starter ? 'Starter' : 'Substitute'}</b>
        </span>
      </div>

      <div className="ovp-status">
        {status.map((s) => (
          <div className={`ovp-stat st-${s.tone}`} key={s.key}>
            <span>{s.label}</span>
            <b>{s.value}</b>
            <small>{statusWord(s.key, s.tone)}</small>
          </div>
        ))}
      </div>

      <button type="button" className={`btn btn-sm ovp-move${isMoving ? ' is-armed' : ''}`} onClick={onToggleMove} aria-pressed={isMoving}>
        {isMoving ? <X size={15} /> : <ArrowLeftRight size={15} />}
        {isMoving ? 'Cancel move' : starter ? 'Move player' : 'Bring into XI'}
      </button>
      {isMoving && (
        <p className="ovp-moving" role="status">
          {starter
            ? `Pick another starter to swap with ${surname(player.name)}, or a substitute to bring on.`
            : `Pick the starter to replace with ${surname(player.name)}. Pick this card again to cancel.`}
        </p>
      )}

      <div className="ovp-columns">
      <div className="ovp-attrs">
        <h4 className="ovp-sec">Attributes</h4>
        <div className="ovp-attr-list">
          {ATTR_KEYS.map((k) => {
            const v = player.attrs[k];
            const tone = attrTone(v);
            return (
              <div className={`ovp-attr at-${tone}`} key={k} title={`${ATTR_LABELS[k]}: ${v}`}>
                <span>{ATTR_LABELS[k]}</span>
                <b>{v}</b>
                <i aria-hidden="true">
                  <em style={{ width: `${v}%` }} />
                </i>
              </div>
            );
          })}
        </div>
      </div>

      <div className="ovp-facts-wrap">
        <h4 className="ovp-sec">Player details</h4>
        <dl className="ovp-facts">
          <div>
            <dt>Age</dt>
            <dd>{player.age}</dd>
          </div>
          <div>
            <dt>Nationality</dt>
            <dd>{player.nationality}</dd>
          </div>
          <div>
            <dt>Preferred foot</dt>
            <dd>{player.foot}</dd>
          </div>
          <div>
            <dt>Positions</dt>
            <dd>{positions.join(' · ')}</dd>
          </div>
          <div>
            <dt>Contract</dt>
            <dd>
              {player.contractYears} yr{player.contractYears === 1 ? '' : 's'} left
            </dd>
          </div>
          <div>
            <dt>Wage</dt>
            <dd>{moneyShort(player.wage)}/wk</dd>
          </div>
        </dl>
      </div>
      </div>

      <div className="ovp-playstyle">
        <h4 className="ovp-sec">Play style</h4>
        {player.trait ? (
          <span className="ovp-style-chip">
            <i className="ovp-style-icon" aria-hidden="true">
              ◆
            </i>
            {player.trait}
          </span>
        ) : (
          <span className="ovp-style-chip is-empty">Balanced all-round game</span>
        )}
      </div>

      {face ? (
        <a
          className="ovp-credit"
          href={face.creditUrl}
          target="_blank"
          rel="noreferrer"
          title="Open the photo credit and licence on Wikimedia Commons"
        >
          Photo: {face.artist} · {face.license} <ExternalLink size={11} aria-hidden="true" />
        </a>
      ) : (
        <p className="ovp-credit is-muted">Monogram card · no free photo found for this player</p>
      )}
    </aside>
  );
}
