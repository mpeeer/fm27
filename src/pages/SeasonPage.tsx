import { useState } from 'react';
import { CalendarDays, Trophy } from 'lucide-react';
import { CLUB_MAP, LEAGUES, totalRoundsFor } from '../game/data';
import {
  clubIdOfTeam,
  getResultForFixture,
  getStandings,
  getTopAssists,
  getTopScorers,
  roundDateIso,
} from '../game/career';
import { formatDateLong, formatDateShort, ordinal } from '../game/format';
import { worldCupPending } from '../game/international';
import { teamName, teamShortName } from '../game/player';
import type { Career, LeagueId } from '../game/types';
import { Crest, LeagueLogo } from '../components/Crest';
import { Avatar, FormDot } from '../components/PlayerVisuals';

interface SeasonPageProps {
  career: Career;
  onStartNextSeason: () => void;
  onOpenWorldCup: () => void;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

function roundToShow(career: Career, leagueId: LeagueId): number {
  const rounds = totalRoundsFor(leagueId);
  const fixtures = career.fixtures[leagueId] ?? [];
  const complete =
    fixtures.length > 0 && fixtures.every((roundFixtures) => roundFixtures.every((f) => Boolean(getResultForFixture(career, f.id))));
  return complete ? rounds - 1 : Math.min(career.round, rounds - 1);
}

export function SeasonPage({ career, onStartNextSeason, onOpenWorldCup, notify }: SeasonPageProps) {
  const wcPending = worldCupPending(career);
  const [viewLeague, setViewLeague] = useState<LeagueId>(career.leagueId);
  const [selectedRound, setSelectedRound] = useState<number>(() => roundToShow(career, career.leagueId));
  const table = getStandings(career, viewLeague);
  const viewRounds = totalRoundsFor(viewLeague);
  const viewFixtures = career.fixtures[viewLeague] ?? [];
  const viewComplete =
    viewFixtures.length > 0 &&
    viewFixtures.every((roundFixtures) => roundFixtures.every((f) => Boolean(getResultForFixture(career, f.id))));
  const scorers = getTopScorers(career, viewLeague, 5);
  const assists = getTopAssists(career, viewLeague, 5);
  const fixtures = career.fixtures[viewLeague][selectedRound] ?? [];
  const league = LEAGUES[viewLeague];
  const isUserLeague = viewLeague === career.leagueId;
  const userTable = getStandings(career, career.leagueId);
  const userPos = userTable.findIndex((r) => r.teamId === career.userTeamId) + 1;
  const userRow = userTable[userPos - 1];
  const champion = userTable[0];
  const otherLeague: LeagueId = career.leagueId === 'men' ? 'women' : 'men';

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">Season</p>
          <h1>{career.seasonYear}/{String(career.seasonYear + 1).slice(2)} season</h1>
          <div className="league-brand-chip">
            <LeagueLogo leagueId={viewLeague} height={16} />
            <span>{league.name}</span>
          </div>
          <p className="page-sub">{league.tagline}</p>
        </div>
        <div className="league-switch" role="group" aria-label="Choose league to view">
          <button
            className={viewLeague === career.leagueId ? 'active' : ''}
            onClick={() => {
              setViewLeague(career.leagueId);
              setSelectedRound(roundToShow(career, career.leagueId));
            }}
          >
            Your league · {LEAGUES[career.leagueId].shortName}
          </button>
          <button
            className={viewLeague === otherLeague ? 'active' : ''}
            onClick={() => {
              setViewLeague(otherLeague);
              setSelectedRound(roundToShow(career, otherLeague));
            }}
          >
            {LEAGUES[otherLeague].shortName}
          </button>
        </div>
      </div>

      {career.seasonComplete && (
        <section className="season-banner">
          <div className="season-banner-crest">
            <Crest club={CLUB_MAP[clubIdOfTeam(champion?.teamId ?? career.userTeamId)]} size={62} />
          </div>
          <div className="season-banner-text">
            <span className="hero-pill">Season complete</span>
            <h2>{champion ? teamName(champion.teamId) : 'Champions'} lift the trophy</h2>
            <p>
              {teamName(career.userTeamId)} finished <strong>{userPos > 0 ? ordinal(userPos) : '—'}</strong> with <strong>{userRow?.points ?? 0} points</strong> in the {LEAGUES[career.leagueId].name}.
              Prize money and the board review are in Messages. Starting the next season ages players, runs contract expiries, promotes academy graduates and generates a fresh fixture list.
              {wcPending ? ' Your World Cup campaign is under way: finish it from the International screen before the next season can begin.' : ''}
            </p>
          </div>
          <div className="season-banner-action">
            {wcPending ? (
              <>
                <button className="btn btn-primary btn-lg" onClick={onOpenWorldCup}>
                  <Trophy size={17} /> World Cup in progress
                </button>
                <span>Play the World Cup before starting {career.seasonYear + 1}/{String(career.seasonYear + 2).slice(2)}</span>
              </>
            ) : (
              <>
                <button
                  className="btn btn-primary btn-lg"
                  onClick={() => {
                    onStartNextSeason();
                    setViewLeague(career.leagueId);
                    setSelectedRound(0);
                    notify(`Season ${career.seasonYear + 1}/${String(career.seasonYear + 2).slice(2)} begins. Pre-season is complete.`, 'success');
                  }}
                >
                  Start {career.seasonYear + 1}/{String(career.seasonYear + 2).slice(2)} season
                </button>
                <span>Board confidence {career.board.confidence}%</span>
              </>
            )}
          </div>
        </section>
      )}

      <div className="season-grid">
        <section className="panel season-table-panel">
          <div className="panel-head">
            <div>
              <h2>League table</h2>
              <p className="panel-sub">{league.name} · {isUserLeague ? 'Your division' : 'The other division'}</p>
            </div>
            <span className="tag"><Trophy size={13} /> {viewComplete ? 'Final table' : `Matchday ${Math.min(career.round + 1, viewRounds)}`}</span>
          </div>
          <div className="table-wrap">
            <table className="data-table standings-table">
              <thead>
                <tr>
                  <th className="col-pos">#</th>
                  <th>Club</th>
                  <th>P</th>
                  <th>W</th>
                  <th>D</th>
                  <th>L</th>
                  <th className="hide-md">GF</th>
                  <th className="hide-md">GA</th>
                  <th>GD</th>
                  <th>Pts</th>
                  <th>Form</th>
                </tr>
              </thead>
              <tbody>
                {table.map((row, index) => {
                  const rowClub = CLUB_MAP[clubIdOfTeam(row.teamId)];
                  const isUser = row.teamId === career.userTeamId;
                  const latestForm = row.form.slice(-5).reverse();
                  return (
                    <tr key={row.teamId} className={`${isUser ? 'row-user' : ''} ${index === 0 && row.played > 0 ? 'row-leader' : ''}`}>
                      <td className="col-pos">
                        <span className={`pos-number ${index === 0 && row.played > 0 ? 'gold' : ''}`}>{index + 1}</span>
                      </td>
                      <td>
                        <div className="club-table-cell">
                          <Crest club={rowClub} size={24} />
                          <span>{teamName(row.teamId)}</span>
                          {isUser && <em className="you-tag">You</em>}
                        </div>
                      </td>
                      <td>{row.played}</td>
                      <td>{row.won}</td>
                      <td>{row.drawn}</td>
                      <td>{row.lost}</td>
                      <td className="hide-md">{row.gf}</td>
                      <td className="hide-md">{row.ga}</td>
                      <td><strong>{row.gd > 0 ? '+' : ''}{row.gd}</strong></td>
                      <td><strong className="pts-strong">{row.points}</strong></td>
                      <td>
                        <div className="form-dots">
                          {latestForm.length > 0 ? latestForm.map((r, i) => <FormDot key={`${r}-${i}`} result={r} />) : <span className="muted">—</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="table-caption">
            {league.tagline} {viewComplete ? `Final standings after ${viewRounds} matchdays.` : 'Three points for a win, one for a draw. Goal difference separates level teams.'}
          </div>
        </section>

        <aside className="season-side">
          <section className="panel leaders-panel">
            <div className="panel-head">
              <div>
                <h2>Leaderboards</h2>
                <p className="panel-sub">{league.shortName}</p>
              </div>
            </div>
            <div className="leader-columns">
              <div>
                <span className="setup-label">Top scorers</span>
                {scorers.length === 0 ? (
                  <p className="muted small-note">No goals scored yet.</p>
                ) : (
                  <div className="leader-list">
                    {scorers.map((s, i) => (
                      <div className="leader-row" key={s.playerId}>
                        <span className="leader-rank">{i + 1}</span>
                        <Avatar name={s.name} size={28} />
                        <span className="leader-name">
                          <strong>{s.name}</strong>
                          <small>{teamShortName(s.teamId)}</small>
                        </span>
                        <strong className="leader-value">{s.goals}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <span className="setup-label">Top assists</span>
                {assists.length === 0 ? (
                  <p className="muted small-note">No assists recorded yet.</p>
                ) : (
                  <div className="leader-list">
                    {assists.map((a, i) => (
                      <div className="leader-row" key={a.playerId}>
                        <span className="leader-rank">{i + 1}</span>
                        <Avatar name={a.name} size={28} />
                        <span className="leader-name">
                          <strong>{a.name}</strong>
                          <small>{teamShortName(a.teamId)}</small>
                        </span>
                        <strong className="leader-value">{a.assists}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        </aside>

        <section className="panel season-fixtures-panel">
          <div className="panel-head">
            <div>
              <h2>Fixtures & results</h2>
              <p className="panel-sub">{formatDateLong(roundDateIso(career, selectedRound))} · {LEAGUES[viewLeague].shortName}</p>
            </div>
            <CalendarDays size={18} />
          </div>
          <div className="round-picker" role="tablist" aria-label="Choose matchday">
            {Array.from({ length: viewRounds }).map((_, r) => {
              const played = (viewFixtures[r] ?? []).every((f) => Boolean(getResultForFixture(career, f.id)));
              const isCurrent = !viewComplete && r === Math.min(career.round, viewRounds - 1);
              return (
                <button
                  key={r}
                  role="tab"
                  aria-selected={r === selectedRound}
                  className={`round-pill ${r === selectedRound ? 'selected' : ''} ${played ? 'played' : ''} ${isCurrent ? 'current' : ''}`}
                  onClick={() => setSelectedRound(r)}
                >
                  MD {r + 1}
                  {isCurrent && <i />}
                </button>
              );
            })}
          </div>
          <div className="fixture-results">
            {fixtures.map((fixture) => {
              const result = getResultForFixture(career, fixture.id);
              const homeClub = CLUB_MAP[clubIdOfTeam(fixture.homeTeamId)];
              const awayClub = CLUB_MAP[clubIdOfTeam(fixture.awayTeamId)];
              const userFixture = fixture.homeTeamId === career.userTeamId || fixture.awayTeamId === career.userTeamId;
              return (
                <div className={`fixture-result-row ${isUserLeague && userFixture ? 'user-fixture' : ''}`} key={fixture.id}>
                  <div className="fixture-team home">
                    <span>{teamName(fixture.homeTeamId)}</span>
                    <Crest club={homeClub} size={26} />
                  </div>
                  <div className="fixture-score">
                    {result ? (
                      <strong>{result.homeGoals} – {result.awayGoals}</strong>
                    ) : (
                      <span>{formatDateShort(roundDateIso(career, fixture.round))}</span>
                    )}
                  </div>
                  <div className="fixture-team away">
                    <Crest club={awayClub} size={26} />
                    <span>{teamName(fixture.awayTeamId)}</span>
                  </div>
                  {isUserLeague && userFixture && <span className="you-tag fixture-you">You</span>}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </>
  );
}
