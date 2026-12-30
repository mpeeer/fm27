import { useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, CirclePlay, Star, Trophy } from 'lucide-react';
import { CLUB_MAP, LEAGUES, clubsForLeague, totalRoundsFor } from '../game/data';
import { getResultForFixture, getStandings, getTopAssists, getTopScorers, roundDateIso } from '../game/career';
import { teamShortName } from '../game/player';
import { formatDateShort } from '../game/format';
import type { Career, Fixture } from '../game/types';
import { Crest } from '../components/Crest';

interface LeaguePageProps {
  career: Career;
  onPlay: (fixture: Fixture) => void;
}

type Tab = 'table' | 'fixtures' | 'stats';

function clubOf(teamId: string) {
  return CLUB_MAP[teamId.split('__')[0]];
}

export function LeaguePage({ career, onPlay }: LeaguePageProps) {
  const [tab, setTab] = useState<Tab>('table');
  const [round, setRound] = useState<number>(() => Math.min(Math.max(0, career.round), totalRoundsFor(career.leagueId) - 1));
  const league = LEAGUES[career.leagueId];
  const total = totalRoundsFor(career.leagueId);
  const table = getStandings(career, career.leagueId);
  const fixtures = career.fixtures[career.leagueId]?.[round] ?? [];
  const scorers = getTopScorers(career, career.leagueId, 10);
  const assists = getTopAssists(career, career.leagueId, 10);
  const safeRound = Math.min(Math.max(0, round), total - 1);

  return (
    <div className="page league-page">
      <header className="page-head">
        <div className="page-title">
          <span className="section-kicker">League</span>
          <h1>
            <Trophy size={34} /> {league.name}
          </h1>
          <p>
            {career.seasonYear}/{String(career.seasonYear + 1).slice(2)} season · {clubsForLeague(career.leagueId).length} clubs · {total}
            matchdays. Your club is highlighted.
          </p>
        </div>
      </header>

      <div className="tab-row" role="tablist" aria-label="League views">
        <button role="tab" aria-selected={tab === 'table'} className={`tab-btn${tab === 'table' ? ' active' : ''}`} onClick={() => setTab('table')}>
          <Trophy size={16} /> Table
        </button>
        <button role="tab" aria-selected={tab === 'fixtures'} className={`tab-btn${tab === 'fixtures' ? ' active' : ''}`} onClick={() => setTab('fixtures')}>
          <CalendarDays size={16} /> Fixtures &amp; results
        </button>
        <button role="tab" aria-selected={tab === 'stats'} className={`tab-btn${tab === 'stats' ? ' active' : ''}`} onClick={() => setTab('stats')}>
          <Star size={16} /> Player stats
        </button>
      </div>

      {tab === 'table' && (
        <div className="table-wrap">
          <table className="standings">
            <thead>
              <tr>
                <th>#</th>
                <th className="th-club">Club</th>
                <th>P</th>
                <th>W</th>
                <th>D</th>
                <th>L</th>
                <th>GF</th>
                <th>GA</th>
                <th>GD</th>
                <th>Pts</th>
                <th className="th-form">Form</th>
              </tr>
            </thead>
            <tbody>
              {table.map((row, i) => {
                const c = clubOf(row.teamId);
                const isUser = row.teamId === career.userTeamId;
                return (
                  <tr key={row.teamId} className={isUser ? 'is-user' : undefined}>
                    <td className="td-pos">{i + 1}</td>
                    <td className="td-club">
                      {c && <Crest club={c} size={22} />}
                      <span>{teamShortName(row.teamId)}</span>
                      {isUser && <em>YOU</em>}
                    </td>
                    <td>{row.played}</td>
                    <td>{row.won}</td>
                    <td>{row.drawn}</td>
                    <td>{row.lost}</td>
                    <td>{row.gf}</td>
                    <td>{row.ga}</td>
                    <td>{row.gd > 0 ? `+${row.gd}` : row.gd}</td>
                    <td className="td-pts">{row.points}</td>
                    <td className="td-form">
                      {row.form.map((f, idx) => (
                        <span key={idx} className={`form-chip form-${f.toLowerCase()}`}>
                          {f}
                        </span>
                      ))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'fixtures' && (
        <div className="fixtures-tab">
          <div className="round-nav">
            <button
              className="round-arrow"
              onClick={() => setRound((r) => Math.max(0, r - 1))}
              disabled={safeRound <= 0}
              aria-label="Previous matchday"
            >
              <ChevronLeft size={18} />
            </button>
            <div className="round-label">
              <strong>Matchday {safeRound + 1}</strong>
              <small>
                {formatDateShort(roundDateIso(career, safeRound))} · {safeRound < career.round || career.seasonComplete ? 'Played' : safeRound === career.round ? 'Upcoming' : 'Scheduled'}
              </small>
            </div>
            <button
              className="round-arrow"
              onClick={() => setRound((r) => Math.min(total - 1, r + 1))}
              disabled={safeRound >= total - 1}
              aria-label="Next matchday"
            >
              <ChevronRight size={18} />
            </button>
          </div>
          <div className="fx-grid">
            {fixtures.map((fx) => {
              const res = getResultForFixture(career, fx.id);
              const home = clubOf(fx.homeTeamId);
              const away = clubOf(fx.awayTeamId);
              const isUser = fx.homeTeamId === career.userTeamId || fx.awayTeamId === career.userTeamId;
              const canPlay = isUser && !res && !career.seasonComplete && fx.round === career.round;
              return (
                <div className={`fx-tile${isUser ? ' is-user' : ''}`} key={fx.id}>
                  <div className="fx-side fx-home">
                    {home && <Crest club={home} size={30} />}
                    <span>{teamShortName(fx.homeTeamId)}</span>
                  </div>
                  <div className="fx-mid">
                    {res ? (
                      <strong>
                        {res.homeGoals}–{res.awayGoals}
                      </strong>
                    ) : canPlay ? (
                      <button className="fx-play" onClick={() => onPlay(fx)}>
                        <CirclePlay size={15} /> Play
                      </button>
                    ) : (
                      <span className="fx-time">–</span>
                    )}
                  </div>
                  <div className="fx-side fx-away">
                    <span>{teamShortName(fx.awayTeamId)}</span>
                    {away && <Crest club={away} size={30} />}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'stats' && (
        <div className="stats-grid">
          <section className="panel">
            <header className="panel-head">
              <h3>
                <Star size={16} /> Top scorers
              </h3>
            </header>
            {scorers.length === 0 ? (
              <p className="panel-empty">No goals yet this season.</p>
            ) : (
              <div className="scorer-list">
                {scorers.map((s, i) => (
                  <div className="scorer-row" key={s.playerId}>
                    <span className="scorer-rank">{i + 1}</span>
                    <span className="scorer-name">
                      <strong>{s.name}</strong>
                      <small>
                        {teamShortName(s.teamId)} · {s.position}
                      </small>
                    </span>
                    <b className="scorer-goals">{s.goals}</b>
                  </div>
                ))}
              </div>
            )}
          </section>
          <section className="panel">
            <header className="panel-head">
              <h3>
                <Star size={16} /> Top assists
              </h3>
            </header>
            {assists.length === 0 ? (
              <p className="panel-empty">No assists yet this season.</p>
            ) : (
              <div className="scorer-list">
                {assists.map((a, i) => (
                  <div className="scorer-row" key={a.playerId}>
                    <span className="scorer-rank">{i + 1}</span>
                    <span className="scorer-name">
                      <strong>{a.name}</strong>
                      <small>{teamShortName(a.teamId)}</small>
                    </span>
                    <b className="scorer-goals">{a.assists}</b>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
