import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  Dices,
  Info,
  Play,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Sparkles,
  Star,
  Swords,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { MiniMark } from '../components/Crest';
import { MatchConsole, type ConsoleTeam } from '../components/MatchConsole';
import { Avatar, FormDot, OverallBadge, PosBadge } from '../components/PlayerVisuals';
import { FORMATIONS, FORMATION_MAP, MENTALITIES, NATIONALITIES, PASSING_STYLES, clubsForLeague, groupForPosition } from '../game/data';
import {
  DRAFT_FORMATS,
  DRAFT_MAX_REDRAFTS,
  DRAFT_PRESETS,
  DRAFT_QUALITIES,
  DRAFT_SQUAD_SIZES,
  DRAFT_SET_SIZE,
  assignDraftSlot,
  autoPickUserDraftLineup,
  completeUserFixture,
  confirmRedraftReturns,
  createDraft,
  currentUserSetIds,
  defaultDraftConfig,
  draftKnockoutRoundLabel,
  draftKnockoutStartRound,
  draftPlayerClub,
  draftProfile,
  draftRoundLabel,
  draftStandings,
  inspectDraftPool,
  loadDraft,
  managerById,
  managerForPlayer,
  managerOverall,
  normalizeParticipants,
  participantRule,
  pickRedraftReplacement,
  redraftBudget,
  saveDraft,
  setUserFormation,
  skipRedraft,
  squadPlayers,
  squadQuotas,
  startTournament,
  toggleDraftBookmark,
  tournamentStageLabel,
  updateUserTactics,
  userActiveFixture,
  userDraftPick,
  userManager,
  userSetIndex,
  validateDraftConfig,
  type DraftConfig,
  type DraftFixture,
  type DraftFormat,
  type DraftGroup,
  type DraftManager,
  type DraftPresetId,
  type DraftQuality,
  type DraftSquadSize,
  type DraftStandingRow,
  type DraftState,
} from '../game/draft';
import { playerOverall, roleFit } from '../game/player';
import type { FormationId, Mentality, PassingStyle, Player } from '../game/types';

interface DraftPageProps {
  onExit: () => void;
  onLock: (locked: boolean) => void;
}

const GROUPS: DraftGroup[] = ['GK', 'DEF', 'MID', 'ATT'];
const GROUP_LABEL: Record<DraftGroup, string> = {
  GK: 'Goalkeepers',
  DEF: 'Defenders',
  MID: 'Midfielders',
  ATT: 'Forwards',
};
const GROUP_SHORT: Record<DraftGroup, string> = { GK: 'GK', DEF: 'DEF', MID: 'MID', ATT: 'ATT' };

function inkFor(hex: string): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? '#12211f' : '#ffffff';
}

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function CrestDot({
  name,
  colors,
  size = 24,
}: {
  name: string;
  colors: { primary: string; secondary: string };
  size?: number;
}) {
  return (
    <span
      className="draft-crest"
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(8, Math.round(size * 0.36)),
        backgroundColor: colors.primary,
        color: inkFor(colors.primary),
        boxShadow: `inset 0 0 0 ${Math.max(1.5, Math.round(size * 0.07))}px ${colors.secondary}`,
      }}
    >
      {initialsFor(name)}
    </span>
  );
}

function ManagerCrest({ manager, size = 26 }: { manager: DraftManager; size?: number }) {
  return <CrestDot name={manager.name} colors={manager.colors} size={size} />;
}

function formatInfoOf(format: DraftFormat) {
  return DRAFT_FORMATS.find((f) => f.id === format) ?? DRAFT_FORMATS[0];
}

function countGroups(players: Player[]): Record<DraftGroup, number> {
  const counts: Record<DraftGroup, number> = { GK: 0, DEF: 0, MID: 0, ATT: 0 };
  for (const p of players) counts[groupForPosition(p.position)] += 1;
  return counts;
}

function sortForDraft(players: Player[]): Player[] {
  return players
    .slice()
    .sort((a, b) => GROUPS.indexOf(groupForPosition(a.position)) - GROUPS.indexOf(groupForPosition(b.position)) || playerOverall(b) - playerOverall(a) || a.name.localeCompare(b.name));
}

function participantLabel(format: DraftFormat, count: number): string {
  if (format === 'groups_knockout') return `${count} managers · ${count / 4} groups of 4`;
  if (format === 'knockout') return `${count} managers`;
  const matchweeks = count % 2 === 0 ? count - 1 : count;
  return `${count} managers · ${matchweeks} ${matchweeks === 1 ? 'matchweek' : 'matchweeks'}`;
}

function roundOptionLabel(state: DraftState, round: number): string {
  const t = state.tournament;
  if (!t) return `Round ${round + 1}`;
  if (t.format === 'league') return `Matchweek ${round + 1}`;
  if (t.format === 'groups_knockout' && round < 3) return `Group matchday ${round + 1}`;
  return draftKnockoutRoundLabel(state, round);
}

function phaseTitle(state: DraftState): string {
  if (state.phase === 'draft') return `Round ${state.round + 1} of ${state.config.squadSize} · Draft room`;
  if (state.phase === 'redraft') return `Re-draft ${state.redraft?.number ?? state.redraftsUsed + 1} of ${state.config.redrafts}`;
  if (state.phase === 'tactics') return 'Tactics';
  if (state.phase === 'complete') return 'Tournament complete';
  return `Tournament · ${tournamentStageLabel(state)}`;
}

export function DraftPage({ onExit, onLock }: DraftPageProps) {
  const [state, setState] = useState<DraftState | null>(() => loadDraft());
  const [setupOpen, setSetupOpen] = useState(false);
  const [matchFixtureId, setMatchFixtureId] = useState<string | null>(null);
  const [tacticsOpen, setTacticsOpen] = useState(false);

  const commit = (next: DraftState) => {
    setState(next);
    saveDraft(next);
  };

  const exit = () => {
    if (state) saveDraft(state);
    onExit();
  };

  const startNew = (config: DraftConfig) => {
    const next = createDraft(config);
    setState(next);
    saveDraft(next);
    setSetupOpen(false);
    setTacticsOpen(false);
    setMatchFixtureId(null);
  };

  // ---------- Live / instant user match ----------
  const activeMatch = state && matchFixtureId && state.tournament
    ? state.tournament.fixtures.find((f) => f.id === matchFixtureId) ?? null
    : null;

  if (state && activeMatch && state.tournament) {
    const fixture = activeMatch;
    const user = userManager(state);
    const homeManager = managerById(state, fixture.homeTeamId);
    const awayManager = managerById(state, fixture.awayTeamId);
    if (homeManager && awayManager) {
      const oppManager = homeManager.id === user.id ? awayManager : homeManager;
      const toConsoleTeam = (manager: DraftManager): ConsoleTeam => ({
        id: manager.id,
        name: manager.name,
        shortName: manager.shortName || manager.name,
        colors: manager.colors,
        badge: <ManagerCrest manager={manager} size={40} />,
      });
      return (
        <div className="draft-screen">
          <div className="draft-page draft-page-console">
            <MatchConsole
              competition={`Shuffle Draft · ${formatInfoOf(state.config.format).label}`}
              roundLabel={draftRoundLabel(state, fixture)}
              venue="Shuffle Draft Arena"
              home={toConsoleTeam(homeManager)}
              away={toConsoleTeam(awayManager)}
              fixture={{
                id: fixture.id,
                leagueId: state.config.gender,
                round: 0,
                homeTeamId: fixture.homeTeamId,
                awayTeamId: fixture.awayTeamId,
              }}
              userTeamId={user.id}
              userProfile={draftProfile(state.players, user)}
              oppProfile={draftProfile(state.players, oppManager)}
              userPassing={user.passing}
              players={state.players}
              knockout={fixture.stage === 'knockout'}
              onComplete={(report, pens) => {
                const next = completeUserFixture(state, fixture.id, report, pens);
                commit(next);
              }}
              onExit={() => setMatchFixtureId(null)}
              exitLabel="Back to the draft"
              onLock={onLock}
            />
          </div>
        </div>
      );
    }
  }

  const startingNew = setupOpen || !state;
  const savedState = state;

  return (
    <div className="draft-screen">
      <div className="draft-page">
        <header className="draft-topbar">
          <div className="draft-brand">
            <MiniMark size={36} />
            <div className="draft-brand-text">
              <span className="draft-eyebrow">SHUFFLE DRAFT</span>
              <strong>{startingNew ? 'New draft' : savedState ? phaseTitle(savedState) : 'New draft'}</strong>
            </div>
          </div>
          <div className="draft-topbar-actions">
            {!startingNew && savedState && (
              <span className="draft-saved">
                <Check size={13} /> Autosaved
              </span>
            )}
            {startingNew && savedState && (
              <button className="btn btn-secondary btn-sm" onClick={() => setSetupOpen(false)}>
                <ChevronLeft size={15} /> Back to saved draft
              </button>
            )}
            <button className="btn btn-secondary btn-sm" onClick={exit}>
              <ArrowLeft size={15} /> {savedState && !startingNew ? 'Save & exit' : 'Back to title'}
            </button>
          </div>
        </header>

        {!startingNew && savedState && <DraftProgress state={savedState} />}

        {startingNew && (
          <DraftSetup
            initial={savedState ? savedState.config : defaultDraftConfig()}
            hasSaved={Boolean(savedState)}
            onStart={startNew}
          />
        )}

        {!startingNew && savedState && savedState.phase === 'draft' && (
          <DraftRoom state={savedState} commit={commit} />
        )}

        {!startingNew && savedState && savedState.phase === 'redraft' && savedState.redraft && (
          <RedraftRoom key={savedState.redraft.number} state={savedState} commit={commit} />
        )}

        {!startingNew && savedState && savedState.phase === 'tactics' && (
          <TacticsEditor key="tactics-pre" state={savedState} commit={commit} mode="pre" />
        )}

        {!startingNew && savedState && savedState.phase === 'tournament' && tacticsOpen && (
          <TacticsEditor key="tactics-edit" state={savedState} commit={commit} mode="edit" onDone={() => setTacticsOpen(false)} />
        )}

        {!startingNew && savedState && (savedState.phase === 'tournament' || savedState.phase === 'complete') && !tacticsOpen && savedState.tournament && (
          <TournamentView
            state={savedState}
            onPlay={(fixtureId) => setMatchFixtureId(fixtureId)}
            onEditTactics={() => setTacticsOpen(true)}
            onNewDraft={() => {
              setSetupOpen(true);
              setTacticsOpen(false);
            }}
          />
        )}

        {!startingNew && savedState && (savedState.phase === 'tournament' || savedState.phase === 'complete') && !savedState.tournament && (
          <section className="panel draft-empty-panel">
            <p className="muted">This draft has no tournament data. Start a new draft to play again.</p>
            <button className="btn btn-primary" onClick={() => setSetupOpen(true)}>
              <RefreshCw size={16} /> New draft
            </button>
          </section>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Header progress
// ---------------------------------------------------------------------------

function DraftProgress({ state }: { state: DraftState }) {
  let active = 0;
  if (state.phase === 'tactics') active = 1;
  else if (state.phase === 'tournament' || state.phase === 'complete' || state.phase === 'redraft') active = state.tournament ? 2 : 0;
  const steps = ['Draft', 'Tactics', 'Tournament'];
  return (
    <ol className="draft-progress" aria-label="Draft progress">
      {steps.map((step, index) => (
        <li key={step} className={`${index === active ? 'current' : ''} ${index < active ? 'done' : ''}`} aria-current={index === active ? 'step' : undefined}>
          <span className="draft-progress-dot">{index < active ? <Check size={12} /> : index + 1}</span>
          {step}
        </li>
      ))}
    </ol>
  );
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

function DraftSetup({ initial, hasSaved, onStart }: { initial: DraftConfig; hasSaved: boolean; onStart: (config: DraftConfig) => void }) {
  const [config, setConfig] = useState<DraftConfig>(initial);

  const patch = (next: Partial<DraftConfig>) => setConfig((prev) => ({ ...prev, ...next }));
  const patchFilters = (next: Partial<DraftConfig['filters']>) =>
    setConfig((prev) => ({ ...prev, filters: { ...prev.filters, ...next } }));

  const rule = participantRule(config.format);
  const participantOptions = rule.options ?? Array.from({ length: rule.max - rule.min + 1 }, (_, i) => rule.min + i);
  const pool = inspectDraftPool(config);
  const error = validateDraftConfig(config);
  const clubs = clubsForLeague(config.gender);
  const preset = DRAFT_PRESETS.find((p) => p.id === config.preset) ?? DRAFT_PRESETS[0];
  const quality = DRAFT_QUALITIES.find((q) => q.id === config.quality) ?? DRAFT_QUALITIES[0];

  return (
    <div className="draft-setup">
      <section className="draft-setup-hero">
        <span className="draft-kicker">
          <Shuffle size={14} /> FM27 Shuffle Draft · Solo vs AI
        </span>
        <h1>Twenty players. One pick.<br /> Then the set moves on.</h1>
        <p>
          Shuffle Draft is a fast draft-and-play mode. Every manager gets a set of {DRAFT_SET_SIZE} players. You all
          pick one at the same time, the sets rotate, and the squads fill up round by round. Then your side steps into
          the same matchday engine as your club career.
        </p>
        <div className="draft-hero-pills">
          <span className="draft-hero-pill"><Dices size={13} /> Sets of {DRAFT_SET_SIZE}</span>
          <span className="draft-hero-pill"><Users size={13} /> 2 to 32 managers</span>
          <span className="draft-hero-pill"><Trophy size={13} /> Knockout, groups or league</span>
          <span className="draft-hero-pill"><RotateCcw size={13} /> Up to {DRAFT_MAX_REDRAFTS} re-drafts</span>
          <span className="draft-hero-pill"><Play size={13} /> Live 2D matchday</span>
        </div>
        <p className="draft-hero-note">
          Offline and single-player: AI managers take every other seat. Your draft saves on this device after every pick.
          {hasSaved ? ' Starting a new draft replaces the draft you have saved.' : ''}
        </p>
      </section>

      <section className="panel draft-setup-form" aria-label="Shuffle Draft setup">
        <div className="draft-form-grid three">
          <label className="draft-field">
            <span className="draft-label">Your manager name</span>
            <input
              className="text-input draft-input"
              value={config.managerName}
              onChange={(e) => patch({ managerName: e.target.value })}
              maxLength={20}
              placeholder="Enter your name"
              autoComplete="off"
            />
          </label>
          <div className="draft-field">
            <span className="draft-label" id="draft-gender-label">Squads</span>
            <div className="segmented draft-segmented" role="group" aria-labelledby="draft-gender-label">
              <button
                className={config.gender === 'men' ? 'active' : ''}
                aria-pressed={config.gender === 'men'}
                onClick={() => setConfig((prev) => ({ ...prev, gender: 'men', filters: { ...prev.filters, club: '' } }))}
              >
                Men&rsquo;s
              </button>
              <button
                className={config.gender === 'women' ? 'active' : ''}
                aria-pressed={config.gender === 'women'}
                onClick={() => setConfig((prev) => ({ ...prev, gender: 'women', filters: { ...prev.filters, club: '' } }))}
              >
                Women&rsquo;s
              </button>
            </div>
            <span className="draft-field-hint">Real squads from the {config.gender === 'women' ? "Women's Super League" : 'Premier League'} pool.</span>
          </div>
          <div className="draft-field">
            <label className="draft-label" htmlFor="draft-participants">Managers in the draft</label>
            <select
              id="draft-participants"
              className="select-input draft-input"
              value={config.participants}
              onChange={(e) => patch({ participants: Number(e.target.value) })}
            >
              {participantOptions.map((count) => (
                <option key={count} value={count}>{participantLabel(config.format, count)}</option>
              ))}
            </select>
            <span className="draft-field-hint">You plus {config.participants - 1} AI {config.participants - 1 === 1 ? 'manager' : 'managers'}.</span>
          </div>
        </div>

        <div className="draft-field">
          <span className="draft-label">Format</span>
          <div className="draft-choice-grid formats" role="group" aria-label="Tournament format">
            {DRAFT_FORMATS.map((format) => {
              const active = config.format === format.id;
              return (
                <button
                  key={format.id}
                  className={`draft-choice ${active ? 'active' : ''}`}
                  aria-pressed={active}
                  onClick={() => setConfig((prev) => ({ ...prev, format: format.id, participants: normalizeParticipants(format.id, prev.participants) }))}
                >
                  <strong>{format.label}</strong>
                  <small>{format.blurb}</small>
                </button>
              );
            })}
          </div>
        </div>

        <div className="draft-form-grid three">
          <div className="draft-field">
            <span className="draft-label" id="draft-squad-size-label">Squad size</span>
            <div className="segmented draft-segmented" role="group" aria-labelledby="draft-squad-size-label">
              {DRAFT_SQUAD_SIZES.map((size) => (
                <button
                  key={size}
                  className={config.squadSize === size ? 'active' : ''}
                  aria-pressed={config.squadSize === size}
                  onClick={() => patch({ squadSize: size as DraftSquadSize })}
                >
                  {size}
                </button>
              ))}
            </div>
            <span className="draft-field-hint">The draft lasts {config.squadSize} rounds: one pick each round.</span>
          </div>
          <div className="draft-field">
            <span className="draft-label" id="draft-redrafts-label">Re-drafts</span>
            <div className="segmented draft-segmented" role="group" aria-labelledby="draft-redrafts-label">
              {Array.from({ length: DRAFT_MAX_REDRAFTS + 1 }, (_, n) => (
                <button
                  key={n}
                  className={config.redrafts === n ? 'active' : ''}
                  aria-pressed={config.redrafts === n}
                  onClick={() => patch({ redrafts: n })}
                >
                  {n === 0 ? 'Off' : n}
                </button>
              ))}
            </div>
            <span className="draft-field-hint">Swap players for fresh ones between matches; each re-draft offers a new set of {DRAFT_SET_SIZE}.</span>
          </div>
          <div className="draft-field">
            <span className="draft-label" id="draft-quality-label">Pool quality</span>
            <div className="segmented draft-segmented" role="group" aria-labelledby="draft-quality-label">
              {DRAFT_QUALITIES.map((q) => (
                <button
                  key={q.id}
                  className={config.quality === q.id ? 'active' : ''}
                  aria-pressed={config.quality === q.id}
                  onClick={() => patch({ quality: q.id as DraftQuality })}
                >
                  {q.label}
                </button>
              ))}
            </div>
            <span className="draft-field-hint">{config.preset === 'custom' ? 'Sets the level of players generated for re-drafts.' : quality.blurb}</span>
          </div>
        </div>

        <div className="draft-field">
          <span className="draft-label">Player pool</span>
          <div className="draft-choice-grid presets" role="group" aria-label="Player pool preset">
            {DRAFT_PRESETS.map((item) => {
              const active = config.preset === item.id;
              return (
                <button
                  key={item.id}
                  className={`draft-choice ${active ? 'active' : ''}`}
                  aria-pressed={active}
                  onClick={() => patch({ preset: item.id as DraftPresetId })}
                >
                  <strong>{item.label}</strong>
                  <small>{item.blurb}</small>
                </button>
              );
            })}
          </div>
          <span className="draft-field-hint">{preset.blurb}</span>
        </div>

        {config.preset === 'custom' && (
          <div className="draft-custom-filters">
            <label className="draft-field">
              <span className="draft-label">Nationality</span>
              <select
                className="select-input draft-input"
                value={config.filters.nationality}
                onChange={(e) => patchFilters({ nationality: e.target.value })}
              >
                <option value="">Any nationality</option>
                {NATIONALITIES.map((nation) => (
                  <option key={nation} value={nation}>{nation}</option>
                ))}
              </select>
            </label>
            <label className="draft-field">
              <span className="draft-label">Club</span>
              <select
                className="select-input draft-input"
                value={config.filters.club}
                onChange={(e) => patchFilters({ club: e.target.value })}
              >
                <option value="">Any club</option>
                {clubs.map((club) => (
                  <option key={club.id} value={club.id}>{club.name}</option>
                ))}
              </select>
            </label>
            <label className="draft-field">
              <span className="draft-label">Maximum age (0 = any)</span>
              <input
                type="number"
                min={0}
                max={45}
                className="text-input draft-input"
                value={config.filters.maxAge}
                onChange={(e) => {
                  const value = Number(e.target.value);
                  patchFilters({ maxAge: Number.isFinite(value) ? Math.max(0, Math.min(45, Math.round(value))) : 0 });
                }}
              />
            </label>
            <label className="draft-field">
              <span className="draft-label">Minimum rating (0 = any)</span>
              <input
                type="number"
                min={0}
                max={95}
                className="text-input draft-input"
                value={config.filters.minOverall}
                onChange={(e) => {
                  const value = Number(e.target.value);
                  patchFilters({ minOverall: Number.isFinite(value) ? Math.max(0, Math.min(95, Math.round(value))) : 0 });
                }}
              />
            </label>
            <button
              className="btn btn-ghost btn-sm draft-clear-filters"
              onClick={() => patchFilters({ nationality: '', club: '', maxAge: 0, minOverall: 0 })}
            >
              <X size={14} /> Clear filters
            </button>
          </div>
        )}

        {error ? (
          <p className="draft-form-error form-error" role="alert">
            <Info size={15} /> {error}
          </p>
        ) : (
          <p className="draft-pool-note">
            <Users size={15} /> {pool.message} {config.preset !== 'custom' ? `Quality: ${quality.label}.` : ''}
          </p>
        )}

        <div className="draft-setup-actions">
          <button className="btn btn-primary btn-lg" onClick={() => onStart(config)} disabled={Boolean(error)}>
            <Sparkles size={17} /> Start draft <ArrowRight size={17} />
          </button>
          <span className="field-hint">No account needed. Autosaves on this device after every pick.</span>
        </div>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Draft room
// ---------------------------------------------------------------------------

function DraftRoom({ state, commit }: { state: DraftState; commit: (next: DraftState) => void }) {
  const user = userManager(state);
  const totalManagers = state.managers.length;
  const round = state.round;
  const totalRounds = state.config.squadSize;
  const setIds = currentUserSetIds(state);
  const setIdx = userSetIndex(state);
  const quotas = squadQuotas(totalRounds);
  const squad = sortForDraft(squadPlayers(state, user));
  const counts = countGroups(squad);
  const bookmarked = new Set(state.bookmarks);
  const setPlayers = sortForDraft(setIds.map((id) => state.players[id]).filter((p): p is Player => Boolean(p)));
  const watched = state.bookmarks.map((id) => state.players[id]).filter((p): p is Player => Boolean(p));
  const lastRound = state.lastRound;

  const watchRows = watched
    .map((p) => {
      const owner = managerForPlayer(state, p.id);
      const setNo = state.sets.findIndex((ids) => ids.includes(p.id));
      return {
        player: p,
        status: owner ? `Drafted · ${owner.isUser ? 'You' : owner.shortName}` : setNo >= 0 ? `In set ${setNo + 1}` : 'Undrafted',
        drafted: Boolean(owner),
      };
    })
    .sort((a, b) => Number(a.drafted) - Number(b.drafted) || playerOverall(b.player) - playerOverall(a.player));

  return (
    <div className="draft-room">
      <section className="draft-round-banner">
        <div className="draft-round-banner-head">
          <span className="draft-kicker">Round {round + 1} of {totalRounds} · Your pick</span>
          <span className="draft-round-chip">Set {setIdx + 1} of {totalManagers} is on your table</span>
        </div>
        <h1>Pick one player. Pass the set on.</h1>
        <p>
          Choose one player from your set below. The other {totalManagers - 1} {totalManagers - 1 === 1 ? 'manager picks' : 'managers pick'} from
          their own sets at the same time. Next round the sets rotate to a new manager, so every squad sees a different
          {` ${DRAFT_SET_SIZE}-player `}set each round.
        </p>
        <div className="draft-round-meter" aria-hidden="true">
          <span style={{ width: `${Math.max(4, (round / totalRounds) * 100)}%` }} />
        </div>
        <span className="draft-round-count">{setIds.length} players left in this set · {totalRounds - round} {totalRounds - round === 1 ? 'pick' : 'picks'} to go</span>
      </section>

      <div className="draft-room-grid">
        <section className="panel draft-board">
          <div className="panel-head">
            <div>
              <span className="panel-kicker">Draft board</span>
              <h2>Set {setIdx + 1} · Round {round + 1}</h2>
              <p className="panel-sub">Grouped by position, best rated first. Tap the star to bookmark a player for later.</p>
            </div>
            <span className="tag">{setPlayers.length} available</span>
          </div>

          {GROUPS.map((group) => {
            const players = setPlayers.filter((p) => groupForPosition(p.position) === group);
            if (players.length === 0) return null;
            const need = counts[group] < quotas[group];
            return (
              <div className="draft-group" key={group}>
                <div className="draft-group-head">
                  <strong>{GROUP_LABEL[group]}</strong>
                  <span className={`draft-need ${need ? '' : 'done'}`}>{counts[group]}/{quotas[group]} drafted</span>
                </div>
                <div className="draft-player-list">
                  {players.map((p) => {
                    const isBookmarked = bookmarked.has(p.id);
                    const club = draftPlayerClub(p);
                    return (
                      <div className={`draft-player-row ${need ? 'need' : ''}`} key={p.id}>
                        <PosBadge pos={p.position} />
                        <span className="draft-avatar"><Avatar name={p.name} size={32} /></span>
                        <div className="draft-player-text">
                          <strong>{p.name}</strong>
                          <span>{club ? club.shortName : 'Shuffle pool'} · {p.age} yrs · {p.nationality}</span>
                        </div>
                        <OverallBadge value={playerOverall(p)} size="sm" />
                        <button
                          className={`draft-star ${isBookmarked ? 'active' : ''}`}
                          onClick={() => commit(toggleDraftBookmark(state, p.id))}
                          aria-label={isBookmarked ? `Remove ${p.name} from bookmarks` : `Bookmark ${p.name}`}
                          aria-pressed={isBookmarked}
                          title={isBookmarked ? 'Remove bookmark' : 'Bookmark for later'}
                        >
                          <Star size={16} fill={isBookmarked ? 'currentColor' : 'none'} />
                        </button>
                        <button className="btn btn-primary btn-sm draft-pick-btn" onClick={() => commit(userDraftPick(state, p.id))}>
                          Draft
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {setPlayers.length === 0 && <p className="draft-empty">This set is empty. Pick another player to move the draft on.</p>}
          <p className="field-hint">
            Round {round + 1} closes when you pick. Bookmarked players stay on your watch list wherever they move.
          </p>
        </section>

        <aside className="draft-room-side">
          <section className="panel draft-squad-panel">
            <div className="panel-head">
              <div>
                <span className="panel-kicker">Your squad</span>
                <h2>{user.name}</h2>
                <p className="panel-sub">{squad.length} of {totalRounds} drafted</p>
              </div>
            </div>
            <div className="draft-quota-grid">
              {GROUPS.map((group) => (
                <div className={`draft-quota ${counts[group] >= quotas[group] ? 'met' : ''}`} key={group}>
                  <span>{GROUP_SHORT[group]}</span>
                  <strong>{counts[group]}/{quotas[group]}</strong>
                </div>
              ))}
            </div>
            {squad.length === 0 ? (
              <p className="draft-empty">No players yet. Your first pick is waiting on the board.</p>
            ) : (
              <div className="draft-squad-list">
                {squad.map((p) => (
                  <div className="draft-squad-row" key={p.id}>
                    <PosBadge pos={p.position} />
                    <strong>{p.name}</strong>
                    <OverallBadge value={playerOverall(p)} size="sm" />
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="panel draft-watch-panel">
            <div className="panel-head">
              <div>
                <span className="panel-kicker">Bookmarks</span>
                <h2>Watch list</h2>
              </div>
              <span className="tag">{watchRows.length}</span>
            </div>
            {watchRows.length === 0 ? (
              <p className="draft-empty"><Star size={13} /> Bookmark players to track them through the draft.</p>
            ) : (
              <div className="draft-watch-list">
                {watchRows.map(({ player, status, drafted }) => (
                  <div className={`draft-watch-row ${drafted ? 'drafted' : ''}`} key={player.id}>
                    <PosBadge pos={player.position} />
                    <div className="draft-player-text">
                      <strong>{player.name}</strong>
                      <span>{status}</span>
                    </div>
                    <OverallBadge value={playerOverall(player)} size="sm" />
                    <button
                      className="draft-star active"
                      onClick={() => commit(toggleDraftBookmark(state, player.id))}
                      aria-label={`Remove ${player.name} from bookmarks`}
                      title="Remove bookmark"
                    >
                      <Star size={15} fill="currentColor" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {lastRound && (
            <section className="panel draft-picks-panel">
              <div className="panel-head">
                <div>
                  <span className="panel-kicker">Just picked</span>
                  <h2>Round {lastRound.round + 1} results</h2>
                </div>
              </div>
              <div className="draft-picks-list">
                {lastRound.picks.map((pick) => {
                  const manager = managerById(state, pick.managerId);
                  const player = state.players[pick.playerId];
                  if (!manager || !player) return null;
                  return (
                    <div className={`draft-pick-line ${manager.isUser ? 'you' : ''}`} key={pick.managerId}>
                      <ManagerCrest manager={manager} size={22} />
                      <span className="draft-pick-mgr">{manager.isUser ? 'You' : manager.shortName}</span>
                      <strong className="draft-pick-player">{player.name}</strong>
                      <OverallBadge value={playerOverall(player)} size="sm" />
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tactics (before the tournament and during it)
// ---------------------------------------------------------------------------

function TacticsEditor({
  state,
  commit,
  mode,
  onDone,
}: {
  state: DraftState;
  commit: (next: DraftState) => void;
  mode: 'pre' | 'edit';
  onDone?: () => void;
}) {
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const user = userManager(state);
  const formation = FORMATION_MAP[user.formationId] ?? FORMATIONS[0];
  const squad = sortForDraft(squadPlayers(state, user));
  const profile = draftProfile(state.players, user);
  const overall = Math.round(profile.overall);
  const activeSlot = formation.slots.find((slot) => slot.id === selectedSlot) ?? null;
  const candidates = activeSlot
    ? squad.slice().sort((a, b) => playerOverall(b) * roleFit(b, activeSlot.position) - playerOverall(a) * roleFit(a, activeSlot.position) || playerOverall(b) - playerOverall(a))
    : [];
  const totalRounds = state.config.squadSize;

  const start = () => {
    const next = startTournament(state);
    commit(next);
    onDone?.();
  };

  return (
    <div className="draft-tactics">
      <div className="page-head draft-page-head">
        <div>
          <p className="eyebrow">Shuffle Draft{state.tournament ? ` · ${tournamentStageLabel(state)}` : ' · Tactics'}</p>
          <h1>{mode === 'pre' ? 'Set up your XI' : 'Adjust your tactics'}</h1>
          <p className="page-sub">
            Pick a formation, choose your starters and tune the instructions. Your side uses these tactics in every draft match.
          </p>
        </div>
        <div className="page-head-actions">
          {mode === 'pre' ? (
            <button className="btn btn-primary btn-lg" onClick={start}>
              <Play size={17} /> Start tournament
            </button>
          ) : (
            <button className="btn btn-secondary" onClick={() => onDone?.()}>
              <ChevronLeft size={16} /> Back to tournament
            </button>
          )}
        </div>
      </div>

      <div className="draft-tactics-grid">
        <div className="draft-tactics-main">
          <section className="panel draft-xi-panel">
            <div className="panel-head">
              <div>
                <span className="panel-kicker">Starting XI</span>
                <h2>{formation.name} · {user.mentality}</h2>
                <p className="panel-sub">Tap a slot, then choose a player from your squad. {squad.length} players are in your draft squad.</p>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={() => { commit(autoPickUserDraftLineup(state)); setSelectedSlot(null); }}>
                <RotateCcw size={14} /> Auto-pick XI
              </button>
            </div>

            <div className="draft-formation-tabs" role="group" aria-label="Formation">
              {FORMATIONS.map((f) => {
                const active = f.id === user.formationId;
                return (
                  <button
                    key={f.id}
                    className={`draft-formation-tab ${active ? 'active' : ''}`}
                    aria-pressed={active}
                    onClick={() => {
                      commit(setUserFormation(state, f.id as FormationId));
                      setSelectedSlot(null);
                    }}
                  >
                    <strong>{f.name}</strong>
                    <small>{f.summary}</small>
                  </button>
                );
              })}
            </div>

            <div className="draft-xi-list">
              {formation.slots.map((slot) => {
                const playerId = user.lineup[slot.id];
                const player = playerId ? state.players[playerId] : null;
                const active = selectedSlot === slot.id;
                return (
                  <button
                    key={slot.id}
                    className={`draft-xi-slot ${active ? 'active' : ''}`}
                    aria-expanded={active}
                    onClick={() => setSelectedSlot(active ? null : slot.id)}
                  >
                    <span className="draft-xi-pos">{slot.position}</span>
                    {player ? (
                      <>
                        <Avatar name={player.name} size={26} />
                        <span className="draft-xi-name">{player.name}</span>
                        <OverallBadge value={playerOverall(player)} size="sm" />
                      </>
                    ) : (
                      <span className="draft-xi-empty">Choose a player</span>
                    )}
                  </button>
                );
              })}
            </div>

            {activeSlot && (
              <div className="draft-candidate-panel">
                <div className="draft-candidate-head">
                  <strong>Choose a player for {activeSlot.position}</strong>
                  <button className="draft-star" onClick={() => setSelectedSlot(null)} aria-label="Close player picker">
                    <X size={15} />
                  </button>
                </div>
                <div className="draft-candidate-list">
                  {candidates.map((p) => {
                    const isStarter = Object.values(user.lineup).includes(p.id);
                    return (
                      <button
                        key={p.id}
                        className={`draft-candidate-row ${isStarter ? 'in-xi' : ''}`}
                        onClick={() => {
                          commit(assignDraftSlot(state, activeSlot.id, p.id));
                          setSelectedSlot(null);
                        }}
                      >
                        <PosBadge pos={p.position} />
                        <Avatar name={p.name} size={26} />
                        <span className="draft-candidate-name">{p.name}</span>
                        <OverallBadge value={playerOverall(p)} size="sm" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </div>

        <aside className="draft-tactics-side">
          <section className="panel draft-power-panel">
            <div className="panel-head">
              <div>
                <span className="panel-kicker">Team strength</span>
                <h2>{user.name}</h2>
              </div>
            </div>
            <div className="draft-power-row">
              <strong className="draft-power-big">{overall}</strong>
              <div>
                <span className="draft-label">Projected overall</span>
                <p className="draft-power-note">{formation.name} · {user.passing} passing · cohesion 85%</p>
              </div>
            </div>
            <div className="draft-power-bars">
              {([
                ['Attack', profile.att],
                ['Midfield', profile.mid],
                ['Defence', profile.def],
              ] as [string, number][]).map(([label, value]) => (
                <div className="draft-power-bar" key={label}>
                  <span>{label} <strong>{Math.round(value)}</strong></span>
                  <div><i style={{ width: `${Math.max(6, Math.min(100, value))}%` }} /></div>
                </div>
              ))}
            </div>
          </section>

          <section className="panel draft-instructions-panel">
            <div className="panel-head">
              <div>
                <span className="panel-kicker">Team instructions</span>
                <h2>Style of play</h2>
              </div>
            </div>
            <div className="draft-instruction-block">
              <span className="draft-label">Mentality</span>
              <div className="segmented draft-segmented" role="group" aria-label="Mentality">
                {MENTALITIES.map((m) => (
                  <button
                    key={m}
                    className={user.mentality === m ? 'active' : ''}
                    aria-pressed={user.mentality === m}
                    onClick={() => commit(updateUserTactics(state, { mentality: m as Mentality }))}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
            <div className="draft-instruction-block">
              <span className="draft-label">Passing</span>
              <div className="segmented draft-segmented" role="group" aria-label="Passing style">
                {PASSING_STYLES.map((style) => (
                  <button
                    key={style}
                    className={user.passing === style ? 'active' : ''}
                    aria-pressed={user.passing === style}
                    onClick={() => commit(updateUserTactics(state, { passing: style as PassingStyle }))}
                  >
                    {style}
                  </button>
                ))}
              </div>
            </div>
            {([
              ['Pressing', 'pressing', user.pressing],
              ['Tempo', 'tempo', user.tempo],
              ['Width', 'width', user.width],
            ] as [string, 'pressing' | 'tempo' | 'width', number][]).map(([label, key, value]) => (
              <label className="draft-slider-row" key={key}>
                <span>{label} <strong>{value}</strong></span>
                <input
                  type="range"
                  min={20}
                  max={80}
                  value={value}
                  onChange={(e) => commit(updateUserTactics(state, { [key]: Number(e.target.value) }))}
                />
              </label>
            ))}
            <p className="field-hint">Your drafted squad is {totalRounds} players strong; the best XI takes the pitch.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Re-drafts
// ---------------------------------------------------------------------------

function RedraftRoom({ state, commit }: { state: DraftState; commit: (next: DraftState) => void }) {
  const redraft = state.redraft;
  const [returnIds, setReturnIds] = useState<string[]>([]);
  const user = userManager(state);
  if (!redraft) return null;

  const budget = redraftBudget(state);
  const squad = sortForDraft(squadPlayers(state, user));
  const offered = sortForDraft(redraft.offered.map((id) => state.players[id]).filter((p): p is Player => Boolean(p)));
  const returned = redraft.selected.map((id) => state.players[id]).filter((p): p is Player => Boolean(p));

  const toggleReturn = (playerId: string) => {
    setReturnIds((prev) => {
      if (prev.includes(playerId)) return prev.filter((id) => id !== playerId);
      if (prev.length >= budget) return prev;
      return [...prev, playerId];
    });
  };

  return (
    <div className="draft-redraft">
      <section className="draft-round-banner draft-redraft-banner">
        <div className="draft-round-banner-head">
          <span className="draft-kicker">Re-draft {redraft.number} of {state.config.redrafts}</span>
          <span className="draft-round-chip">
            {redraft.stage === 'return' ? `Return up to ${budget} players` : `${redraft.picksLeft} ${redraft.picksLeft === 1 ? 'replacement' : 'replacements'} to pick`}
          </span>
        </div>
        <h1>{redraft.stage === 'return' ? 'Refresh your squad' : 'Pick from the fresh set'}</h1>
        <p>
          {redraft.stage === 'return'
            ? `Choose up to ${budget} players to return to the pool. Each one is replaced by a player from a brand new set of ${DRAFT_SET_SIZE}. AI managers refresh their lowest-rated players at the same time.`
            : `Choose ${redraft.picksLeft} ${redraft.picksLeft === 1 ? 'player' : 'players'} from the new set of ${DRAFT_SET_SIZE}. Full recovery applies before your next match.`}
        </p>
      </section>

      <div className="draft-redraft-grid">
        <section className="panel draft-board">
          {redraft.stage === 'return' ? (
            <>
              <div className="panel-head">
                <div>
                  <span className="panel-kicker">Step 1 of 2</span>
                  <h2>Your squad · return players</h2>
                  <p className="panel-sub">{returnIds.length} of {budget} selected. Pick the players you want to replace.</p>
                </div>
                <span className="tag">{returnIds.length}/{budget}</span>
              </div>
              <div className="draft-player-list">
                {squad.map((p) => {
                  const selected = returnIds.includes(p.id);
                  const disabled = !selected && returnIds.length >= budget;
                  return (
                    <div className={`draft-player-row draft-return-row ${selected ? 'selected' : ''}`} key={p.id}>
                      <PosBadge pos={p.position} />
                      <span className="draft-avatar"><Avatar name={p.name} size={32} /></span>
                      <div className="draft-player-text">
                        <strong>{p.name}</strong>
                        <span>{draftPlayerClub(p)?.shortName ?? 'Shuffle pool'} · {p.age} yrs · {p.nationality}</span>
                      </div>
                      <OverallBadge value={playerOverall(p)} size="sm" />
                      <button
                        className={`btn btn-sm ${selected ? 'btn-primary' : 'btn-secondary'} draft-return-btn`}
                        disabled={disabled}
                        aria-pressed={selected}
                        onClick={() => toggleReturn(p.id)}
                      >
                        {selected ? 'Returning' : 'Return'}
                      </button>
                    </div>
                  );
                })}
              </div>
              <div className="draft-redraft-actions">
                <button
                  className="btn btn-primary"
                  disabled={returnIds.length === 0}
                  onClick={() => commit(confirmRedraftReturns(state, returnIds))}
                >
                  <Check size={16} /> Confirm {returnIds.length > 0 ? `${returnIds.length} ${returnIds.length === 1 ? 'return' : 'returns'}` : 'returns'}
                </button>
                <button className="btn btn-ghost" onClick={() => commit(skipRedraft(state))}>
                  Skip this re-draft
                </button>
                <span className="field-hint">Re-drafts used after this one: {state.redraftsUsed + (returnIds.length > 0 ? 1 : 0)} of {state.config.redrafts}.</span>
              </div>
            </>
          ) : (
            <>
              <div className="panel-head">
                <div>
                  <span className="panel-kicker">Step 2 of 2</span>
                  <h2>Fresh set of {DRAFT_SET_SIZE}</h2>
                  <p className="panel-sub">Pick {redraft.picksLeft} more. Returned: {returned.map((p) => p.name).join(', ') || 'none'}.</p>
                </div>
                <span className="tag">{redraft.picksLeft} to pick</span>
              </div>
              {GROUPS.map((group) => {
                const players = offered.filter((p) => groupForPosition(p.position) === group);
                if (players.length === 0) return null;
                return (
                  <div className="draft-group" key={group}>
                    <div className="draft-group-head">
                      <strong>{GROUP_LABEL[group]}</strong>
                      <span className="draft-need">{players.length} available</span>
                    </div>
                    <div className="draft-player-list">
                      {players.map((p) => (
                        <div className="draft-player-row" key={p.id}>
                          <PosBadge pos={p.position} />
                          <span className="draft-avatar"><Avatar name={p.name} size={32} /></span>
                          <div className="draft-player-text">
                            <strong>{p.name}</strong>
                            <span>{draftPlayerClub(p)?.shortName ?? 'Shuffle pool'} · {p.age} yrs · {p.nationality}</span>
                          </div>
                          <OverallBadge value={playerOverall(p)} size="sm" />
                          <button className="btn btn-primary btn-sm draft-pick-btn" onClick={() => commit(pickRedraftReplacement(state, p.id))}>
                            Pick
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
              {offered.length === 0 && <p className="draft-empty">No players left in this set.</p>}
            </>
          )}
        </section>

        <aside className="draft-room-side">
          <section className="panel draft-squad-panel">
            <div className="panel-head">
              <div>
                <span className="panel-kicker">Your squad</span>
                <h2>{user.name}</h2>
                <p className="panel-sub">{squad.length} of {state.config.squadSize} players</p>
              </div>
            </div>
            {squad.length === 0 ? (
              <p className="draft-empty">No players yet.</p>
            ) : (
              <div className="draft-squad-list">
                {squad.map((p) => (
                  <div className="draft-squad-row" key={p.id}>
                    <PosBadge pos={p.position} />
                    <strong>{p.name}</strong>
                    <OverallBadge value={playerOverall(p)} size="sm" />
                  </div>
                ))}
              </div>
            )}
          </section>
          <section className="panel draft-watch-panel">
            <div className="panel-head">
              <div>
                <span className="panel-kicker">How re-drafts work</span>
                <h2>Fresh legs</h2>
              </div>
            </div>
            <ul className="draft-tip-list">
              <li><Check size={13} /> Return up to {budget} players and replace them from a fresh set.</li>
              <li><Check size={13} /> AI managers re-draft their weakest players too.</li>
              <li><Check size={13} /> Every player gets full recovery before the next match.</li>
              <li><Check size={13} /> Skipping keeps your squad as it is.</li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tournament
// ---------------------------------------------------------------------------

function DraftFixtureRow({ state, fixture }: { state: DraftState; fixture: DraftFixture }) {
  const home = managerById(state, fixture.homeTeamId);
  const away = managerById(state, fixture.awayTeamId);
  const user = state.managers[0];
  const result = fixture.result;
  const winner = result
    ? result.winnerTeamId ?? (result.homeGoals > result.awayGoals ? fixture.homeTeamId : result.awayGoals > result.homeGoals ? fixture.awayTeamId : '')
    : '';
  const isUser = fixture.homeTeamId === user.id || fixture.awayTeamId === user.id;
  return (
    <div className={`draft-fixture-row ${isUser ? 'you' : ''}`}>
      <span className={`draft-fixture-side home ${winner === fixture.homeTeamId ? 'winner' : ''}`}>
        <strong>{home?.name ?? 'TBD'}</strong>
        {home && <ManagerCrest manager={home} size={22} />}
      </span>
      <span className="draft-fixture-score">
        {result ? `${result.homeGoals}–${result.awayGoals}` : 'vs'}
        {result?.homePens !== undefined && <small>Pens {result.homePens}–{result.awayPens}</small>}
      </span>
      <span className={`draft-fixture-side away ${winner === fixture.awayTeamId ? 'winner' : ''}`}>
        {away && <ManagerCrest manager={away} size={22} />}
        <strong>{away?.name ?? 'TBD'}</strong>
      </span>
    </div>
  );
}

function StandingsTable({ rows, league }: { rows: DraftStandingRow[]; league: boolean }) {
  return (
    <div className="draft-table-scroll">
      <table className="data-table draft-standings">
        <thead>
          <tr>
            <th>#</th>
            <th className="draft-th-team">Manager</th>
            <th>P</th>
            <th>W</th>
            <th>D</th>
            <th>L</th>
            {league && <th>GF</th>}
            {league && <th>GA</th>}
            <th>GD</th>
            <th>Pts</th>
            {league && <th>Form</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.teamId} className={`${!league && index < 2 ? 'qualify' : ''} ${row.isUser ? 'you' : ''}`}>
              <td>{index + 1}</td>
              <td className="draft-td-team">
                <span className="draft-td-team-inner">
                  <CrestDot name={row.name} colors={row.colors} size={20} />
                  <strong>{row.name}{row.isUser && row.name !== 'You' ? ' (You)' : ''}</strong>
                </span>
              </td>
              <td>{row.played}</td>
              <td>{row.won}</td>
              <td>{row.drawn}</td>
              <td>{row.lost}</td>
              {league && <td>{row.gf}</td>}
              {league && <td>{row.ga}</td>}
              <td>{row.gd > 0 ? `+${row.gd}` : row.gd}</td>
              <td><strong>{row.points}</strong></td>
              {league && (
                <td>
                  <span className="form-dots draft-form-dots">
                    {row.form.length > 0 ? row.form.map((r, i) => <FormDot key={`${r}-${i}`} result={r} />) : <span className="muted">—</span>}
                  </span>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DraftBracket({ state }: { state: DraftState }) {
  const t = state.tournament;
  if (!t) return null;
  const user = state.managers[0];
  const start = draftKnockoutStartRound(t.format);
  const rounds: number[] = [];
  for (let r = start; r < t.totalRounds; r += 1) rounds.push(r);
  return (
    <section className="panel draft-bracket-panel">
      <div className="panel-head">
        <div>
          <span className="panel-kicker">Knockout bracket</span>
          <h2>Road to the final</h2>
          <p className="panel-sub">Level ties are settled by a penalty shootout. Winners move to the next column.</p>
        </div>
      </div>
      <div className="draft-bracket">
        {rounds.map((round) => {
          const fixtures = t.fixtures
            .filter((f) => f.stage === 'knockout' && f.round === round)
            .sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0));
          return (
            <div className="draft-bracket-round" key={round}>
              <span className="draft-bracket-title">{draftKnockoutRoundLabel(state, round)}</span>
              {fixtures.length === 0 ? (
                <div className="draft-bracket-tbd">Waiting for the previous round</div>
              ) : (
                fixtures.map((f) => {
                  const home = managerById(state, f.homeTeamId);
                  const away = managerById(state, f.awayTeamId);
                  const winner = f.result
                    ? f.result.winnerTeamId ?? (f.result.homeGoals > f.result.awayGoals ? f.homeTeamId : f.result.awayGoals > f.result.homeGoals ? f.awayTeamId : '')
                    : '';
                  const isUser = f.homeTeamId === user.id || f.awayTeamId === user.id;
                  const rows = [
                    { manager: home, goals: f.result?.homeGoals, pens: f.result?.homePens, teamId: f.homeTeamId },
                    { manager: away, goals: f.result?.awayGoals, pens: f.result?.awayPens, teamId: f.awayTeamId },
                  ];
                  return (
                    <div className={`draft-bracket-tie ${isUser ? 'you' : ''}`} key={f.id}>
                      {rows.map(({ manager, goals, pens, teamId }) => (
                        <div className={`draft-bracket-row ${winner === teamId ? 'winner' : ''}`} key={teamId}>
                          {manager && <ManagerCrest manager={manager} size={20} />}
                          <span>{manager ? manager.name : 'TBD'}</span>
                          <strong>
                            {goals !== undefined ? goals : ''}
                            {pens !== undefined ? ` (${pens})` : ''}
                          </strong>
                        </div>
                      ))}
                    </div>
                  );
                })
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function TournamentView({
  state,
  onPlay,
  onEditTactics,
  onNewDraft,
}: {
  state: DraftState;
  onPlay: (fixtureId: string) => void;
  onEditTactics: () => void;
  onNewDraft: () => void;
}) {
  const [browseRound, setBrowseRound] = useState<number | null>(null);
  const t = state.tournament;
  const currentRound = t?.currentRound;

  // Follow the live round whenever the tournament moves on; earlier rounds stay browsable from the picker.
  useEffect(() => {
    setBrowseRound(null);
  }, [currentRound, state.phase]);

  if (!t) return null;

  const user = userManager(state);
  const format = formatInfoOf(state.config.format);
  const active = userActiveFixture(state);
  const champion = state.championId ? managerById(state, state.championId) : undefined;
  const userSquad = sortForDraft(squadPlayers(state, user));
  const userOverall = managerOverall(state, user);
  const userProfile = draftProfile(state.players, user);
  const rounds = Array.from(new Set(t.fixtures.map((f) => f.round))).sort((a, b) => a - b);
  const maxRound = rounds.length > 0 ? rounds[rounds.length - 1] : 0;
  const defaultRound = state.phase === 'complete' ? maxRound : rounds.includes(t.currentRound) ? t.currentRound : maxRound;
  const shownRound = browseRound !== null && rounds.includes(browseRound) ? browseRound : defaultRound;
  const roundFixtures = t.fixtures
    .filter((f) => f.round === shownRound)
    .sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0) || a.id.localeCompare(b.id));
  const groupLetters = Object.keys(t.groups).sort();
  const hasKnockout = t.format !== 'league';

  return (
    <div className="draft-tournament">
      {state.phase === 'complete' && champion && (
        <section className="draft-champion">
          <span className="draft-champion-trophy"><Trophy size={30} /></span>
          <div className="draft-champion-text">
            <span className="draft-kicker">Shuffle Draft champion · {format.label}</span>
            <h2>{champion.isUser ? 'You lift the trophy' : `${champion.name} take the title`}</h2>
            <p>
              {champion.isUser
                ? `Your drafted squad came through the ${format.label.toLowerCase()} unbeaten when it mattered.`
                : `${champion.name} finish on top. Your tournament: ${state.userFinish ?? 'complete'}.`}
            </p>
            <span className="draft-finish-pill">Your finish: {state.userFinish ?? (champion.isUser ? 'Champions' : 'Complete')}</span>
          </div>
          <div className="draft-champion-actions">
            <button className="btn btn-primary" onClick={onNewDraft}>
              <RefreshCw size={16} /> New draft
            </button>
          </div>
        </section>
      )}

      {state.phase === 'tournament' && active && (() => {
        const homeManager = managerById(state, active.homeTeamId);
        const awayManager = managerById(state, active.awayTeamId);
        if (!homeManager || !awayManager) return null;
        const redraftsLeft = Math.max(0, state.config.redrafts - state.redraftsUsed);
        return (
          <section className="draft-next-card">
            <div className="draft-next-top">
              <span className="draft-kicker">Your next match</span>
              <span className="draft-round-tag">{draftRoundLabel(state, active)}</span>
            </div>
            <div className="draft-next-teams">
              <div className="draft-next-team">
                <ManagerCrest manager={homeManager} size={46} />
                <span>{homeManager.isUser ? 'You · Home' : 'Home'}</span>
                <strong>{homeManager.name}</strong>
                <small>Overall {managerOverall(state, homeManager)}</small>
              </div>
              <div className="draft-next-vs">
                <Swords size={22} />
                <span>VS</span>
              </div>
              <div className="draft-next-team">
                <ManagerCrest manager={awayManager} size={46} />
                <span>{awayManager.isUser ? 'You · Away' : 'Away'}</span>
                <strong>{awayManager.name}</strong>
                <small>Overall {managerOverall(state, awayManager)}</small>
              </div>
            </div>
            <div className="draft-next-actions">
              <button className="btn btn-primary btn-lg" onClick={() => onPlay(active.id)}>
                <Play size={17} /> Play match
              </button>
              <span className="field-hint">
                Pre-match talk, live 2D matchday and full-time report. {active.stage === 'knockout' ? 'A draw after 90 minutes goes to penalties.' : ''}
              </span>
              {state.config.redrafts > 0 && (
                <span className="draft-redraft-count">
                  <RotateCcw size={13} /> {redraftsLeft} re-draft{redraftsLeft === 1 ? '' : 's'} left
                </span>
              )}
            </div>
          </section>
        );
      })()}

      <div className="draft-tourney-grid">
        <div className="draft-tourney-main">
          <section className="panel draft-fixtures-panel">
            <div className="panel-head">
              <div>
                <span className="panel-kicker">{format.label}</span>
                <h2>{state.phase === 'complete' ? 'Final standings and results' : tournamentStageLabel(state)}</h2>
                <p className="panel-sub">Every match in the tournament is simulated by the same engine that powers your live matchday.</p>
              </div>
              <select
                className="select-input draft-input draft-round-select"
                aria-label="Show round"
                value={shownRound}
                onChange={(e) => setBrowseRound(Number(e.target.value))}
              >
                {rounds.map((r) => (
                  <option key={r} value={r}>{roundOptionLabel(state, r)}</option>
                ))}
              </select>
            </div>
            {roundFixtures.length === 0 ? (
              <p className="draft-empty">No fixtures in this round yet.</p>
            ) : (
              <div className="draft-fixture-list">
                {roundFixtures.map((f) => (
                  <DraftFixtureRow key={f.id} state={state} fixture={f} />
                ))}
              </div>
            )}
            {state.phase === 'tournament' && active && (
              <p className="field-hint">Your match is highlighted. Play it to move the tournament on to the next round.</p>
            )}
          </section>

          {groupLetters.length > 0 && (
            <div className="draft-tables draft-tables-inline">
              {groupLetters.map((letter) => (
                <section className="panel draft-table-card" key={letter}>
                  <div className="panel-head">
                    <div>
                      <span className="panel-kicker">Group {letter}</span>
                      <h2>Standings</h2>
                    </div>
                    <span className="tag">Top 2 go through</span>
                  </div>
                  <StandingsTable rows={draftStandings(state, letter)} league={false} />
                </section>
              ))}
            </div>
          )}

          {hasKnockout && <DraftBracket state={state} />}
        </div>

        <aside className="draft-tourney-side">
          <section className="panel draft-squad-panel">
            <div className="panel-head">
              <div>
                <span className="panel-kicker">Your squad</span>
                <h2>{user.name}</h2>
                <p className="panel-sub">{userSquad.length} players · {FORMATION_MAP[user.formationId]?.name ?? user.formationId} · {user.mentality}</p>
              </div>
              <span className="draft-overall-pill">{userOverall}</span>
            </div>
            <div className="draft-power-bars">
              {([
                ['Attack', userProfile.att],
                ['Midfield', userProfile.mid],
                ['Defence', userProfile.def],
              ] as [string, number][]).map(([label, value]) => (
                <div className="draft-power-bar" key={label}>
                  <span>{label} <strong>{Math.round(value)}</strong></span>
                  <div><i style={{ width: `${Math.max(6, Math.min(100, value))}%` }} /></div>
                </div>
              ))}
            </div>
            {state.phase === 'tournament' && (
              <button className="btn btn-secondary btn-sm draft-edit-tactics" onClick={onEditTactics}>
                <Swords size={14} /> Edit tactics and XI
              </button>
            )}
            <div className="draft-squad-list">
              {userSquad.map((p) => (
                <div className="draft-squad-row" key={p.id}>
                  <PosBadge pos={p.position} />
                  <strong>{p.name}</strong>
                  <OverallBadge value={playerOverall(p)} size="sm" />
                </div>
              ))}
            </div>
          </section>

          <section className="panel draft-info-panel">
            <div className="panel-head">
              <div>
                <span className="panel-kicker">Draft details</span>
                <h2>{format.label}</h2>
              </div>
            </div>
            <dl className="draft-info-list">
              <div><dt>Managers</dt><dd>{state.managers.length}</dd></div>
              <div><dt>Squad size</dt><dd>{state.config.squadSize} players</dd></div>
              <div><dt>Pool</dt><dd>{DRAFT_PRESETS.find((p) => p.id === state.config.preset)?.label ?? state.config.preset}</dd></div>
              <div><dt>Re-drafts</dt><dd>{state.redraftsUsed} of {state.config.redrafts} used</dd></div>
              <div><dt>Bookmarks</dt><dd>{state.bookmarks.length}</dd></div>
            </dl>
          </section>
        </aside>
      </div>

      {t.format === 'league' && (
        <section className="panel draft-table-card draft-table-full">
          <div className="panel-head">
            <div>
              <span className="panel-kicker">League table</span>
              <h2>{state.config.participants} managers, one trophy</h2>
            </div>
          </div>
          <StandingsTable rows={draftStandings(state)} league />
        </section>
      )}
    </div>
  );
}
