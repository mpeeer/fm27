import { useEffect, useState } from 'react';
import { CircleAlert, Info, Search, UserPlus, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ClubCrest } from '@/components/ClubCrest';
import { PlayerFace } from '@/components/PlayerFace';
import { PageHeader } from '@/components/Shared';
import {
  POS_LABEL, POS_ORDER, SQUAD_CAP, TEAM_BY_ID, buyPlayer, formatMoney, formatValue, formatWage, getPlayer, getSquad,
  leagueTeams, listMarket, teamName, wageBill,
} from '../../js/career.js';

const PAGE_SIZE = 40;

export function TransfersPage({ career, onChanged }: { career: any; onChanged: () => void }) {
  const [query, setQuery] = useState('');
  const [pos, setPos] = useState('ALL');
  const [sort, setSort] = useState('rating');
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [signId, setSignId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const club = TEAM_BY_ID[career.clubId];
  const otherClubs = Math.max(1, leagueTeams(career.leagueId).length - 1);
  const squad = getSquad(career, career.clubId);
  const market = listMarket(career, { pos, query, sort });
  const shown = market.slice(0, visible);
  const signPlayer = signId ? getPlayer(career, signId) : null;

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [query, pos, sort]);

  const openSign = (id: string) => {
    setError(null);
    setSignId(id);
  };

  const confirmSign = () => {
    if (!signPlayer) return;
    try {
      const sellerId = signPlayer.teamId;
      const sellerName = sellerId && sellerId !== career.clubId ? teamName(sellerId) : club.name;
      const res = buyPlayer(career, signPlayer.id);
      toast.success(`${res.player.name} signs from ${sellerName} for ${formatValue(res.fee)}.`);
      setError(null);
      setSignId(null);
      onChanged();
    } catch (err: any) {
      setError(err?.message || 'The transfer could not be completed.');
    }
  };

  const clubOfSign = signPlayer && signId
    ? (signPlayer.teamId && signPlayer.teamId !== career.clubId ? TEAM_BY_ID[signPlayer.teamId] : null)
    : null;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Transfer market"
        lead="Scout and sign players from the other clubs in your league. Fees are paid from your transfer budget; new signings join the bench and can be promoted in the Squad tab."
      >
        <span className="chip chip-outline">
          <ClubCrest team={club} size="xs" />
          {club.name}
        </span>
        <span className="chip chip-ink">
          <Wallet />
          {formatMoney(career.budget)}
        </span>
      </PageHeader>

      <section className="panel grid grid-cols-1 overflow-hidden sm:grid-cols-3" aria-label="Transfer summary">
        <div className="border-b border-ink/15 p-4 sm:border-b-0 sm:p-5">
          <div className="label">Available budget</div>
          <div className="num mt-1.5 text-[2.2rem]">{formatMoney(career.budget)}</div>
          <div className="mt-1 text-[0.8rem] text-ink-soft">Paid from the club transfer fund</div>
        </div>
        <div className="border-b border-ink/15 p-4 sm:border-b-0 sm:border-l sm:p-5">
          <div className="label">Squad size</div>
          <div className="num mt-1.5 flex items-baseline gap-2 text-[2.2rem]">
            {squad.length}<span className="font-sans text-[0.8rem] font-semibold text-ink-soft">of {SQUAD_CAP} players</span>
          </div>
          <div className="mt-1 text-[0.8rem] text-ink-soft">Wage bill {formatWage(wageBill(career))}</div>
        </div>
        <div className="border-ink/15 p-4 sm:border-l sm:p-5">
          <div className="label">Players scouted</div>
          <div className="num mt-1.5 text-[2.2rem]">{market.length}</div>
          <div className="mt-1 text-[0.8rem] text-ink-soft">Across {otherClubs} other clubs in your league</div>
        </div>
      </section>

      <section className="panel overflow-hidden" aria-label="Scout players">
        <div className="px-4 pb-3 pt-4 sm:px-5 sm:pt-5">
          <div className="label">Scout players</div>
          <h2 className="display mt-0.5 text-[1.65rem]">Market</h2>
        </div>

        <div className="grid gap-3 border-t-[1.5px] border-ink bg-paper px-4 py-4 sm:grid-cols-[minmax(0,1fr)_160px_190px] sm:px-5">
          <div>
            <label htmlFor="market-search" className="label block">Search</label>
            <div className="relative mt-1.5">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint" />
              <input
                id="market-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Player or club name"
                className="paper-input paper-input-search w-full"
                autoComplete="off"
              />
            </div>
          </div>
          <div>
            <label htmlFor="market-pos" className="label block">Position</label>
            <Select value={pos} onValueChange={setPos}>
              <SelectTrigger id="market-pos" className="paper-input mt-1.5 w-full">
                <SelectValue placeholder="All positions" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="ALL">All positions</SelectItem>
                  {POS_ORDER.map((p) => (
                    <SelectItem key={p} value={p}>{POS_LABEL[p]}s</SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
          <div>
            <label htmlFor="market-sort" className="label block">Sort by</label>
            <Select value={sort} onValueChange={setSort}>
              <SelectTrigger id="market-sort" className="paper-input mt-1.5 w-full">
                <SelectValue placeholder="Rating" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="rating">Rating: high to low</SelectItem>
                  <SelectItem value="potential">Potential: high to low</SelectItem>
                  <SelectItem value="valueAsc">Fee: low to high</SelectItem>
                  <SelectItem value="valueDesc">Fee: high to low</SelectItem>
                  <SelectItem value="age">Age: youngest first</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
        </div>

        {shown.length ? (
          <>
            <div className="scroll-thin overflow-x-auto border-t border-ink/15">
              <table className="data-table min-w-[700px]">
                <thead>
                  <tr>
                    <th className="pl-4 sm:pl-5">Player</th>
                    <th className="w-16 c">Pos</th>
                    <th className="hidden w-12 c sm:table-cell">Age</th>
                    <th className="w-14 c">OVR</th>
                    <th className="hidden w-14 c md:table-cell">POT</th>
                    <th className="w-24 r">Fee</th>
                    <th className="w-28 r pr-4 sm:pr-5">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((p: any) => {
                    const t = TEAM_BY_ID[p.teamId];
                    const afford = p.fee <= career.budget + 1e-9;
                    return (
                      <tr key={p.id} className="row-pick">
                        <td className="py-2 pl-4 sm:pl-5">
                          <button type="button" className="flex min-w-0 items-center gap-2.5 text-left" onClick={() => openSign(p.id)}>
                            <PlayerFace name={p.name} face={p.face} size="sm" />
                            <ClubCrest team={t} size="sm" />
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold text-ink">{p.name}</span>
                              <span className="mt-0.5 block truncate text-[0.72rem] text-ink-soft">{t.name}, age {p.age}</span>
                            </span>
                          </button>
                        </td>
                        <td className="c">
                          <span className={cn('pos-chip', `pos-${p.pos}`)}>{p.pos}</span>
                        </td>
                        <td className="hidden c tabular text-ink-soft sm:table-cell">{p.age}</td>
                        <td className="c"><span className={cn('ovr', p.rating < 72 && 'low')}>{p.rating}</span></td>
                        <td className="hidden c num text-[1.1rem] text-ink-soft md:table-cell">{p.potential}</td>
                        <td className={cn('r num whitespace-nowrap text-[1.15rem]', !afford && 'text-red')}>{formatValue(p.fee)}</td>
                        <td className="r py-2 pr-4 sm:pr-5">
                          <button
                            type="button"
                            className={cn('btn btn-sm', afford ? 'btn-ink' : 'btn-outline')}
                            disabled={!afford}
                            title={afford ? `Sign ${p.name}` : 'Not enough budget'}
                            onClick={() => openSign(p.id)}
                          >
                            <UserPlus />
                            Sign
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col items-stretch gap-3 border-t-[1.5px] border-ink bg-paper px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <span className="text-[0.8rem] text-ink-soft">
                Showing {shown.length} of {market.length} player{market.length === 1 ? '' : 's'}
              </span>
              {visible < market.length ? (
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                  Load more players
                </button>
              ) : null}
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center gap-1.5 border-t border-ink/15 px-4 py-12 text-center">
            <Search className="size-5 text-ink-faint" />
            <p className="display text-[1.5rem]">No players match your scouting filters</p>
            <p className="text-[0.82rem] text-ink-soft">Try another position, sort or search term.</p>
            <button
              type="button"
              className="btn btn-outline btn-sm mt-2"
              onClick={() => { setQuery(''); setPos('ALL'); setSort('rating'); }}
            >
              Clear filters
            </button>
          </div>
        )}
      </section>

      <div className="panel-quiet flex items-start gap-3 p-4 text-[0.82rem] leading-relaxed text-ink-soft">
        <Info className="mt-0.5 size-4 shrink-0 text-ink-soft" />
        <p>
          Want to sell? Open the <b className="font-semibold text-ink">Squad</b> tab and choose a player.
          Selling pays 85% of market value. Squad lists follow public 2026/27 records; ratings, fees and wages are
          game estimates. Real crests appear for identification only, and photo credits are on the Licensing tab.
        </p>
      </div>

      {/* ---------- Signing confirmation ---------- */}
      <Dialog open={!!signPlayer} onOpenChange={(open) => { if (!open) { setSignId(null); setError(null); } }}>
        <DialogContent className="paper-dialog sm:max-w-md">
          {signPlayer ? (
            <>
              <DialogHeader>
                <span className="label">Transfer offer</span>
                <DialogTitle className="display text-[2rem] leading-none">Sign {signPlayer.name}</DialogTitle>
                <DialogDescription className="text-[0.86rem] leading-relaxed text-ink-soft">
                  {signPlayer.nationality ? `${signPlayer.nationality} ` : ''}{signPlayer.age}-year-old {POS_LABEL[signPlayer.pos]?.toLowerCase()} from {clubOfSign ? clubOfSign.name : 'the market'}.
                  {signPlayer.starter ? ' They are a starter at their club, so that club will promote a replacement.' : ''}
                </DialogDescription>
              </DialogHeader>

              <div className="flex items-center gap-3 rounded-[12px] bg-paper p-3">
                <PlayerFace name={signPlayer.name} face={signPlayer.face} size="md" />
                {clubOfSign ? <ClubCrest team={clubOfSign} size="sm" /> : null}
                <div className="min-w-0 flex-1">
                  <div className="display truncate text-[1.35rem] leading-none">{signPlayer.name}</div>
                  <div className="mt-1.5 text-[0.76rem] text-ink-soft">
                    {POS_LABEL[signPlayer.pos]}, age {signPlayer.age}, potential {signPlayer.potential}
                  </div>
                </div>
                <span className="ovr shrink-0">{signPlayer.rating}</span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="well px-2 py-2.5">
                  <div className="label">Fee</div>
                  <div className="num mt-1 text-[1.3rem]">{formatValue(signPlayer.value)}</div>
                </div>
                <div className="well px-2 py-2.5">
                  <div className="label">Budget now</div>
                  <div className="num mt-1 text-[1.3rem]">{formatMoney(career.budget)}</div>
                </div>
                <div className="well px-2 py-2.5">
                  <div className="label">After signing</div>
                  <div className={cn('num mt-1 text-[1.3rem]', signPlayer.value > career.budget && 'text-red')}>
                    {formatMoney(Math.max(0, career.budget - signPlayer.value))}
                  </div>
                </div>
              </div>

              <p className="text-[0.8rem] leading-relaxed text-ink-soft">
                Wage {formatWage(signPlayer.wage)}. The player joins as a substitute; promote them into the XI from the Squad tab.
              </p>

              {error ? (
                <div className="flex items-start gap-2.5 rounded-[10px] border-[1.5px] border-red bg-paper p-3 text-[0.84rem] text-red" role="alert">
                  <CircleAlert className="mt-0.5 size-4 shrink-0" />
                  <div>
                    <div className="font-semibold">Transfer failed</div>
                    <div className="mt-0.5 text-ink">{error}</div>
                  </div>
                </div>
              ) : null}

              <DialogFooter>
                <button type="button" className="btn btn-quiet" onClick={() => { setSignId(null); setError(null); }}>Cancel</button>
                <button type="button" className="btn btn-ink" onClick={confirmSign}>
                  <UserPlus />
                  Confirm signing
                </button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
