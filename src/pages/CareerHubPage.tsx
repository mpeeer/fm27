import { useState, type CSSProperties } from 'react';
import { ArrowRight, CalendarDays, CirclePlay, Megaphone, Star, Trophy, Users, Wallet } from 'lucide-react';
import { CLUB_MAP, LEAGUES, totalRoundsFor } from '../game/data';
import { assetUrl } from '../game/clubs';
import {
  CHAT_OPTIONS,
  PRESS_OPTIONS,
  chatMoraleEffect,
  getClub,
  getStandings,
  getTopScorers,
  getUserFixture,
  getUserResults,
  getUserPosition,
  moraleEffectText,
  opponentForFixture,
  pressEffects,
  roundDateIso,
  userPlayers,
  wageRoom,
} from '../game/career';
import { userTeamRating } from '../game/match';
import { playerOverall, teamShortName } from '../game/player';
import { formatDateLong, moneyShort, ordinal } from '../game/format';
import type { Career, Fixture, StandingRow } from '../game/types';
import type { ScreenId } from '../navigation';
import { Crest } from '../components/Crest';
import { PlayerFace } from '../components/PlayerFace';

interface CareerHubPageProps {
  career: Career;
  onNavigate: (screen: ScreenId) => void;
  onPlay: (fixture: Fixture) => void;
  onStartNextSeason: () => void;
  onAnswerPress: (choiceId: string) => void;
  onAnswerChat: (playerId: string, choiceId: string) => void;
}

function FormChips({ form }: { form: StandingRow['form'] }) {
  if (form.length === 0) return <span className="form-empty">No games</span>;
  return (
    <>
      {form.map((f, i) => (
        <span key={i} className={`form-chip form-${f.toLowerCase()}`}>
          {f}
        </span>
      ))}
    </>
  );
}

function clubOfTeam(teamId: string) {
  return CLUB_MAP[teamId.split('__')[0]];
}

function dateParts(iso: string) {
  const date = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(date.getTime())) {
    return { weekday: '', day: '', suffix: '', month: '', year: '' };
  }
  const day = date.getDate();
  const suffix = day % 100 >= 11 && day % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][day % 10] ?? 'th';
  return {
    weekday: date.toLocaleDateString('en-GB', { weekday: 'long' }),
    day: String(day),
    suffix,
    month: date.toLocaleDateString('en-GB', { month: 'long' }),
    year: String(date.getFullYear()),
  };
}

export function CareerHubPage({ career, onNavigate, onPlay, onStartNextSeason, onAnswerPress, onAnswerChat }: CareerHubPageProps) {
  const [chatPlayerId, setChatPlayerId] = useState('');
  const club = getClub(career);
  const league = LEAGUES[career.leagueId];
  const table = getStandings(career, career.leagueId);
  const userPos = getUserPosition(career);
  const userRow = table[userPos - 1];
  const total = totalRoundsFor(career.leagueId);
  const fixture = getUserFixture(career);
  const oppId = fixture ? opponentForFixture(fixture, career.userTeamId) : null;
  const oppClub = oppId ? clubOfTeam(oppId) : null;
  const oppRow = oppId ? table.find((r) => r.teamId === oppId) : undefined;
  const results = getUserResults(career).slice(0, 4);
  const scorers = getTopScorers(career, career.leagueId, 5);
  const squad = userPlayers(career);
  const rating = userTeamRating(career);
  const stars = squad
    .slice()
    .sort((a, b) => playerOverall(b) - playerOverall(a))
    .slice(0, 3);
  const starPlayer = stars[0];
  const isHome = fixture ? fixture.homeTeamId === career.userTeamId : false;
  const pressOpen = !career.seasonComplete && career.media.lastRound !== career.round;
  const chatOpen = !career.seasonComplete && career.media.lastChatRound !== career.round;
  const chatSquad = squad.slice().sort((a, b) => playerOverall(b) - playerOverall(a));
  const chatPlayer = chatSquad.find((p) => p.id === chatPlayerId) ?? chatSquad[0];
  const savedChatPlayer = career.media.lastChatPlayerId ? career.players[career.media.lastChatPlayerId] : null;
  const seasonLabel = `${career.seasonYear}/${String(career.seasonYear + 1).slice(2)}`;
  const matchday = Math.min(career.round + 1, total);
  const heroStyle = {
    '--club-primary': club.colors.primary,
    '--club-secondary': club.colors.secondary,
  } as CSSProperties;

  const homeClub = isHome ? club : oppClub;
  const awayClub = isHome ? oppClub : club;
  const homeForm = isHome ? userRow?.form ?? [] : oppRow?.form ?? [];
  const awayForm = isHome ? oppRow?.form ?? [] : userRow?.form ?? [];
  const fixtureDate = fixture ? dateParts(roundDateIso(career, fixture.round)) : null;

  return (
    <div className="page hub-page">
      <section className={`hub-stage${career.seasonComplete ? ' is-season-done' : ''}`} style={heroStyle}>
        <img className="hub-stage-bg" src={assetUrl('career-stadium.webp')} alt="" aria-hidden="true" />
        <span className="hub-stage-shade" aria-hidden="true" />

        <div className="hub-stage-inner">
          <div className="hub-stage-main">
            {career.seasonComplete ? (
              <>
                <span className="hub-kicker">
                  <Trophy size={14} /> Season complete <i /> {league.name}
                </span>
                <h1 className="hub-date">
                  <span>{club.shortName} finish</span> <em>{ordinal(userPos)}</em>
                </h1>
                <p className="hub-date-sub">
                  {seasonLabel} season · {userRow?.points ?? 0} points · {club.stadium}
                </p>
                <div className="hub-fixture-card season-card">
                  <div className="hub-season-grid">
                    <div>
                      <span>Final position</span>
                      <b>{ordinal(userPos)}</b>
                    </div>
                    <div>
                      <span>Points</span>
                      <b>{userRow?.points ?? 0}</b>
                    </div>
                    <div>
                      <span>Champions</span>
                      <b>{table[0] ? teamShortName(table[0].teamId) : '—'}</b>
                    </div>
                    <div>
                      <span>Top scorer</span>
                      <b>
                        {career.history[0]
                          ? `${career.history[0].topScorerName} (${career.history[0].topScorerGoals})`
                          : '—'}
                      </b>
                    </div>
                  </div>
                  <div className="hub-cta">
                    <button className="btn btn-primary btn-xl hub-play" onClick={onStartNextSeason}>
                      <CirclePlay size={22} /> Start next season
                    </button>
                    <div className="hub-cta-note">
                      <strong>New season, new transfers</strong>
                      <span>Players age, contracts run down and every club refills its squad.</span>
                    </div>
                  </div>
                </div>
              </>
            ) : fixture && oppId && oppClub && homeClub && awayClub && fixtureDate ? (
              <>
                <span className="hub-kicker">
                  <CalendarDays size={14} /> Matchday {matchday} of {total} <i /> {league.name}
                </span>
                <h1 className="hub-date" aria-label={`${fixtureDate.weekday} ${fixtureDate.day} ${fixtureDate.month} ${fixtureDate.year}`}>
                  <span>{fixtureDate.weekday}</span> <em>{fixtureDate.day}<sup>{fixtureDate.suffix}</sup></em>{' '}
                  <span>{fixtureDate.month} {fixtureDate.year}</span>
                </h1>
                <p className="hub-date-sub">
                  Next fixture · {isHome ? club.stadium : oppClub.stadium} · {ordinal(userPos)} in the table with{' '}
                  {userRow?.points ?? 0} points
                </p>

                <div className="hub-fixture-card">
                  <div className="hub-fixture-comp">
                    <span>
                      <Trophy size={14} /> {league.name}
                    </span>
                    <span>Matchday {matchday}</span>
                  </div>

                  <div className="hub-fixture-body">
                    <div className="hub-teams">
                      <div className="hub-team-line">
                        <Crest club={homeClub} size={46} />
                        <div>
                          <span>Home</span>
                          <strong>{teamShortName(isHome ? career.userTeamId : oppId)}</strong>
                        </div>
                      </div>
                      <div className="hub-team-line">
                        <Crest club={awayClub} size={46} />
                        <div>
                          <span>Away</span>
                          <strong>{teamShortName(isHome ? oppId : career.userTeamId)}</strong>
                        </div>
                      </div>
                    </div>

                    <div className="hub-vs" aria-hidden="true">
                      VS
                    </div>

                    <div className="hub-fixture-side">
                      <div className="hub-form-block">
                        <span className="hub-form-label">Home form</span>
                        <div className="hub-form">
                          <FormChips form={homeForm} />
                        </div>
                      </div>
                      <div className="hub-form-block">
                        <span className="hub-form-label">Away form</span>
                        <div className="hub-form">
                          <FormChips form={awayForm} />
                        </div>
                      </div>
                      <p>{formatDateLong(roundDateIso(career, fixture.round))}</p>
                      <small>{isHome ? club.stadium : oppClub.stadium}</small>
                    </div>
                  </div>

                  <div className="hub-cta">
                    <button className="btn btn-primary btn-xl hub-play" onClick={() => onPlay(fixture)}>
                      <CirclePlay size={22} /> Play match
                    </button>
                    <button className="hub-cta-link" onClick={() => onNavigate('squad')}>
                      Team management <ArrowRight size={16} />
                    </button>
                    <div className="hub-money">
                      <span>
                        <Wallet size={14} /> Budget <b>{moneyShort(career.finances.transferBudget)}</b>
                      </span>
                      <span>
                        Wage room <b>{moneyShort(wageRoom(career))}/wk</b>
                      </span>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <>
                <span className="hub-kicker">
                  <CalendarDays size={14} /> {league.name}
                </span>
                <h1 className="hub-date">
                  <span>All league fixtures are complete</span>
                </h1>
                <div className="hub-fixture-card">
                  <div className="hub-done">
                    <p>Start the next season to keep building the club.</p>
                    <button className="btn btn-primary btn-xl hub-play" onClick={onStartNextSeason}>
                      Start next season <ArrowRight size={18} />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          <aside className="hub-stage-side" aria-label="Club overview">
            <div className="hub-club-card">
              <div className="hub-club-head">
                <Crest club={club} size={52} />
                <div>
                  <span>{league.shortName}</span>
                  <strong>{club.name}</strong>
                  <small>
                    {seasonLabel} season · {club.stadium}
                  </small>
                </div>
              </div>

              <div className="hub-club-stats">
                <div>
                  <span>Position</span>
                  <b>{ordinal(userPos)}</b>
                </div>
                <div>
                  <span>Points</span>
                  <b>{userRow?.points ?? 0}</b>
                </div>
                <div>
                  <span>Team rating</span>
                  <b>{rating}</b>
                </div>
              </div>

              {starPlayer && (
                <button className="hub-star" onClick={() => onNavigate('squad')} title="Open team management">
                  <span className="hub-star-face">
                    <PlayerFace name={starPlayer.name} />
                  </span>
                  <span className="hub-star-id">
                    <small>
                      Key player · {starPlayer.position} · #{starPlayer.number}
                    </small>
                    <strong>{starPlayer.name}</strong>
                    <span>
                      {starPlayer.nationality} · {starPlayer.age} yrs
                    </span>
                  </span>
                  <span className="hub-star-ovr">
                    <b>{playerOverall(starPlayer)}</b>
                    <small>OVR</small>
                  </span>
                </button>
              )}

              {stars.length > 1 && (
                <div className="hub-star-more">
                  {stars.slice(1).map((p) => (
                    <button key={p.id} onClick={() => onNavigate('squad')} title={`Open ${p.name} in team management`}>
                      <span className="hub-star-more-face">
                        <PlayerFace name={p.name} />
                      </span>
                      <strong>{p.name}</strong>
                      <b>{playerOverall(p)}</b>
                    </button>
                  ))}
                </div>
              )}

              <div className="hub-club-foot">
                <button onClick={() => onNavigate('squad')}>
                  <Users size={14} /> Team management <ArrowRight size={13} />
                </button>
                <button onClick={() => onNavigate('transfers')}>
                  Transfers <ArrowRight size={13} />
                </button>
              </div>
            </div>
          </aside>
        </div>
      </section>

      <div className="hub-lower">
        <div className="hub-col hub-col-main">
          <section className={`panel press-panel${pressOpen ? '' : ' press-panel-done'}`}>
            <header className="panel-head">
              <h3>
                <Megaphone size={16} /> Pre-match press
              </h3>
              <span className="press-round">{career.seasonComplete ? 'Season complete' : pressOpen ? 'Your call' : 'Done'}</span>
            </header>
            {pressOpen ? (
              <>
                <p className="press-question">
                  The media ask about <b>{oppClub ? oppClub.shortName : 'the next match'}</b>. What message do you give the squad?
                  Each answer shows its exact effect before you choose.
                </p>
                <div className="press-options">
                  {PRESS_OPTIONS.map((opt) => {
                    const eff = pressEffects(career, opt);
                    const tone = eff.moraleMin === 0 && eff.moraleMax === 0 ? 'eff-up' : eff.moraleMax > 0 || eff.moraleMin >= 0 ? 'eff-up' : 'eff-down';
                    return (
                      <button key={opt.id} type="button" className="press-option" onClick={() => onAnswerPress(opt.id)}>
                        <span className="press-opt-text">
                          <strong>“{opt.quote}”</strong>
                          <small>{opt.label}</small>
                        </span>
                        <span className="press-effects">
                          <i className={tone}>Morale {moraleEffectText(eff.moraleMin, eff.moraleMax)}</i>
                          <i className={eff.board < 0 ? 'eff-down' : 'eff-up'}>
                            Board {moraleEffectText(eff.board, eff.board)}
                          </i>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="press-result">
                {career.seasonComplete ? (
                  <p>There is no press conference today. The season is over.</p>
                ) : (
                  <>
                    <p>{career.media.lastResult ?? 'No press duty before this match.'}</p>
                    <span className="press-done-tag">Effect applied to the squad and the board</span>
                  </>
                )}
              </div>
            )}
          </section>

          <section className={`panel press-panel chat-panel${chatOpen ? '' : ' press-panel-done'}`}>
            <header className="panel-head">
              <h3>
                <Users size={16} /> Player chat
              </h3>
              <span className="press-round">{career.seasonComplete ? 'Season complete' : chatOpen ? 'Your call' : 'Done'}</span>
            </header>
            {chatOpen && chatPlayer ? (
              <>
                <p className="press-question">
                  Pick a player and a message. Each option shows the exact morale change for that player before you choose.
                </p>
                <label className="chat-pick">
                  <span>Talk to</span>
                  <select value={chatPlayer.id} onChange={(e) => setChatPlayerId(e.target.value)}>
                    {chatSquad.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {p.position} · {playerOverall(p)} OVR · Morale {Math.round(p.morale)}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="press-options">
                  {CHAT_OPTIONS.map((opt) => {
                    const delta = chatMoraleEffect(career, chatPlayer.id, opt);
                    return (
                      <button key={opt.id} type="button" className="press-option" onClick={() => onAnswerChat(chatPlayer.id, opt.id)}>
                        <span className="press-opt-text">
                          <strong>“{opt.line}”</strong>
                          <small>{opt.label}</small>
                        </span>
                        <span className="press-effects">
                          <i className={delta < 0 ? 'eff-down' : 'eff-up'}>
                            Morale {delta > 0 ? '+' : ''}
                            {delta}
                          </i>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="press-result">
                {career.seasonComplete ? (
                  <p>There is no player chat today. The season is over.</p>
                ) : (
                  <>
                    <p>{career.media.lastChatResult ?? 'No player chat before this match.'}</p>
                    <span className="press-done-tag">Morale effect applied to {savedChatPlayer?.name ?? 'the player'}</span>
                  </>
                )}
              </div>
            )}
          </section>

          <section className="panel">
            <header className="panel-head">
              <h3>
                <CalendarDays size={16} /> Recent results
              </h3>
              <button className="panel-link" onClick={() => onNavigate('league')}>
                Fixtures <ArrowRight size={14} />
              </button>
            </header>
            {results.length === 0 ? (
              <p className="panel-empty">No matches played yet. Your first fixture is waiting.</p>
            ) : (
              <div className="result-list">
                {results.map((r) => {
                  const home = r.homeTeamId === career.userTeamId;
                  const ug = home ? r.homeGoals : r.awayGoals;
                  const og = home ? r.awayGoals : r.homeGoals;
                  const outcome = ug > og ? 'W' : ug === og ? 'D' : 'L';
                  const oppIdR = home ? r.awayTeamId : r.homeTeamId;
                  const c = clubOfTeam(oppIdR);
                  return (
                    <div className="result-row" key={r.fixtureId}>
                      <span className={`form-chip form-${outcome.toLowerCase()}`}>{outcome}</span>
                      {c && <Crest club={c} size={22} />}
                      <span className="result-opp">
                        {home ? 'vs' : 'at'} {teamShortName(oppIdR)}
                      </span>
                      <span className="result-round">MD {r.round + 1}</span>
                      <b className="result-score">
                        {home ? `${r.homeGoals}–${r.awayGoals}` : `${r.awayGoals}–${r.homeGoals}`}
                      </b>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        <div className="hub-col hub-col-side">
          <section className="panel">
            <header className="panel-head">
              <h3>
                <Trophy size={16} /> League table
              </h3>
              <button className="panel-link" onClick={() => onNavigate('league')}>
                Full table <ArrowRight size={14} />
              </button>
            </header>
            <div className="mini-table">
              {(userPos <= 5 ? table.slice(0, 5) : [...table.slice(0, 4), userRow!]).map((row) => {
                const pos = table.indexOf(row) + 1;
                const c = clubOfTeam(row.teamId);
                return (
                  <div className={`mini-row${row.teamId === career.userTeamId ? ' is-user' : ''}`} key={row.teamId}>
                    <span className="mini-pos">{pos}</span>
                    {c && <Crest club={c} size={20} />}
                    <span className="mini-name">{teamShortName(row.teamId)}</span>
                    <span className="mini-p">{row.played}P</span>
                    <b className="mini-pts">{row.points}</b>
                  </div>
                );
              })}
              {userPos > 5 && userRow && (
                <div className="mini-gap" aria-hidden="true">
                  ⋯
                </div>
              )}
            </div>
          </section>

          <section className="panel">
            <header className="panel-head">
              <h3>
                <Star size={16} /> Top scorers
              </h3>
              <button className="panel-link" onClick={() => onNavigate('league')}>
                Stats <ArrowRight size={14} />
              </button>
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
                      <small>{teamShortName(s.teamId)} · {s.position}</small>
                    </span>
                    <b className="scorer-goals">{s.goals}</b>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
