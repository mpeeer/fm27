import { useMemo, useState } from 'react';
import { ArrowDownUp, Search, Star, Users } from 'lucide-react';
import { groupForPosition } from '../game/data';
import { wageRoom, wageSpend, userPlayers } from '../game/career';
import { moneyShort, pct, wageText } from '../game/format';
import { marketValue, playerOverall, teamName } from '../game/player';
import type { Career, EngineResult, Player } from '../game/types';
import { Avatar, FormPill, MoraleMeter, OverallBadge, PosBadge } from '../components/PlayerVisuals';
import { PlayerDrawer } from '../components/PlayerDrawer';

type PosFilter = 'ALL' | 'GK' | 'DEF' | 'MID' | 'ATT';
type SortKey = 'rating' | 'position' | 'age' | 'value' | 'wage' | 'form';

const POS_ORDER: Record<string, number> = {
  GK: 0, CB: 1, RB: 2, LB: 3, RWB: 4, LWB: 5, DM: 6, CM: 7, AM: 8, RW: 9, LW: 10, ST: 11,
};

interface SquadPageProps {
  view: 'all' | 'shortlist' | 'expiring';
  career: Career;
  onRenew: (id: string) => EngineResult;
  onSell: (id: string) => EngineResult;
  onCaptain: (id: string) => void;
  onShortlist: (id: string) => void;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function SquadPage({ view, career, onRenew, onSell, onCaptain, onShortlist, notify }: SquadPageProps) {
  const [query, setQuery] = useState('');
  const [posFilter, setPosFilter] = useState<PosFilter>('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('rating');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const squad = userPlayers(career);
  const spend = wageSpend(career);
  const room = wageRoom(career);
  const avgRating = squad.length ? squad.reduce((s, p) => s + playerOverall(p), 0) / squad.length : 0;
  const avgAge = squad.length ? squad.reduce((s, p) => s + p.age, 0) / squad.length : 0;
  const pool = useMemo(() => {
    if (view === 'shortlist') return squad.filter((p) => career.shortlist.includes(p.id));
    if (view === 'expiring') return squad.filter((p) => p.contractYears <= 2);
    return squad;
  }, [squad, view, career.shortlist]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = pool.filter((p) => {
      const groupOk = posFilter === 'ALL' || groupForPosition(p.position) === posFilter;
      const queryOk = !q || p.name.toLowerCase().includes(q) || p.position.toLowerCase().includes(q) || p.nationality.toLowerCase().includes(q);
      return groupOk && queryOk;
    });
    const sorted = list.slice().sort((a, b) => {
      switch (sortKey) {
        case 'position':
          return (POS_ORDER[a.position] ?? 99) - (POS_ORDER[b.position] ?? 99) || playerOverall(b) - playerOverall(a);
        case 'age':
          return a.age - b.age || playerOverall(b) - playerOverall(a);
        case 'value':
          return marketValue(b) - marketValue(a);
        case 'wage':
          return b.wage - a.wage;
        case 'form':
          return b.form - a.form;
        default:
          return playerOverall(b) - playerOverall(a) || a.name.localeCompare(b.name);
      }
    });
    return sorted;
  }, [pool, query, posFilter, sortKey]);

  const counts: Record<PosFilter, number> = {
    ALL: pool.length,
    GK: pool.filter((p) => groupForPosition(p.position) === 'GK').length,
    DEF: pool.filter((p) => groupForPosition(p.position) === 'DEF').length,
    MID: pool.filter((p) => groupForPosition(p.position) === 'MID').length,
    ATT: pool.filter((p) => groupForPosition(p.position) === 'ATT').length,
  };

  const headCopy =
    view === 'shortlist'
      ? {
          eyebrow: 'Squad · Shortlist',
          title: 'Shortlist',
          sub: `Players you are tracking · ${pool.length} ${pool.length === 1 ? 'player' : 'players'}`,
        }
      : view === 'expiring'
        ? {
            eyebrow: 'Squad · Contracts',
            title: 'Expiring deals',
            sub: `Two years or fewer left on the deal · ${pool.length} ${pool.length === 1 ? 'player' : 'players'}`,
          }
        : {
            eyebrow: 'Squad · First team',
            title: 'First-team squad',
            sub: `${teamName(career.userTeamId)} · ${squad.length} registered players`,
          };
  const emptyTitle =
    filtered.length === 0 && pool.length === 0
      ? view === 'shortlist'
        ? 'No players on the shortlist yet'
        : view === 'expiring'
          ? 'No contracts expiring within two years'
          : 'No players match those filters'
      : 'No players match those filters';
  const emptyBody =
    filtered.length === 0 && pool.length === 0
      ? view === 'shortlist'
        ? 'Use the star button on any squad row or in the transfer market to track a player here.'
        : view === 'expiring'
          ? 'Every player in the squad has at least three years left on their deal.'
          : 'Try another position group or clear the search.'
      : 'Try another position group or clear the search.';

  const clearFilters = () => {
    setQuery('');
    setPosFilter('ALL');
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
          <span>Squad rating</span>
          <strong>{avgRating.toFixed(1)}</strong>
          <small>Average player overall</small>
        </div>
        <div className="stat-strip-item">
          <span>Average age</span>
          <strong>{avgAge.toFixed(1)}</strong>
          <small>{squad.filter((p) => p.age <= 21).length} players aged 21 or under</small>
        </div>
        <div className="stat-strip-item">
          <span>Weekly wage bill</span>
          <strong>{moneyShort(spend)}</strong>
          <small>{pct((spend / Math.max(1, career.finances.wageBudget)) * 100)} of {moneyShort(career.finances.wageBudget)} budget</small>
        </div>
        <div className="stat-strip-item">
          <span>Wage room</span>
          <strong className={room < 0 ? 'text-danger' : ''}>{moneyShort(room)}</strong>
          <small>Available per week</small>
        </div>
      </div>

      <section className="panel squad-panel">
        <div className="table-controls">
          <div className="search-box">
            <Search size={16} />
            <input
              type="search"
              placeholder="Search players, positions or nations"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search squad"
            />
          </div>
          <div className="filter-pills" role="group" aria-label="Filter by position">
            {(['ALL', 'GK', 'DEF', 'MID', 'ATT'] as PosFilter[]).map((f) => (
              <button
                key={f}
                className={`filter-pill ${posFilter === f ? 'active' : ''}`}
                onClick={() => setPosFilter(f)}
              >
                {f === 'ALL' ? 'All' : f === 'GK' ? 'Goalkeepers' : f === 'DEF' ? 'Defenders' : f === 'MID' ? 'Midfielders' : 'Attackers'}
                <span>{counts[f]}</span>
              </button>
            ))}
          </div>
          <label className="sort-control">
            <ArrowDownUp size={15} />
            <span className="sr-only">Sort squad</span>
            <select value={sortKey} onChange={(e) => setSortKey(e.target.value as SortKey)} aria-label="Sort squad">
              <option value="rating">Overall rating</option>
              <option value="position">Position</option>
              <option value="form">Form</option>
              <option value="age">Age</option>
              <option value="value">Market value</option>
              <option value="wage">Wage</option>
            </select>
          </label>
        </div>

        <div className="table-wrap">
          {filtered.length === 0 ? (
            <div className="empty-state">
              {view === 'shortlist' ? <Star size={28} /> : <Users size={28} />}
              <h3>{emptyTitle}</h3>
              <p>{emptyBody}</p>
              {(pool.length > 0 || query.trim() !== '' || posFilter !== 'ALL') && (
                <button className="btn btn-secondary btn-sm" onClick={clearFilters}>Clear filters</button>
              )}
            </div>
          ) : (
            <table className="data-table squad-table">
              <thead>
                <tr>
                  <th>Player</th>
                  <th>Pos</th>
                  <th className="hide-md">Age</th>
                  <th>OVR</th>
                  <th>Form</th>
                  <th className="hide-lg">Morale</th>
                  <th className="hide-sm">Value</th>
                  <th>Contract</th>
                  <th aria-label="Shortlist" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <SquadRow
                    key={p.id}
                    player={p}
                    isCaptain={career.captainId === p.id}
                    shortlisted={career.shortlist.includes(p.id)}
                    onOpen={() => setSelectedId(p.id)}
                    onShortlist={() => {
                      onShortlist(p.id);
                      notify(career.shortlist.includes(p.id) ? `${p.name} removed from shortlist.` : `${p.name} added to shortlist.`, 'info');
                    }}
                  />
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="table-caption">
          Click a player to open the full profile, renew a contract, change captain or listen to offers.
        </div>
      </section>

      {selectedId && career.players[selectedId] && (
        <PlayerDrawer
          career={career}
          playerId={selectedId}
          onClose={() => setSelectedId(null)}
          onRenew={onRenew}
          onSell={onSell}
          onCaptain={onCaptain}
          onShortlist={onShortlist}
          notify={notify}
        />
      )}
    </>
  );
}

function SquadRow({
  player,
  isCaptain,
  shortlisted,
  onOpen,
  onShortlist,
}: {
  player: Player;
  isCaptain: boolean;
  shortlisted: boolean;
  onOpen: () => void;
  onShortlist: () => void;
}) {
  const ovr = playerOverall(player);
  return (
    <tr
      className="clickable-row"
      onClick={onOpen}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
    >
      <td>
        <div className="player-cell">
          <Avatar name={player.name} size={36} />
          <div>
            <div className="player-cell-name">
              {player.name}
              {isCaptain && <span className="captain-badge" title="Club captain">C</span>}
              {player.isAcademy && <span className="tag tag-academy">Academy</span>}
            </div>
            <span className="player-cell-sub">No. {player.number} · {player.nationality}</span>
          </div>
        </div>
      </td>
      <td><PosBadge pos={player.position} /></td>
      <td className="hide-md">{player.age}</td>
      <td><OverallBadge value={ovr} size="sm" /></td>
      <td><FormPill form={player.form} /></td>
      <td className="hide-lg"><MoraleMeter morale={player.morale} /></td>
      <td className="hide-sm"><strong>{moneyShort(marketValue(player))}</strong></td>
      <td>
        <span className={`contract-chip ${player.contractYears <= 1 ? 'expiring' : ''}`}>
          {player.contractYears} {player.contractYears === 1 ? 'yr' : 'yrs'}
        </span>
        <span className="wage-sub">{wageText(player.wage)}</span>
      </td>
      <td>
        <button
          className={`star-btn ${shortlisted ? 'on' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            onShortlist();
          }}
          aria-label={shortlisted ? `Remove ${player.name} from shortlist` : `Add ${player.name} to shortlist`}
          title={shortlisted ? 'Remove from shortlist' : 'Add to shortlist'}
        >
          <Star size={16} fill={shortlisted ? 'currentColor' : 'none'} />
        </button>
      </td>
    </tr>
  );
}
