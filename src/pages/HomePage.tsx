import {
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Mail,
  Shield,
  Target,
  Trophy,
} from 'lucide-react';
import {
  CLUB_MAP,
  FORMATION_MAP,
  LEAGUES,
  totalRoundsFor,
} from '../game/data';
import {
  clubIdOfTeam,
  getClub,
  getResultForFixture,
  getStandings,
  getUserFixture,
  getUserFixtures,
  getUserPosition,
  getUserResults,
  opponentForFixture,
  roundDateIso,
  trainingPreview,
  userPlayers,
} from '../game/career';
import { formatDateLong, formatDateShort, moneyShort, ordinal, wageText } from '../game/format';
import { playerOverall, teamName, teamShortName } from '../game/player';
import { profileForTeam, userProfile, userTeamRating } from '../game/match';
import { worldCupPending } from '../game/international';
import type { Career, PageId, Player } from '../game/types';
import { Crest, LeagueLogo } from '../components/Crest';
import { FormDot } from '../components/PlayerVisuals';
import { TILE_CHOICES, type TilePrefs } from '../preferences';

interface HomePageProps {
  career: Career;
  onNavigate: (page: PageId) => void;
  onOpenInbox: () => void;
  onOpenLastMatch: () => void;
  tiles: TilePrefs;
  onTileChange: (tiles: TilePrefs) => void;
}

export function HomePage({ career, onNavigate, onOpenInbox, onOpenLastMatch, tiles, onTileChange }: HomePageProps) {
  const club = getClub(career);
  const league = LEAGUES[career.leagueId];
  const table = getStandings(career, career.leagueId);
  const pos = getUserPosition(career);
  const userRow = table.find((r) => r.teamId === career.userTeamId);
  const form = (userRow?.form ?? []).slice(-5).reverse();
  const fixture = getUserFixture(career);
  const oppId = fixture ? opponentForFixture(fixture, career.userTeamId) : null;
  const oppClub = oppId ? CLUB_MAP[clubIdOfTeam(oppId)] : null;
  const oppRow = oppId ? table.find((r) => r.teamId === oppId) : null;
  const oppProfile = oppId ? profileForTeam(career, oppId) : null;
  const oppMentality = oppProfile?.tactic.mentality ?? 'Balanced';
  const dangerMan = oppProfile
    ? oppProfile.playerIds
        .map((id) => career.players[id])
        .filter((p): p is Player => Boolean(p))
        .sort((a, b) => playerOverall(b) - playerOverall(a))[0] ?? null
    : null;
  const isHome = fixture ? fixture.homeTeamId === career.userTeamId : false;
  const fixtureDate = fixture ? roundDateIso(career, fixture.round) : '';
  const venue = fixture ? (isHome ? club.stadium : oppClub?.stadium ?? 'Away') : '';
  const squad = userPlayers(career);
  const sortedSquad = squad.slice().sort((a, b) => b.wage - a.wage);
  const topPerformer = sortedSquad[0];
  const avgAge = squad.length ? squad.reduce((s, p) => s + p.age, 0) / squad.length : 0;
  const xiRating = userTeamRating(career);
  const wageBill = squad.reduce((s, p) => s + p.wage, 0);
  const wagePct = career.finances.wageBudget > 0 ? Math.round((wageBill / career.finances.wageBudget) * 100) : 0;
  const training = trainingPreview(career);
  const upcoming = getUserFixtures(career).filter((f) => f.round >= career.round).slice(0, 5);
  const recentResults = getUserResults(career).slice(0, 2);
  const recentMessages = career.inbox.slice(0, 4);
  const userProfileData = userProfile(career);
  const formation = FORMATION_MAP[career.tactics.formationId];
  const nextOpponent = oppId ? teamName(oppId) : '';
  const firstName = career.manager.name.split(' ')[0] || career.manager.name;
  const unreadMessages = career.inbox.filter((m) => !m.read).length;
  const wcPending = worldCupPending(career);

  // Picking the partner tile in a "Swap tile" dropdown exchanges the two tiles' places.
  const swapSide = (own: TilePrefs['side'], chosen: string) => {
    if (chosen === own) return;
    onTileChange({ ...tiles, side: tiles.side === 'pulse' ? 'squad' : 'pulse' });
  };
  const swapTable = (own: TilePrefs['table'], chosen: string) => {
    if (chosen === own) return;
    onTileChange({ ...tiles, table: tiles.table === 'table' ? 'inbox' : 'table' });
  };

  const heroTile =
    fixture && oppId && oppClub ? (
      <section className="hero-match home-hero">
        <div className="hero-top">
          <span className="hero-pill">Matchday {fixture.round + 1}</span>
          <span>{formatDateLong(fixtureDate)}</span>
          <span>{isHome ? 'Home' : 'Away'} · {venue}</span>
        </div>
        <div className="hero-fixture">
          <div className="hero-team">
            <Crest club={club} size={66} />
            <div>
              <span className="hero-team-role">{club.nickname}</span>
              <h2>{teamName(career.userTeamId)}</h2>
              <span className="hero-team-sub">{isHome ? 'Home' : 'Away'} · {ordinal(pos)} in the league</span>
            </div>
          </div>
          <div className="hero-vs">
            <span>VS</span>
            <small>15:00</small>
          </div>
          <div className="hero-team hero-team-right">
            <Crest club={oppClub} size={66} />
            <div>
              <span className="hero-team-role">{oppClub.nickname}</span>
              <h2>{teamName(oppId)}</h2>
              <span className="hero-team-sub">
                {oppRow ? `${ordinal(table.findIndex((r) => r.teamId === oppId) + 1)} in the league` : 'League rival'}
              </span>
            </div>
          </div>
        </div>
        <div className="hero-bottom">
          <div className="hero-brief">
            <span className="hero-brief-label">Opposition brief</span>
            <p>
              {oppClub.shortName}{' '}
              {oppMentality === 'Attacking'
                ? 'push forward with a high line and quick wide combinations, so there will be space behind their full-backs.'
                : oppMentality === 'Defensive'
                  ? 'stay compact and strike on the counter, so patience and width will be the key.'
                  : 'keep a balanced shape and look to win the midfield duels.'}
              {dangerMan ? ` Watch ${dangerMan.name} (${dangerMan.position}): their main source of threat.` : ''}
            </p>
          </div>
          <div className="hero-actions">
            <button className="btn btn-primary btn-lg" onClick={() => onNavigate('matchday')}>
              Enter matchday <ArrowRight size={18} />
            </button>
            <button className="hero-link" onClick={() => onNavigate('season')}>
              <Target size={15} /> Full fixture list
            </button>
          </div>
        </div>
      </section>
    ) : (
      <section className="hero-match home-hero hero-complete">
        <div className="hero-top">
          <span className="hero-pill">Season {career.seasonYear}/{String(career.seasonYear + 1).slice(2)}</span>
          <span>{formatDateLong(roundDateIso(career, Math.max(0, totalRoundsFor(career.leagueId) - 1)))}</span>
        </div>
        <div className="hero-complete-body">
          <div className="hero-trophy"><Trophy size={34} /></div>
          <div>
            <span className="hero-team-role">Final whistle</span>
            <h2>Season complete</h2>
            <p>
              {club.shortName} finished {ordinal(pos)} with {userRow?.points ?? 0} points. The board has filed its
              review and prize money is in the bank.{' '}
              {wcPending
                ? 'Your World Cup campaign is next. Play it from the International screen before the next season starts.'
                : 'Start the next campaign from the Competitions page whenever you are ready.'}
            </p>
          </div>
        </div>
        <div className="hero-bottom">
          <div className="hero-brief">
            <span className="hero-brief-label">Champions</span>
            <p>{table[0] ? `${teamName(table[0].teamId)} lifted the trophy with ${table[0].points} points.` : 'The title race is complete.'}</p>
          </div>
          <div className="hero-actions">
            {wcPending && (
              <button className="btn btn-primary btn-lg" onClick={() => onNavigate('world-cup')}>
                Play World Cup <ArrowRight size={18} />
              </button>
            )}
            <button className={`btn btn-lg ${wcPending ? 'btn-secondary' : 'btn-primary'}`} onClick={() => onNavigate('season')}>
              Open season review <ArrowRight size={18} />
            </button>
          </div>
        </div>
      </section>
    );

  const pulseTile = (
    <section className="panel pulse-panel">
      <div className="pulse-head">
        <div>
          <span className="panel-kicker">League pulse</span>
          <h2>{league.shortName}</h2>
        </div>
        <div className="pulse-head-tools">
          <TileSwap
            label="League pulse"
            value="pulse"
            options={TILE_CHOICES.side}
            onChange={(value) => swapSide('pulse', value)}
          />
          <Crest club={club} size={34} />
        </div>
      </div>
      <div className="pulse-main">
        <div className="pulse-pos">
          <span>Position</span>
          <strong>{ordinal(pos)}</strong>
          <small>{userRow?.points ?? 0} pts from {userRow?.played ?? 0} played</small>
        </div>
        <div className="pulse-side">
          <div className="pulse-form">
            <span>Form</span>
            <div className="form-dots">
              {form.length > 0 ? form.map((r, i) => <FormDot key={`${r}-${i}`} result={r} />) : <span className="muted">No matches yet</span>}
            </div>
          </div>
          <div className="pulse-goal">
            <span>Goal difference</span>
            <strong>{(userRow?.gd ?? 0) > 0 ? '+' : ''}{userRow?.gd ?? 0}</strong>
          </div>
        </div>
      </div>
      <div className="pulse-meter">
        <div className="meter-label">
          <span>Board confidence</span>
          <strong>{career.board.confidence}%</strong>
        </div>
        <div className="meter"><span style={{ width: `${career.board.confidence}%` }} /></div>
      </div>
      <div className="pulse-objective">
        <Target size={16} />
        <div>
          <span>Board target</span>
          <strong>{ordinal(career.board.targetPosition)} or higher · {career.board.targetPoints} points</strong>
        </div>
      </div>
      <div className="pulse-next">
        <span>Next fixture</span>
        {fixture && oppClub ? (
          <button onClick={() => onNavigate('matchday')}>
            {isHome ? 'vs' : 'at'} {teamShortName(oppId!)} <ChevronRight size={15} />
          </button>
        ) : (
          <button onClick={() => onNavigate('season')}>Season review <ChevronRight size={15} /></button>
        )}
      </div>
    </section>
  );

  const squadTile = (
    <section className="panel squad-snap-panel">
      <div className="panel-head">
        <div>
          <h2>Squad snapshot</h2>
          <p className="panel-sub">{formation?.name} · {career.tactics.mentality} setup</p>
        </div>
        <div className="panel-head-tools">
          <TileSwap
            label="Squad snapshot"
            value="squad"
            options={TILE_CHOICES.side}
            onChange={(value) => swapSide('squad', value)}
          />
          <button className="link-btn" onClick={() => onNavigate('squad')}>
            Squad <ArrowUpRight size={14} />
          </button>
        </div>
      </div>
      <div className="snap-rating">
        <div className="snap-big">
          <strong>{xiRating}</strong>
          <span>Projected XI rating</span>
        </div>
        <div className="snap-bars">
          <MiniBar label="Attack" value={userProfileData.att} />
          <MiniBar label="Midfield" value={userProfileData.mid} />
          <MiniBar label="Defence" value={userProfileData.def} />
        </div>
      </div>
      <div className="snap-facts">
        <div>
          <span>Top earner</span>
          <strong>{topPerformer ? topPerformer.name : '—'}</strong>
          <small>{topPerformer ? wageText(topPerformer.wage) : ''}</small>
        </div>
        <div>
          <span>Average age</span>
          <strong>{avgAge.toFixed(1)}</strong>
          <small>{squad.length} players</small>
        </div>
      </div>
      <div className="pulse-meter">
        <div className="meter-label">
          <span>Wage bill</span>
          <strong>{moneyShort(wageBill)} / {moneyShort(career.finances.wageBudget)}</strong>
        </div>
        <div className={`meter ${wagePct > 95 ? 'meter-danger' : ''}`}><span style={{ width: `${Math.min(100, wagePct)}%` }} /></div>
      </div>
    </section>
  );

  const tableTile = (
    <section className="panel table-panel">
      <div className="panel-head">
        <div>
          <h2>League table</h2>
          <p className="panel-sub panel-sub-logo">
            <LeagueLogo leagueId={career.leagueId} height={13} />
            <span>{league.name}</span>
          </p>
        </div>
        <div className="panel-head-tools">
          <TileSwap
            label="League table"
            value="table"
            options={TILE_CHOICES.table}
            onChange={(value) => swapTable('table', value)}
          />
          <button className="link-btn" onClick={() => onNavigate('season')}>
            Full season <ArrowUpRight size={14} />
          </button>
        </div>
      </div>
      <div className="mini-table">
        <div className="mini-table-row mini-table-head">
          <span>#</span>
          <span>Club</span>
          <span>P</span>
          <span>GD</span>
          <span>Pts</span>
        </div>
        {table.slice(0, 5).map((row, index) => {
          const rowClub = CLUB_MAP[clubIdOfTeam(row.teamId)];
          const isUser = row.teamId === career.userTeamId;
          return (
            <div className={`mini-table-row ${isUser ? 'is-user' : ''}`} key={row.teamId}>
              <span className="pos-cell">{index + 1}</span>
              <span className="club-cell">
                <Crest club={rowClub} size={21} />
                <span>{teamShortName(row.teamId)}</span>
                {isUser && <em>You</em>}
              </span>
              <span>{row.played}</span>
              <span>{row.gd > 0 ? '+' : ''}{row.gd}</span>
              <span className="pts-cell">{row.points}</span>
            </div>
          );
        })}
      </div>
      <div className="table-foot">
        <span>{league.tagline}</span>
        <button className="link-btn" onClick={() => onNavigate('season')}>View all</button>
      </div>
    </section>
  );

  const inboxTile = (
    <section className="panel inbox-panel">
      <div className="panel-head">
        <div>
          <h2>Club inbox</h2>
          <p className="panel-sub">{unreadMessages} unread messages</p>
        </div>
        <div className="panel-head-tools">
          <TileSwap
            label="Club inbox"
            value="inbox"
            options={TILE_CHOICES.table}
            onChange={(value) => swapTable('inbox', value)}
          />
          <button className="link-btn" onClick={onOpenInbox}>
            Open messages <Mail size={14} />
          </button>
        </div>
      </div>
      <div className="inbox-preview-list">
        {recentMessages.length === 0 && <div className="empty-state">No messages yet.</div>}
        {recentMessages.map((message) => (
          <button className="inbox-preview-item" key={message.id} onClick={onOpenInbox}>
            <span className={`unread-dot ${message.read ? 'read' : ''}`} />
            <span className="inbox-preview-text">
              <strong>{message.title}</strong>
              <small>{message.dateLabel}</small>
            </span>
            <ChevronRight size={15} />
          </button>
        ))}
      </div>
    </section>
  );

  const trainingTile = (
    <section className="panel training-snap-panel">
      <div className="panel-head">
        <div>
          <h2>Training week</h2>
          <p className="panel-sub">{training.intensityLabel} intensity</p>
        </div>
        <button className="link-btn" onClick={() => onNavigate('training')}>
          Plan <ArrowUpRight size={14} />
        </button>
      </div>
      <div className="focus-chips">
        {Array.from(training.focuses.entries()).slice(0, 4).map(([focus, count]) => (
          <span className="focus-chip" key={focus}>{focus} <b>{count}</b></span>
        ))}
      </div>
      <div className="training-fam">
        <div className="meter-label">
          <span>Tactical familiarity</span>
          <strong>{career.training.tacticalFamiliarity}%</strong>
        </div>
        <div className="meter meter-yellow"><span style={{ width: `${career.training.tacticalFamiliarity}%` }} /></div>
      </div>
      <p className="snap-note">
        {training.tacticalDays > 0
          ? `${training.tacticalDays} tactical ${training.tacticalDays === 1 ? 'session' : 'sessions'} booked. Familiarity is rising.`
          : 'No tactical session booked. Familiarity will dip after the match.'}
      </p>
      <button className="btn btn-secondary btn-block btn-sm" onClick={() => onNavigate('training')}>
        Open weekly plan
      </button>
    </section>
  );

  const fixturesTile = (
    <section className="panel fixtures-panel">
      <div className="panel-head">
        <div>
          <h2>Match calendar</h2>
          <p className="panel-sub">Your next fixtures and latest scores</p>
        </div>
        <button className="link-btn" onClick={() => onNavigate('season')}>
          Season <ArrowUpRight size={14} />
        </button>
      </div>
      {recentResults.length > 0 && (
        <div className="recent-results">
          {recentResults.map((result, index) => {
            const userHome = result.homeTeamId === career.userTeamId;
            const userGoals = userHome ? result.homeGoals : result.awayGoals;
            const oppGoals = userHome ? result.awayGoals : result.homeGoals;
            const oppTeam = userHome ? result.awayTeamId : result.homeTeamId;
            const outcome = userGoals > oppGoals ? 'W' : userGoals === oppGoals ? 'D' : 'L';
            const chip = (
              <>
                <FormDot result={outcome} />
                <span>{userHome ? 'vs' : 'at'} {teamShortName(oppTeam)}</span>
                <strong>{userGoals}–{oppGoals}</strong>
                <span className="muted">MD {result.round + 1}</span>
              </>
            );
            return index === 0 ? (
              <button className="result-chip" key={result.fixtureId} onClick={onOpenLastMatch} title="Open full match report">
                {chip}
              </button>
            ) : (
              <div className="result-chip" key={result.fixtureId}>{chip}</div>
            );
          })}
        </div>
      )}
      <div className="fixture-list">
        {upcoming.length === 0 && (
          <div className="fixture-empty">
            <CheckCircle2 size={18} /> All league fixtures are complete.
          </div>
        )}
        {upcoming.map((f) => {
          const opp = opponentForFixture(f, career.userTeamId);
          const home = f.homeTeamId === career.userTeamId;
          return (
            <div className="fixture-row" key={f.id}>
              <span className="fixture-round">MD {f.round + 1}</span>
              <span className="fixture-opp">
                <Crest club={CLUB_MAP[clubIdOfTeam(opp)]} size={24} />
                <strong>{teamShortName(opp)}</strong>
              </span>
              <span className={`fixture-venue ${home ? 'home' : 'away'}`}>{home ? 'Home' : 'Away'}</span>
              <span className="fixture-date">{formatDateShort(roundDateIso(career, f.round))}</span>
              <span className="fixture-status">{getResultForFixture(career, f.id) ? 'Played' : 'Scheduled'}</span>
            </div>
          );
        })}
      </div>
    </section>
  );

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">Portal · Overview</p>
          <h1>Welcome back, {firstName}.</h1>
          <p className="page-sub">
            {career.seasonComplete
              ? 'The season is in the books. Review the table and plan your next campaign.'
              : `Matchday ${career.round + 1} of ${totalRoundsFor(career.leagueId)}. ${nextOpponent ? `Next up: ${nextOpponent}.` : ''}`}
          </p>
        </div>
        <div className="page-head-actions">
          <button className="btn btn-secondary btn-sm" onClick={() => onNavigate('tactics')}>
            <ClipboardList size={16} /> Tactics board
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => onNavigate('squad')}>
            <Shield size={16} /> View squad
          </button>
        </div>
      </div>

      <div className="home-grid">
        {heroTile}
        <div className="tile-slot slot-side">{tiles.side === 'pulse' ? pulseTile : squadTile}</div>
        <div className="tile-slot slot-table">{tiles.table === 'table' ? tableTile : inboxTile}</div>
        <div className="tile-slot slot-mid">{tiles.side === 'pulse' ? squadTile : pulseTile}</div>
        <div className="tile-slot slot-training">{trainingTile}</div>
        <div className="tile-slot slot-fixtures">{fixturesTile}</div>
        <div className="tile-slot slot-inbox">{tiles.table === 'table' ? inboxTile : tableTile}</div>
      </div>
    </>
  );
}

function TileSwap({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly { id: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="tile-swap" title="Swap this tile with its partner">
      <ArrowLeftRight size={12} />
      <select value={value} onChange={(event) => onChange(event.target.value)} aria-label={`Swap the ${label} tile with`}>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function MiniBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="mini-bar-row">
      <span>{label}</span>
      <div className="meter"><span style={{ width: `${Math.min(100, value)}%` }} /></div>
      <strong>{Math.round(value)}</strong>
    </div>
  );
}
