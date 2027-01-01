import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CirclePlay, FastForward, Play, Star, Trophy } from 'lucide-react';
import { CLUB_MAP, FORMATION_IDS, LEAGUES } from '../game/data';
import { getClub, roundDateIso, teamPlayers } from '../game/career';
import { createLiveMatch, finishLiveMatch, profileForTeam, simulateToFullTime, userTeamRating } from '../game/match';
import { playerOverall, teamName, teamShortName } from '../game/player';
import { formatDateLong } from '../game/format';
import {
  createArcadeMatch,
  DIFFICULTIES,
  DIFFICULTY_INFO,
  HALF_LENGTHS,
  halfSecondsFor,
  type ArcadeState,
  type HalfLength,
} from '../game/arcade';
import type { Career, ClubBrand, Fixture, FormationId, MatchReport } from '../game/types';
import type { ArcadePrefs } from '../arcadePrefs';
import { CAMERA_MODES, type CameraMode } from '../game/cameraModes';
import { Crest } from './Crest';
import { PlayableMatch } from './PlayableMatch';
import { PlayerFace } from './PlayerFace';

interface MatchFlowProps {
  career: Career;
  fixture: Fixture;
  prefs: ArcadePrefs;
  onChangePrefs: (prefs: ArcadePrefs) => void;
  onFormation: (formationId: FormationId) => void;
  onComplete: (report: MatchReport) => void;
  onExit: () => void;
}

type Stage = 'prematch' | 'play' | 'fulltime';

function clubOf(teamId: string): ClubBrand {
  return CLUB_MAP[teamId.split('__')[0]] ?? CLUB_MAP.arsenal;
}

function pairStats(label: string, home: number, away: number, format: (v: number) => string = (v) => String(v)) {
  const total = home + away;
  const homePct = total > 0 ? Math.round((home / total) * 100) : 50;
  return { label, home: format(home), away: format(away), homePct };
}

export function MatchFlow({ career, fixture, prefs, onChangePrefs, onFormation, onComplete, onExit }: MatchFlowProps) {
  const [stage, setStage] = useState<Stage>('prematch');
  const [matchState, setMatchState] = useState<ArcadeState | null>(null);
  const [report, setReport] = useState<MatchReport | null>(null);
  const flowRef = useRef<HTMLDivElement>(null);

  // Every stage starts at the top of the flow (pre-match, match, full time).
  useEffect(() => {
    flowRef.current?.scrollTo({ top: 0 });
  }, [stage]);

  const homeClub = clubOf(fixture.homeTeamId);
  const awayClub = clubOf(fixture.awayTeamId);
  const userIsHome = fixture.homeTeamId === career.userTeamId;
  const oppTeamId = userIsHome ? fixture.awayTeamId : fixture.homeTeamId;
  const club = getClub(career);
  const date = roundDateIso(career, fixture.round);
  const venue = userIsHome ? club.stadium : clubOf(oppTeamId).stadium;


  const userRating = userTeamRating(career);
  const oppRating = profileForTeam(career, oppTeamId).overall;

  const starOf = (teamId: string) =>
    teamPlayers(career, teamId)
      .slice()
      .sort((a, b) => playerOverall(b) - playerOverall(a))[0] ?? null;
  const homeStar = useMemo(() => starOf(fixture.homeTeamId), [career, fixture.homeTeamId]);
  const awayStar = useMemo(() => starOf(fixture.awayTeamId), [career, fixture.awayTeamId]);

  const kickOff = () => {
    const state = createArcadeMatch(career, fixture, {
      difficulty: prefs.difficulty,
      halfSeconds: halfSecondsFor(prefs.halfLength),
    });
    setMatchState(state);
    setReport(null);
    setStage('play');
  };

  const simulateMatch = () => {
    const live = simulateToFullTime(createLiveMatch(career, fixture, 'believe'), career.players);
    const { report: simulated } = finishLiveMatch(live, career.players);
    setReport(simulated);
    setStage('fulltime');
  };

  const handleSimulateRest = (restReport: MatchReport) => {
    setReport(restReport);
    setStage('fulltime');
  };

  const handleFullTime = (finalReport: MatchReport) => {
    setReport(finalReport);
    setStage('fulltime');
  };

  const applyPref = (patch: Partial<ArcadePrefs>) => onChangePrefs({ ...prefs, ...patch });

  // ---------- Full time ----------
  if (stage === 'fulltime' && report) {
    const homeName = teamShortName(report.homeTeamId);
    const awayName = teamShortName(report.awayTeamId);
    const userSide = report.userSide;
    const userGoals = userSide === 'home' ? report.homeGoals : report.awayGoals;
    const oppGoals = userSide === 'home' ? report.awayGoals : report.homeGoals;
    const outcome = userGoals > oppGoals ? 'win' : userGoals === oppGoals ? 'draw' : 'loss';
    const headline = outcome === 'win' ? 'VICTORY' : outcome === 'draw' ? 'DRAW' : 'DEFEAT';
    const stHome = report.stats.home;
    const stAway = report.stats.away;
    const rows = [
      pairStats('Possession', stHome.possession, stAway.possession, (v) => `${Math.round(v)}%`),
      pairStats('Shots', stHome.shots, stAway.shots),
      pairStats('On target', stHome.onTarget, stAway.onTarget),
      pairStats('Expected goals', stHome.xG, stAway.xG, (v) => v.toFixed(2)),
      pairStats('Pass accuracy', stHome.passAccuracy, stAway.passAccuracy, (v) => `${Math.round(v)}%`),
      pairStats('Corners', stHome.corners, stAway.corners),
    ];
    const scorersFor = (teamId: string) =>
      report.events
        .filter((ev) => ev.type === 'goal' && ev.teamId === teamId && ev.playerId)
        .map((ev) => ({
          minute: ev.minute,
          name: career.players[ev.playerId as string]?.name ?? 'Unknown',
          assist: ev.assistId ? career.players[ev.assistId]?.name : undefined,
        }))
        .sort((a, b) => a.minute - b.minute);
    const scorerCols = [
      { scorers: scorersFor(report.homeTeamId), label: userIsHome ? 'Your goals' : `${homeName} goals` },
      { scorers: scorersFor(report.awayTeamId), label: !userIsHome ? 'Your goals' : `${awayName} goals` },
    ];
    const ratings = report.ratings.slice().sort((a, b) => b.rating - a.rating);
    const motmId = report.motmId ?? ratings[0]?.playerId;

    return (
      <div className={`match-flow fulltime-flow outcome-${outcome}`} ref={flowRef}>
        <header className="mf-top">
          <span className="mf-kicker">Full time · Matchday {fixture.round + 1}</span>
          <span className="mf-date">{formatDateLong(date)} · {venue}</span>
        </header>
        <main className="ft-body">
          <section className="ft-hero">
            <span className={`ft-outcome ft-${outcome}`}>{headline}</span>
            <div className="ft-score-row">
              <div className={`ft-side${userIsHome ? ' is-user' : ''}`}>
                <Crest club={homeClub} size={74} />
                <strong>{homeName}</strong>
                <small>{userIsHome ? 'You' : 'Home'}</small>
              </div>
              <div className="ft-score">
                <span>{report.homeGoals}</span>
                <i>–</i>
                <span>{report.awayGoals}</span>
              </div>
              <div className={`ft-side${!userIsHome ? ' is-user' : ''}`}>
                <Crest club={awayClub} size={74} />
                <strong>{awayName}</strong>
                <small>{!userIsHome ? 'You' : 'Away'}</small>
              </div>
            </div>
            <div className="ft-scorers">
              {scorerCols.map((col, colIdx) => (
                <div key={colIdx}>
                  {col.scorers.length > 0 && (
                    <>
                      <span className="ft-scorers-label">{col.label}</span>
                      {col.scorers.map((s, idx) => (
                        <p key={idx}>
                          <b>{s.name}</b> {s.minute}'{s.assist ? <em> · assist {s.assist}</em> : null}
                        </p>
                      ))}
                    </>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="ft-grid">
            <div className="ft-panel">
              <h3>
                <Trophy size={16} /> Match stats
              </h3>
              <div className="ft-stat-legend">
                <span>{homeName}</span>
                <span>{awayName}</span>
              </div>
              {rows.map((row) => (
                <div className="ft-stat" key={row.label}>
                  <div className="ft-stat-values">
                    <b className={userIsHome ? 'is-user' : ''}>{row.home}</b>
                    <span>{row.label}</span>
                    <b className={!userIsHome ? 'is-user' : ''}>{row.away}</b>
                  </div>
                  <div className={`ft-stat-bar${userIsHome ? ' user-home' : ' user-away'}`}>
                    <i className="bar-home" style={{ width: `${row.homePct}%` }} />
                    <i className="bar-away" style={{ width: `${100 - row.homePct}%` }} />
                  </div>
                </div>
              ))}
            </div>

            <div className="ft-panel">
              <h3>
                <Star size={16} /> Your ratings
              </h3>
              <div className="ft-ratings">
                {ratings.map((r) => {
                  const p = career.players[r.playerId];
                  if (!p) return null;
                  const isMotm = r.playerId === motmId;
                  return (
                    <div className={`ft-rating${isMotm ? ' is-motm' : ''}`} key={r.playerId}>
                      <span className="ft-rating-num">{r.rating.toFixed(1)}</span>
                      <span className="ft-rating-name">
                        <b>{p.number}</b> {p.name}
                        {isMotm && <em>MOTM</em>}
                      </span>
                      <span className="ft-rating-meta">
                        {r.goals > 0 ? `${r.goals}G ` : ''}
                        {r.assists > 0 ? `${r.assists}A` : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <div className="ft-actions">
            <button className="btn btn-primary btn-lg" onClick={() => onComplete(report)} autoFocus>
              <CirclePlay size={19} /> Continue career
            </button>
          </div>
        </main>
      </div>
    );
  }

  // ---------- Play ----------
  if (stage === 'play' && matchState) {
    return (
      <PlayableMatch
        initialState={matchState}
        homeClub={homeClub}
        awayClub={awayClub}
        homeName={teamShortName(fixture.homeTeamId)}
        awayName={teamShortName(fixture.awayTeamId)}
        initialCamera={prefs.camera}
        onCameraChange={(camera: CameraMode) => applyPref({ camera })}
        onExit={onExit}
        onSimulateRest={handleSimulateRest}
        onFullTime={handleFullTime}
      />
    );
  }

  // ---------- Pre-match ----------
  const homeIsUser = userIsHome;
  const homeOverall = homeIsUser ? userRating : oppRating;
  const awayOverall = !homeIsUser ? userRating : oppRating;
  const cycleFormation = () => {
    const index = FORMATION_IDS.indexOf(career.tactics.formationId);
    onFormation(FORMATION_IDS[(index + 1) % FORMATION_IDS.length]);
  };
  const cycleCamera = () => {
    const index = CAMERA_MODES.findIndex((cam) => cam.id === prefs.camera);
    applyPref({ camera: CAMERA_MODES[(index + 1) % CAMERA_MODES.length].id });
  };
  const cycleDifficulty = () => {
    const index = DIFFICULTIES.indexOf(prefs.difficulty);
    applyPref({ difficulty: DIFFICULTIES[(index + 1) % DIFFICULTIES.length] });
  };
  const cycleLength = () => {
    const index = HALF_LENGTHS.findIndex((h) => h.id === prefs.halfLength);
    applyPref({ halfLength: HALF_LENGTHS[(index + 1) % HALF_LENGTHS.length].id as HalfLength });
  };
  const cameraLabel = CAMERA_MODES.find((cam) => cam.id === prefs.camera)?.label ?? prefs.camera;
  const lengthLabel = HALF_LENGTHS.find((h) => h.id === prefs.halfLength)?.label ?? prefs.halfLength;
  const teamCard = (side: 'home' | 'away') => {
    const isHome = side === 'home';
    const club = isHome ? homeClub : awayClub;
    const star = isHome ? homeStar : awayStar;
    const isUser = isHome ? homeIsUser : !homeIsUser;
    const teamId = isHome ? fixture.homeTeamId : fixture.awayTeamId;
    return (
      <section className={`fc-side fc-side-${side}${isUser ? ' is-user' : ''}`}>
        <div className="fc-side-player">
          {star ? (
            <>
              <span className="fc-side-photo">
                <PlayerFace name={star.name} />
              </span>
              <span className="fc-side-star">
                <b>#{star.number}</b> {star.name}
              </span>
            </>
          ) : (
            <span className="fc-side-photo is-empty">
              <Crest club={club} size={96} />
            </span>
          )}
        </div>
        <div className="fc-side-club">
          <Crest club={club} size={84} />
          <div>
            <span className="fc-side-tag">{isHome ? (isUser ? 'Player 1 · Home' : 'Home · CPU') : isUser ? 'Player 1 · Away' : 'Away · CPU'}</span>
            <h2>{teamName(teamId)}</h2>
            <small>{club.stadium}</small>
          </div>
        </div>
      </section>
    );
  };

  return (
    <div className="match-flow prematch-flow fc-kickoff" ref={flowRef}>
      <header className="fc-top">
        <button className="fc-top-exit" onClick={onExit}>
          <ArrowLeft size={16} /> Exit
        </button>
        <nav className="fc-top-tabs" aria-label="Match preview sections">
          <span className="fc-top-logo" aria-hidden="true">
            FC<b>27</b>
          </span>
          <strong>Kick Off</strong>
          <span>Match Preview</span>
          <span>Team Management</span>
          <span>Game Settings</span>
          <span>Detailed Stats</span>
        </nav>
        <span className="fc-top-meta">
          Matchday {fixture.round + 1} · {LEAGUES[career.leagueId].name}
        </span>
      </header>

      <span className="fc-rail fc-rail-home" aria-hidden="true">
        HOME
      </span>
      <span className="fc-rail fc-rail-away" aria-hidden="true">
        AWAY
      </span>

      <main className="fc-h2h">
        <div className="fc-h2h-grid">
          {teamCard('home')}

          <div className="fc-centre">
            <span className="fc-vs" aria-hidden="true">
              VS
            </span>
            <div className="fc-stack">
              <button className="fc-stack-btn fc-stack-start" onClick={kickOff}>
                <Play size={17} /> Start Match
              </button>
              <button className="fc-stack-btn" onClick={cycleFormation}>
                Select Formation · {career.tactics.formationId}
              </button>
              <button className="fc-stack-btn" onClick={cycleCamera}>
                Select Camera · {cameraLabel}
              </button>
              <button className="fc-stack-btn" onClick={cycleDifficulty}>
                Select Difficulty · {prefs.difficulty}
              </button>
              <button className="fc-stack-btn" onClick={cycleLength}>
                Match Length · {lengthLabel}
              </button>
              <button className="fc-stack-btn fc-stack-sim" onClick={simulateMatch}>
                <FastForward size={15} /> Simulate Match
              </button>
            </div>
          </div>

          {teamCard('away')}
        </div>

        <div className="fc-overall">
          <div className="fc-overall-row">
            <span className="fc-overall-val">{homeOverall}</span>
            <div className="fc-overall-track">
              <i style={{ width: `${Math.min(100, homeOverall)}%` }} />
              <b style={{ left: `${Math.min(100, homeOverall)}%` }} />
            </div>
            <span className="fc-overall-label">Overall</span>
            <div className="fc-overall-track is-away">
              <i style={{ width: `${Math.min(100, awayOverall)}%` }} />
              <b style={{ left: `${Math.min(100, awayOverall)}%` }} />
            </div>
            <span className="fc-overall-val">{awayOverall}</span>
          </div>
        </div>

        <div className="fc-infobar">
          <span>
            <b>Stadium</b> {venue}
          </span>
          <span>
            <b>Length</b> {lengthLabel}
          </span>
          <span>
            <b>Difficulty</b> {prefs.difficulty}
          </span>
          <span>
            <b>Condition</b> Clear night
          </span>
          <span>
            <b>Kick-off</b> {formatDateLong(date)}
          </span>
        </div>

        <p className="fc-prematch-note">
          {DIFFICULTY_INFO[prefs.difficulty].blurb} {CAMERA_MODES.find((cam) => cam.id === prefs.camera)?.blurb}
        </p>
      </main>
    </div>
  );
}
