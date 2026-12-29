import { useState, type CSSProperties } from 'react';
import {
  ArrowRightLeft,
  CalendarDays,
  Check,
  Dumbbell,
  Flag,
  Globe,
  Info,
  Lock,
  LogOut,
  Play,
  Search,
  Shield,
  Sparkles,
  Target,
  Trophy,
  Users,
} from 'lucide-react';
import {
  FORMATIONS,
  FORMATION_MAP,
  MENTALITIES,
  PASSING_STYLES,
  TRAINING_INTENSITIES,
  groupForPosition,
  totalRoundsFor,
} from '../game/data';
import { formatDateShort } from '../game/format';
import {
  INTL_SQUAD_CAP,
  INTL_TRAINING_FOCUSES,
  INTL_FOCUS_MAP,
  NATIONS,
  addIntlSquadPlayer,
  assignIntlPlayerToSlot,
  autoPickIntlLineup,
  autoPickIntlSquad,
  cohesionLabel,
  completeIntlFixture,
  findIntlFixture,
  intlFixtureLockReason,
  intlProfileForTeam,
  intlSquadIds,
  intlStageLabel,
  intlTeamName,
  intlTrainingPreview,
  isIntlFixturePlayable,
  isWorldCupSummer,
  leaveNationalJob,
  nationStrength,
  nationTeamId,
  nationalPool,
  nationsForLeague,
  nextWorldCupYear,
  parseNationTeamId,
  removeIntlSquadPlayer,
  setIntlFormation,
  swapIntlSlots,
  takeNationalJob,
  updateIntlInstructions,
  updateIntlTrainingDay,
  worldCupGroupTable,
  worldCupStageLabel,
  worldCupYear,
  type IntlMutation,
  type NationBrand,
} from '../game/international';
import { ATTR_LABELS, fitLabel, playerOverall, roleFit, teamShortName } from '../game/player';
import type {
  AttrKey,
  Career,
  IntlFixture,
  IntlStage,
  IntlTrainingFocus,
  Player,
  TrainingIntensity,
} from '../game/types';
import { MatchConsole, type ConsoleTeam } from '../components/MatchConsole';
import { Avatar, OverallBadge, PosBadge } from '../components/PlayerVisuals';

export interface InternationalPageProps {
  view: 'team' | 'training' | 'world-cup';
  career: Career;
  onChange: (next: Career, toast?: string, tone?: 'success' | 'info' | 'error') => void;
  notify: (message: string, tone?: 'success' | 'info' | 'error') => void;
  onLock: (locked: boolean) => void;
}

type ChangeFn = InternationalPageProps['onChange'];
type NotifyFn = InternationalPageProps['notify'];

const INTENSITY_CLASS: Record<TrainingIntensity, string> = {
  Rest: 'rest',
  Light: 'light',
  Normal: 'normal',
  Intense: 'intense',
};

const PREVIEW_INTENSITY_CLASS: Record<string, string> = {
  Light: 'light',
  Balanced: 'normal',
  High: 'intense',
  'Very high': 'intense',
};

const GROUP_ORDER: Record<'GK' | 'DEF' | 'MID' | 'ATT', number> = { GK: 0, DEF: 1, MID: 2, ATT: 3 };

function inkFor(hex: string): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? '#12211f' : '#ffffff';
}

function levelWord(value: number): string {
  if (value <= 35) return 'Low';
  if (value <= 47) return 'Measured';
  if (value <= 60) return 'Balanced';
  if (value <= 72) return 'High';
  return 'Very high';
}

function seasonTag(year: number): string {
  return `${year - 1}/${String(year).slice(2)}`;
}

/** Compact date for fixture rows: "9 Oct" instead of "Sat 9 Oct". */
function dayMonth(iso: string): string {
  return formatDateShort(iso).replace(/^[A-Za-z]+\s+/, '');
}

/** Original colour roundel for a national team. No official federation crests are used. */
function NationBadge({ nation, size, className = '' }: { nation: NationBrand; size?: number; className?: string }) {
  const style: CSSProperties = size
    ? { width: size, height: size, fontSize: Math.max(7, Math.round(size * 0.29)) }
    : {};
  return (
    <span
      className={`nation-badge ${className}`.trim()}
      style={{
        ...style,
        backgroundColor: nation.colors.primary,
        color: inkFor(nation.colors.primary),
        boxShadow: `inset 0 0 0 ${size ? Math.max(2, Math.round(size * 0.07)) : 3}px ${nation.colors.secondary}, 0 5px 12px -8px rgba(7, 27, 25, 0.55)`,
      }}
      aria-hidden="true"
    >
      {nation.abbr}
    </span>
  );
}

function NationDot({ teamId, size = 20 }: { teamId: string; size?: number }) {
  const nation = NATIONS[parseNationTeamId(teamId) ?? ''];
  if (!nation) return null;
  return <NationBadge nation={nation} size={size} />;
}

function consoleTeamFor(teamId: string): ConsoleTeam {
  const nation = NATIONS[parseNationTeamId(teamId) ?? ''];
  const name = nation?.name ?? teamId;
  return {
    id: teamId,
    name,
    shortName: name,
    colors: nation?.colors ?? { primary: '#1d4ed8', secondary: '#ffffff' },
    badge: nation ? <NationBadge nation={nation} /> : undefined,
  };
}

function commitMutation(mutation: IntlMutation, onChange: ChangeFn, notify: NotifyFn): void {
  if (mutation.ok) onChange(mutation.career, mutation.message, mutation.tone);
  else notify(mutation.message, mutation.tone);
}

function clubOrPool(player: Player): string {
  return player.teamId ? teamShortName(player.teamId) : 'National pool';
}

/** The next fixture involving the user's nation that still has to be played. */
function nextUpcomingFixture(career: Career): IntlFixture | null {
  const intl = career.international;
  const nationId = intl?.nationId;
  if (!nationId) return null;
  const userTeam = nationTeamId(nationId);
  const all: IntlFixture[] = [...intl.friendlies, ...(intl.worldCup?.fixtures ?? [])];
  return (
    all
      .filter((f) => !f.result && (f.homeTeamId === userTeam || f.awayTeamId === userTeam))
      .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))[0] ?? null
  );
}

/** Friendly lock reasons come from the engine; World Cup fixtures get a clearer explanation. */
function lockReasonFor(career: Career, fixture: IntlFixture): string {
  const reason = intlFixtureLockReason(career, fixture);
  if (reason && reason !== 'Not available yet.') return reason;
  if (fixture.competition === 'world-cup') {
    const wc = career.international.worldCup;
    if (!wc) return 'The World Cup has not started yet.';
    if (fixture.stage === 'group') return 'Play your earlier group match first. The other matches in this round are simulated once yours is done.';
    return 'The previous knockout round is still to be decided.';
  }
  return reason ?? 'Not available yet.';
}

// ---------- Small shared pieces ----------

function StrengthBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="strength-bar-row">
      <span>{label}</span>
      <div className="meter"><span style={{ width: `${Math.min(100, value)}%` }} /></div>
      <strong>{Math.round(value)}</strong>
    </div>
  );
}

function SliderRow({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  hint: string;
}) {
  return (
    <div className="slider-row">
      <div className="slider-head">
        <span className="setup-label">{label}</span>
        <span className="slider-value">{levelWord(value)} <b>{value}</b></span>
      </div>
      <input
        type="range"
        min={20}
        max={80}
        step={5}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={`${label}: ${levelWord(value)}`}
        style={{ '--fill': `${((value - 20) / 60) * 100}%` } as CSSProperties}
      />
      <p className="field-hint">{hint}</p>
    </div>
  );
}

function NextFixtureCard({
  career,
  fixture,
  onPlay,
}: {
  career: Career;
  fixture: IntlFixture | null;
  onPlay: (fixture: IntlFixture) => void;
}) {
  const intl = career.international;
  const userTeamId = intl.nationId ? nationTeamId(intl.nationId) : null;
  const wc = intl.worldCup;

  if (!fixture) {
    const summer = isWorldCupSummer(career);
    const edition = nextWorldCupYear(career);
    return (
      <section className="panel intl-next-panel is-empty">
        <div className="panel-head">
          <div>
            <span className="panel-kicker">Next international</span>
            <h2>No fixtures pending</h2>
            <p className="panel-sub">
              {summer
                ? wc
                  ? `World Cup ${wc.year} is complete. Review the tournament on the World Cup screen.`
                  : `World Cup ${edition} is staged when the league season ends.`
                : `The next World Cup is World Cup ${edition}, after the ${seasonTag(edition)} season. Friendlies are arranged for each new season.`}
            </p>
          </div>
          <CalendarDays size={20} />
        </div>
      </section>
    );
  }

  const playable = isIntlFixturePlayable(career, fixture);
  const isHome = fixture.homeTeamId === userTeamId;
  const homeNation = NATIONS[parseNationTeamId(fixture.homeTeamId) ?? ''];
  const awayNation = NATIONS[parseNationTeamId(fixture.awayTeamId) ?? ''];
  const competitionLabel = fixture.competition === 'friendly' ? 'International friendly' : `World Cup ${wc?.year ?? ''}`.trim();

  return (
    <section className="panel intl-next-panel">
      <div className="panel-head">
        <div>
          <span className="panel-kicker">Next international</span>
          <h2>{intlStageLabel(fixture)}</h2>
          <p className="panel-sub">{competitionLabel} · {formatDateShort(fixture.date)} · {fixture.competition === 'friendly' ? 'Friendly window' : 'World Cup matchday'}</p>
        </div>
        {fixture.competition === 'world-cup' ? <Trophy size={20} /> : <Globe size={20} />}
      </div>

      <div className="intl-next-teams">
        <div className="intl-next-team">
          {homeNation ? <NationBadge nation={homeNation} size={46} /> : null}
          <div>
            <span>{isHome ? 'You · Home' : 'Home'}</span>
            <strong>{intlTeamName(fixture.homeTeamId)}</strong>
          </div>
        </div>
        <span className="intl-next-vs">vs</span>
        <div className="intl-next-team away">
          <div>
            <span>{!isHome ? 'You · Away' : 'Away'}</span>
            <strong>{intlTeamName(fixture.awayTeamId)}</strong>
          </div>
          {awayNation ? <NationBadge nation={awayNation} size={46} /> : null}
        </div>
      </div>

      {playable ? (
        <div className="intl-next-actions">
          <button className="btn btn-primary" onClick={() => onPlay(fixture)}>
            <Play size={16} /> Play match
          </button>
          <span className="field-hint">Play it live or take an instant result. Your dedicated training camp runs as soon as the match is complete.</span>
        </div>
      ) : (
        <div className="intl-locked-note">
          <Lock size={15} />
          <span>{lockReasonFor(career, fixture)}</span>
        </div>
      )}
    </section>
  );
}

// ---------- National team view ----------

function TeamView({
  career,
  onChange,
  notify,
  onPlay,
}: {
  career: Career;
  onChange: ChangeFn;
  notify: NotifyFn;
  onPlay: (fixture: IntlFixture) => void;
}) {
  const intl = career.international;
  const nationId = intl.nationId;
  const nation = nationId ? NATIONS[nationId] ?? null : null;

  const [squadTab, setSquadTab] = useState<'squad' | 'pool'>('squad');
  const [query, setQuery] = useState('');
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [confirmStep, setConfirmStep] = useState(false);

  // No job yet: pick a nation.
  if (!nation || !nationId) {
    const edition = nextWorldCupYear(career);
    const summer = isWorldCupSummer(career);
    const nations = nationsForLeague(career.leagueId)
      .slice()
      .sort((a, b) => nationStrength(career, b.id) - nationStrength(career, a.id) || a.name.localeCompare(b.name));
    return (
      <>
        <section className="panel intl-intro-panel">
          <div className="intl-intro-copy">
            <span className="panel-kicker">National team job</span>
            <h2>Manage a nation alongside your club</h2>
            <p>
              Take charge of one of the {nations.length} national teams in this career. The job runs inside your
              normal save: pick a squad, set tactics, run a dedicated training camp and play friendlies during the season.
            </p>
            <ul className="intl-feature-list">
              <li>
                <Users size={16} />
                <span><strong>23-player squads.</strong> FM27 caps World Cup squads at 23 players, not 26.</span>
              </li>
              <li>
                <Dumbbell size={16} />
                <span><strong>Dedicated international training.</strong> Set Pieces, Pressing, Build-up, Finishing, Cohesion and Recovery sessions, separate from club training.</span>
              </li>
              <li>
                <Trophy size={16} />
                <span>
                  <strong>World Cup {edition}.</strong> Every fourth season, 32 nations play eight groups of four and a
                  knockout bracket. The top two in each group reach the Round of 16. Level knockouts go to penalties.{' '}
                  {summer
                    ? 'This edition is staged at the end of the current season.'
                    : `The next edition is at the end of the ${seasonTag(edition)} season.`}
                </span>
              </li>
            </ul>
          </div>
          <div className="intl-intro-art" aria-hidden="true">
            <Globe size={58} />
            <Trophy size={30} />
          </div>
        </section>

        <section className="panel intl-chooser-panel">
          <div className="panel-head">
            <div>
              <span className="panel-kicker">Choose your nation</span>
              <h2>{nations.length} national teams</h2>
              <p className="panel-sub">Sorted by squad strength. Badges are original colour roundels, not official federation crests.</p>
            </div>
            <Flag size={20} />
          </div>
          <div className="intl-nation-grid">
            {nations.map((n) => (
              <article className="intl-nation-card" key={n.id}>
                <NationBadge nation={n} size={46} />
                <div className="intl-nation-text">
                  <strong title={n.name}>{n.name}</strong>
                  <span>{n.abbr} · Strength {nationStrength(career, n.id)}</span>
                </div>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setQuery('');
                    setSelectedSlot(null);
                    commitMutation(takeNationalJob(career, n.id), onChange, notify);
                  }}
                >
                  Take charge
                </button>
              </article>
            ))}
          </div>
        </section>
      </>
    );
  }

  const userTeamId = nationTeamId(nationId);
  const squadIds = intlSquadIds(career);
  const squadSet = new Set(squadIds);
  const squadPlayers = squadIds.map((id) => career.players[id]).filter((p): p is Player => Boolean(p));
  const pool = nationalPool(career, nationId);
  const eligible = pool
    .filter((p) => !squadSet.has(p.id))
    .sort((a, b) => playerOverall(b) - playerOverall(a) || a.name.localeCompare(b.name));
  const q = query.trim().toLowerCase();
  const matchesQuery = (p: Player): boolean =>
    !q ||
    p.name.toLowerCase().includes(q) ||
    p.position.toLowerCase().includes(q) ||
    p.nationality.toLowerCase().includes(q) ||
    clubOrPool(p).toLowerCase().includes(q);
  const squadList = squadPlayers
    .slice()
    .sort(
      (a, b) =>
        GROUP_ORDER[groupForPosition(a.position)] - GROUP_ORDER[groupForPosition(b.position)] ||
        playerOverall(b) - playerOverall(a),
    )
    .filter(matchesQuery);
  const poolList = eligible.filter(matchesQuery);
  const tactics = intl.tactics;
  const formation = FORMATION_MAP[tactics.formationId] ?? FORMATIONS[0];
  const profile = intlProfileForTeam(career, userTeamId);
  const upcoming = nextUpcomingFixture(career);
  const wc = intl.worldCup;
  const summer = isWorldCupSummer(career);
  const full = squadIds.length >= INTL_SQUAD_CAP;
  const selectedSlotInfo = formation.slots.find((s) => s.id === selectedSlot) ?? null;
  const slotCandidates = selectedSlotInfo
    ? squadPlayers.slice().sort((a, b) => {
        const scoreA = playerOverall(a) * roleFit(a, selectedSlotInfo.position) + (a.form - 6.2) * 0.4;
        const scoreB = playerOverall(b) * roleFit(b, selectedSlotInfo.position) + (b.form - 6.2) * 0.4;
        return scoreB - scoreA;
      })
    : [];

  const handleSlotClick = (slotId: string) => {
    if (!selectedSlot) {
      setSelectedSlot(slotId);
      return;
    }
    if (selectedSlot === slotId) {
      setSelectedSlot(null);
      return;
    }
    onChange(swapIntlSlots(career, selectedSlot, slotId), 'Players swapped in the national XI.', 'info');
    setSelectedSlot(null);
  };

  const handleAssign = (playerId: string) => {
    if (!selectedSlot) return;
    onChange(
      assignIntlPlayerToSlot(career, selectedSlot, playerId),
      `${career.players[playerId]?.name ?? 'Player'} added to the national XI.`,
      'success',
    );
    setSelectedSlot(null);
  };

  const stepDown = () => {
    setConfirmStep(false);
    setSelectedSlot(null);
    commitMutation(leaveNationalJob(career), onChange, notify);
  };

  return (
    <>
      <section className="panel intl-summary-panel">
        <div className="intl-summary-id">
          <NationBadge nation={nation} size={76} />
          <div>
            <span className="panel-kicker">National team · You are in charge</span>
            <h2>{nation.name}</h2>
            <p className="panel-sub">
              {summer ? (wc ? (wc.stage === 'done' ? `World Cup ${wc.year} has finished.` : `World Cup ${wc.year} · ${worldCupStageLabel(wc.stage)}`) : `World Cup ${worldCupYear(career)} · ${career.seasonComplete ? 'Tournament time' : 'At the end of this season'}`) : `Next World Cup: ${nextWorldCupYear(career)} · end of the ${seasonTag(nextWorldCupYear(career))} season`}
            </p>
          </div>
        </div>
        <div className="intl-summary-stats">
          <div>
            <span>Squad</span>
            <strong>{squadIds.length}<small>/{INTL_SQUAD_CAP}</small></strong>
          </div>
          <div>
            <span>Strength</span>
            <strong>{nationStrength(career, nationId)}</strong>
          </div>
          <div>
            <span>Cohesion</span>
            <strong>{intl.training.cohesion}%</strong>
            <small>{cohesionLabel(intl.training.cohesion)}</small>
          </div>
          <div>
            <span>Shape</span>
            <strong>{formation.name}</strong>
          </div>
        </div>
        <div className="intl-summary-actions">
          {confirmStep ? (
            <div className="intl-confirm">
              <span>Step down as {nation.name} manager?</span>
              <button className="btn btn-sm intl-btn-danger" onClick={stepDown}>Yes, step down</button>
              <button className="btn btn-secondary btn-sm" onClick={() => setConfirmStep(false)}>Keep job</button>
            </div>
          ) : (
            <button className="btn btn-secondary btn-sm" onClick={() => setConfirmStep(true)}>
              <LogOut size={14} /> Step down
            </button>
          )}
        </div>
      </section>

      <div className="intl-team-grid">
        <div className="intl-col">
          <NextFixtureCard career={career} fixture={upcoming} onPlay={onPlay} />

          <section className="panel intl-squad-panel">
            <div className="panel-head">
              <div>
                <span className="panel-kicker">Named squad</span>
                <h2>{squadIds.length} of {INTL_SQUAD_CAP} players</h2>
                <p className="panel-sub">World Cup squads in FM27 are capped at {INTL_SQUAD_CAP} players, not 26.</p>
              </div>
              <span className={`tag ${full ? 'intl-tag-full' : ''}`}>{full ? 'Squad full' : `${INTL_SQUAD_CAP - squadIds.length} ${INTL_SQUAD_CAP - squadIds.length === 1 ? 'place' : 'places'} open`}</span>
            </div>

            <div className="intl-squad-toolbar">
              <div className="segmented two" role="tablist" aria-label="Squad lists">
                <button role="tab" aria-selected={squadTab === 'squad'} className={squadTab === 'squad' ? 'active' : ''} onClick={() => setSquadTab('squad')}>
                  Squad ({squadIds.length})
                </button>
                <button role="tab" aria-selected={squadTab === 'pool'} className={squadTab === 'pool' ? 'active' : ''} onClick={() => setSquadTab('pool')}>
                  Eligible ({eligible.length})
                </button>
              </div>
              <label className="intl-search">
                <Search size={15} />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search name, club or position"
                  aria-label="Search players"
                />
              </label>
            </div>

            {squadTab === 'squad' ? (
              <>
                <div className="intl-squad-list">
                  {squadList.map((p) => (
                    <div className="intl-player-row" key={p.id}>
                      <Avatar name={p.name} size={32} />
                      <div className="intl-player-name">
                        <strong>{p.name}</strong>
                        <span>{p.age} yrs · {clubOrPool(p)}</span>
                      </div>
                      <PosBadge pos={p.position} />
                      <OverallBadge value={playerOverall(p)} size="sm" />
                      <button
                        className="intl-row-btn intl-row-remove"
                        onClick={() => commitMutation(removeIntlSquadPlayer(career, p.id), onChange, notify)}
                        aria-label={`Remove ${p.name} from the squad`}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                  {squadList.length === 0 && <p className="muted intl-empty-line">No players match that search.</p>}
                </div>
                <p className="field-hint">
                  Removing a player opens a place. You must keep at least 11 players in the squad. The 23-player cap is
                  checked when you add: FM27 limits World Cup squads to 23, not 26.
                </p>
              </>
            ) : (
              <>
                <div className="intl-squad-list">
                  {poolList.map((p) => (
                    <div className="intl-player-row" key={p.id}>
                      <Avatar name={p.name} size={32} />
                      <div className="intl-player-name">
                        <strong>{p.name}</strong>
                        <span>{p.age} yrs · {clubOrPool(p)}</span>
                      </div>
                      <PosBadge pos={p.position} />
                      <OverallBadge value={playerOverall(p)} size="sm" />
                      <button
                        className={`intl-row-btn intl-row-add ${full ? 'is-blocked' : ''}`}
                        onClick={() => commitMutation(addIntlSquadPlayer(career, p.id), onChange, notify)}
                        aria-label={`Add ${p.name} to the squad`}
                      >
                        Add
                      </button>
                    </div>
                  ))}
                  {poolList.length === 0 && (
                    <p className="muted intl-empty-line">
                      {eligible.length === 0 ? 'Every eligible player is already in your named squad.' : 'No eligible players match that search.'}
                    </p>
                  )}
                </div>
                {full && (
                  <p className="intl-cap-warning">
                    <Lock size={14} /> Squad full at {INTL_SQUAD_CAP}. World Cup squads are capped at 23 players in FM27
                    (not 26). Remove a player before adding another.
                  </p>
                )}
              </>
            )}

            <div className="intl-squad-footer">
              <button className="btn btn-secondary btn-sm" onClick={() => commitMutation(autoPickIntlSquad(career), onChange, notify)}>
                <Sparkles size={14} /> Auto-pick best {INTL_SQUAD_CAP}
              </button>
              <span className="field-hint">Eligible pool: {pool.length} players, including national pool players outside the club leagues.</span>
            </div>
          </section>
        </div>

        <div className="intl-col">
          <section className="panel intl-tactics-panel">
            <div className="panel-head">
              <div>
                <span className="panel-kicker">National tactics</span>
                <h2>{formation.name} · {tactics.mentality}</h2>
                <p className="panel-sub">Projected strength {Math.round(profile.overall)} · Cohesion {intl.training.cohesion}% ({cohesionLabel(intl.training.cohesion)})</p>
              </div>
              <Shield size={20} />
            </div>

            <div className="formation-tabs" role="tablist" aria-label="Formation">
              {FORMATIONS.map((f) => (
                <button
                  key={f.id}
                  role="tab"
                  aria-selected={formation.id === f.id}
                  className={formation.id === f.id ? 'active' : ''}
                  onClick={() => {
                    setSelectedSlot(null);
                    onChange(setIntlFormation(career, f.id), `Formation set to ${f.name}.`, 'info');
                  }}
                >
                  {f.name}
                </button>
              ))}
            </div>
            <p className="formation-summary">{formation.summary}</p>

            <div className="intl-strength-bars">
              <StrengthBar label="Attack" value={profile.att} />
              <StrengthBar label="Midfield" value={profile.mid} />
              <StrengthBar label="Defence" value={profile.def} />
            </div>

            <div className="intl-xi-head">
              <div>
                <h3>Starting XI</h3>
                <p className="field-hint">Tap a slot to pick from your squad, or tap two slots to swap players.</p>
              </div>
              <button
                className="link-btn"
                onClick={() => {
                  setSelectedSlot(null);
                  onChange(autoPickIntlLineup(career), 'Best available XI picked.', 'success');
                }}
              >
                <Sparkles size={13} /> Auto-pick XI
              </button>
            </div>

            <div className="intl-xi-list">
              {formation.slots.map((slot) => {
                const player = career.players[tactics.lineup[slot.id]];
                const selected = selectedSlot === slot.id;
                const fit = player ? roleFit(player, slot.position) : 0;
                return (
                  <button
                    key={slot.id}
                    className={`intl-xi-row ${selected ? 'selected' : ''}`}
                    onClick={() => handleSlotClick(slot.id)}
                    aria-pressed={selected}
                    aria-label={player ? `${slot.position}: ${player.name}. Tap to replace or swap.` : `Empty ${slot.position} slot`}
                  >
                    <span className="xi-slot">{slot.position}</span>
                    {player ? <Avatar name={player.name} size={26} /> : <span className="intl-xi-empty-dot" aria-hidden="true" />}
                    <span className="intl-xi-name">{player ? player.name : 'Empty'}</span>
                    {player && (
                      <span className={`intl-fit fit-${fit >= 0.99 ? 'natural' : fit >= 0.9 ? 'good' : fit >= 0.8 ? 'adapted' : 'poor'}`}>
                        {fitLabel(fit)}
                      </span>
                    )}
                    {player && <OverallBadge value={playerOverall(player)} size="sm" />}
                  </button>
                );
              })}
            </div>

            {selectedSlotInfo && (
              <div className="intl-candidates">
                <div className="intl-candidates-head">
                  <div>
                    <strong>Choose at {selectedSlotInfo.position}</strong>
                    <span>Sorted by fit and rating for this role</span>
                  </div>
                  <button className="link-btn" onClick={() => setSelectedSlot(null)}>Cancel</button>
                </div>
                <div className="candidate-list">
                  {slotCandidates.map((p) => {
                    const fit = roleFit(p, selectedSlotInfo.position);
                    const isCurrent = tactics.lineup[selectedSlotInfo.id] === p.id;
                    const otherSlot = formation.slots.find((s) => s.id !== selectedSlotInfo.id && tactics.lineup[s.id] === p.id);
                    return (
                      <button key={p.id} className={`candidate-row ${isCurrent ? 'current' : ''}`} onClick={() => handleAssign(p.id)}>
                        <Avatar name={p.name} size={30} />
                        <span className="candidate-name">
                          <strong>{p.name}</strong>
                          <small>{p.age} yrs · {clubOrPool(p)}</small>
                        </span>
                        <PosBadge pos={p.position} />
                        <span className={`fit-chip fit-${fit >= 0.99 ? 'natural' : fit >= 0.9 ? 'good' : fit >= 0.8 ? 'adapted' : 'poor'}`}>
                          {fitLabel(fit)}
                        </span>
                        <OverallBadge value={playerOverall(p)} size="sm" />
                        <span className="candidate-current">
                          {isCurrent ? <Check size={16} /> : otherSlot ? <ArrowRightLeft size={15} /> : null}
                        </span>
                      </button>
                    );
                  })}
                  {slotCandidates.length === 0 && <p className="muted intl-empty-line">Add players to your squad to fill this slot.</p>}
                </div>
              </div>
            )}

            <div className="instruction-block">
              <span className="setup-label">Mentality</span>
              <div className="segmented three" role="group" aria-label="Mentality">
                {MENTALITIES.map((m) => (
                  <button
                    key={m}
                    className={tactics.mentality === m ? 'active' : ''}
                    onClick={() => onChange(updateIntlInstructions(career, { mentality: m }), `Mentality set to ${m}.`, 'info')}
                    aria-pressed={tactics.mentality === m}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="slider-grid">
              <SliderRow
                label="Pressing"
                value={tactics.pressing}
                onChange={(v) => onChange(updateIntlInstructions(career, { pressing: v }))}
                hint="More press wins the ball higher, with a small risk at the back."
              />
              <SliderRow
                label="Tempo"
                value={tactics.tempo}
                onChange={(v) => onChange(updateIntlInstructions(career, { tempo: v }))}
                hint="Higher tempo creates more chances and gives the ball away more often."
              />
              <SliderRow
                label="Width"
                value={tactics.width}
                onChange={(v) => onChange(updateIntlInstructions(career, { width: v }))}
                hint="Wide play stretches the opposition and opens space for your midfield."
              />
            </div>

            <div className="instruction-block">
              <span className="setup-label">Passing style</span>
              <div className="segmented three" role="group" aria-label="Passing style">
                {PASSING_STYLES.map((p) => (
                  <button
                    key={p}
                    className={tactics.passing === p ? 'active' : ''}
                    onClick={() => onChange(updateIntlInstructions(career, { passing: p }), `Passing style set to ${p}.`, 'info')}
                    aria-pressed={tactics.passing === p}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

// ---------- International training view ----------

function TrainingView({
  career,
  onChange,
}: {
  career: Career;
  onChange: ChangeFn;
}) {
  const intl = career.international;
  const nationId = intl.nationId;
  const nation = nationId ? NATIONS[nationId] ?? null : null;
  const [selectedDay, setSelectedDay] = useState(0);

  if (!nation || !nationId) {
    return (
      <section className="panel intl-callout">
        <Dumbbell size={20} />
        <div>
          <h2>Dedicated international training</h2>
          <p>
            International camps are only available to national team managers. Open the National team screen in the
            International menu and take charge of a nation to plan its camp: Set Pieces, Pressing, Build-up, Finishing,
            Cohesion and Recovery sessions.
          </p>
        </div>
      </section>
    );
  }

  const days = intl.training.days;
  const safeIndex = Math.min(Math.max(0, selectedDay), Math.max(0, days.length - 1));
  const day = days[safeIndex];
  const info = INTL_FOCUS_MAP[day.focus];
  const preview = intlTrainingPreview(career);
  const lastReport = intl.training.lastReport;
  const cohesion = intl.training.cohesion;
  const squadSize = intlSquadIds(career).length;

  const groupedGains = new Map<string, { name: string; attrs: Map<AttrKey, number> }>();
  if (lastReport) {
    for (const gain of lastReport.improved) {
      const entry = groupedGains.get(gain.playerId) ?? { name: gain.name, attrs: new Map<AttrKey, number>() };
      entry.attrs.set(gain.attr, (entry.attrs.get(gain.attr) ?? 0) + gain.amount);
      groupedGains.set(gain.playerId, entry);
    }
  }

  const setIntensity = (intensity: TrainingIntensity) => {
    onChange(updateIntlTrainingDay(career, safeIndex, { intensity }), `${day.day} set to ${intensity}.`, 'info');
  };

  const setFocus = (focus: IntlTrainingFocus) => {
    const patch: { focus: IntlTrainingFocus; intensity?: TrainingIntensity } = { focus };
    // Choosing a working session on a rest day turns it into a normal session automatically.
    if (day.intensity === 'Rest' && focus !== 'Recovery') patch.intensity = 'Normal';
    if (day.intensity !== 'Rest' && focus === 'Recovery' && day.intensity === 'Intense') patch.intensity = 'Light';
    onChange(updateIntlTrainingDay(career, safeIndex, patch), `${day.day}: ${focus} session.`, 'info');
  };

  const deltaTone = preview.cohesionDelta > 0 ? 'up' : preview.cohesionDelta < 0 ? 'down' : 'flat';

  return (
    <div className="intl-training-grid">
      <div className="intl-col">
        <section className="panel training-week-panel intl-week-panel">
          <div className="panel-head">
            <div>
              <span className="panel-kicker">International camp · {nation.name}</span>
              <h2>7-day training plan</h2>
              <p className="panel-sub">Select a day to edit its session. The camp applies to your {squadSize}-player named squad.</p>
            </div>
            <span className={`intensity-chip intensity-${PREVIEW_INTENSITY_CLASS[preview.intensityLabel] ?? 'normal'}`}>
              <Target size={14} /> {preview.intensityLabel} intensity
            </span>
          </div>

          <div className="week-grid" role="tablist" aria-label="International training days">
            {days.map((d, index) => {
              const isSelected = index === safeIndex;
              return (
                <button
                  key={d.day}
                  role="tab"
                  aria-selected={isSelected}
                  className={`training-day-card ${isSelected ? 'selected' : ''} day-${INTENSITY_CLASS[d.intensity]}`}
                  onClick={() => setSelectedDay(index)}
                >
                  <span className="training-day-name">{d.day}</span>
                  <span className="training-day-focus">{d.focus}</span>
                  <span className={`intensity-pill intensity-${INTENSITY_CLASS[d.intensity]}`}>{d.intensity}</span>
                </button>
              );
            })}
          </div>

          <div className="day-editor">
            <div className="day-editor-head">
              <div>
                <span className="panel-kicker">Editing {day.day}</span>
                <h3>{day.intensity === 'Rest' && day.focus !== 'Recovery' ? `${day.focus} · rest day` : `${day.focus} session`}</h3>
                <p className="panel-sub">{info.description}</p>
              </div>
              <span className={`intensity-chip intensity-${INTENSITY_CLASS[day.intensity]}`}>{day.intensity}</span>
            </div>

            <div className="instruction-block">
              <span className="setup-label">Intensity</span>
              <div className="segmented four" role="group" aria-label="Session intensity">
                {TRAINING_INTENSITIES.map((intensity) => (
                  <button
                    key={intensity}
                    className={day.intensity === intensity ? 'active' : ''}
                    onClick={() => setIntensity(intensity)}
                    aria-pressed={day.intensity === intensity}
                  >
                    {intensity}
                  </button>
                ))}
              </div>
              <p className="field-hint">
                Rest days recover the squad and add no attribute work. Intense days develop players a little faster but
                cost morale unless you also book a Recovery day. Cohesion sessions build togetherness without attribute work.
              </p>
            </div>

            <div className="instruction-block">
              <span className="setup-label">Dedicated focus</span>
              <div className="intl-focus-grid" role="group" aria-label="International session focus">
                {INTL_TRAINING_FOCUSES.map((f) => (
                  <button
                    key={f.id}
                    className={`intl-focus-option ${day.focus === f.id ? 'active' : ''}`}
                    onClick={() => setFocus(f.id)}
                    aria-pressed={day.focus === f.id}
                  >
                    <strong>{f.label}</strong>
                    <small>
                      {f.attrs.length === 0
                        ? f.id === 'Recovery'
                          ? 'Freshness & morale'
                          : 'Togetherness only'
                        : f.attrs.map((a) => ATTR_LABELS[a]).join(' + ')}
                    </small>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="panel intl-camp-note">
          <div className="panel-head">
            <div>
              <span className="panel-kicker">How the camp works</span>
              <h2>Separate from your club week</h2>
            </div>
            <Info size={18} />
          </div>
          <ul className="intl-note-list">
            <li>Your dedicated international camp runs when you complete an international friendly or World Cup match.</li>
            <li>Attribute work only goes to the players in your {squadSize}-player named squad, and players under their potential gain fastest.</li>
            <li>Cohesion feeds straight into your national team's familiarity in matchdays, so Cohesion sessions and results matter.</li>
            <li>The club's weekly training plan on the Training screen is not changed by this camp.</li>
          </ul>
        </section>
      </div>

      <div className="intl-col">
        <section className="panel training-summary-panel intl-camp-summary">
          <div className="panel-head">
            <div>
              <span className="panel-kicker">Camp projection</span>
              <h2>What this camp builds</h2>
            </div>
            <Sparkles size={19} />
          </div>
          <div className="summary-metric">
            <span>Cohesion after the camp</span>
            <strong>{preview.cohesionAfter}%</strong>
            <small>
              {cohesion}% {cohesionLabel(cohesion)} now → {preview.cohesionAfter}% {cohesionLabel(preview.cohesionAfter)}
            </small>
          </div>
          <div className="summary-block">
            <div className="meter-label">
              <span>Team cohesion</span>
              <strong>
                {cohesion}% → {preview.cohesionAfter}%{' '}
                <em className={`intl-delta intl-delta-${deltaTone}`}>
                  {preview.cohesionDelta > 0 ? '+' : ''}{preview.cohesionDelta.toFixed(1)}
                </em>
              </strong>
            </div>
            <div className="meter intl-cohesion-meter"><span style={{ width: `${preview.cohesionAfter}%` }} /></div>
            <p className="field-hint">Current cohesion is {cohesion}% ({cohesionLabel(cohesion)}). Cohesion in the green lifts your national team's familiarity on matchday.</p>
          </div>
          <div className="summary-block">
            <span className="setup-label">Session mix</span>
            <div className="focus-chips">
              {Array.from(preview.focuses.entries()).map(([focus, count]) => (
                <span className="focus-chip" key={focus}>{focus} <b>{count}</b></span>
              ))}
              {preview.focuses.size === 0 && <span className="muted">No active attribute sessions</span>}
            </div>
            <p className="field-hint">{preview.sessionCount} active {preview.sessionCount === 1 ? 'session' : 'sessions'} · {preview.intensityLabel} camp intensity</p>
          </div>
          <div className="summary-note">
            <Dumbbell size={16} />
            <p>
              Your next international fixture runs the camp automatically. Play a friendly from the National team screen
              (or finish the season, when unplayed friendlies are simulated) and the report appears below.
            </p>
          </div>
        </section>

        <section className="panel training-report-panel training-report-main intl-camp-report">
          <div className="panel-head">
            <div>
              <span className="panel-kicker">Last completed camp</span>
              <h2>International training report</h2>
            </div>
          </div>
          {!lastReport ? (
            <div className="empty-state compact">
              <Dumbbell size={24} />
              <h3>No camp report yet</h3>
              <p>Play your next international fixture and the report will appear here with cohesion changes and every attribute gain.</p>
            </div>
          ) : (
            <>
              <p className="report-intro">
                Camp {lastReport.week} complete.{' '}
                {groupedGains.size > 0
                  ? `${groupedGains.size} ${groupedGains.size === 1 ? 'player improved' : 'players improved'}.`
                  : 'No attribute gains this camp.'}
              </p>
              {lastReport.notes.map((note) => (
                <p className="report-note" key={note}>• {note}</p>
              ))}
              {groupedGains.size > 0 && (
                <div className="gain-list">
                  {Array.from(groupedGains.entries()).map(([id, entry]) => (
                    <div className="gain-row" key={id}>
                      <strong>{entry.name}</strong>
                      <span>
                        {Array.from(entry.attrs.entries()).map(([attr, amount]) => (
                          <span className="gain-chip" key={attr}>{ATTR_LABELS[attr]} +{amount}</span>
                        ))}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

// ---------- World Cup view ----------

function FixtureRow({
  fixture,
  userTeamId,
  canPlay,
  onPlay,
}: {
  fixture: IntlFixture;
  userTeamId: string | null;
  canPlay: boolean;
  onPlay: (fixture: IntlFixture) => void;
}) {
  const r = fixture.result;
  const isUser = Boolean(userTeamId) && (fixture.homeTeamId === userTeamId || fixture.awayTeamId === userTeamId);
  return (
    <div className={`intl-fixture-row ${isUser ? 'has-user' : ''}`}>
      <span className="intl-fx-team home" title={intlTeamName(fixture.homeTeamId)}>{intlTeamName(fixture.homeTeamId)}</span>
      <span className={`intl-fx-score ${r ? 'is-played' : ''}`}>{r ? `${r.homeGoals}–${r.awayGoals}` : dayMonth(fixture.date)}</span>
      <span className="intl-fx-team away" title={intlTeamName(fixture.awayTeamId)}>{intlTeamName(fixture.awayTeamId)}</span>
      {canPlay ? (
        <button
          className="intl-fx-play"
          onClick={() => onPlay(fixture)}
          aria-label={`Play ${intlTeamName(fixture.homeTeamId)} against ${intlTeamName(fixture.awayTeamId)}`}
        >
          <Play size={12} /> Play
        </button>
      ) : r?.homePens !== undefined ? (
        <span className="intl-fx-pens">{r.homePens}–{r.awayPens} pens</span>
      ) : null}
    </div>
  );
}

function TieTeam({ teamId, goals, pens, winner }: { teamId: string; goals?: number; pens?: number; winner: boolean }) {
  return (
    <div className={`intl-tie-team ${winner ? 'winner' : ''}`}>
      <NationDot teamId={teamId} size={20} />
      <span>{intlTeamName(teamId)}</span>
      {goals !== undefined && (
        <strong>
          {goals}
          {pens !== undefined && <small> ({pens})</small>}
        </strong>
      )}
    </div>
  );
}

function BracketCard({
  fixture,
  userTeamId,
  canPlay,
  onPlay,
}: {
  fixture: IntlFixture;
  userTeamId: string | null;
  canPlay: boolean;
  onPlay: (fixture: IntlFixture) => void;
}) {
  const r = fixture.result;
  const isUser = Boolean(userTeamId) && (fixture.homeTeamId === userTeamId || fixture.awayTeamId === userTeamId);
  return (
    <div className={`intl-bracket-tie ${isUser ? 'has-user' : ''} ${r ? 'is-done' : ''} ${isUser && !r ? 'is-next' : ''}`}>
      <div className="intl-tie-meta">
        <span>{formatDateShort(fixture.date)}</span>
        {isUser && <em>Your match</em>}
      </div>
      <TieTeam teamId={fixture.homeTeamId} goals={r?.homeGoals} pens={r?.homePens} winner={r?.winnerTeamId === fixture.homeTeamId} />
      <TieTeam teamId={fixture.awayTeamId} goals={r?.awayGoals} pens={r?.awayPens} winner={r?.winnerTeamId === fixture.awayTeamId} />
      {canPlay && (
        <button className="btn btn-primary btn-sm intl-tie-play" onClick={() => onPlay(fixture)}>
          <Play size={14} /> Play match
        </button>
      )}
      {r?.homePens !== undefined && (
        <p className="intl-tie-pens">{intlTeamName(r.winnerTeamId ?? '')} won {r.homePens}–{r.awayPens} on penalties</p>
      )}
    </div>
  );
}

function HistoryPanel({ history }: { history: Career['international']['history'] }) {
  if (history.length === 0) return null;
  return (
    <section className="panel intl-history-panel">
      <div className="panel-head">
        <div>
          <span className="panel-kicker">Record book</span>
          <h2>World Cup history</h2>
        </div>
        <Trophy size={18} />
      </div>
      <div className="intl-history-list">
        {history.map((entry) => (
          <div className="intl-history-row" key={`${entry.year}-${entry.champion}`}>
            <strong>{entry.year}</strong>
            <span>{entry.champion}</span>
            <em>{entry.finish}</em>
          </div>
        ))}
      </div>
    </section>
  );
}

function WorldCupView({ career, onPlay }: { career: Career; onPlay: (fixture: IntlFixture) => void }) {
  const intl = career.international;
  const wc = intl.worldCup;
  const nationId = intl.nationId;
  const nation = nationId ? NATIONS[nationId] ?? null : null;
  const userTeamId = nationId ? nationTeamId(nationId) : null;

  // No tournament yet: explain when the next one comes and what it looks like.
  if (!wc) {
    const edition = nextWorldCupYear(career);
    const summer = isWorldCupSummer(career);
    const roundsLeft = Math.max(0, totalRoundsFor(career.leagueId) - career.round);
    return (
      <>
        <section className="panel intl-wc-intro">
          <div className="intl-wc-intro-art" aria-hidden="true"><Trophy size={46} /></div>
          <div className="intl-wc-intro-copy">
            <span className="panel-kicker">World Cup {edition}</span>
            <h2>
              {summer
                ? career.seasonComplete
                  ? `World Cup ${edition} is about to be drawn`
                  : `World Cup ${edition} · at the end of this season`
                : `Next World Cup: ${edition}`}
            </h2>
            {summer ? (
              <p>
                {career.seasonComplete
                  ? 'The league season is complete. The groups are drawn as part of the season rollover, then every match is played here.'
                  : `The tournament starts after the final league matchday. ${roundsLeft} league ${roundsLeft === 1 ? 'matchday remains' : 'matchdays remain'} in the ${seasonTag(edition)} season.`}{' '}
                {nation
                  ? `You will lead ${nation.name} when the draw is made at the end of the season.`
                  : 'You do not manage a national team at the moment, so the tournament will be simulated in full.'}
              </p>
            ) : (
              <p>
                The World Cup comes round at the end of every fourth season. This career's next edition is World Cup {edition},
                after the {seasonTag(edition)} season.{' '}
                {nation
                  ? `Until then, your ${nation.name} side plays friendlies and builds cohesion in the international training camp.`
                  : 'Until then, you can take charge of a nation and prepare for it.'}
              </p>
            )}
            <div className="intl-wc-facts">
              <span><strong>32</strong> nations</span>
              <span><strong>8</strong> groups of four</span>
              <span><strong>16</strong> reach the knockout bracket</span>
              <span><strong>{INTL_SQUAD_CAP}</strong> players per squad</span>
            </div>
          </div>
        </section>

        <section className="panel intl-callout">
          {nation ? <Globe size={20} /> : <Info size={20} />}
          <div>
            <h2>How the World Cup fits your career</h2>
            <p>
              The tournament is part of your normal save. When the league season ends in a World Cup summer, the 32
              national teams are drawn into eight groups. You play your own fixtures here in the match console, while
              the other matches are simulated around them. The next season can start as soon as the tournament is
              finished or your nation is out. Every World Cup squad is capped at {INTL_SQUAD_CAP} players.
            </p>
          </div>
        </section>

        <HistoryPanel history={intl.history} />
      </>
    );
  }

  const championNation = wc.championTeamId ? NATIONS[parseNationTeamId(wc.championTeamId) ?? ''] : null;
  const finalFixture = wc.fixtures.find((f) => f.stage === 'final');
  const done = wc.stage === 'done';
  const upcoming = nextUpcomingFixture(career);
  const letters = Object.keys(wc.groups).sort();
  const knockoutFixtures = wc.fixtures.filter((f) => f.stage !== 'group' && f.stage !== 'friendly');
  const stages: { id: IntlStage; label: string }[] = [
    { id: 'r16', label: 'Round of 16' },
    { id: 'qf', label: 'Quarter-finals' },
    { id: 'sf', label: 'Semi-finals' },
    { id: 'final', label: 'Final' },
  ];
  const userChampion = Boolean(userTeamId && wc.championTeamId === userTeamId);
  const groupPlayed = wc.fixtures.filter((f) => f.stage === 'group' && f.result).length;
  const groupTotal = wc.fixtures.filter((f) => f.stage === 'group').length;

  return (
    <>
      {done && championNation ? (
        <section className={`panel intl-wc-hero is-done ${userChampion ? 'is-user-champion' : ''}`}>
          <div className="intl-wc-trophy" aria-hidden="true"><Trophy size={40} /></div>
          <div className="intl-wc-hero-copy">
            <span className="panel-kicker">World Cup {wc.year} · Complete</span>
            <h2>
              {userChampion
                ? `${championNation.name} are world champions!`
                : `${championNation.name} win the World Cup`}
            </h2>
            {finalFixture?.result && (
              <p className="intl-wc-final-line">
                Final: {intlTeamName(finalFixture.homeTeamId)} <strong>{finalFixture.result.homeGoals}–{finalFixture.result.awayGoals}</strong>{' '}
                {intlTeamName(finalFixture.awayTeamId)}
                {finalFixture.result.homePens !== undefined
                  ? ` · ${finalFixture.result.homePens}–${finalFixture.result.awayPens} on penalties`
                  : ''}
              </p>
            )}
            {userTeamId && wc.userFinish && (
              <p className="panel-sub">
                Your {intlTeamName(userTeamId)}: <strong>{wc.userFinish}</strong>. Start the next season from the Season page to continue your career.
              </p>
            )}
            {!userTeamId && (
              <p className="panel-sub">You followed the tournament as a club manager only. Start the next season from the Season page to continue your career.</p>
            )}
          </div>
          <NationBadge nation={championNation} size={72} />
        </section>
      ) : (
        <section className="panel intl-wc-hero is-live">
          <div className="intl-wc-trophy" aria-hidden="true"><Trophy size={40} /></div>
          <div className="intl-wc-hero-copy">
            <span className="panel-kicker">World Cup {wc.year} · {worldCupStageLabel(wc.stage)}</span>
            <h2>
              {userTeamId && nation
                ? `${nation.name} · ${worldCupStageLabel(wc.stage)}`
                : 'World Cup in progress'}
            </h2>
            <p className="panel-sub">
              {groupPlayed}/{groupTotal} group matches played. Play your fixtures below — the other matches in each round
              are simulated around yours. The next season starts after the tournament.
            </p>
          </div>
          {nation && <NationBadge nation={nation} size={72} />}
        </section>
      )}

      {!done && userTeamId && <NextFixtureCard career={career} fixture={upcoming} onPlay={onPlay} />}

      {!done && !userTeamId && (
        <section className="panel intl-callout">
          <Info size={20} />
          <div>
            <h2>You are not managing a nation</h2>
            <p>
              World Cup {wc.year} is being simulated in full and you can follow every group and knockout result here.
              Take charge of a nation from the National team screen to lead one at the next World Cup.
            </p>
          </div>
        </section>
      )}

      <section className="panel intl-groups-panel">
        <div className="panel-head">
          <div>
            <span className="panel-kicker">Group stage</span>
            <h2>Eight groups · top two qualify</h2>
            <p className="panel-sub">Three points for a win, one for a draw. The top two in each group reach the Round of 16.</p>
          </div>
          <span className="tag">{groupPlayed}/{groupTotal} played</span>
        </div>
        <div className="intl-groups-grid">
          {letters.map((letter) => {
            const rows = worldCupGroupTable(career, letter);
            const groupFixtures = wc.fixtures
              .filter((f) => f.stage === 'group' && f.group === letter)
              .sort((a, b) => a.matchday - b.matchday || a.id.localeCompare(b.id));
            const hasUser = Boolean(userTeamId && wc.groups[letter]?.includes(userTeamId));
            return (
              <section className={`intl-group-card ${hasUser ? 'has-user' : ''}`} key={letter}>
                <div className="intl-group-head">
                  <h3>Group {letter}{hasUser ? ' · Your group' : ''}</h3>
                  <span>{groupFixtures.filter((f) => f.result).length}/6 played</span>
                </div>
                <div className="intl-table-wrap">
                  <table className="intl-table">
                    <thead>
                      <tr>
                        <th aria-label="Position">#</th>
                        <th className="intl-th-team">Team</th>
                        <th>P</th>
                        <th>W</th>
                        <th>D</th>
                        <th>L</th>
                        <th>GD</th>
                        <th>Pts</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row, index) => {
                        const isUser = Boolean(userTeamId && row.teamId === userTeamId);
                        return (
                          <tr key={row.teamId} className={`${index < 2 ? 'qualifies' : ''} ${isUser ? 'is-user' : ''}`.trim()}>
                            <td>{index + 1}</td>
                            <td className="intl-td-team">
                              <span className="intl-table-team">
                                <NationDot teamId={row.teamId} size={20} />
                                <span title={intlTeamName(row.teamId)}>{intlTeamName(row.teamId)}</span>
                                {isUser && <em>You</em>}
                              </span>
                            </td>
                            <td>{row.played}</td>
                            <td>{row.won}</td>
                            <td>{row.drawn}</td>
                            <td>{row.lost}</td>
                            <td>{row.gd > 0 ? `+${row.gd}` : row.gd}</td>
                            <td><strong>{row.points}</strong></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="intl-group-fixtures">
                  {[1, 2, 3].map((md) => (
                    <div className="intl-group-md" key={md}>
                      <span className="intl-md-label">MD {md}</span>
                      <div className="intl-md-list">
                        {groupFixtures
                          .filter((f) => f.matchday === md)
                          .map((f) => (
                            <FixtureRow
                              key={f.id}
                              fixture={f}
                              userTeamId={userTeamId}
                              canPlay={isIntlFixturePlayable(career, f)}
                              onPlay={onPlay}
                            />
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </section>

      <section className="panel intl-bracket-panel">
        <div className="panel-head">
          <div>
            <span className="panel-kicker">Knockout bracket</span>
            <h2>Road to the final</h2>
            <p className="panel-sub">Level scores after 90 minutes are settled by a penalty shoot-out. The bracket fills in round by round.</p>
          </div>
          <Trophy size={20} />
        </div>
        {knockoutFixtures.length === 0 ? (
          <p className="intl-bracket-empty">
            <Lock size={14} /> The Round of 16 bracket is drawn when all three group matchdays are complete.
          </p>
        ) : (
          <div className={`intl-bracket intl-bracket-${stages.filter((st) => knockoutFixtures.some((f) => f.stage === st.id)).length}`}>
            {stages.map((st) => {
              const list = knockoutFixtures
                .filter((f) => f.stage === st.id)
                .sort((a, b) => a.id.localeCompare(b.id));
              if (list.length === 0) return null;
              return (
                <div className="intl-bracket-col" key={st.id}>
                  <h3>{st.label}</h3>
                  {list.map((f) => (
                    <BracketCard
                      key={f.id}
                      fixture={f}
                      userTeamId={userTeamId}
                      canPlay={isIntlFixturePlayable(career, f)}
                      onPlay={onPlay}
                    />
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <HistoryPanel history={intl.history} />
    </>
  );
}

// ---------- Page shell ----------

export function InternationalPage({ view, career, onChange, notify, onLock }: InternationalPageProps) {
  const [activeFixtureId, setActiveFixtureId] = useState<string | null>(null);
  const intl = career.international;
  const nationId = intl?.nationId ?? null;
  const nation = nationId ? NATIONS[nationId] ?? null : null;
  const activeFixture = activeFixtureId ? findIntlFixture(career, activeFixtureId) : null;

  // A fixture is being played in the shared match console.
  if (activeFixture && activeFixtureId && nationId) {
    const userTeamId = nationTeamId(nationId);
    const oppTeamId = activeFixture.homeTeamId === userTeamId ? activeFixture.awayTeamId : activeFixture.homeTeamId;
    const wc = intl.worldCup;
    const competition = activeFixture.competition === 'friendly' ? 'International friendly' : `World Cup ${wc?.year ?? ''}`.trim();
    const knockout = activeFixture.stage !== 'friendly' && activeFixture.stage !== 'group';
    return (
      <MatchConsole
        competition={competition}
        roundLabel={intlStageLabel(activeFixture)}
        dateLabel={formatDateShort(activeFixture.date)}
        venue={activeFixture.competition === 'friendly' ? 'Friendly window' : `World Cup ${wc?.year ?? ''}`.trim()}
        home={consoleTeamFor(activeFixture.homeTeamId)}
        away={consoleTeamFor(activeFixture.awayTeamId)}
        fixture={{
          id: activeFixture.id,
          leagueId: career.leagueId,
          round: 0,
          homeTeamId: activeFixture.homeTeamId,
          awayTeamId: activeFixture.awayTeamId,
        }}
        userTeamId={userTeamId}
        userProfile={intlProfileForTeam(career, userTeamId)}
        oppProfile={intlProfileForTeam(career, oppTeamId)}
        userPassing={intl.tactics.passing}
        players={career.players}
        knockout={knockout}
        onComplete={(report, pens) => {
          const result = completeIntlFixture(career, activeFixture.id, report, pens);
          if (result.ok) onChange(result.career, result.message, result.tone);
          else notify(result.message, result.tone);
        }}
        onExit={() => {
          setActiveFixtureId(null);
          onLock(false);
        }}
        exitLabel="Back to International"
        onLock={onLock}
      />
    );
  }

  const handlePlay = (fixture: IntlFixture) => {
    if (!isIntlFixturePlayable(career, fixture)) {
      notify(lockReasonFor(career, fixture), 'info');
      return;
    }
    setActiveFixtureId(fixture.id);
  };

  const wc = intl?.worldCup;
  const eyebrow =
    view === 'team' ? 'International · National team' : view === 'training' ? 'International · Training camp' : 'International · World Cup';
  const title =
    view === 'team'
      ? nation
        ? nation.name
        : 'International management'
      : view === 'training'
        ? 'International training'
        : wc
          ? `World Cup ${wc.year}`
          : `World Cup ${nextWorldCupYear(career)}`;
  const subtitle =
    view === 'team'
      ? nation
        ? `You manage ${nation.name} alongside your club. Name a ${INTL_SQUAD_CAP}-player squad, set the tactics and play your fixtures here.`
        : 'Manage a national team inside your career: a 23-player squad, dedicated training and the World Cup every fourth season.'
      : view === 'training'
        ? 'Dedicated international sessions for national team managers. The camp runs when your next international fixture is completed.'
        : 'The World Cup is part of your managerial career. Groups, knockout bracket and your fixtures all live here.';

  return (
    <div className="intl-page">
      <div className="page-head">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
          <p className="page-sub">{subtitle}</p>
        </div>
        <div className="page-head-actions">
          <span className="tag intl-head-tag">
            {nation && nationId ? (
              <>
                <NationBadge nation={nation} size={20} /> {nation.abbr} · Squad {intlSquadIds(career).length}/{INTL_SQUAD_CAP}
              </>
            ) : (
              <>
                <Users size={14} /> No national job
              </>
            )}
          </span>
        </div>
      </div>

      {!intl ? (
        <section className="panel intl-callout">
          <Info size={20} />
          <div>
            <h2>International data is not ready</h2>
            <p>Reload the page or return to the title screen. Your career save is upgraded automatically on load.</p>
          </div>
        </section>
      ) : view === 'team' ? (
        <TeamView career={career} onChange={onChange} notify={notify} onPlay={handlePlay} />
      ) : view === 'training' ? (
        <TrainingView career={career} onChange={onChange} />
      ) : (
        <WorldCupView career={career} onPlay={handlePlay} />
      )}
    </div>
  );
}
