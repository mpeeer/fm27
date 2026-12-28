import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  FastForward,
  Pause,
  Play,
  Shield,
  SkipForward,
  Star,
  Trophy,
} from 'lucide-react';
import {
  CLUB_MAP,
  FORMATION_MAP,
  HALF_TIME_TALKS,
  LEAGUES,
  PRE_MATCH_TALKS,
  totalRoundsFor,
  type HalfTimeTalkId,
  type PreMatchTalkId,
} from '../game/data';
import {
  clubIdOfTeam,
  getClub,
  getStandings,
  getUserFixture,
  opponentForFixture,
  roundDateIso,
} from '../game/career';
import { formatDateLong, ordinal } from '../game/format';
import {
  advanceOneMinute,
  createLiveMatch,
  finishLiveMatch,
  getAiFormation,
  profileForTeam,
  resumeSecondHalf,
  simulateToFullTime,
  userProfile,
} from '../game/match';
import { playerOverall, teamName, teamShortName } from '../game/player';
import type { Career, LiveMatch, MatchEvent, MatchReport, PageId, Player, Side } from '../game/types';
import { Crest } from '../components/Crest';
import { Avatar, FormDot, OverallBadge, PosBadge } from '../components/PlayerVisuals';

interface MatchdayPageProps {
  career: Career;
  intent: 'next' | 'last';
  onComplete: (report: MatchReport) => void;
  onLock: (locked: boolean) => void;
  onNavigate: (page: PageId) => void;
}

function contrastInk(hex: string): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? '#12211f' : '#ffffff';
}

export function MatchdayPage({ career, intent, onComplete, onLock, onNavigate }: MatchdayPageProps) {
  const [live, setLive] = useState<LiveMatch | null>(null);
  const [report, setReport] = useState<MatchReport | null>(null);
  const [liveState, setLiveState] = useState<'idle' | 'running' | 'paused' | 'fulltime'>('idle');
  const [speed, setSpeed] = useState<1 | 2 | 4>(1);
  const [preTalk, setPreTalk] = useState<PreMatchTalkId>('believe');
  const finishedRef = useRef(false);

  const fixture = getUserFixture(career);
  const oppId = fixture ? opponentForFixture(fixture, career.userTeamId) : null;

  useEffect(() => {
    return () => onLock(false);
  }, [onLock]);

  useEffect(() => {
    onLock(Boolean(live && !report && live.status !== 'fulltime'));
  }, [live, report, onLock]);

  useEffect(() => {
    if (!live || live.status !== 'live' || liveState !== 'running') return;
    const ms = speed === 1 ? 125 : speed === 2 ? 65 : 28;
    const id = window.setInterval(() => {
      setLive((prev) => (prev && prev.status === 'live' ? advanceOneMinute(prev, career.players) : prev));
    }, ms);
    return () => window.clearInterval(id);
  }, [live?.status, liveState, speed, career.players]);

  useEffect(() => {
    if (!live || live.status !== 'fulltime' || report || finishedRef.current) return;
    finishedRef.current = true;
    const { match, report: finishedReport } = finishLiveMatch(live, career.players);
    setLive(match);
    setReport(finishedReport);
    setLiveState('fulltime');
    onComplete(finishedReport);
  }, [live, report, career.players, onComplete]);

  const startMatch = (instant: boolean) => {
    if (!fixture || !oppId) return;
    finishedRef.current = false;
    const created = createLiveMatch(career, fixture, preTalk);
    if (instant) {
      const finalMatch = simulateToFullTime(created, career.players, 'steady');
      const { match, report: finishedReport } = finishLiveMatch(finalMatch, career.players);
      finishedRef.current = true;
      setLive(match);
      setReport(finishedReport);
      setLiveState('fulltime');
      onComplete(finishedReport);
    } else {
      setLive(created);
      setReport(null);
      setLiveState('running');
      setSpeed(1);
    }
  };

  const skipToEnd = () => {
    if (!live || live.status === 'fulltime') return;
    finishedRef.current = true;
    const finalMatch = simulateToFullTime(live, career.players, 'steady');
    const { match, report: finishedReport } = finishLiveMatch(finalMatch, career.players);
    setLive(match);
    setReport(finishedReport);
    setLiveState('fulltime');
    onComplete(finishedReport);
  };

  const resumeAfterHalfTime = (choice: HalfTimeTalkId) => {
    setLive((prev) => (prev && prev.status === 'halftime' ? resumeSecondHalf(prev, choice) : prev));
    setLiveState('running');
  };

  const lastReport = career.lastMatchReport;
  const showLast = !live && !report && intent === 'last' && lastReport;
  const seasonDone = !live && !report && !showLast && (career.seasonComplete || !fixture || !oppId);

  if (report) {
    return (
      <MatchReportView
        career={career}
        report={report}
        title="Full time"
        onBack={() => onNavigate('home')}
        onSecondary={() => onNavigate('season')}
      />
    );
  }

  if (showLast && lastReport) {
    return (
      <MatchReportView
        career={career}
        report={lastReport}
        title="Last match report"
        onBack={() => onNavigate('home')}
        onSecondary={() => onNavigate('season')}
      />
    );
  }

  if (seasonDone) {
    return (
      <>
        <div className="page-head">
          <div>
            <p className="eyebrow">Matchday</p>
            <h1>The league season is complete</h1>
            <p className="page-sub">All {totalRoundsFor(career.leagueId)} matchdays are finished. Review the table and start the next campaign.</p>
          </div>
        </div>
        <section className="panel season-done-card">
          <span className="season-done-icon"><Trophy size={32} /></span>
          <h2>Nothing left to play this season</h2>
          <p>Head to the Season page for the final table, leaderboards and the button to begin the next campaign.</p>
          <div className="season-done-actions">
            <button className="btn btn-primary" onClick={() => onNavigate('season')}>
              Open season review
            </button>
            <button className="btn btn-secondary" onClick={() => onNavigate('home')}>
              Return to overview
            </button>
          </div>
        </section>
      </>
    );
  }

  if (live) {
    return (
      <LiveMatchday
        career={career}
        live={live}
        liveState={liveState}
        speed={speed}
        onTogglePause={() => setLiveState((s) => (s === 'running' ? 'paused' : 'running'))}
        onSpeed={setSpeed}
        onSkip={skipToEnd}
        onHalfTime={resumeAfterHalfTime}
        onBack={() => onNavigate('home')}
      />
    );
  }

  if (!fixture || !oppId) return null;
  return (
    <MatchPreview
      career={career}
      fixture={fixture}
      oppId={oppId}
      preTalk={preTalk}
      onTalk={setPreTalk}
      onKickOff={() => startMatch(false)}
      onInstant={() => startMatch(true)}
      onBack={() => onNavigate('home')}
    />
  );
}

// ---------- Pre-match ----------

function MatchPreview({
  career,
  fixture,
  oppId,
  preTalk,
  onTalk,
  onKickOff,
  onInstant,
  onBack,
}: {
  career: Career;
  fixture: NonNullable<ReturnType<typeof getUserFixture>>;
  oppId: string;
  preTalk: PreMatchTalkId;
  onTalk: (id: PreMatchTalkId) => void;
  onKickOff: () => void;
  onInstant: () => void;
  onBack: () => void;
}) {
  const club = getClub(career);
  const isHome = fixture.homeTeamId === career.userTeamId;
  const userTeamId = career.userTeamId;
  const oppClub = CLUB_MAP[clubIdOfTeam(oppId)];
  const league = LEAGUES[career.leagueId];
  const date = roundDateIso(career, fixture.round);
  const venue = isHome ? club.stadium : oppClub.stadium;
  const table = getStandings(career, career.leagueId);
  const userRow = table.find((r) => r.teamId === userTeamId);
  const oppRow = table.find((r) => r.teamId === oppId);
  const userPos = table.findIndex((r) => r.teamId === userTeamId) + 1;
  const oppPos = table.findIndex((r) => r.teamId === oppId) + 1;
  const userForm = (userRow?.form ?? []).slice(-5).reverse();
  const oppForm = (oppRow?.form ?? []).slice(-5).reverse();
  const userProf = userProfile(career);
  const oppProf = profileForTeam(career, oppId);
  const userPlayers = userProf.playerIds.map((id) => career.players[id]).filter((p): p is Player => Boolean(p));
  const oppPlayers = oppProf.playerIds.map((id) => career.players[id]).filter((p): p is Player => Boolean(p));
  const dangerMan = oppPlayers.slice().sort((a, b) => playerOverall(b) - playerOverall(a))[0];
  const formation = FORMATION_MAP[career.tactics.formationId];
  const oppFormation = FORMATION_MAP[getAiFormation(clubIdOfTeam(oppId))];
  const oppStyle = oppProf.tactic;

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">Matchday {fixture.round + 1} of {totalRoundsFor(career.leagueId)}</p>
          <h1>{isHome ? 'vs' : 'at'} {teamName(oppId)}</h1>
          <p className="page-sub">{formatDateLong(date)} · {venue} · {league.name}</p>
        </div>
        <div className="page-head-actions">
          <button className="btn btn-secondary btn-sm" onClick={onBack}>
            <ArrowLeft size={16} /> Overview
          </button>
        </div>
      </div>

      <div className="match-preview-grid">
        <section className="match-preview-card">
          <div className="hero-top">
            <span className="hero-pill">Matchday {fixture.round + 1}</span>
            <span>{formatDateLong(date)}</span>
            <span>{isHome ? 'Home' : 'Away'} · {venue}</span>
          </div>
          <div className="match-preview-fixture">
            <div className="preview-team">
              <Crest club={club} size={74} />
              <span className="hero-team-role">{club.nickname}</span>
              <h2>{teamName(userTeamId)}</h2>
              <span className="hero-team-sub">{isHome ? 'Home' : 'Away'} · {ordinal(userPos)} in the table</span>
              <div className="form-dots center">{userForm.length > 0 ? userForm.map((r, i) => <FormDot key={`${r}-${i}`} result={r} />) : <span className="muted">No matches yet</span>}</div>
            </div>
            <div className="preview-vs">
              <span>VS</span>
              <small>15:00</small>
              <em>{isHome ? club.stadium : oppClub.stadium}</em>
            </div>
            <div className="preview-team">
              <Crest club={oppClub} size={74} />
              <span className="hero-team-role">{oppClub.nickname}</span>
              <h2>{teamName(oppId)}</h2>
              <span className="hero-team-sub">{isHome ? 'Away' : 'Home'} · {ordinal(oppPos)} in the table</span>
              <div className="form-dots center">{oppForm.length > 0 ? oppForm.map((r, i) => <FormDot key={`${r}-${i}`} result={r} />) : <span className="muted">No matches yet</span>}</div>
            </div>
          </div>
          <div className="preview-brief">
            <div>
              <span className="hero-brief-label">Projected strength</span>
              <div className="preview-strength-row">
                <strong>{Math.round(userProf.overall)}</strong>
                <span>You</span>
                <div className="preview-strength-bar" aria-hidden="true">
                  <span style={{ width: `${Math.min(100, (Math.round(userProf.overall) / (Math.round(userProf.overall) + Math.round(oppProf.overall))) * 100)}%` }} />
                </div>
                <span>Opponent</span>
                <strong>{Math.round(oppProf.overall)}</strong>
              </div>
            </div>
          </div>
        </section>

        <aside className="panel team-talk-panel">
          <div className="panel-head">
            <div>
              <span className="panel-kicker">Dugout decision</span>
              <h2>Pre-match team talk</h2>
              <p className="panel-sub">The message sets the tone before kick-off and nudges your matchday strength.</p>
            </div>
          </div>
          <div className="talk-options" role="group" aria-label="Pre-match team talk">
            {PRE_MATCH_TALKS.map((talk) => (
              <button
                key={talk.id}
                className={`talk-option ${preTalk === talk.id ? 'active' : ''}`}
                onClick={() => onTalk(talk.id)}
                aria-pressed={preTalk === talk.id}
              >
                <span className="talk-radio" aria-hidden="true" />
                <span>
                  <strong>{talk.label}</strong>
                  <small>{talk.hint}</small>
                </span>
                {preTalk === talk.id && <em>Selected</em>}
              </button>
            ))}
          </div>
          <div className="talk-actions">
            <button className="btn btn-primary btn-lg btn-block" onClick={onKickOff}>
              <Play size={18} /> Kick off
            </button>
            <button className="btn btn-secondary btn-block" onClick={onInstant}>
              <FastForward size={17} /> Instant result
            </button>
          </div>
          <p className="field-hint">
            Kick off starts the live 2D matchday. You can pause, change speed and make a half-time call. Instant result simulates the full match with a balanced half-time instruction.
          </p>
        </aside>

        <section className="panel lineup-preview-panel">
          <div className="panel-head">
            <div>
              <span className="panel-kicker">Your XI</span>
              <h2>{formation.name} · {career.tactics.mentality}</h2>
              <p className="panel-sub">Press {career.tactics.pressing} · Tempo {career.tactics.tempo} · {career.tactics.passing} passing</p>
            </div>
            <span className="tag">Familiarity {career.training.tacticalFamiliarity}%</span>
          </div>
          <div className="preview-xi-list">
            {formation.slots.map((slot, index) => {
              const player = userPlayers[index];
              if (!player) return null;
              return (
                <div className="preview-xi-row" key={slot.id}>
                  <span className="xi-slot">{slot.position}</span>
                  <Avatar name={player.name} size={26} />
                  <span className="xi-name">{player.name}</span>
                  <OverallBadge value={playerOverall(player)} size="sm" />
                </div>
              );
            })}
          </div>
        </section>

        <aside className="panel opposition-panel">
          <div className="panel-head">
            <div>
              <span className="panel-kicker">Opposition report</span>
              <h2>{oppClub.shortName}</h2>
              <p className="panel-sub">{oppFormation.name} · {oppStyle.mentality} · {oppStyle.passing} passing</p>
            </div>
            <Crest club={oppClub} size={38} />
          </div>
          {dangerMan && (
            <div className="danger-man">
              <Avatar name={dangerMan.name} size={42} />
              <div>
                <span className="setup-label">Danger man</span>
                <strong>{dangerMan.name}</strong>
                <small>{dangerMan.position} · {dangerMan.age} yrs · {dangerMan.nationality} · {playerOverall(dangerMan)} overall</small>
              </div>
              <PosBadge pos={dangerMan.position} />
            </div>
          )}
          <div className="report-note-list">
            <p>
              <Shield size={15} /> {oppClub.shortName} project at <strong>{Math.round(oppProf.overall)}</strong> overall with {Math.round(oppProf.def)} defence and {Math.round(oppProf.att)} attack.
            </p>
            <p>
              <Star size={15} /> Their setup leans {oppStyle.mentality === 'Attacking' ? 'forward, so there will be space to attack behind the full-backs' : oppStyle.mentality === 'Defensive' ? 'compact, so patience and width will be key' : 'balanced, so win the midfield duels'}.
            </p>
            <p>
              <Trophy size={15} /> They sit {ordinal(oppPos)} with {oppRow?.points ?? 0} points from {oppRow?.played ?? 0} matches.
            </p>
          </div>
        </aside>
      </div>
    </>
  );
}

// ---------- Live matchday ----------

function LiveMatchday({
  career,
  live,
  liveState,
  speed,
  onTogglePause,
  onSpeed,
  onSkip,
  onHalfTime,
  onBack,
}: {
  career: Career;
  live: LiveMatch;
  liveState: 'idle' | 'running' | 'paused' | 'fulltime';
  speed: 1 | 2 | 4;
  onTogglePause: () => void;
  onSpeed: (speed: 1 | 2 | 4) => void;
  onSkip: () => void;
  onHalfTime: (choice: HalfTimeTalkId) => void;
  onBack: () => void;
}) {
  const homeClub = CLUB_MAP[clubIdOfTeam(live.homeTeamId)];
  const awayClub = CLUB_MAP[clubIdOfTeam(live.awayTeamId)];
  const homeName = teamName(live.homeTeamId);
  const awayName = teamName(live.awayTeamId);
  const userSide = live.userSide;
  const userGoals = live.score[userSide];
  const oppGoals = live.score[userSide === 'home' ? 'away' : 'home'];
  const homePoss = Math.round(live.stats.home.possession);
  const awayPoss = 100 - homePoss;
  const clock = live.status === 'halftime' ? 'HT' : live.status === 'fulltime' ? 'FT' : `${live.minute}'`;
  const events = live.events.slice().reverse();
  const homeScorers = live.scorers.filter((s) => s.teamId === live.homeTeamId);
  const awayScorers = live.scorers.filter((s) => s.teamId === live.awayTeamId);

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">Matchday {live.round + 1} · Live</p>
          <h1>{live.status === 'halftime' ? 'Half-time' : live.status === 'fulltime' ? 'Full time' : 'Match in progress'}</h1>
          <p className="page-sub">{LEAGUES[live.leagueId].name} · {teamName(live.homeTeamId)} vs {teamName(live.awayTeamId)}</p>
        </div>
        <div className="page-head-actions">
          <span className={`live-status-pill ${live.status}`}>
            <i /> {live.status === 'halftime' ? 'Half-time break' : live.status === 'fulltime' ? 'Match complete' : liveState === 'paused' ? 'Paused' : 'Live'}
          </span>
        </div>
      </div>

      <div className="live-layout">
        <div className="live-main">
          <section className="live-scoreboard">
            <div className="score-team score-team-home">
              <Crest club={homeClub} size={48} />
              <div>
                <span>{live.homeTeamId === career.userTeamId ? 'You · Home' : 'Home'}</span>
                <h2>{homeName}</h2>
              </div>
            </div>
            <div className="score-center">
              <span className={`score-clock ${live.status === 'live' ? 'running' : ''}`}>
                <i /> {clock}
              </span>
              <div className="score-numbers">
                <strong>{live.score.home}</strong>
                <span>:</span>
                <strong>{live.score.away}</strong>
              </div>
              <small>{userGoals > oppGoals ? 'You lead' : userGoals === oppGoals ? 'Level' : 'You trail'}</small>
            </div>
            <div className="score-team score-team-away">
              <div>
                <span>{live.awayTeamId === career.userTeamId ? 'You · Away' : 'Away'}</span>
                <h2>{awayName}</h2>
              </div>
              <Crest club={awayClub} size={48} />
            </div>
          </section>

          {(homeScorers.length > 0 || awayScorers.length > 0) && (
            <div className="live-scorers">
              <div>
                {homeScorers.map((s, i) => (
                  <span key={`${s.playerId}-${i}`}>{career.players[s.playerId]?.name ?? 'Scorer'} {s.minute}'</span>
                ))}
              </div>
              <div className="text-right">
                {awayScorers.map((s, i) => (
                  <span key={`${s.playerId}-${i}`}>{career.players[s.playerId]?.name ?? 'Scorer'} {s.minute}'</span>
                ))}
              </div>
            </div>
          )}

          <section className="panel live-pitch-panel">
            <div className="live-pitch-wrap">
              <LivePitch live={live} career={career} />
              {liveState === 'paused' && live.status === 'live' && (
                <div className="paused-ribbon"><Pause size={16} /> Paused</div>
              )}
            </div>
            <div className="live-pitch-legend">
              <span><i style={{ background: homeClub.colors.primary }} /> {teamShortName(live.homeTeamId)}</span>
              <span><i style={{ background: awayClub.colors.primary }} /> {teamShortName(live.awayTeamId)}</span>
              <span className="muted">2D formation view · players keep their team shape</span>
            </div>
          </section>

          {live.status === 'halftime' && (
            <section className="panel halftime-panel">
              <div className="halftime-head">
                <span className="halftime-badge">HT</span>
                <div>
                  <h2>Make your half-time call</h2>
                  <p>{teamShortName(live.homeTeamId)} {live.score.home}–{live.score.away} {teamShortName(live.awayTeamId)}. Choose how your side approaches the second half.</p>
                </div>
              </div>
              <div className="halftime-options" role="group" aria-label="Half-time instruction">
                {HALF_TIME_TALKS.map((talk) => (
                  <button key={talk.id} className="halftime-option" onClick={() => onHalfTime(talk.id)}>
                    <strong>{talk.label}</strong>
                    <small>{talk.hint}</small>
                    <span>Choose <span aria-hidden="true">→</span></span>
                  </button>
                ))}
              </div>
            </section>
          )}

          <div className="live-controls">
            {live.status === 'live' && (
              <button className="btn btn-primary btn-sm" onClick={onTogglePause}>
                {liveState === 'running' ? <Pause size={15} /> : <Play size={15} />}
                {liveState === 'running' ? 'Pause' : 'Resume'}
              </button>
            )}
            <div className="speed-group" role="group" aria-label="Match speed">
              {([1, 2, 4] as const).map((s) => (
                <button
                  key={s}
                  className={speed === s ? 'active' : ''}
                  onClick={() => onSpeed(s)}
                  disabled={live.status !== 'live'}
                >
                  {s}×
                </button>
              ))}
            </div>
            {live.status !== 'fulltime' && (
              <button className="btn btn-secondary btn-sm" onClick={onSkip}>
                <SkipForward size={15} /> Skip to full time
              </button>
            )}
            {live.status === 'fulltime' && (
              <button className="btn btn-secondary btn-sm" onClick={onBack}>
                Return to overview
              </button>
            )}
          </div>

          <section className="panel live-stats-panel">
            <div className="panel-head">
              <div>
                <h2>Match stats</h2>
                <p className="panel-sub">{teamShortName(live.homeTeamId)} on the left · {teamShortName(live.awayTeamId)} on the right</p>
              </div>
            </div>
            <div className="live-stat-list">
              <StatCompare label="Possession" home={`${homePoss}%`} away={`${awayPoss}%`} h={homePoss} a={awayPoss} />
              <StatCompare label="Expected goals" home={live.stats.home.xG.toFixed(2)} away={live.stats.away.xG.toFixed(2)} h={live.stats.home.xG} a={live.stats.away.xG} />
              <StatCompare label="Shots" home={String(live.stats.home.shots)} away={String(live.stats.away.shots)} h={live.stats.home.shots} a={live.stats.away.shots} />
              <StatCompare label="On target" home={String(live.stats.home.onTarget)} away={String(live.stats.away.onTarget)} h={live.stats.home.onTarget} a={live.stats.away.onTarget} />
              <StatCompare label="Pass accuracy" home={`${live.stats.home.passAccuracy}%`} away={`${live.stats.away.passAccuracy}%`} h={live.stats.home.passAccuracy} a={live.stats.away.passAccuracy} />
              <StatCompare label="Corners" home={String(live.stats.home.corners)} away={String(live.stats.away.corners)} h={live.stats.home.corners} a={live.stats.away.corners} />
            </div>
          </section>
        </div>

        <aside className="panel commentary-panel">
          <div className="panel-head sticky-head">
            <div>
              <span className="panel-kicker">Live commentary</span>
              <h2>{clock} {live.status === 'live' && <span className="commentary-live-dot" />}</h2>
            </div>
          </div>
          <div className="commentary-list" aria-live="polite">
            {events.length === 0 && (
              <div className="commentary-empty">
                <p>Kick-off is moments away.</p>
                <span>The first whistle will bring the opening commentary.</span>
              </div>
            )}
            {events.map((event) => (
              <CommentaryItem key={event.id} event={event} players={career.players} />
            ))}
          </div>
        </aside>
      </div>
    </>
  );
}

function LivePitch({ live, career }: { live: LiveMatch; career: Career }) {
  const tokens: {
    key: string;
    left: number;
    top: number;
    number: number;
    name: string;
    color: string;
    ink: string;
    ring: string;
    side: Side;
  }[] = [];

  (['home', 'away'] as Side[]).forEach((side) => {
    const teamId = side === 'home' ? live.homeTeamId : live.awayTeamId;
    const formationId = teamId === career.userTeamId ? career.tactics.formationId : getAiFormation(clubIdOfTeam(teamId));
    const formation = FORMATION_MAP[formationId];
    const ids = side === 'home' ? live.homeLineupIds : live.awayLineupIds;
    const club = CLUB_MAP[clubIdOfTeam(teamId)];
    formation.slots.forEach((slot, index) => {
      const player = career.players[ids[index]];
      if (!player) return;
      const left = side === 'home' ? 100 - slot.y : slot.y;
      const top = side === 'home' ? slot.x : 100 - slot.x;
      tokens.push({
        key: `${side}-${slot.id}`,
        left,
        top,
        number: player.number,
        name: player.name,
        color: club.colors.primary,
        ink: contrastInk(club.colors.primary),
        ring: club.colors.secondary,
        side,
      });
    });
  });

  return (
    <div className="live-pitch">
      <svg className="live-pitch-lines" viewBox="0 0 1000 620" preserveAspectRatio="none" aria-hidden="true">
        <rect x="26" y="26" width="948" height="568" />
        <line x1="500" y1="26" x2="500" y2="594" />
        <circle cx="500" cy="310" r="78" />
        <circle cx="500" cy="310" r="4" className="pitch-fill" />
        <rect x="26" y="166" width="150" height="288" />
        <rect x="26" y="236" width="58" height="148" />
        <path d="M176 246 A68 68 0 0 1 176 374" />
        <circle cx="136" cy="310" r="4" className="pitch-fill" />
        <rect x="824" y="166" width="150" height="288" />
        <rect x="916" y="236" width="58" height="148" />
        <path d="M824 246 A68 68 0 0 0 824 374" />
        <circle cx="864" cy="310" r="4" className="pitch-fill" />
        <rect x="10" y="270" width="16" height="80" className="pitch-goal" />
        <rect x="974" y="270" width="16" height="80" className="pitch-goal" />
      </svg>
      {tokens.map((t) => (
        <span
          key={t.key}
          className={`live-token live-token-${t.side}`}
          style={{
            left: `${t.left}%`,
            top: `${t.top}%`,
            backgroundColor: t.color,
            color: t.ink,
            boxShadow: `0 0 0 2px ${t.ring}, 0 2px 6px rgba(7, 27, 25, 0.35)`,
          }}
          title={`${t.name} (${t.number})`}
        >
          {t.number}
        </span>
      ))}
      <div className="live-pitch-ball" style={{ left: `${50 + Math.sin(live.minute / 7) * 14}%`, top: `${50 + Math.cos(live.minute / 9) * 16}%` }} aria-hidden="true" />
    </div>
  );
}

function CommentaryItem({ event, players }: { event: MatchEvent; players: Career['players'] }) {
  const player = event.playerId ? players[event.playerId] : null;
  return (
    <div className={`commentary-item evt-${event.type} side-${event.side}`}>
      <span className="evt-minute">{event.minute}'</span>
      <div className="evt-body">
        {event.type === 'goal' && <span className="evt-label">Goal</span>}
        {event.type === 'save' && <span className="evt-label">Save</span>}
        {event.type === 'card' && <span className="evt-label">Booked</span>}
        {event.type === 'corner' && <span className="evt-label">Corner</span>}
        <p>{event.text}</p>
        {player && <small>{teamShortName(event.teamId ?? player.teamId ?? '')}</small>}
      </div>
    </div>
  );
}

function StatCompare({ label, home, away, h, a }: { label: string; home: string; away: string; h: number; a: number }) {
  const total = h + a;
  const homePct = total > 0 ? (h / total) * 100 : 50;
  return (
    <div className="stat-compare-row">
      <div className="stat-compare-values">
        <strong>{home}</strong>
        <span>{label}</span>
        <strong>{away}</strong>
      </div>
      <div className="split-bar" aria-hidden="true">
        <span className="split-home" style={{ width: `${homePct}%` }} />
        <span className="split-away" style={{ width: `${100 - homePct}%` }} />
      </div>
    </div>
  );
}

// ---------- Full-time report ----------

function MatchReportView({
  career,
  report,
  title,
  onBack,
  onSecondary,
}: {
  career: Career;
  report: MatchReport;
  title: string;
  onBack: () => void;
  onSecondary: () => void;
}) {
  const homeClub = CLUB_MAP[clubIdOfTeam(report.homeTeamId)];
  const awayClub = CLUB_MAP[clubIdOfTeam(report.awayTeamId)];
  const homeName = teamName(report.homeTeamId);
  const awayName = teamName(report.awayTeamId);
  const userGoals = report.userSide === 'home' ? report.homeGoals : report.awayGoals;
  const oppGoals = report.userSide === 'home' ? report.awayGoals : report.homeGoals;
  const outcome = userGoals > oppGoals ? 'W' : userGoals === oppGoals ? 'D' : 'L';
  const outcomeLabel = outcome === 'W' ? 'Victory' : outcome === 'D' ? 'Draw' : 'Defeat';
  const homePoss = Math.round(report.stats.home.possession);
  const awayPoss = 100 - homePoss;
  const homeScorers = report.scorers.filter((s) => s.teamId === report.homeTeamId);
  const awayScorers = report.scorers.filter((s) => s.teamId === report.awayTeamId);
  const ratings = report.ratings.slice().sort((a, b) => b.rating - a.rating);

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">Matchday {report.round + 1} · {title}</p>
          <h1>{teamName(career.userTeamId)} {userGoals}–{oppGoals} {teamShortName(report.userSide === 'home' ? report.awayTeamId : report.homeTeamId)}</h1>
          <p className="page-sub">{formatDateLong(roundDateIso(career, report.round))} · {LEAGUES[report.leagueId].name}</p>
        </div>
        <div className="page-head-actions">
          <span className={`result-badge result-${outcome}`}>{outcomeLabel}</span>
        </div>
      </div>

      <section className="report-hero">
        <div className="hero-top">
          <span className="hero-pill">{title}</span>
          <span>{formatDateLong(roundDateIso(career, report.round))}</span>
          {report.attendance && <span>Attendance {report.attendance.toLocaleString('en-GB')}</span>}
        </div>
        <div className="report-scoreline">
          <div className="report-team">
            <Crest club={homeClub} size={62} />
            <div>
              <span>{report.homeTeamId === career.userTeamId ? 'You' : 'Home'}</span>
              <h2>{homeName}</h2>
            </div>
          </div>
          <div className="report-score">
            <strong>{report.homeGoals}</strong>
            <span>–</span>
            <strong>{report.awayGoals}</strong>
          </div>
          <div className="report-team report-team-away">
            <div>
              <span>{report.awayTeamId === career.userTeamId ? 'You' : 'Away'}</span>
              <h2>{awayName}</h2>
            </div>
            <Crest club={awayClub} size={62} />
          </div>
        </div>
        <div className="report-scorers-grid">
          <div>
            <span className="hero-brief-label">Goals · {teamShortName(report.homeTeamId)}</span>
            {homeScorers.length > 0 ? homeScorers.map((s, i) => (
              <p key={`${s.playerId}-${i}`}>{career.players[s.playerId]?.name ?? 'Scorer'} <em>{s.minute}'</em></p>
            )) : <p className="muted">No goals</p>}
          </div>
          <div className="text-right">
            <span className="hero-brief-label">Goals · {teamShortName(report.awayTeamId)}</span>
            {awayScorers.length > 0 ? awayScorers.map((s, i) => (
              <p key={`${s.playerId}-${i}`}>{career.players[s.playerId]?.name ?? 'Scorer'} <em>{s.minute}'</em></p>
            )) : <p className="muted">No goals</p>}
          </div>
        </div>
      </section>

      <div className="report-grid">
        <section className="panel report-stats-panel">
          <div className="panel-head">
            <div>
              <span className="panel-kicker">The numbers</span>
              <h2>Match stats</h2>
              <p className="panel-sub">{teamShortName(report.homeTeamId)} on the left · {teamShortName(report.awayTeamId)} on the right</p>
            </div>
          </div>
          <div className="live-stat-list">
            <StatCompare label="Possession" home={`${homePoss}%`} away={`${awayPoss}%`} h={homePoss} a={awayPoss} />
            <StatCompare label="Expected goals" home={report.stats.home.xG.toFixed(2)} away={report.stats.away.xG.toFixed(2)} h={report.stats.home.xG} a={report.stats.away.xG} />
            <StatCompare label="Shots" home={String(report.stats.home.shots)} away={String(report.stats.away.shots)} h={report.stats.home.shots} a={report.stats.away.shots} />
            <StatCompare label="On target" home={String(report.stats.home.onTarget)} away={String(report.stats.away.onTarget)} h={report.stats.home.onTarget} a={report.stats.away.onTarget} />
            <StatCompare label="Pass accuracy" home={`${report.stats.home.passAccuracy}%`} away={`${report.stats.away.passAccuracy}%`} h={report.stats.home.passAccuracy} a={report.stats.away.passAccuracy} />
            <StatCompare label="Corners" home={String(report.stats.home.corners)} away={String(report.stats.away.corners)} h={report.stats.home.corners} a={report.stats.away.corners} />
            <StatCompare label="Fouls" home={String(report.stats.home.fouls)} away={String(report.stats.away.fouls)} h={report.stats.home.fouls} a={report.stats.away.fouls} />
          </div>
          <p className="field-hint">
            Expected goals (xG) measures the quality of each chance. Match ratings feed player form and morale before your next fixture.
          </p>
        </section>

        <section className="panel report-ratings-panel">
          <div className="panel-head">
            <div>
              <span className="panel-kicker">Your players</span>
              <h2>Match ratings</h2>
              <p className="panel-sub">Man of the match: {report.motmId ? career.players[report.motmId]?.name ?? '—' : '—'}</p>
            </div>
          </div>
          <div className="ratings-list">
            {ratings.map((r) => {
              const p = career.players[r.playerId];
              if (!p) return null;
              const tone = r.rating >= 8 ? 'great' : r.rating >= 7 ? 'good' : r.rating >= 6.3 ? 'okay' : 'poor';
              const isMotm = r.playerId === report.motmId;
              return (
                <div className={`rating-row ${isMotm ? 'motm' : ''}`} key={r.playerId}>
                  <Avatar name={p.name} size={32} />
                  <div className="rating-name">
                    <strong>{p.name} {isMotm && <Star size={12} fill="currentColor" />}</strong>
                    <span>{p.position} · {p.age} yrs</span>
                  </div>
                  <div className="rating-contrib">
                    {r.goals > 0 && <span className="contrib-chip">{r.goals} G</span>}
                    {r.assists > 0 && <span className="contrib-chip">{r.assists} A</span>}
                  </div>
                  <span className={`rating-pill rating-${tone}`}>{r.rating.toFixed(1)}</span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <div className="report-actions">
        <button className="btn btn-primary" onClick={onBack}>
          <ArrowLeft size={16} /> Return to overview
        </button>
        <button className="btn btn-secondary" onClick={onSecondary}>
          Open season
        </button>
      </div>
      <p className="report-footnote">
        The result is in the table. Finances, board confidence, training development and scout progress have all been updated for this matchday.
      </p>
    </>
  );
}
