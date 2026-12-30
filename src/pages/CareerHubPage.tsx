import { useState, type CSSProperties } from 'react';
import { ArrowRight, CalendarDays, CirclePlay, Megaphone, Star, Trophy, Users, Wallet } from 'lucide-react';
import { CLUB_MAP, LEAGUES, totalRoundsFor } from '../game/data';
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
  const isHome = fixture ? fixture.homeTeamId === career.userTeamId : false;
  const pressOpen = !career.seasonComplete && career.media.lastRound !== career.round;
  const chatOpen = !career.seasonComplete && career.media.lastChatRound !== career.round;
  const chatSquad = squad.slice().sort((a, b) => playerOverall(b) - playerOverall(a));
  const chatPlayer = chatSquad.find((p) => p.id === chatPlayerId) ?? chatSquad[0];
  const savedChatPlayer = career.media.lastChatPlayerId ? career.players[career.media.lastChatPlayerId] : null;
  const heroStyle = {
    '--club-primary': club.colors.primary,
    '--club-secondary': club.colors.secondary,
  } as CSSProperties;

  return (
    <div className="page hub-page">
      {career.seasonComplete ? (
        <section className="hub-hero season-done" style={heroStyle}>
          <div className="hub-hero-top">
            <span className="hub-kicker">
              <Trophy size={14} /> Season complete
            </span>
            <span className="hub-pos">
              {league.name} · {career.seasonYear}/{String(career.seasonYear + 1).slice(2)}
            </span>
          </div>
          <div className="season-summary">
            <span className="season-pos">{ordinal(userPos)}</span>
            <div>
              <strong>
                {club.shortName} finished {ordinal(userPos)} with {userRow?.points ?? 0} points
              </strong>
              <p>
                Champions: {table[0] ? teamShortName(table[0].teamId) : '—'} · Top scorer:{' '}
                {career.history[0] ? `${career.history[0].topScorerName} (${career.history[0].topScorerGoals})` : '—'}
              </p>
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
        </section>
      ) : (
        <section className="hub-hero" style={heroStyle}>
          <div className="hub-hero-top">
            <span className="hub-kicker">
              <CalendarDays size={14} /> Matchday {Math.min(career.round + 1, total)} of {total} · {league.name}
            </span>
            <span className="hub-pos">
              <b>{ordinal(userPos)}</b> · {userRow?.points ?? 0} pts
            </span>
          </div>
          {fixture && oppId && oppClub ? (
            <>
              <div className="hub-fixture">
                <div className="hub-team">
                  <Crest club={isHome ? club : oppClub} size={78} />
                  <div className="hub-team-text">
                    <span>Home</span>
                    <strong>{teamShortName(isHome ? career.userTeamId : oppId)}</strong>
                    <div className="hub-form">
                      <FormChips form={isHome ? userRow?.form ?? [] : oppRow?.form ?? []} />
                    </div>
                  </div>
                </div>
                <div className="hub-vs">
                  <span>VS</span>
                  <small>{formatDateLong(roundDateIso(career, fixture.round))}</small>
                  <small>{isHome ? club.stadium : oppClub.stadium}</small>
                </div>
                <div className="hub-team hub-team-right">
                  <div className="hub-team-text">
                    <span>Away</span>
                    <strong>{teamShortName(isHome ? oppId : career.userTeamId)}</strong>
                    <div className="hub-form">
                      <FormChips form={isHome ? oppRow?.form ?? [] : userRow?.form ?? []} />
                    </div>
                  </div>
                  <Crest club={isHome ? oppClub : club} size={78} />
                </div>
              </div>
              <div className="hub-cta">
                <button className="btn btn-primary btn-xl hub-play" onClick={() => onPlay(fixture)}>
                  <CirclePlay size={22} /> Play match
                </button>
                <div className="hub-cta-note">
                  <strong>Next up: {oppClub.shortName}</strong>
                  <span>Play the 11-v-11 3D match yourself, or simulate it from the match screen.</span>
                </div>
                <div className="hub-money">
                  <span>
                    <Wallet size={14} /> Budget <b>{moneyShort(career.finances.transferBudget)}</b>
                  </span>
                  <span>
                    Wage room <b>{moneyShort(wageRoom(career))}/wk</b>
                  </span>
                </div>
              </div>
            </>
          ) : (
            <div className="hub-done">
              <p>All league fixtures are complete.</p>
              <button className="btn btn-primary" onClick={onStartNextSeason}>
                Start next season <ArrowRight size={16} />
              </button>
            </div>
          )}
        </section>
      )}

      <div className="hub-grid">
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
              <CalendarDays size={16} /> Recent results
            </h3>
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

        <section className="panel">
          <header className="panel-head">
            <h3>
              <Users size={16} /> Your squad
            </h3>
            <button className="panel-link" onClick={() => onNavigate('squad')}>
              Manage squad <ArrowRight size={14} />
            </button>
          </header>
          <div className="squad-snap">
            <div className="squad-rating">
              <b>{rating}</b>
              <span>Team rating</span>
              <small>{squad.length} players</small>
            </div>
            <div className="squad-stars">
              {stars.map((p) => (
                <div className="squad-star" key={p.id}>
                  <span className="ovr-badge ovr-small">{playerOverall(p)}</span>
                  <span className="squad-star-name">
                    <strong>{p.name}</strong>
                    <small>{p.position} · #{p.number}</small>
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="squad-links">
            <button className="btn btn-secondary btn-sm" onClick={() => onNavigate('transfers')}>
              Transfers
            </button>
            <button className="btn btn-secondary btn-sm" onClick={() => onNavigate('league')}>
              Fixtures &amp; table
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
