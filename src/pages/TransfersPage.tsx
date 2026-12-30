import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Banknote, Handshake, Search, Users, Wallet } from 'lucide-react';
import { MAX_SQUAD, groupForPosition } from '../game/data';
import { getAskingPrice, userPlayers, wageRoom } from '../game/career';
import { playerOverall, teamShortName, wageDemand } from '../game/player';
import { moneyShort } from '../game/format';
import type { Career, NegotiationOffer, Player } from '../game/types';
import { NegotiationModal } from '../components/NegotiationModal';
import { CLUB_MAP } from '../game/data';
import { Crest } from '../components/Crest';
import { PlayerFace } from '../components/PlayerFace';

interface TransfersPageProps {
  career: Career;
  onBeginNegotiation: (playerId: string) => void;
  onSubmitOffer: (playerId: string, offer: NegotiationOffer, source: 'market' | 'freeAgent') => void;
}

type Tab = 'market' | 'freeAgent';
type GroupFilter = 'ALL' | 'GK' | 'DEF' | 'MID' | 'FWD';
type SortMode = 'rating' | 'price' | 'age';

const GROUPS: { id: GroupFilter; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'GK', label: 'GK' },
  { id: 'DEF', label: 'DEF' },
  { id: 'MID', label: 'MID' },
  { id: 'FWD', label: 'ATT' },
];

const PAGE_SIZE = 40;

function ovrTier(ovr: number): string {
  if (ovr >= 85) return 'elite';
  if (ovr >= 78) return 'gold';
  if (ovr >= 70) return 'silver';
  return 'bronze';
}

export function TransfersPage({ career, onBeginNegotiation, onSubmitOffer }: TransfersPageProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('market');
  const [group, setGroup] = useState<GroupFilter>('ALL');
  const [sort, setSort] = useState<SortMode>('rating');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const squad = userPlayers(career);

  // The negotiation modal closes when a deal is agreed (the talks record is removed).
  useEffect(() => {
    if (selectedId && !career.negotiations[selectedId]) setSelectedId(null);
  }, [career, selectedId]);

  const openTalks = (player: Player) => {
    onBeginNegotiation(player.id);
    setSelectedId(player.id);
  };
  const selected = selectedId ? career.players[selectedId] : null;
  const selectedNeg = selectedId ? career.negotiations[selectedId] : undefined;
  const selectedSource: 'market' | 'freeAgent' = selected?.teamId ? 'market' : 'freeAgent';

  const market = useMemo(
    () =>
      Object.values(career.players).filter(
        (p) => p.leagueId === career.leagueId && p.teamId !== null && p.teamId !== career.userTeamId,
      ),
    [career],
  );
  const freeAgents = useMemo(
    () => career.freeAgents.map((id) => career.players[id]).filter((p): p is Player => Boolean(p)),
    [career],
  );

  const pool = tab === 'market' ? market : freeAgents;
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = pool.filter((p) => {
      if (group !== 'ALL' && groupForPosition(p.position) !== group) return false;
      if (q) {
        const hay = `${p.name} ${p.position} ${p.teamId ? teamShortName(p.teamId) : 'free agent'} ${p.nationality}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const out = filtered.slice();
    if (sort === 'rating') out.sort((a, b) => playerOverall(b) - playerOverall(a) || a.name.localeCompare(b.name));
    else if (sort === 'price') {
      out.sort((a, b) => (tab === 'market' ? getAskingPrice(a) - getAskingPrice(b) : playerOverall(b) - playerOverall(a)));
    } else out.sort((a, b) => a.age - b.age || playerOverall(b) - playerOverall(a));
    return out;
  }, [pool, group, sort, query, tab]);

  const switchTab = (next: Tab) => {
    setTab(next);
    setLimit(PAGE_SIZE);
  };

  const shown = visible.slice(0, limit);
  const marketCount = Object.values(career.players).filter(
    (p) => p.leagueId === career.leagueId && p.teamId !== null && p.teamId !== career.userTeamId,
  ).length;

  return (
    <div className="page transfers-page">
      <header className="page-head">
        <div className="page-title">
          <span className="section-kicker">Transfers</span>
          <h1>
            <ArrowLeftRight size={34} /> Transfer market
          </h1>
          <p>Sign players from your league or pick up free agents. Fees come out of your budget, wages out of your weekly room.</p>
        </div>
        <div className="head-chips">
          <span className="chip chip-volt">
            <Wallet size={14} /> Transfer budget <b>{moneyShort(career.finances.transferBudget)}</b>
          </span>
          <span className="chip">
            <Banknote size={14} /> Wage room <b>{moneyShort(wageRoom(career))}</b>/wk
          </span>
          <span className="chip">
            <Users size={14} /> Squad <b>{squad.length}</b>/{MAX_SQUAD}
          </span>
        </div>
      </header>

      <div className="tab-row" role="tablist" aria-label="Transfer lists">
        <button
          role="tab"
          aria-selected={tab === 'market'}
          className={`tab-btn${tab === 'market' ? ' active' : ''}`}
          onClick={() => switchTab('market')}
        >
          <ArrowLeftRight size={16} /> Transfer market <span>{marketCount}</span>
        </button>
        <button
          role="tab"
          aria-selected={tab === 'freeAgent'}
          className={`tab-btn${tab === 'freeAgent' ? ' active' : ''}`}
          onClick={() => switchTab('freeAgent')}
        >
          <Handshake size={16} /> Free agents <span>{freeAgents.length}</span>
        </button>
      </div>

      <div className="toolbar">
        <div className="seg-row" role="group" aria-label="Position filter">
          {GROUPS.map((g) => (
            <button
              key={g.id}
              className={`seg-btn${group === g.id ? ' active' : ''}`}
              onClick={() => {
                setGroup(g.id);
                setLimit(PAGE_SIZE);
              }}
              aria-pressed={group === g.id}
            >
              {g.label}
            </button>
          ))}
        </div>
        <label className="search-box">
          <Search size={15} />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(PAGE_SIZE);
            }}
            placeholder="Search players, clubs, nations"
            aria-label="Search players"
          />
        </label>
        <label className="sort-box">
          <span>Sort</span>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortMode)}
            aria-label="Sort players"
          >
            <option value="rating">Rating</option>
            {tab === 'market' && <option value="price">Fee</option>}
            <option value="age">Age</option>
          </select>
        </label>
      </div>

      {visible.length === 0 ? (
        <p className="panel-empty">No players match this filter.</p>
      ) : (
        <div className="tf-list">
          {shown.map((p) => {
            const ovr = playerOverall(p);
            const club = p.teamId ? CLUB_MAP[p.teamId.split('__')[0]] : null;
            const fee = tab === 'market' ? getAskingPrice(p) : 0;
            const demand = wageDemand(p);
            const talk = career.negotiations[p.id];
            return (
              <article className="tf-row" key={p.id}>
                <div className={`ovr-badge tier-${ovrTier(ovr)}`}>
                  <b>{ovr}</b>
                  <small>{p.position}</small>
                </div>
                <div className="tf-who">
                  <span className="tf-face">
                    <PlayerFace name={p.name} />
                  </span>
                  <div className="tf-name">
                    <strong>{p.name}</strong>
                    <small>
                      {p.age} yrs · {p.nationality} · {p.teamId ? teamShortName(p.teamId) : 'Free agent'}
                    </small>
                    {talk && (
                      <small className={`tf-talk-tag${talk.status === 'collapsed' ? ' is-collapsed' : ''}`}>
                        {talk.status === 'collapsed' ? 'Talks broken down' : `Talks open · tension ${talk.tension}/100`}
                      </small>
                    )}
                  </div>
                </div>
                <div className="tf-club">
                  {club ? (
                    <>
                      <Crest club={club} size={24} />
                      <span>{club.shortName}</span>
                    </>
                  ) : (
                    <span className="tf-free">FA</span>
                  )}
                </div>
                <div className="tf-attrs">
                  <span>PAC <b>{p.attrs.pace}</b></span>
                  <span>SHO <b>{p.attrs.shooting}</b></span>
                  <span>PAS <b>{p.attrs.passing}</b></span>
                  <span>DRI <b>{p.attrs.dribbling}</b></span>
                  <span>DEF <b>{p.attrs.defending}</b></span>
                  <span>PHY <b>{p.attrs.physical}</b></span>
                </div>
                <div className="tf-money">
                  <strong>{tab === 'market' ? moneyShort(fee) : 'Free'}</strong>
                  <small>{moneyShort(demand)}/wk</small>
                </div>
                <button
                  className={`btn btn-primary btn-sm tf-sign${talk ? ' is-open' : ''}`}
                  onClick={() => openTalks(p)}
                >
                  {talk ? (talk.status === 'collapsed' ? 'Reopen talks' : 'Resume talks') : 'Negotiate'}
                </button>
              </article>
            );
          })}
        </div>
      )}

      {visible.length > shown.length && (
        <div className="load-more">
          <button className="btn btn-secondary" onClick={() => setLimit((n) => n + PAGE_SIZE)}>
            Show more players ({visible.length - shown.length} left)
          </button>
        </div>
      )}

      {selected && selectedNeg && (
        <NegotiationModal
          key={`${selected.id}-${selectedNeg.status === 'collapsed' ? 'collapsed' : 'open'}`}
          career={career}
          player={selected}
          source={selectedSource}
          negotiation={selectedNeg}
          onBegin={onBeginNegotiation}
          onSubmit={onSubmitOffer}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  );
}
