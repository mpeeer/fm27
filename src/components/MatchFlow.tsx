import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CirclePlay, FastForward, Play, Shield, Star, Trophy } from 'lucide-react';
import { CLUB_MAP, FORMATION_IDS, FORMATION_MAP, FORMATIONS, LEAGUES, groupForPosition } from '../game/data';
import { getClub, roundDateIso, teamPlayers } from '../game/career';
import { createLiveMatch, finishLiveMatch, profileForTeam, simulateToFullTime, userTeamRating } from '../game/match';
import { playerOverall, teamShortName } from '../game/player';
import { formatDateLong } from '../game/format';
import {
  createArcadeMatch,
  DIFFICULTIES,
  DIFFICULTY_INFO,
  HALF_LENGTHS,
  halfSecondsFor,
  type ArcadeState,
  type Difficulty,
  type HalfLength,
} from '../game/arcade';
import type { Career, ClubBrand, Fixture, FormationId, MatchReport, Player, PositionCode } from '../game/types';
import type { ArcadePrefs } from '../arcadePrefs';
import { CAMERA_MODES, type CameraMode } from '../game/cameraModes';
import { Crest } from './Crest';
import { PlayableMatch } from './PlayableMatch';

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
  const oppClub = clubOf(oppTeamId);

  const formation = FORMATION_MAP[career.tactics.formationId] ?? FORMATIONS[0];
  const xi = useMemo(() => {
    return formation.slots
      .map((slot) => {
        const id = career.tactics.lineup[slot.id];
        const player = id ? career.players[id] : undefined;
        if (!player) return null;
        return { slot: slot.position as PositionCode, player };
      })
      .filter((row): row is { slot: PositionCode; player: Player } => row !== null);
  }, [formation, career.tactics.lineup, career.players]);

  const oppStars = useMemo(() => {
    return teamPlayers(career, oppTeamId)
      .slice()
      .sort((a, b) => playerOverall(b) - playerOverall(a))
      .slice(0, 4);
  }, [career, oppTeamId]);

  const userRating = userTeamRating(career);
  const oppRating = profileForTeam(career, oppTeamId).overall;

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
  return (
    <div className="match-flow prematch-flow" ref={flowRef}>
      <header className="mf-top">
        <button className="btn btn-ghost btn-sm" onClick={onExit}>
          <ArrowLeft size={16} /> Exit
        </button>
        <span className="mf-kicker">Matchday {fixture.round + 1} · {LEAGUES[career.leagueId].name}</span>
        <span className="mf-date">{formatDateLong(date)} · {venue}</span>
      </header>

      <main className="prematch-body">
        <section className="pm-hero">
          <div className={`pm-side pm-home${homeIsUser ? ' is-user' : ''}`}>
            <span className="pm-tag">{homeIsUser ? 'You · Home' : 'Home'}</span>
            <Crest club={homeClub} size={96} />
            <h2>{teamShortName(fixture.homeTeamId)}</h2>
            <small>{homeClub.stadium}</small>
            <span className="pm-ovr">OVR {homeIsUser ? userRating : oppRating}</span>
          </div>
          <div className="pm-vs">
            <span className="pm-vs-word">VS</span>
            <span className="pm-vs-chip">{prefs.difficulty}</span>
          </div>
          <div className={`pm-side pm-away${!homeIsUser ? ' is-user' : ''}`}>
            <span className="pm-tag">{!homeIsUser ? 'You · Away' : 'Away'}</span>
            <Crest club={awayClub} size={96} />
            <h2>{teamShortName(fixture.awayTeamId)}</h2>
            <small>{awayClub.stadium}</small>
            <span className="pm-ovr">OVR {!homeIsUser ? userRating : oppRating}</span>
          </div>
        </section>

        <section className="pm-grid">
          <div className="pm-panel pm-setup">
            <h3>Match setup</h3>
            <div className="pm-field">
              <span className="pm-label">Your formation</span>
              <div className="seg-row">
                {FORMATION_IDS.map((id) => (
                  <button
                    key={id}
                    className={`seg-btn${career.tactics.formationId === id ? ' active' : ''}`}
                    onClick={() => onFormation(id)}
                    aria-pressed={career.tactics.formationId === id}
                  >
                    {id}
                  </button>
                ))}
              </div>
            </div>
            <div className="pm-field">
              <span className="pm-label">Camera</span>
              <div className="seg-row">
                {CAMERA_MODES.map((cam) => (
                  <button
                    key={cam.id}
                    className={`seg-btn${prefs.camera === cam.id ? ' active' : ''}`}
                    onClick={() => applyPref({ camera: cam.id })}
                    aria-pressed={prefs.camera === cam.id}
                  >
                    {cam.label}
                  </button>
                ))}
              </div>
              <p className="pm-hint">
                {CAMERA_MODES.find((cam) => cam.id === prefs.camera)?.blurb} Press <b>C</b> in a match to change camera.
              </p>
            </div>
            <div className="pm-field">
              <span className="pm-label">Difficulty</span>
              <div className="seg-row">
                {DIFFICULTIES.map((d: Difficulty) => (
                  <button
                    key={d}
                    className={`seg-btn${prefs.difficulty === d ? ' active' : ''}`}
                    onClick={() => applyPref({ difficulty: d })}
                    aria-pressed={prefs.difficulty === d}
                  >
                    {d}
                  </button>
                ))}
              </div>
              <p className="pm-hint">{DIFFICULTY_INFO[prefs.difficulty].blurb}</p>
            </div>
            <div className="pm-field">
              <span className="pm-label">Match length</span>
              <div className="seg-row">
                {HALF_LENGTHS.map((h) => (
                  <button
                    key={h.id}
                    className={`seg-btn${prefs.halfLength === h.id ? ' active' : ''}`}
                    onClick={() => applyPref({ halfLength: h.id as HalfLength })}
                    aria-pressed={prefs.halfLength === h.id}
                  >
                    {h.label}
                  </button>
                ))}
              </div>
              <p className="pm-hint">
                {HALF_LENGTHS.find((h) => h.id === prefs.halfLength)?.blurb} for the full match, two halves.
              </p>
            </div>
            <div className="pm-actions">
              <button className="btn btn-primary btn-lg pm-kick" onClick={kickOff}>
                <Play size={20} /> Kick off
              </button>
              <button className="btn btn-secondary" onClick={simulateMatch}>
                <FastForward size={17} /> Simulate match
              </button>
            </div>
            <p className="pm-hint pm-controls-hint">
              Move with the mouse to run toward the pointer, or use WASD / arrow keys. <b>Left click</b> passes and tackles;
              hold <b>Right click</b> to fill the power bar, move the pointer to aim, then release to shoot. <b>Shift</b>{' '}
              sprints and, with the ball, sends a team-mate on a forward run. <b>Middle click</b> switches player. On the keyboard, <b>E</b> passes or tackles, hold <b>Space</b> shoots (aim with
              the arrow keys), <b>Tab</b> switches player, <b>C</b> changes camera, <b>H</b> shows the controls, and <b>Esc</b> pauses.
            </p>
          </div>

          <div className="pm-panel">
            <h3>
              <Shield size={16} /> Your XI <span>{formation.id}</span>
            </h3>
            <ol className="pm-xi">
              {xi.map(({ slot, player }, index) => (
                <li key={player.id}>
                  <span className="pm-xi-num">{index + 1}</span>
                  <span className={`pm-xi-pos pos-${groupForPosition(slot).toLowerCase()}`}>{slot}</span>
                  <span className="pm-xi-name">
                    <b>{player.number}</b> {player.name}
                  </span>
                  <span className="pm-xi-ovr">{playerOverall(player)}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="pm-panel">
            <h3>
              <Star size={16} /> {oppClub.shortName} danger men
            </h3>
            <ol className="pm-xi pm-stars">
              {oppStars.map((p) => (
                <li key={p.id}>
                  <span className={`pm-xi-pos pos-${groupForPosition(p.position).toLowerCase()}`}>{p.position}</span>
                  <span className="pm-xi-name">
                    <b>{p.number}</b> {p.name}
                  </span>
                  <span className="pm-xi-ovr">{playerOverall(p)}</span>
                </li>
              ))}
            </ol>
            <div className="pm-opp-note">
              <span>Team rating</span>
              <strong>{oppRating}</strong>
            </div>
            <p className="pm-hint">
              {oppClub.bio}
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
