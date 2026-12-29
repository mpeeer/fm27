import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, FastForward, Pause, Play, Shield, SkipForward, Star, Trophy } from 'lucide-react';
import { FORMATION_MAP, FORMATIONS, HALF_TIME_TALKS, PRE_MATCH_TALKS } from '../game/data';
import { formatDateLong } from '../game/format';
import {
  advanceOneMinute,
  applyHalftime,
  createLiveMatchFor,
  finishLiveMatch,
  resolvePenalties,
  simulateToFullTime,
  type PreTalkId,
  type TeamProfile,
} from '../game/match';
import { playerOverall, registerTeamLabels } from '../game/player';
import type {
  Fixture,
  LiveMatch,
  MatchEvent,
  MatchReport,
  PassingStyle,
  Player,
  Side,
} from '../game/types';
import { Avatar, OverallBadge, PosBadge } from './PlayerVisuals';

type HalfChoice = 'push' | 'steady' | 'shape';

export interface ConsoleTeam {
  id: string;
  name: string;
  shortName: string;
  colors: { primary: string; secondary: string };
  badge?: ReactNode;
}

export interface ConsolePenalties {
  home: number;
  away: number;
  winnerTeamId: string;
}

export interface MatchConsoleProps {
  competition: string;
  roundLabel?: string;
  dateLabel?: string;
  venue?: string;
  home: ConsoleTeam;
  away: ConsoleTeam;
  fixture: Fixture;
  userTeamId: string;
  userProfile: TeamProfile;
  oppProfile: TeamProfile;
  userPassing: PassingStyle;
  players: Record<string, Player>;
  /** Level scores after 90 minutes go to a penalty shootout. */
  knockout?: boolean;
  onComplete: (report: MatchReport, pens?: ConsolePenalties) => void;
  onExit: () => void;
  exitLabel?: string;
  onLock?: (locked: boolean) => void;
}

function inkFor(hex: string): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? '#12211f' : '#ffffff';
}

function teamInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '??';
  if (parts.length === 1) return parts[0].slice(0, 3).toUpperCase();
  return parts.map((part) => part[0]).join('').slice(0, 3).toUpperCase();
}

export function ConsoleBadge({ team, size = 48 }: { team: ConsoleTeam; size?: number }) {
  if (team.badge) {
    return (
      <span className="console-badge-slot" style={{ width: size, height: size }}>
        {team.badge}
      </span>
    );
  }
  return (
    <span
      className="console-badge"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, Math.round(size * 0.24)),
        backgroundColor: team.colors.primary,
        color: inkFor(team.colors.primary),
        boxShadow: `inset 0 0 0 ${Math.max(2, Math.round(size * 0.06))}px ${team.colors.secondary}, 0 8px 18px -12px rgba(7, 27, 25, 0.6)`,
      }}
      aria-hidden="true"
    >
      {teamInitials(team.shortName)}
    </span>
  );
}

function clockLabel(live: LiveMatch): string {
  if (live.status === 'halftime') return 'HT';
  if (live.status === 'fulltime') return 'FT';
  return `${Math.min(90, live.minute)}'`;
}

/**
 * Shared match console for competitions outside the club league season: national teams,
 * the World Cup and Shuffle Draft. It gives the same pre-match talk, live 2D match,
 * half-time call and full-time report as the club matchday.
 */
export function MatchConsole({
  competition,
  roundLabel,
  dateLabel,
  venue,
  home,
  away,
  fixture,
  userTeamId,
  userProfile,
  oppProfile,
  userPassing,
  players,
  knockout = false,
  onComplete,
  onExit,
  exitLabel = 'Exit',
  onLock,
}: MatchConsoleProps) {
  const [live, setLive] = useState<LiveMatch | null>(null);
  const [report, setReport] = useState<MatchReport | null>(null);
  const [pens, setPens] = useState<ConsolePenalties | null>(null);
  const [liveState, setLiveState] = useState<'idle' | 'running' | 'paused' | 'fulltime'>('idle');
  const [speed, setSpeed] = useState<1 | 2 | 4>(1);
  const [preTalk, setPreTalk] = useState<PreTalkId>('believe');
  const finishedRef = useRef(false);
  const notifiedRef = useRef(false);
  const onLockRef = useRef(onLock);
  onLockRef.current = onLock;

  // Match engine commentary reads team labels from a shared registry.
  registerTeamLabels({
    [home.id]: { name: home.name, short: home.shortName },
    [away.id]: { name: away.name, short: away.shortName },
  });

  const userSide: Side = fixture.homeTeamId === userTeamId ? 'home' : 'away';
  const userTeam = userSide === 'home' ? home : away;
  const oppTeam = userSide === 'home' ? away : home;
  // Avoid "International friendly · International friendly" when the round label repeats the competition.
  const roundSuffix = roundLabel && roundLabel !== competition ? ` · ${roundLabel}` : '';
  const kicker = `${competition}${roundSuffix}`;

  useEffect(() => {
    onLockRef.current?.(Boolean(live) && !report);
  }, [live, report]);

  useEffect(() => {
    return () => onLockRef.current?.(false);
  }, []);

  useEffect(() => {
    if (!live || live.status !== 'live' || liveState !== 'running') return;
    const ms = speed === 1 ? 125 : speed === 2 ? 65 : 28;
    const id = window.setInterval(() => {
      setLive((prev) => (prev && prev.status === 'live' ? advanceOneMinute(prev, players) : prev));
    }, ms);
    return () => window.clearInterval(id);
  }, [live?.status, liveState, speed, players]);

  const settle = (finalMatch: LiveMatch) => {
    const { match, report: finishedReport } = finishLiveMatch(finalMatch, players);
    let shootout: ConsolePenalties | null = null;
    if (knockout && finishedReport.homeGoals === finishedReport.awayGoals) {
      const homeOverall = userSide === 'home' ? userProfile.overall : oppProfile.overall;
      const awayOverall = userSide === 'away' ? userProfile.overall : oppProfile.overall;
      const score = resolvePenalties(homeOverall, awayOverall);
      shootout = {
        home: score.home,
        away: score.away,
        winnerTeamId: score.home > score.away ? home.id : away.id,
      };
    }
    setLive(match);
    setPens(shootout);
    setLiveState('fulltime');
    setReport(finishedReport);
  };

  useEffect(() => {
    if (!live || live.status !== 'fulltime' || report || finishedRef.current) return;
    finishedRef.current = true;
    settle(live);
    // settle is stable for the lifetime of one match.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, report]);

  useEffect(() => {
    if (!report || notifiedRef.current) return;
    notifiedRef.current = true;
    onComplete(report, pens ?? undefined);
  }, [report, pens, onComplete]);

  const startMatch = (instant: boolean) => {
    if (live) return;
    finishedRef.current = false;
    const created = createLiveMatchFor({
      fixture,
      userTeamId,
      user: userProfile,
      opp: oppProfile,
      userPassing,
      players,
      preTalkId: preTalk,
    });
    if (instant) {
      finishedRef.current = true;
      settle(simulateToFullTime(created, players, 'steady'));
    } else {
      setLive(created);
      setLiveState('running');
      setSpeed(1);
    }
  };

  const skipToEnd = () => {
    if (!live || live.status === 'fulltime') return;
    finishedRef.current = true;
    settle(simulateToFullTime(live, players, 'steady'));
  };

  const chooseHalfTime = (choice: HalfChoice) => {
    setLive((prev) => (prev && prev.status === 'halftime' ? applyHalftime(prev, choice) : prev));
    setLiveState('running');
  };

  // ---------- Full-time report ----------
  if (report) {
    const userGoals = userSide === 'home' ? report.homeGoals : report.awayGoals;
    const oppGoals = userSide === 'home' ? report.awayGoals : report.homeGoals;
    let outcome: 'W' | 'D' | 'L' = userGoals > oppGoals ? 'W' : userGoals === oppGoals ? 'D' : 'L';
    if (pens) outcome = pens.winnerTeamId === userTeamId ? 'W' : 'L';
    const outcomeLabel = outcome === 'W' ? 'Victory' : outcome === 'D' ? 'Draw' : 'Defeat';
    const homePoss = Math.round(report.stats.home.possession);
    const awayPoss = 100 - homePoss;
    const homeScorers = report.scorers.filter((s) => s.teamId === home.id);
    const awayScorers = report.scorers.filter((s) => s.teamId === away.id);
    const ratings = report.ratings.slice().sort((a, b) => b.rating - a.rating);
    const winner = pens ? (pens.winnerTeamId === home.id ? home : away) : null;
    const subParts = [dateLabel, venue].filter(Boolean);
    return (
      <div className="console-shell">
        <div className="page-head">
          <div>
            <p className="eyebrow">{kicker} · Full time</p>
            <h1>{userTeam.name} {userGoals}–{oppGoals} {oppTeam.name}</h1>
            <p className="page-sub">{subParts.join(' · ') || formatDateLong(new Date().toISOString().slice(0, 10))}</p>
          </div>
          <div className="page-head-actions">
            <span className={`result-badge result-${outcome}`}>{outcomeLabel}</span>
          </div>
        </div>

        <section className="report-hero">
          <div className="hero-top">
            <span className="hero-pill">{kicker}</span>
            {dateLabel && <span>{dateLabel}</span>}
            {venue && <span>{venue}</span>}
          </div>
          <div className="report-scoreline">
            <div className="report-team">
              <ConsoleBadge team={home} size={62} />
              <div>
                <span>{home.id === userTeamId ? 'You' : 'Home'}</span>
                <h2>{home.name}</h2>
              </div>
            </div>
            <div className="report-score">
              <strong>{report.homeGoals}</strong>
              <span>–</span>
              <strong>{report.awayGoals}</strong>
            </div>
            <div className="report-team report-team-away">
              <div>
                <span>{away.id === userTeamId ? 'You' : 'Away'}</span>
                <h2>{away.name}</h2>
              </div>
              <ConsoleBadge team={away} size={62} />
            </div>
          </div>
          {pens && winner && (
            <p className="console-pens-line">
              <Trophy size={15} /> {winner.name} win {pens.home}–{pens.away} on penalties
            </p>
          )}
          <div className="report-scorers-grid">
            <div>
              <span className="hero-brief-label">Goals · {home.shortName}</span>
              {homeScorers.length > 0 ? homeScorers.map((s, i) => (
                <p key={`${s.playerId}-${i}`}>{players[s.playerId]?.name ?? 'Scorer'} <em>{s.minute}'</em></p>
              )) : <p className="muted">No goals</p>}
            </div>
            <div className="text-right">
              <span className="hero-brief-label">Goals · {away.shortName}</span>
              {awayScorers.length > 0 ? awayScorers.map((s, i) => (
                <p key={`${s.playerId}-${i}`}>{players[s.playerId]?.name ?? 'Scorer'} <em>{s.minute}'</em></p>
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
                <p className="panel-sub">{home.shortName} on the left · {away.shortName} on the right</p>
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
            <p className="field-hint">Expected goals (xG) measures the quality of each chance created.</p>
          </section>

          <section className="panel report-ratings-panel">
            <div className="panel-head">
              <div>
                <span className="panel-kicker">Your players</span>
                <h2>Match ratings</h2>
                <p className="panel-sub">Player of the match: {report.motmId ? players[report.motmId]?.name ?? '—' : '—'}</p>
              </div>
            </div>
            <div className="ratings-list">
              {ratings.map((r) => {
                const p = players[r.playerId];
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
          <button className="btn btn-primary" onClick={onExit}>
            <ArrowLeft size={16} /> {exitLabel}
          </button>
        </div>
      </div>
    );
  }

  // ---------- Live match ----------
  if (live) {
    const clock = clockLabel(live);
    const homeScorers = live.scorers.filter((s) => s.teamId === live.homeTeamId);
    const awayScorers = live.scorers.filter((s) => s.teamId === live.awayTeamId);
    const events = live.events.slice().reverse();
    const userGoals = live.score[userSide];
    const oppGoals = live.score[userSide === 'home' ? 'away' : 'home'];
    const homePoss = Math.round(live.stats.home.possession);
    const awayPoss = 100 - homePoss;
    return (
      <div className="console-shell">
        <div className="page-head">
          <div>
            <p className="eyebrow">{kicker} · Live</p>
            <h1>{home.name} vs {away.name}</h1>
            <p className="page-sub">{dateLabel ? `${dateLabel} · ` : ''}{venue ?? 'Match in progress'}</p>
          </div>
          <div className="page-head-actions">
            <span className={`live-status-pill ${live.status}`}>{live.status === 'halftime' ? 'Half-time' : live.status === 'fulltime' ? 'Full time' : 'Live'}</span>
          </div>
        </div>
        <div className="live-layout">
          <div className="live-main">
            <section className="live-scoreboard">
              <div className="score-team score-team-home">
                <ConsoleBadge team={home} size={48} />
                <div>
                  <span>{home.id === userTeamId ? 'You · Home' : 'Home'}</span>
                  <h2>{home.name}</h2>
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
                  <span>{away.id === userTeamId ? 'You · Away' : 'Away'}</span>
                  <h2>{away.name}</h2>
                </div>
                <ConsoleBadge team={away} size={48} />
              </div>
            </section>

            {(homeScorers.length > 0 || awayScorers.length > 0) && (
              <div className="live-scorers">
                <div>
                  {homeScorers.map((s, i) => (
                    <span key={`${s.playerId}-${i}`}>{players[s.playerId]?.name ?? 'Scorer'} {s.minute}'</span>
                  ))}
                </div>
                <div className="text-right">
                  {awayScorers.map((s, i) => (
                    <span key={`${s.playerId}-${i}`}>{players[s.playerId]?.name ?? 'Scorer'} {s.minute}'</span>
                  ))}
                </div>
              </div>
            )}

            <section className="panel live-pitch-panel">
              <div className="live-pitch-wrap">
                <LivePitch live={live} home={home} away={away} userTeamId={userTeamId} userProfile={userProfile} oppProfile={oppProfile} players={players} />
                {liveState === 'paused' && live.status === 'live' && (
                  <div className="paused-ribbon"><Pause size={16} /> Paused</div>
                )}
              </div>
              <div className="live-pitch-legend">
                <span><i style={{ background: home.colors.primary }} /> {home.shortName}</span>
                <span><i style={{ background: away.colors.primary }} /> {away.shortName}</span>
                <span className="muted">2D formation view · players keep their team shape</span>
              </div>
            </section>

            {live.status === 'halftime' && (
              <section className="panel halftime-panel">
                <div className="halftime-head">
                  <span className="halftime-badge">HT</span>
                  <div>
                    <h2>Make your half-time call</h2>
                    <p>{home.shortName} {live.score.home}–{live.score.away} {away.shortName}. Choose how your side approaches the second half.</p>
                  </div>
                </div>
                <div className="halftime-options" role="group" aria-label="Half-time instruction">
                  {HALF_TIME_TALKS.map((talk) => (
                    <button key={talk.id} className="halftime-option" onClick={() => chooseHalfTime(talk.id as HalfChoice)}>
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
                <button className="btn btn-primary btn-sm" onClick={() => setLiveState((prev) => (prev === 'running' ? 'paused' : 'running'))}>
                  {liveState === 'running' ? <Pause size={15} /> : <Play size={15} />}
                  {liveState === 'running' ? 'Pause' : 'Resume'}
                </button>
              )}
              <div className="speed-group" role="group" aria-label="Match speed">
                {([1, 2, 4] as const).map((s) => (
                  <button
                    key={s}
                    className={speed === s ? 'active' : ''}
                    onClick={() => setSpeed(s)}
                    disabled={live.status !== 'live'}
                  >
                    {s}×
                  </button>
                ))}
              </div>
              {live.status !== 'fulltime' && (
                <button className="btn btn-secondary btn-sm" onClick={skipToEnd}>
                  <SkipForward size={15} /> Skip to full time
                </button>
              )}
            </div>

            <section className="panel live-stats-panel">
              <div className="panel-head">
                <div>
                  <h2>Match stats</h2>
                  <p className="panel-sub">{home.shortName} on the left · {away.shortName} on the right</p>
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
                <CommentaryItem key={event.id} event={event} players={players} home={home} away={away} />
              ))}
            </div>
          </aside>
        </div>
      </div>
    );
  }

  // ---------- Pre-match ----------
  const formation = FORMATION_MAP[userProfile.formationId] ?? FORMATIONS[0];
  const oppFormation = FORMATION_MAP[oppProfile.formationId] ?? FORMATIONS[0];
  const xiPlayers = userProfile.playerIds.map((id) => players[id]).filter((p): p is Player => Boolean(p));
  const dangerMan = oppProfile.playerIds
    .map((id) => players[id])
    .filter((p): p is Player => Boolean(p))
    .sort((a, b) => playerOverall(b) - playerOverall(a))[0];
  const totalStrength = Math.max(1, Math.round(userProfile.overall) + Math.round(oppProfile.overall));
  const strengthPct = Math.min(100, (Math.round(userProfile.overall) / totalStrength) * 100);
  const subParts = [dateLabel, venue].filter(Boolean);

  return (
    <div className="console-shell">
      <div className="page-head">
        <div>
          <p className="eyebrow">{kicker}</p>
          <h1>{home.name} <span className="console-vs-inline">vs</span> {away.name}</h1>
          <p className="page-sub">{subParts.join(' · ') || 'Match preview'}</p>
        </div>
        <div className="page-head-actions">
          <button className="btn btn-secondary btn-sm" onClick={onExit}>
            <ArrowLeft size={15} /> {exitLabel}
          </button>
        </div>
      </div>

      <div className="match-preview-grid">
        <section className="match-preview-card">
          <div className="hero-top">
            <span className="hero-pill">{roundLabel ?? competition}</span>
            {dateLabel && <span>{dateLabel}</span>}
            {venue && <span>{venue}</span>}
          </div>
          <div className="match-preview-fixture">
            <div className="preview-team">
              <ConsoleBadge team={home} size={74} />
              <span className="hero-team-role">{home.id === userTeamId ? 'You' : 'Home'}</span>
              <h2>{home.name}</h2>
              <span className="hero-team-sub">Home · {home.shortName}</span>
            </div>
            <div className="preview-vs">
              <span>VS</span>
              <small>Kick-off</small>
              <em>{knockout ? 'Extra-time level goes to penalties' : '90 minutes'}</em>
            </div>
            <div className="preview-team">
              <ConsoleBadge team={away} size={74} />
              <span className="hero-team-role">{away.id === userTeamId ? 'You' : 'Away'}</span>
              <h2>{away.name}</h2>
              <span className="hero-team-sub">Away · {away.shortName}</span>
            </div>
          </div>
          <div className="preview-brief">
            <div>
              <span className="hero-brief-label">Projected strength</span>
              <div className="preview-strength-row">
                <strong>{Math.round(userProfile.overall)}</strong>
                <span>You</span>
                <div className="preview-strength-bar" aria-hidden="true">
                  <span style={{ width: `${strengthPct}%` }} />
                </div>
                <span>Opponent</span>
                <strong>{Math.round(oppProfile.overall)}</strong>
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
                onClick={() => setPreTalk(talk.id)}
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
            <button className="btn btn-primary btn-lg btn-block" onClick={() => startMatch(false)}>
              <Play size={18} /> Kick off
            </button>
            <button className="btn btn-secondary btn-block" onClick={() => startMatch(true)}>
              <FastForward size={17} /> Instant result
            </button>
          </div>
          <p className="field-hint">
            Kick off starts the live 2D match. You can pause, change speed and make a half-time call. Instant result simulates the full match with a balanced half-time instruction.
            {knockout ? ' Level scores after 90 minutes go to a penalty shootout.' : ''}
          </p>
        </aside>

        <section className="panel lineup-preview-panel">
          <div className="panel-head">
            <div>
              <span className="panel-kicker">Your XI</span>
              <h2>{formation.name} · {userProfile.tactic.mentality}</h2>
              <p className="panel-sub">Press {userProfile.tactic.pressing} · Tempo {userProfile.tactic.tempo} · {userProfile.tactic.passing} passing</p>
            </div>
            <span className="tag">Cohesion {userProfile.tactic.familiarity}%</span>
          </div>
          <div className="preview-xi-list">
            {formation.slots.map((slot, index) => {
              const player = xiPlayers[index];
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
              <h2>{oppTeam.shortName}</h2>
              <p className="panel-sub">{oppFormation.name} · {oppProfile.tactic.mentality} · {oppProfile.tactic.passing} passing</p>
            </div>
            <ConsoleBadge team={oppTeam} size={38} />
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
              <Shield size={15} /> {oppTeam.shortName} project at <strong>{Math.round(oppProfile.overall)}</strong> overall with {Math.round(oppProfile.def)} defence and {Math.round(oppProfile.att)} attack.
            </p>
            <p>
              <Star size={15} /> Their setup leans {oppProfile.tactic.mentality === 'Attacking' ? 'forward, so there will be space to attack behind the full-backs' : oppProfile.tactic.mentality === 'Defensive' ? 'compact, so patience and width will be key' : 'balanced, so win the midfield duels'}.
            </p>
            <p>
              <Trophy size={15} /> {knockout ? 'This is knockout football: a draw after 90 minutes is settled by penalties.' : 'Three points are on the line. Set the tone in the team talk.'}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

function LivePitch({
  live,
  home,
  away,
  userTeamId,
  userProfile,
  oppProfile,
  players,
}: {
  live: LiveMatch;
  home: ConsoleTeam;
  away: ConsoleTeam;
  userTeamId: string;
  userProfile: TeamProfile;
  oppProfile: TeamProfile;
  players: Record<string, Player>;
}) {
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
    const team = side === 'home' ? home : away;
    const teamId = side === 'home' ? live.homeTeamId : live.awayTeamId;
    const isUser = teamId === userTeamId;
    const formationId = isUser ? userProfile.formationId : oppProfile.formationId;
    const formation = FORMATION_MAP[formationId] ?? FORMATIONS[0];
    const ids = side === 'home' ? live.homeLineupIds : live.awayLineupIds;
    formation.slots.forEach((slot, index) => {
      const player = players[ids[index]];
      if (!player) return;
      tokens.push({
        key: `${side}-${slot.id}`,
        left: side === 'home' ? 100 - slot.y : slot.y,
        top: side === 'home' ? slot.x : 100 - slot.x,
        number: player.number,
        name: player.name,
        color: team.colors.primary,
        ink: inkFor(team.colors.primary),
        ring: team.colors.secondary,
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

function CommentaryItem({
  event,
  players,
  home,
  away,
}: {
  event: MatchEvent;
  players: Record<string, Player>;
  home: ConsoleTeam;
  away: ConsoleTeam;
}) {
  const player = event.playerId ? players[event.playerId] : null;
  const teamLabel = event.teamId === home.id ? home.shortName : event.teamId === away.id ? away.shortName : '';
  return (
    <div className={`commentary-item evt-${event.type} side-${event.side}`}>
      <span className="evt-minute">{event.minute}'</span>
      <div className="evt-body">
        {event.type === 'goal' && <span className="evt-label">Goal</span>}
        {event.type === 'save' && <span className="evt-label">Save</span>}
        {event.type === 'card' && <span className="evt-label">Booked</span>}
        {event.type === 'corner' && <span className="evt-label">Corner</span>}
        <p>{event.text}</p>
        {player && teamLabel && <small>{teamLabel}</small>}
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
