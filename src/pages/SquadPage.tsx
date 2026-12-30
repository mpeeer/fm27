import { useMemo, useState } from 'react';
import { Banknote, Search, Shuffle, SlidersHorizontal, TrendingUp, Users, Wallet } from 'lucide-react';
import { FORMATIONS, FORMATION_IDS, FORMATION_MAP, MAX_SQUAD, groupForPosition } from '../game/data';
import { getClub, getSaleOffer, userPlayers, wageRoom, wageSpend } from '../game/career';
import { ATTR_KEYS, ATTR_LABELS, playerOverall } from '../game/player';
import { moneyShort } from '../game/format';
import type { AttrKey, Career, FormationId, Mentality, PassingStyle, Player, Tactics } from '../game/types';
import { Crest } from '../components/Crest';

interface SquadPageProps {
  career: Career;
  onSell: (playerId: string) => void;
  onFormation: (formationId: FormationId) => void;
  onSwapSlots: (slotA: string, slotB: string) => void;
  onAutoPick: () => void;
  onUpdateTactics: (patch: Partial<Pick<Tactics, 'mentality' | 'pressing' | 'tempo' | 'width' | 'passing'>>) => void;
}

type GroupFilter = 'ALL' | 'GK' | 'DEF' | 'MID' | 'FWD';
type SortMode = 'rating' | 'position' | 'wage' | 'age';
type SquadView = 'pitch' | 'players';
type QuickMetric = 'stamina' | 'morale' | 'form';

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

const POS_ORDER = ['GK', 'RB', 'LB', 'CB', 'RWB', 'LWB', 'DM', 'CM', 'AM', 'RW', 'LW', 'ST'];
const MENTALITIES: Mentality[] = ['Defensive', 'Balanced', 'Attacking'];
const PASSING_STYLES: PassingStyle[] = ['Short', 'Mixed', 'Direct'];

function ovrTier(ovr: number): string {
  if (ovr >= 85) return 'elite';
  if (ovr >= 78) return 'gold';
  if (ovr >= 70) return 'silver';
  return 'bronze';
}

function attrTone(v: number): 'hi' | 'mid' | 'lo' {
  if (v >= 78) return 'hi';
  if (v >= 64) return 'mid';
  return 'lo';
}

function formDelta(p: Player): number {
  return Math.round((p.form - 6.4) * 10) / 10;
}

function sortPlayers(list: Player[], mode: SortMode): Player[] {
  const out = list.slice();
  if (mode === 'rating') out.sort((a, b) => playerOverall(b) - playerOverall(a) || a.name.localeCompare(b.name));
  else if (mode === 'position') out.sort((a, b) => POS_ORDER.indexOf(a.position) - POS_ORDER.indexOf(b.position) || playerOverall(b) - playerOverall(a));
  else if (mode === 'wage') out.sort((a, b) => b.wage - a.wage);
  else out.sort((a, b) => a.age - b.age || playerOverall(b) - playerOverall(a));
  return out;
}

function quickMetricFor(p: Player, quick: QuickMetric): { label: string; value: string; tone: 'hi' | 'mid' | 'lo'; pct: number } {
  if (quick === 'stamina') {
    return { label: 'Stamina', value: `${p.fitness}%`, tone: attrTone(p.fitness), pct: p.fitness };
  }
  if (quick === 'morale') {
    return { label: 'Morale', value: `${p.morale}`, tone: p.morale >= 75 ? 'hi' : p.morale >= 55 ? 'mid' : 'lo', pct: p.morale };
  }
  const d = formDelta(p);
  return {
    label: 'Form',
    value: `${d >= 0 ? '+' : ''}${d.toFixed(1)}`,
    tone: d >= 0.4 ? 'hi' : d >= -0.4 ? 'mid' : 'lo',
    pct: Math.max(0, Math.min(100, p.form * 10)),
  };
}

export function SquadPage({ career, onSell, onFormation, onSwapSlots, onAutoPick, onUpdateTactics }: SquadPageProps) {
  const [view, setView] = useState<SquadView>('pitch');
  const [quick, setQuick] = useState<QuickMetric>('stamina');
  const [pickSlot, setPickSlot] = useState<string | null>(null);
  const [group, setGroup] = useState<GroupFilter>('ALL');
  const [sort, setSort] = useState<SortMode>('rating');
  const [query, setQuery] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const club = getClub(career);
  const squad = useMemo(() => userPlayers(career), [career]);
  const rating = squad.length ? Math.round(squad.reduce((sum, p) => sum + playerOverall(p), 0) / squad.length) : 0;
  const avgAge = squad.length ? (squad.reduce((sum, p) => sum + p.age, 0) / squad.length).toFixed(1) : '0';
  const formation = FORMATION_MAP[career.tactics.formationId] ?? FORMATIONS[0];
  const avgMorale = squad.length ? Math.round(squad.reduce((sum, p) => sum + p.morale, 0) / squad.length) : 0;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = squad.filter((p) => {
      if (group !== 'ALL' && groupForPosition(p.position) !== group) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.position.toLowerCase().includes(q)) return false;
      return true;
    });
    return sortPlayers(filtered, sort);
  }, [squad, group, sort, query]);

  const pickSlotPlayer = (slotId: string) => {
    if (!pickSlot) {
      setPickSlot(slotId);
      return;
    }
    if (pickSlot === slotId) {
      setPickSlot(null);
      return;
    }
    onSwapSlots(pickSlot, slotId);
    setPickSlot(null);
  };

  return (
    <div className="page squad-page team-page">
      <header className="page-head">
        <div className="page-title">
          <span className="section-kicker">Team management</span>
          <h1>
            <Crest club={club} size={40} /> {club.shortName}
          </h1>
          <p>Shape the XI on the pitch, switch the quick view between stamina, morale and form, and tune the tactics.</p>
        </div>
        <div className="head-chips">
          <span className="chip">
            <Users size={14} /> Squad <b>{squad.length}</b>/{MAX_SQUAD}
          </span>
          <span className="chip">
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
      </header>

      <div className="team-view-row">
        <div className="team-view-tabs" role="tablist" aria-label="Squad view">
          <button
            role="tab"
            aria-selected={view === 'pitch'}
            className={`tab-btn${view === 'pitch' ? ' active' : ''}`}
            onClick={() => setView('pitch')}
          >
            Pitch &amp; tactics
          </button>
          <button
            role="tab"
            aria-selected={view === 'players'}
            className={`tab-btn${view === 'players' ? ' active' : ''}`}
            onClick={() => setView('players')}
          >
            Player list
          </button>
        </div>
        {view === 'players' && (
          <div className="attr-key" aria-label="Attribute colour key">
            <span className="attr-key-item attr-hi">Green · strong 78+</span>
            <span className="attr-key-item attr-mid">Grey · steady 64–77</span>
            <span className="attr-key-item attr-lo">Red · below par</span>
          </div>
        )}
      </div>

      {view === 'pitch' ? (
        <div className="team-layout">
          <section className="pitch-panel panel">
            <header className="pitch-panel-head">
              <div>
                <h3>Starting XI · {formation.name}</h3>
                <p className="pitch-hint">
                  {pickSlot
                    ? 'Now pick another player on the pitch to swap positions.'
                    : 'Pick a player, then pick another to swap. Use the quick toggles to see stamina, morale or form.'}
                </p>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onAutoPick}>
                <Shuffle size={14} /> Auto pick XI
              </button>
            </header>

            <div className="quick-row">
              <span className="quick-label">Quick view</span>
              <div className="seg-row" role="group" aria-label="Quick player metric">
                {(['stamina', 'morale', 'form'] as QuickMetric[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`seg-btn${quick === m ? ' active' : ''}`}
                    aria-pressed={quick === m}
                    onClick={() => setQuick(m)}
                  >
                    {m === 'stamina' ? 'Stamina' : m === 'morale' ? 'Morale' : 'Form'}
                  </button>
                ))}
              </div>
            </div>

            <div className="pitch-board">
              <div className="pitch-surface" aria-hidden="true" />
              {formation.slots.map((slot) => {
                const player = career.players[career.tactics.lineup[slot.id] ?? ''];
                const metric = player ? quickMetricFor(player, quick) : null;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    className={`pitch-slot${pickSlot === slot.id ? ' is-picked' : ''}${player ? '' : ' is-empty'}`}
                    style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                    onClick={() => pickSlotPlayer(slot.id)}
                    aria-label={`${slot.position}: ${player ? `${player.name}, ${metric?.label} ${metric?.value}` : 'empty'}`}
                    aria-pressed={pickSlot === slot.id}
                  >
                    {player && metric ? (
                      <>
                        <span className="slot-top">
                          <b>{player.number}</b>
                          <em className={`tone-${metric.tone}`}>{metric.value}</em>
                        </span>
                        <strong>{player.name.split(' ').slice(-1)[0]}</strong>
                        <small>
                          {slot.position} · {playerOverall(player)} OVR
                        </small>
                      </>
                    ) : (
                      <span>{slot.position}</span>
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
          </section>

          <section className="tactics-panel panel">
            <header className="panel-head">
              <h3>
                <SlidersHorizontal size={16} /> Custom tactics
              </h3>
            </header>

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
                {PASSING_STYLES.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={`seg-btn${career.tactics.passing === p ? ' active' : ''}`}
                    aria-pressed={career.tactics.passing === p}
                    onClick={() => onUpdateTactics({ passing: p })}
                  >
                    {p}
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
              <label className="tactic-slider" key={row.key}>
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
          </section>
        </div>
      ) : (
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
                      <div className={`pc-rating tier-${ovrTier(ovr)}`}>
                        <b>{ovr}</b>
                        <span>{p.position}</span>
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
                          <span className={`pc-mod mod-${p.morale >= 75 ? 'hi' : p.morale >= 55 ? 'mid' : 'lo'}`}>
                            Morale <b>{p.morale}</b>
                          </span>
                          <span className={`pc-mod mod-${delta >= 0.4 ? 'hi' : delta >= -0.4 ? 'mid' : 'lo'}`}>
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
