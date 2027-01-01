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

const ATTRS: { key: 'pace' | 'shooting' | 'passing' | 'dribbling' | 'defending' | 'physical'; label: string }[] = [
  { key: 'pace', label: 'PAC' },
  { key: 'shooting', label: 'SHO' },
  { key: 'passing', label: 'PAS' },
  { key: 'dribbling', label: 'DRI' },
  { key: 'defending', label: 'DEF' },
  { key: 'physical', label: 'PHY' },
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
  const [pickId, setPickId] = useState<string | null>(null);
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
    setPickId(null);
  };

  const shown = visible.slice(0, limit);
  const marketCount = market.length;
  const picked = (pickId ? visible.find((p) => p.id === pickId) : undefined) ?? visible[0] ?? null;
  const pickedClub = picked?.teamId ? CLUB_MAP[picked.teamId.split('__')[0]] : null;
  const pickedFee = picked ? (tab === 'market' ? getAskingPrice(picked) : 0) : 0;
  const pickedTalk = picked ? career.negotiations[picked.id] : undefined;
  const pickedInterest = picked
    ? !picked.teamId
      ? 'HIGH'
      : pickedFee <= career.finances.transferBudget
        ? 'VERY HIGH'
        : 'MEDIUM'
    : 'LOW';

  return (
    <div className="page transfers-page fc-transfers">
      <header className="fc-tr-top">
        <span className="fc-tr-logo" aria-hidden="true">
          FC<b>27</b>
        </span>
        <nav className="fc-tr-tabs" aria-label="Transfer sections">
          <span>Transfers</span>
          <strong>Lists</strong>
          <button
            className={`fc-tr-tab${tab === 'market' ? ' active' : ''}`}
            onClick={() => switchTab('market')}
            aria-pressed={tab === 'market'}
          >
            Transfer List <em>{marketCount}</em>
          </button>
          <button
            className={`fc-tr-tab${tab === 'freeAgent' ? ' active' : ''}`}
            onClick={() => switchTab('freeAgent')}
            aria-pressed={tab === 'freeAgent'}
          >
            Free Agents <em>{freeAgents.length}</em>
          </button>
          <span>Blocked</span>
        </nav>
        <div className="fc-tr-budget">
          <span>
            <Wallet size={14} /> <b>{moneyShort(career.finances.transferBudget)}</b>
          </span>
          <span>
            <Banknote size={14} /> <b>{moneyShort(wageRoom(career))}</b>/wk
          </span>
          <span>
            <Users size={14} /> <b>{squad.length}</b>/{MAX_SQUAD}
          </span>
        </div>
      </header>

      <div className="fc-tr-tools">
        <span className="fc-tr-tools-title">
          <ArrowLeftRight size={16} /> {tab === 'market' ? 'Transfer market' : 'Free agents'}
        </span>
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
        <label className="fc-tr-search">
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
        <label className="fc-tr-sort">
          <span>Sort</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as SortMode)} aria-label="Sort players">
            <option value="rating">OVR</option>
            {tab === 'market' && <option value="price">Value</option>}
            <option value="age">Age</option>
          </select>
        </label>
      </div>

      <div className="fc-tr-layout">
        <section className="fc-tr-list" aria-label="Player list">
          <div className="fc-tr-list-head" aria-hidden="true">
            <span>Pos</span>
            <span>Team</span>
            <span>Name</span>
            <span>OVR</span>
            <span>Age</span>
            <span>Value</span>
            <span>Status</span>
          </div>

          {visible.length === 0 ? (
            <p className="panel-empty">No players match this filter.</p>
          ) : (
            <div className="fc-tr-rows">
              {shown.map((p) => {
                const ovr = playerOverall(p);
                const club = p.teamId ? CLUB_MAP[p.teamId.split('__')[0]] : null;
                const fee = tab === 'market' ? getAskingPrice(p) : 0;
                const talk = career.negotiations[p.id];
                const isPicked = picked?.id === p.id;
                return (
                  <button
                    type="button"
                    className={`fc-tr-row${isPicked ? ' is-picked' : ''}`}
                    key={p.id}
                    onClick={() => setPickId(p.id)}
                    aria-pressed={isPicked}
                  >
                    <span className="fc-tr-pos">{p.position}</span>
                    <span className="fc-tr-crest">{club ? <Crest club={club} size={26} /> : <i className="fc-tr-fa">FA</i>}</span>
                    <span className="fc-tr-face">
                      <PlayerFace name={p.name} />
                    </span>
                    <span className="fc-tr-name">{p.name}</span>
                    <span className="fc-tr-ovr">{ovr}</span>
                    <span className="fc-tr-age">{p.age}</span>
                    <span className="fc-tr-val">{tab === 'market' ? moneyShort(fee) : 'Free'}</span>
                    <span className={`fc-tr-status${talk ? (talk.status === 'collapsed' ? ' is-broken' : ' is-open') : ''}`}>
                      {talk ? (talk.status === 'collapsed' ? 'Off' : 'Talks') : isPicked ? '!' : '•'}
                    </span>
                  </button>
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
        </section>

        {picked && (
          <aside className="fc-tr-showcase" aria-label={`Selected player: ${picked.name}`}>
            <div className="fc-tr-stage">
              <div className="fc-tr-art">
                <PlayerFace name={picked.name} />
              </div>
              <div className="fc-tr-art-fade" aria-hidden="true" />
              <div className="fc-tr-interest">
                <span>Player Interest</span>
                <strong className={`is-${pickedInterest === 'VERY HIGH' ? 'high' : pickedInterest === 'HIGH' ? 'mid' : 'low'}`}>
                  {pickedInterest}
                </strong>
              </div>
            </div>

            <div className="fc-tr-id">
              <span className={`fc-tr-id-ovr tier-${ovrTier(playerOverall(picked))}`}>
                <b>{playerOverall(picked)}</b>
              </span>
              <div className="fc-tr-id-text">
                <span className="fc-tr-id-pos">
                  {picked.position} · {picked.nationality}
                </span>
                <h2>{picked.name}</h2>
                <p>
                  {pickedClub ? (
                    <>
                      <Crest club={pickedClub} size={16} /> {pickedClub.shortName}
                    </>
                  ) : (
                    'Free agent'
                  )}{' '}
                  · {picked.age} yrs · {picked.contractYears}y contract
                </p>
              </div>
            </div>

            <div className="fc-tr-facts">
              <div>
                <span>Age</span>
                <b>{picked.age}</b>
              </div>
              <div>
                <span>Value</span>
                <b>{tab === 'market' ? moneyShort(pickedFee) : 'Free'}</b>
              </div>
              <div>
                <span>Weekly Wage</span>
                <b>{moneyShort(wageDemand(picked))}</b>
              </div>
              <div>
                <span>Contract</span>
                <b>{picked.contractYears} yrs</b>
              </div>
            </div>

            <div className="fc-tr-attrs">
              {ATTRS.map((a) => (
                <div key={a.key}>
                  <span>{a.label}</span>
                  <b>{picked.attrs[a.key]}</b>
                </div>
              ))}
            </div>

            <div className="fc-tr-actions">
              {pickedTalk && (
                <span className={`fc-tr-talk-note${pickedTalk.status === 'collapsed' ? ' is-broken' : ''}`}>
                  {pickedTalk.status === 'collapsed' ? 'Talks broken down' : `Talks open · tension ${pickedTalk.tension}/100`}
                </span>
              )}
              <button
                className={`btn btn-primary fc-tr-sign${pickedTalk ? ' is-open' : ''}`}
                onClick={() => openTalks(picked)}
              >
                <Handshake size={17} />
                {pickedTalk ? (pickedTalk.status === 'collapsed' ? 'Reopen talks' : 'Resume talks') : 'Negotiate'}
              </button>
            </div>
          </aside>
        )}
      </div>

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
