import { useState } from 'react';
import {
  Banknote,
  Building2,
  Dumbbell,
  GraduationCap,
  Landmark,
  Target,
  Telescope,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { LEAGUES, totalRoundsFor } from '../game/data';
import {
  FACILITY_INFO,
  effectiveCapacity,
  facilityUpgradeCost,
  getClub,
  getStandings,
  getUserPosition,
  userPlayers,
  wageRoom,
  wageSpend,
} from '../game/career';
import { moneyShort, ordinal, pct, wageText } from '../game/format';
import { teamName, teamShortName } from '../game/player';
import type { Career, EngineResult, FacilityKey } from '../game/types';
import { Crest } from '../components/Crest';
import { Stars } from '../components/PlayerVisuals';

interface ClubPageProps {
  career: Career;
  onUpgrade: (key: FacilityKey) => EngineResult;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const FACILITY_ICONS: Record<FacilityKey, typeof Dumbbell> = {
  training: Dumbbell,
  youth: GraduationCap,
  stadium: Building2,
  scouting: Telescope,
};

export function ClubPage({ career, onUpgrade, notify }: ClubPageProps) {
  const [facilityError, setFacilityError] = useState('');
  const club = getClub(career);
  const league = LEAGUES[career.leagueId];
  const squad = userPlayers(career);
  const spend = wageSpend(career);
  const room = wageRoom(career);
  const table = getStandings(career, career.leagueId);
  const pos = getUserPosition(career);
  const userRow = table.find((r) => r.teamId === career.userTeamId);
  const played = userRow?.played ?? 0;
  const points = userRow?.points ?? 0;
  const maxPossible = points + (totalRoundsFor(career.leagueId) - played) * 3;
  const capacity = effectiveCapacity(club, career.facilities);
  const posTargetMet = pos <= career.board.targetPosition;
  const pointsOnTrack = maxPossible >= career.board.targetPoints;
  const wagePct = career.finances.wageBudget > 0 ? (spend / career.finances.wageBudget) * 100 : 0;
  const net = career.finances.seasonIncome - career.finances.seasonExpenses;

  const upgrade = (key: FacilityKey) => {
    const result = onUpgrade(key);
    if (result.ok) {
      setFacilityError('');
      notify(`${FACILITY_INFO[key].label} upgraded to level ${career.facilities[key] + 1}.`, 'success');
    } else {
      setFacilityError(result.message);
      notify(result.message, 'error');
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">Club office</p>
          <h1>{teamName(career.userTeamId)}</h1>
          <p className="page-sub">{club.nickname} · {club.stadium} · {league.name}</p>
        </div>
      </div>

      <div className="club-layout">
        <section className="panel club-identity-panel">
          <div className="club-identity-top">
            <div className="club-large-crest">
              <Crest club={club} size={82} />
            </div>
            <div>
              <span className="panel-kicker">Club identity</span>
              <h2>{club.name}</h2>
              <p className="club-bio">{club.bio}</p>
              <div className="club-prestige">
                <Stars value={club.prestige} />
                <span>{club.prestige >= 5 ? 'Elite reputation' : club.prestige >= 4 ? 'Established reputation' : club.prestige >= 3 ? 'Growing reputation' : 'Underdog reputation'}</span>
              </div>
            </div>
          </div>
          <div className="club-facts">
            <div>
              <span>Founded</span>
              <strong>{club.founded}</strong>
            </div>
            <div>
              <span>Stadium</span>
              <strong>{club.stadium}</strong>
              <small>{capacity.toLocaleString('en-GB')} capacity</small>
            </div>
            <div>
              <span>Nickname</span>
              <strong>{club.nickname}</strong>
            </div>
            <div>
              <span>League</span>
              <strong>{league.shortName}</strong>
              <small>{totalRoundsFor(career.leagueId)} matchdays</small>
            </div>
          </div>
          <p className="licence-inline">
            Real club identity · Ref. FM27-CLB-{club.id.toUpperCase()} · Original crest artwork
          </p>
        </section>

        <section className="panel board-panel">
          <div className="panel-head">
            <div>
              <span className="panel-kicker">Boardroom</span>
              <h2>Board confidence</h2>
            </div>
            <Landmark size={19} />
          </div>
          <div className="board-confidence-row">
            <div className="confidence-ring" style={{ '--value': `${career.board.confidence}%` } as React.CSSProperties}>
              <strong>{career.board.confidence}%</strong>
            </div>
            <div>
              <strong className="board-status">
                {career.board.confidence >= 80 ? 'Delighted' : career.board.confidence >= 65 ? 'Supportive' : career.board.confidence >= 50 ? 'Watching closely' : 'Under pressure'}
              </strong>
              <p>Board confidence moves with results, league position and your progress against the season targets.</p>
            </div>
          </div>
          <div className="objective-list">
            <div className={`objective-row ${posTargetMet ? 'met' : ''}`}>
              <Target size={16} />
              <div>
                <strong>League finish: {ordinal(career.board.targetPosition)} or higher</strong>
                <span>Currently {ordinal(pos)} after {played} {played === 1 ? 'match' : 'matches'} · {points} pts</span>
              </div>
              <span className={`objective-status ${posTargetMet ? 'ok' : 'watch'}`}>{posTargetMet ? 'On track' : 'Work to do'}</span>
            </div>
            <div className={`objective-row ${pointsOnTrack ? 'met' : ''}`}>
              <TrendingUp size={16} />
              <div>
                <strong>Points target: {career.board.targetPoints}</strong>
                <span>{points} earned · {maxPossible} maximum possible</span>
              </div>
              <span className={`objective-status ${pointsOnTrack ? 'ok' : 'fail'}`}>{points >= career.board.targetPoints ? 'Reached' : pointsOnTrack ? 'On track' : 'Missed'}</span>
            </div>
            <div className={`objective-row ${room >= 0 ? 'met' : ''}`}>
              <Banknote size={16} />
              <div>
                <strong>Keep the wage bill within budget</strong>
                <span>{moneyShort(spend)} of {moneyShort(career.finances.wageBudget)} per week</span>
              </div>
              <span className={`objective-status ${room >= 0 ? 'ok' : 'fail'}`}>{room >= 0 ? 'Balanced' : 'Over budget'}</span>
            </div>
          </div>
        </section>

        <section className="panel finances-panel">
          <div className="panel-head">
            <div>
              <span className="panel-kicker">Finances</span>
              <h2>Club accounts</h2>
            </div>
            <Banknote size={19} />
          </div>
          <div className="finance-hero">
            <span>Club balance</span>
            <strong>{moneyShort(career.finances.balance)}</strong>
            <small>Season net {net >= 0 ? '+' : ''}{moneyShort(net)}</small>
          </div>
          <div className="mini-stat-grid finance-grid">
            <div>
              <span>Transfer budget</span>
              <strong>{moneyShort(career.finances.transferBudget)}</strong>
            </div>
            <div>
              <span>Wage room</span>
              <strong className={room < 0 ? 'text-danger' : ''}>{moneyShort(room)}/wk</strong>
            </div>
            <div>
              <span>Season income</span>
              <strong>{moneyShort(career.finances.seasonIncome)}</strong>
            </div>
            <div>
              <span>Season expenses</span>
              <strong>{moneyShort(career.finances.seasonExpenses)}</strong>
            </div>
            <div>
              <span>Sponsor per matchday</span>
              <strong>{moneyShort(career.finances.sponsorPerRound)}</strong>
            </div>
            <div>
              <span>Last gate receipts</span>
              <strong>{moneyShort(career.finances.lastGate)}</strong>
            </div>
          </div>
          <div className="pulse-meter">
            <div className="meter-label">
              <span>Wage budget used</span>
              <strong>{pct(wagePct)} · {moneyShort(spend)} / {moneyShort(career.finances.wageBudget)}</strong>
            </div>
            <div className={`meter ${wagePct > 95 ? 'meter-danger' : 'meter-yellow'}`}><span style={{ width: `${Math.min(100, wagePct)}%` }} /></div>
          </div>
          <p className="field-hint">
            Each matchday pays sponsorship plus gate receipts for home fixtures, then deducts the weekly wage bill. The top earner takes {wageText(Math.max(0, ...squad.map((p) => p.wage)))}. Training ground level {career.facilities.training} sets the attribute development multiplier to ×{(0.8 + career.facilities.training * 0.1).toFixed(1)}.
          </p>
        </section>

        <section className="panel facilities-panel">
          <div className="panel-head">
            <div>
              <span className="panel-kicker">Infrastructure</span>
              <h2>Facility upgrades</h2>
              <p className="panel-sub">Paid from the club balance. Upgrades apply immediately and last for your whole career.</p>
            </div>
            <span className="tag"><Banknote size={13} /> Balance {moneyShort(career.finances.balance)}</span>
          </div>
          <div className="facility-grid">
            {(Object.keys(FACILITY_INFO) as FacilityKey[]).map((key) => {
              const Icon = FACILITY_ICONS[key];
              const level = career.facilities[key];
              const cost = facilityUpgradeCost(level);
              const maxed = level >= 5;
              const affordable = career.finances.balance >= cost;
              return (
                <article className="facility-card" key={key}>
                  <div className="facility-top">
                    <span className="facility-icon"><Icon size={20} /></span>
                    <div>
                      <h3>{FACILITY_INFO[key].label}</h3>
                      <span className="facility-level">Level {level} of 5</span>
                    </div>
                  </div>
                  <div className="level-pips" aria-label={`Level ${level} of 5`}>
                    {[1, 2, 3, 4, 5].map((n) => <span key={n} className={n <= level ? 'on' : ''} />)}
                  </div>
                  <p>{FACILITY_INFO[key].effect}</p>
                  {key === 'stadium' && (
                    <p className="facility-extra">Matchday capacity: {capacity.toLocaleString('en-GB')} ({club.stadium})</p>
                  )}
                  {key === 'training' && (
                    <p className="facility-extra">Development multiplier: ×{(0.8 + level * 0.1).toFixed(1)}</p>
                  )}
                  {key === 'scouting' && (
                    <p className="facility-extra">Trip length: −{level >= 5 ? 2 : level >= 4 ? 1 : 0} matchdays</p>
                  )}
                  <button
                    className={`btn btn-block btn-sm ${maxed ? 'btn-secondary' : affordable ? 'btn-primary' : 'btn-outline'}`}
                    disabled={maxed}
                    onClick={() => upgrade(key)}
                  >
                    {maxed ? 'Maximum level reached' : `Upgrade to level ${level + 1} · ${moneyShort(cost)}`}
                  </button>
                </article>
              );
            })}
          </div>
          {facilityError && <p className="form-error" role="alert">{facilityError}</p>}
        </section>

        <section className="panel history-panel">
          <div className="panel-head">
            <div>
              <span className="panel-kicker">Record book</span>
              <h2>Season history</h2>
            </div>
            <Trophy size={19} />
          </div>
          {career.history.length === 0 ? (
            <div className="empty-state compact">
              <Trophy size={26} />
              <h3>No completed seasons yet</h3>
              <p>Your first campaign is under way. Finish all {totalRoundsFor(career.leagueId)} matchdays to write the first line in the record book.</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table history-table">
                <thead>
                  <tr>
                    <th>Season</th>
                    <th>League</th>
                    <th>Finish</th>
                    <th>Points</th>
                    <th>Champions</th>
                    <th>Top scorer</th>
                    <th>Budget at end</th>
                  </tr>
                </thead>
                <tbody>
                  {career.history.map((h) => (
                    <tr key={`${h.year}-${h.leagueId}`}>
                      <td><strong>{h.year}/{String(h.year + 1).slice(2)}</strong></td>
                      <td>{LEAGUES[h.leagueId].shortName}</td>
                      <td><strong>{ordinal(h.userPosition)}</strong></td>
                      <td>{h.userPoints}</td>
                      <td>{teamShortName(h.championTeamId)}</td>
                      <td>{h.topScorerName} <span className="muted">({h.topScorerGoals})</span></td>
                      <td>{moneyShort(h.transferBudget)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
