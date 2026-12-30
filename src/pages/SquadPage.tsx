import { useMemo, useState } from 'react';
import { Banknote, Search, TrendingUp, Users } from 'lucide-react';
import { MAX_SQUAD, groupForPosition } from '../game/data';
import { getClub, getSaleOffer, userPlayers, wageRoom, wageSpend } from '../game/career';
import { ATTR_KEYS, ATTR_LABELS, playerOverall } from '../game/player';
import { moneyShort } from '../game/format';
import type { AttrKey, Career, Player } from '../game/types';
import { Crest } from '../components/Crest';

interface SquadPageProps {
  career: Career;
  onSell: (playerId: string) => void;
}

type GroupFilter = 'ALL' | 'GK' | 'DEF' | 'MID' | 'FWD';
type SortMode = 'rating' | 'position' | 'wage' | 'age';

const GROUPS: { id: GroupFilter; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'GK', label: 'GK' },
  { id: 'DEF', label: 'DEF' },
  { id: 'MID', label: 'MID' },
  { id: 'FWD', label: 'ATT' },
];

const ATTR_SHORT: Record<AttrKey, string> = {
  pace: 'PAC',
  shooting: 'SHO',
  passing: 'PAS',
  dribbling: 'DRI',
  defending: 'DEF',
  physical: 'PHY',
};

const POS_ORDER = ['GK', 'RB', 'LB', 'CB', 'RWB', 'LWB', 'DM', 'CM', 'AM', 'RW', 'LW', 'ST'];

function ovrTier(ovr: number): string {
  if (ovr >= 85) return 'elite';
  if (ovr >= 78) return 'gold';
  if (ovr >= 70) return 'silver';
  return 'bronze';
}

function sortPlayers(list: Player[], mode: SortMode): Player[] {
  const out = list.slice();
  if (mode === 'rating') out.sort((a, b) => playerOverall(b) - playerOverall(a) || a.name.localeCompare(b.name));
  else if (mode === 'position') out.sort((a, b) => POS_ORDER.indexOf(a.position) - POS_ORDER.indexOf(b.position) || playerOverall(b) - playerOverall(a));
  else if (mode === 'wage') out.sort((a, b) => b.wage - a.wage);
  else out.sort((a, b) => a.age - b.age || playerOverall(b) - playerOverall(a));
  return out;
}

export function SquadPage({ career, onSell }: SquadPageProps) {
  const [group, setGroup] = useState<GroupFilter>('ALL');
  const [sort, setSort] = useState<SortMode>('rating');
  const [query, setQuery] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const club = getClub(career);
  const squad = useMemo(() => userPlayers(career), [career]);
  const rating = squad.length ? Math.round(squad.reduce((sum, p) => sum + playerOverall(p), 0) / squad.length) : 0;
  const avgAge = squad.length ? (squad.reduce((sum, p) => sum + p.age, 0) / squad.length).toFixed(1) : '0';
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = squad.filter((p) => {
      if (group !== 'ALL' && groupForPosition(p.position) !== group) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.position.toLowerCase().includes(q)) return false;
      return true;
    });
    return sortPlayers(filtered, sort);
  }, [squad, group, sort, query]);

  return (
    <div className="page squad-page">
      <header className="page-head">
        <div className="page-title">
          <span className="section-kicker">Squad</span>
          <h1>
            <Crest club={club} size={40} /> {club.shortName}
          </h1>
          <p>
            The {String(career.seasonYear).slice(2)}/{String(career.seasonYear + 1).slice(2)} squad. Sell players to raise
            transfer funds and make room for new signings.
          </p>
        </div>
        <div className="head-chips">
          <span className="chip">
            <Users size={14} /> Squad <b>{squad.length}</b>/{MAX_SQUAD}
          </span>
          <span className="chip">
            <TrendingUp size={14} /> Rating <b>{rating}</b>
          </span>
          <span className="chip">
            <Banknote size={14} /> Wages <b>{moneyShort(wageSpend(career))}</b>/wk
          </span>
          <span className="chip chip-dim">Avg age {avgAge}</span>
          <span className="chip chip-dim">Wage room {moneyShort(wageRoom(career))}/wk</span>
        </div>
      </header>

      <div className="toolbar">
        <div className="seg-row" role="group" aria-label="Position filter">
          {GROUPS.map((g) => (
            <button
              key={g.id}
              className={`seg-btn${group === g.id ? ' active' : ''}`}
              onClick={() => setGroup(g.id)}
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
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search players"
            aria-label="Search players"
          />
        </label>
        <label className="sort-box">
          <span>Sort</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as SortMode)} aria-label="Sort players">
            <option value="rating">Rating</option>
            <option value="position">Position</option>
            <option value="wage">Wage</option>
            <option value="age">Age</option>
          </select>
        </label>
      </div>

      {visible.length === 0 ? (
        <p className="panel-empty">No players match this filter.</p>
      ) : (
        <div className="squad-grid">
          {visible.map((p) => {
            const ovr = playerOverall(p);
            const offer = getSaleOffer(p);
            return (
              <article className="player-card" key={p.id}>
                <div className="pc-top">
                  <div className={`pc-rating tier-${ovrTier(ovr)}`}>
                    <b>{ovr}</b>
                    <span>{p.position}</span>
                  </div>
                  <div className="pc-id">
                    <strong>{p.name}</strong>
                    <small>
                      #{p.number} · {p.age} yrs · {p.nationality}
                    </small>
                  </div>
                </div>
                <div className="pc-attrs">
                  {ATTR_KEYS.map((k) => (
                    <div className="pc-attr" key={k} title={ATTR_LABELS[k]}>
                      <span>{ATTR_SHORT[k]}</span>
                      <b>{p.attrs[k]}</b>
                      <i>
                        <em style={{ width: `${p.attrs[k]}%` }} />
                      </i>
                    </div>
                  ))}
                </div>
                <div className="pc-foot">
                  <span className="pc-meta">
                    {moneyShort(p.wage)}/wk · {p.contractYears}y left
                  </span>
                  <button
                    className={`pc-sell${confirmId === p.id ? ' is-confirm' : ''}`}
                    onClick={() => {
                      if (confirmId === p.id) {
                        onSell(p.id);
                        setConfirmId(null);
                      } else {
                        setConfirmId(p.id);
                      }
                    }}
                    title={
                      confirmId === p.id
                        ? `Click again to confirm selling ${p.name}`
                        : `Sell ${p.name} for ${moneyShort(offer)}`
                    }
                  >
                    {confirmId === p.id ? 'Confirm sale' : `Sell ${moneyShort(offer)}`}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
