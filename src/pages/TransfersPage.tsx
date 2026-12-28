import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Handshake,
  Search,
  Star,
  Wallet,
  X,
} from 'lucide-react';
import { groupForPosition } from '../game/data';
import {
  getAskingPrice,
  wageRoom,
  wageSpend,
  userPlayers,
} from '../game/career';
import { moneyExact, moneyShort, roundTo, wageText } from '../game/format';
import { marketValue, playerOverall, teamName, wageDemand } from '../game/player';
import { teamPlayers } from '../game/match';
import type { Career, EngineResult, Player } from '../game/types';
import { Avatar, OverallBadge, PosBadge } from '../components/PlayerVisuals';

type TransferTab = 'market' | 'shortlist' | 'agents';
type PosFilter = 'ALL' | 'GK' | 'DEF' | 'MID' | 'ATT';
type SortKey = 'rating' | 'potential' | 'value' | 'age';

interface Negotiation {
  status: 'counter' | 'rejected';
  message: string;
  counterFee?: number;
}

interface TransfersPageProps {
  tab: TransferTab;
  onTabChange: (tab: TransferTab) => void;
  career: Career;
  onSign: (playerId: string, fee: number, years: number, source: 'market' | 'freeAgent') => EngineResult;
  onToggleShortlist: (playerId: string) => void;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function TransfersPage({ tab, onTabChange, career, onSign, onToggleShortlist, notify }: TransfersPageProps) {
  const [query, setQuery] = useState('');
  const [posFilter, setPosFilter] = useState<PosFilter>('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('rating');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [offerYears, setOfferYears] = useState(3);
  const [offerFee, setOfferFee] = useState(0);
  const [negotiation, setNegotiation] = useState<Negotiation | null>(null);
  const [error, setError] = useState('');

  const squad = userPlayers(career);
  const room = wageRoom(career);
  const spend = wageSpend(career);

  const marketPlayers = useMemo(
    () =>
      Object.values(career.players).filter(
        (p) => p.teamId !== null && p.teamId !== career.userTeamId && p.leagueId === career.leagueId,
      ),
    [career.players, career.userTeamId, career.leagueId],
  );
  const shortlistPlayers = useMemo(
    () =>
      career.shortlist
        .map((id) => career.players[id])
        .filter((p): p is Player => Boolean(p) && p.teamId !== career.userTeamId),
    [career.shortlist, career.players, career.userTeamId],
  );
  const agentPlayers = useMemo(
    () => career.freeAgents.map((id) => career.players[id]).filter((p): p is Player => Boolean(p)),
    [career.freeAgents, career.players],
  );

  const pool = tab === 'market' ? marketPlayers : tab === 'shortlist' ? shortlistPlayers : agentPlayers;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = pool.filter((p) => {
      const groupOk = posFilter === 'ALL' || groupForPosition(p.position) === posFilter;
      const queryOk =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.position.toLowerCase().includes(q) ||
        p.nationality.toLowerCase().includes(q) ||
        (p.teamId ? teamName(p.teamId).toLowerCase().includes(q) : 'free agent'.includes(q));
      return groupOk && queryOk;
    });
    return list.slice().sort((a, b) => {
      switch (sortKey) {
        case 'potential':
          return b.potential - a.potential;
        case 'value':
          return marketValue(a) - marketValue(b);
        case 'age':
          return a.age - b.age;
        default:
          return playerOverall(b) - playerOverall(a);
      }
    });
  }, [pool, query, posFilter, sortKey]);

  const selected = selectedId ? career.players[selectedId] ?? null : null;
  const asking = selected ? getAskingPrice(selected) : 0;
  const demand = selected ? wageDemand(selected) : 0;
  const isFreeAgentDeal = selected ? selected.teamId === null : tab === 'agents';
  const askingOverBudget = Boolean(selected && selected.teamId !== null && asking > career.finances.transferBudget);
  const sliderMin = selected ? Math.max(50000, roundTo(asking * 0.75, 50000)) : 0;
  const sliderMax = selected ? Math.max(sliderMin + 50000, roundTo(asking * 1.2, 50000)) : 0;

  // The secondary navigation owns the active list. Reset the deal desk and filters when it changes.
  useEffect(() => {
    setSelectedId(null);
    setNegotiation(null);
    setError('');
    setQuery('');
    setPosFilter('ALL');
  }, [tab]);

  const changeTab = (next: TransferTab) => {
    if (next === tab) return;
    onTabChange(next);
  };

  const headCopy =
    tab === 'shortlist'
      ? {
          eyebrow: 'Recruitment · Shortlist',
          title: 'Transfer shortlist',
          sub: `Players you are tracking from the market, your squad and scout reports · ${shortlistPlayers.length} tracked.`,
        }
      : tab === 'agents'
        ? {
            eyebrow: 'Recruitment · Free agents',
            title: 'Free agents',
            sub: 'Offer contracts to unattached players and scouted prospects without paying a transfer fee.',
          }
        : {
            eyebrow: 'Recruitment · Transfer market',
            title: 'Build your squad',
            sub: 'Negotiate with rival clubs, sign free agents and keep the wage bill under control.',
          };

  const selectPlayer = (player: Player) => {
    setSelectedId(player.id);
    setNegotiation(null);
    setError('');
    setOfferYears(3);
    setOfferFee(getAskingPrice(player));
  };

  const submitOffer = () => {
    if (!selected) return;
    setError('');
    if (selected.teamId === null) {
      agree(0);
      return;
    }
    if (offerYears < 2 || offerYears > 4) {
      setError('Choose a contract length between two and four years.');
      return;
    }
    if (offerFee > career.finances.transferBudget) {
      setError(`${selected.name} is outside your budget: the deal needs ${moneyShort(asking)} and you have ${moneyShort(career.finances.transferBudget)}.`);
      return;
    }
    if (offerFee >= asking) {
      agree(offerFee);
      return;
    }
    if (offerFee >= roundTo(asking * 0.85, 50000)) {
      setNegotiation({
        status: 'counter',
        counterFee: asking,
        message: `${selected.teamId ? teamName(selected.teamId) : 'The seller'} rejected ${moneyShort(offerFee)} but will do business at ${moneyShort(asking)}.`,
      });
    } else {
      setNegotiation({
        status: 'rejected',
        message: `${selected.teamId ? teamName(selected.teamId) : 'The seller'} rejected ${moneyShort(offerFee)}. They value ${selected.name} close to ${moneyShort(asking)}.`,
      });
    }
  };

  const agree = (fee: number) => {
    if (!selected) return;
    const freeAgent = selected.teamId === null;
    const result = onSign(selected.id, freeAgent ? 0 : fee, offerYears, freeAgent ? 'freeAgent' : 'market');
    if (result.ok) {
      notify(
        freeAgent
          ? `${selected.name} signs as a free agent.`
          : `${selected.name} signs for ${moneyShort(fee)}.`,
        'success',
      );
      setSelectedId(null);
      setNegotiation(null);
      setError('');
    } else {
      setError(result.message);
      setNegotiation(null);
    }
  };

  const toggleShortlist = (player: Player) => {
    onToggleShortlist(player.id);
    notify(career.shortlist.includes(player.id) ? `${player.name} removed from shortlist.` : `${player.name} added to shortlist.`, 'info');
  };

  const handleSlider = (value: number) => {
    setOfferFee(value);
    if (negotiation) setNegotiation(null);
    if (error) setError('');
  };

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">{headCopy.eyebrow}</p>
          <h1>{headCopy.title}</h1>
          <p className="page-sub">{headCopy.sub}</p>
        </div>
      </div>

      <div className="stat-strip">
        <div className="stat-strip-item">
          <span>Transfer budget</span>
          <strong>{moneyShort(career.finances.transferBudget)}</strong>
          <small>Available for fees this season</small>
        </div>
        <div className="stat-strip-item">
          <span>Wage room</span>
          <strong className={room < 0 ? 'text-danger' : ''}>{moneyShort(room)}</strong>
          <small>Budget {moneyShort(career.finances.wageBudget)} · Spend {moneyShort(spend)}</small>
        </div>
        <div className="stat-strip-item">
          <span>Squad size</span>
          <strong>{squad.length} <small className="inline-denom">/ 25</small></strong>
          <small>Maximum 25 registered players</small>
        </div>
        <div className="stat-strip-item">
          <span>Free agents</span>
          <strong>{agentPlayers.length}</strong>
          <small>Including scouted prospects</small>
        </div>
      </div>

      <div className="transfer-layout">
        <section className="panel transfer-list-panel">
          <div className="table-controls">
            <div className="search-box">
              <Search size={16} />
              <input
                type="search"
                placeholder="Search players, clubs or nationalities"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search transfer list"
              />
            </div>
            <div className="filter-pills compact" role="group" aria-label="Filter by position">
              {(['ALL', 'GK', 'DEF', 'MID', 'ATT'] as PosFilter[]).map((f) => (
                <button key={f} className={`filter-pill ${posFilter === f ? 'active' : ''}`} onClick={() => setPosFilter(f)}>
                  {f === 'ALL' ? 'All' : f}
                </button>
              ))}
            </div>
            <label className="sort-control">
              <span className="sr-only">Sort players</span>
              <select value={sortKey} onChange={(e) => setSortKey(e.target.value as SortKey)} aria-label="Sort players">
                <option value="rating">Highest rated</option>
                <option value="potential">Highest potential</option>
                <option value="value">Lowest value</option>
                <option value="age">Youngest first</option>
              </select>
            </label>
          </div>

          <div className="table-wrap transfer-table-wrap">
            {filtered.length === 0 ? (
              <div className="empty-state">
                {tab === 'shortlist' ? <Star size={28} /> : <Search size={28} />}
                <h3>{tab === 'shortlist' ? 'Your shortlist is empty' : 'No players found'}</h3>
                <p>
                  {tab === 'shortlist'
                    ? 'Star players in the transfer market, the squad screen or a scout report to track them here.'
                    : 'Try a different search or position filter.'}
                </p>
                {tab === 'shortlist' && (
                  <button className="btn btn-secondary btn-sm" onClick={() => changeTab('market')}>Browse the market</button>
                )}
              </div>
            ) : (
              <table className="data-table transfer-table">
                <thead>
                  <tr>
                    <th>Player</th>
                    <th>Pos</th>
                    <th className="hide-sm">Age</th>
                    <th>OVR</th>
                    <th className="hide-md">POT</th>
                    <th>Value</th>
                    <th className="hide-lg">Wage</th>
                    <th aria-label="Shortlist" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p) => {
                    const shortlisted = career.shortlist.includes(p.id);
                    const active = p.id === selectedId;
                    const ask = p.teamId === null ? 0 : getAskingPrice(p);
                    const overBudget = tab === 'market' && p.teamId !== null && ask > career.finances.transferBudget;
                    return (
                      <tr
                        key={p.id}
                        className={`clickable-row ${active ? 'row-selected' : ''}`}
                        onClick={() => selectPlayer(p)}
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            selectPlayer(p);
                          }
                        }}
                      >
                        <td>
                          <div className="player-cell">
                            <Avatar name={p.name} size={34} />
                            <div>
                              <div className="player-cell-name">
                                {p.name}
                                {p.scoutRating && p.scoutNote && <span className="tag tag-scout">Scout ★{p.scoutRating}</span>}
                              </div>
                              <span className="player-cell-sub">
                                {p.teamId ? teamName(p.teamId) : 'Free agent'} · {p.nationality}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td><PosBadge pos={p.position} /></td>
                        <td className="hide-sm">{p.age}</td>
                        <td><OverallBadge value={playerOverall(p)} size="sm" /></td>
                        <td className="hide-md"><span className="potential-cell">{p.potential}</span></td>
                        <td>
                          {p.teamId === null ? (
                            <><strong>Free</strong><span className="wage-sub">unattached</span></>
                          ) : (
                            <><strong className={overBudget ? 'text-danger' : ''}>{moneyShort(ask)}</strong>{tab === 'market' && <span className="wage-sub">{overBudget ? 'over budget' : 'ask'}</span>}</>
                          )}
                        </td>
                        <td className="hide-lg">{wageText(p.wage)}</td>
                        <td>
                          <button
                            className={`star-btn ${shortlisted ? 'on' : ''}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleShortlist(p);
                            }}
                            aria-label={shortlisted ? `Remove ${p.name} from shortlist` : `Add ${p.name} to shortlist`}
                          >
                            <Star size={16} fill={shortlisted ? 'currentColor' : 'none'} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>

        <aside className="panel deal-desk">
          {!selected ? (
            <div className="empty-state deal-empty">
              <span className="deal-empty-icon"><Wallet size={26} /></span>
              <h3>Open the deal desk</h3>
              <p>
                {tab === 'agents'
                  ? 'Pick a free agent to offer a contract. Scout reports add high-potential unattached players here.'
                  : 'Pick a player from the list to see the asking price, check the wage impact and make an offer.'}
              </p>
              <ul className="deal-tips">
                <li>Offers at 85% of the asking price get a counter.</li>
                <li>Clubs will not sell below 16 senior players.</li>
                <li>Every signing needs room in the weekly wage budget.</li>
              </ul>
            </div>
          ) : (
            <>
              <div className="deal-head">
                <div className="deal-player">
                  <Avatar name={selected.name} size={50} />
                  <div>
                    <div className="player-hero-badges">
                      <PosBadge pos={selected.position} />
                      <span className="muted">{selected.age} yrs · {selected.nationality}</span>
                    </div>
                    <h2>{selected.name}</h2>
                    <p className="muted">
                      {selected.teamId ? teamName(selected.teamId) : 'Free agent'}
                    </p>
                  </div>
                </div>
                <div className="deal-badges">
                  <OverallBadge value={playerOverall(selected)} size="lg" />
                  <span className="potential-deal">POT {selected.potential}</span>
                </div>
              </div>

              {selected.scoutNote && (
                <div className="scout-verdict">
                  <span className="tag tag-scout">Scout verdict ★{selected.scoutRating ?? 3}</span>
                  <p>“{selected.scoutNote}”</p>
                </div>
              )}

              <div className="deal-facts">
                <div>
                  <span>Market value</span>
                  <strong>{moneyShort(marketValue(selected))}</strong>
                </div>
                <div>
                  <span>Wage demand</span>
                  <strong>{wageText(demand)}</strong>
                </div>
                <div>
                  <span>{isFreeAgentDeal ? 'Status' : 'Asking price'}</span>
                  <strong>{isFreeAgentDeal ? 'Unattached' : moneyShort(asking)}</strong>
                </div>
                <div>
                  <span>Preferred foot</span>
                  <strong>{selected.foot}</strong>
                </div>
              </div>

              <div className="deal-section">
                <label className="setup-label" htmlFor="deal-years">Contract length</label>
                <select
                  id="deal-years"
                  className="select-input"
                  value={offerYears}
                  onChange={(e) => setOfferYears(Number(e.target.value))}
                >
                  <option value={2}>2 years</option>
                  <option value={3}>3 years</option>
                  <option value={4}>4 years</option>
                </select>
              </div>

              {!isFreeAgentDeal && (
                <div className="deal-section">
                  <div className="slider-head">
                    <label className="setup-label" htmlFor="deal-fee">Transfer offer</label>
                    <span className="slider-value"><b>{moneyShort(offerFee)}</b></span>
                  </div>
                  <input
                    id="deal-fee"
                    type="range"
                    min={sliderMin}
                    max={sliderMax}
                    step={50000}
                    value={Math.min(sliderMax, Math.max(sliderMin, offerFee))}
                    onChange={(e) => handleSlider(Number(e.target.value))}
                    aria-label="Transfer offer"
                    style={{ '--fill': `${((offerFee - sliderMin) / Math.max(1, sliderMax - sliderMin)) * 100}%` } as React.CSSProperties}
                  />
                  <div className="fee-presets">
                    <button className="chip-btn" onClick={() => handleSlider(roundTo(asking * 0.88, 50000))}>Opening bid {moneyShort(roundTo(asking * 0.88, 50000))}</button>
                    <button className="chip-btn" onClick={() => handleSlider(asking)}>Asking price {moneyShort(asking)}</button>
                  </div>
                  <div className="deal-budget-preview">
                    <span>Budget after fee <b>{moneyShort(career.finances.transferBudget - offerFee)}</b></span>
                    <span>Wage room after deal <b className={room - demand < 0 ? 'text-danger' : ''}>{moneyShort(room - demand)}</b></span>
                  </div>
                  {askingOverBudget && (
                    <p className="form-error"><AlertTriangle size={14} /> {teamName(selected.teamId ?? '')} want {moneyShort(asking)}. That is {moneyShort(asking - career.finances.transferBudget)} more than your transfer budget.</p>
                  )}
                  {selected.teamId && teamPlayers(career, selected.teamId).length <= 16 && (
                    <p className="form-error"><AlertTriangle size={14} /> {teamName(selected.teamId)} will not sell while their squad has 16 or fewer players.</p>
                  )}
                  {squad.length >= 25 && (
                    <p className="form-error"><AlertTriangle size={14} /> Your squad is full. Sell a player before signing another.</p>
                  )}
                </div>
              )}

              {negotiation && (
                <div className={`negotiation-box negotiation-${negotiation.status}`} role="status">
                  <div>
                    <strong>{negotiation.status === 'counter' ? 'Counter-offer received' : 'Offer rejected'}</strong>
                    <p>{negotiation.message}</p>
                  </div>
                  {negotiation.status === 'counter' && negotiation.counterFee && (
                    <div className="negotiation-actions">
                      <button className="btn btn-primary btn-sm" onClick={() => agree(negotiation.counterFee!)}>
                        <Check size={15} /> Meet {moneyShort(negotiation.counterFee)}
                      </button>
                      <button className="btn btn-ghost btn-sm" onClick={() => setNegotiation(null)}>
                        <X size={15} /> Keep negotiating
                      </button>
                    </div>
                  )}
                </div>
              )}

              {isFreeAgentDeal && squad.length >= 25 && (
                <p className="form-error"><AlertTriangle size={14} /> Your squad is full. Sell a player before signing another.</p>
              )}
              {isFreeAgentDeal && squad.length < 25 && room < demand && (
                <p className="form-error"><AlertTriangle size={14} /> {selected.name} wants {wageText(demand)}, but you only have {moneyShort(room)}/wk in wage room.</p>
              )}
              {error && <p className="form-error" role="alert">{error}</p>}

              <div className="deal-actions">
                {isFreeAgentDeal ? (
                  <button className="btn btn-primary btn-block" onClick={() => agree(0)} disabled={squad.length >= 25 || room < demand}>
                    <Handshake size={17} /> Offer contract
                  </button>
                ) : (
                  <button className="btn btn-primary btn-block" onClick={submitOffer} disabled={askingOverBudget || squad.length >= 25}>
                    <Handshake size={17} /> Submit {moneyShort(offerFee)} offer
                  </button>
                )}
                <button className="btn btn-secondary btn-block" onClick={() => toggleShortlist(selected)}>
                  <Star size={16} fill={career.shortlist.includes(selected.id) ? 'currentColor' : 'none'} />
                  {career.shortlist.includes(selected.id) ? 'Remove from shortlist' : 'Add to shortlist'}
                </button>
              </div>
              <p className="deal-footnote">
                Exact figures: {moneyExact(marketValue(selected))} value. Wage budget impact is checked before any deal is signed.
              </p>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
