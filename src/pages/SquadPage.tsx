import { useRef, useState } from 'react';
import { ArrowUpRight, ChevronRight, CircleDollarSign, Info, Star } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ClubCrest } from '@/components/ClubCrest';
import { PlayerFace } from '@/components/PlayerFace';
import { PageHeader } from '@/components/Shared';
import { faceFor } from '../../js/credits.js';
import {
  POS_LABEL, ROLE_GROUP, ROLE_LABEL, TEAM_BY_ID, formatMoney, formatValue, formatWage, getBench, getPlayer,
  getStarters, sellPlayer, sellValue, squadRating, swapWithStarter, wageBill,
} from '../../js/career.js';

type Modal = null | { type: 'detail' | 'swap' | 'sell'; id: string };

const GROUPS: [string, string][] = [['GK', 'Goalkeeper'], ['DEF', 'Defence'], ['MID', 'Midfield'], ['FWD', 'Attack']];

function Meter({ label, value, display }: { label: string; value: number; display: string }) {
  return (
    <div>
      <div className="flex items-baseline justify-between text-[0.82rem]">
        <span className="text-ink-soft">{label}</span>
        <span className="num text-[1.05rem]">{display}</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-paper-3">
        <div className="h-full rounded-full bg-ink" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      </div>
    </div>
  );
}

export function SquadPage({ career, onChanged }: { career: any; onChanged: () => void }) {
  const [modal, setModal] = useState<Modal>(null);
  const [faceFailed, setFaceFailed] = useState<string | null>(null);
  const sellDone = useRef(false);
  const club = TEAM_BY_ID[career.clubId];
  const starters = getStarters(career, career.clubId);
  const bench = getBench(career, career.clubId);
  const squad = career.players.filter((p: any) => p.teamId === career.clubId);
  const avg = Math.round(squadRating(career, career.clubId));
  const captain = [...starters].filter((p: any) => p.pos !== 'GK').sort((a: any, b: any) => b.rating - a.rating)[0];
  const bestValue = [...squad].sort((a: any, b: any) => b.value - a.value)[0];

  const detail = modal?.type === 'detail' ? getPlayer(career, modal.id) : null;
  const swapPlayer = modal?.type === 'swap' ? getPlayer(career, modal.id) : null;
  const sellTarget = modal?.type === 'sell' ? getPlayer(career, modal.id) : null;
  const detailCredit = detail ? faceFor(detail.name) : null;
  // Show the photo credit only while the photo itself is on screen.
  const showCredit = !!(detailCredit && detail.face && faceFailed !== detail.face);

  const roleCode = (p: any) => (p.starter ? p.slot : p.pos);
  const groupOf = (p: any) => (p.starter ? ROLE_GROUP[p.slot] : p.pos);
  const roleName = (p: any) => (p.starter ? ROLE_LABEL[p.slot] : POS_LABEL[p.pos]);

  const swapOptions = swapPlayer
    ? starters.filter((s: any) => (swapPlayer.pos === 'GK' ? s.slot === 'GK' : s.slot !== 'GK'))
    : [];

  const doSwap = (starterId: string) => {
    if (!swapPlayer) return;
    const target = getPlayer(career, starterId);
    try {
      swapWithStarter(career, swapPlayer.id, starterId);
      toast.success(`${swapPlayer.name} replaces ${target?.name || 'the starter'} in the XI.`);
      onChanged();
      setModal(null);
    } catch (err: any) {
      toast.error(err?.message || 'That swap is not allowed.');
    }
  };

  const doSell = () => {
    if (!sellTarget) return;
    try {
      const res = sellPlayer(career, sellTarget.id);
      toast.success(`${res.player.name} sold for ${formatValue(res.fee)}.`);
      onChanged();
      sellDone.current = true;
      setModal(null);
    } catch (err: any) {
      toast.error(err?.message || 'The player could not be sold.');
    }
  };

  const PlayerRow = ({ p, isStarter }: { p: any; isStarter: boolean }) => {
    const group = groupOf(p);
    const isCaptain = isStarter && captain && p.id === captain.id;
    return (
      <button
        type="button"
        onClick={() => setModal({ type: 'detail', id: p.id })}
        className="row-pick flex w-full items-center gap-2.5 border-b border-ink/10 px-3 py-2.5 text-left last:border-b-0 sm:gap-3 sm:px-4"
      >
        <span className="num w-7 shrink-0 text-right text-[1.25rem] leading-none text-ink-soft">
          {p.number}
        </span>
        <PlayerFace name={p.name} face={p.face} size="sm" />
        <span className={cn('pos-chip shrink-0', `pos-${group}`)} title={roleName(p)}>
          {roleCode(p)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-sm font-semibold text-ink">{p.name}</span>
            {isCaptain ? (
              <span className="inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] bg-ink text-[10px] font-bold text-paper-2" title="Captain">C</span>
            ) : null}
          </span>
          <span className="mt-0.5 flex items-center gap-2 text-[11px] text-ink-soft">
            {isStarter ? (
              <>
                <span className="truncate">{roleName(p)}</span>
                <span className="hidden h-3 w-px bg-ink/20 sm:inline-block" aria-hidden="true" />
              </>
            ) : null}
            <span className="shrink-0">Age {p.age}</span>
            {p.nationality ? (
              <>
                <span className="hidden h-3 w-px bg-ink/20 md:inline-block" aria-hidden="true" />
                <span className="hidden shrink-0 md:inline">{p.nationality}</span>
              </>
            ) : null}
          </span>
        </span>
        {isStarter ? (
          <>
            <span className="hidden w-28 items-center gap-1.5 text-xs text-ink-soft md:flex">
              <Star className="size-3 fill-gold text-gold" />
              <span className="tabular">{p.form.toFixed(1)}</span>
              <span className="h-3 w-px bg-ink/20" aria-hidden="true" />
              <span>{p.stats.apps} apps</span>
            </span>
            <span className="hidden w-16 text-right text-xs text-ink-soft sm:block">
              <b className="font-semibold text-ink">{p.stats.goals}</b> G, <b className="font-semibold text-ink">{p.stats.assists}</b> A
            </span>
          </>
        ) : null}
        <span className={cn('ovr shrink-0', p.rating < 72 && 'low')}>{p.rating}</span>
        <ChevronRight className="size-4 shrink-0 text-ink-faint" />
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Squad"
        lead="Review your 4-4-2, promote substitutes into the XI and sell players to raise transfer funds. Select any player for the full profile."
      >
        <span className="chip chip-outline">
          <ClubCrest team={club} size="xs" />
          {club.name}
        </span>
        <span className="chip">4-4-2 starting XI</span>
      </PageHeader>

      <section className="panel grid grid-cols-2 overflow-hidden lg:grid-cols-4" aria-label="Squad summary">
        <div className="border-b border-ink/15 p-4 sm:p-5 lg:border-b-0">
          <div className="label">Squad size</div>
          <div className="num mt-1.5 flex items-baseline gap-2 text-[2.2rem]">
            {squad.length}<span className="font-sans text-[0.8rem] font-semibold text-ink-soft">players</span>
          </div>
          <div className="mt-1 text-[0.8rem] text-ink-soft">11 starters, {bench.length} substitutes</div>
        </div>
        <div className="border-b border-l border-ink/15 p-4 sm:p-5 lg:border-b-0">
          <div className="label">Starting XI rating</div>
          <div className="num mt-1.5 flex items-baseline gap-2 text-[2.2rem]">
            {avg}<span className="font-sans text-[0.8rem] font-semibold text-ink-soft">OVR</span>
          </div>
          <div className="mt-1 text-[0.8rem] text-ink-soft">Average of your eleven starters</div>
        </div>
        <div className="border-ink/15 p-4 sm:p-5 lg:border-l">
          <div className="label">Wage bill</div>
          <div className="num mt-1.5 text-[2.2rem]">{formatWage(wageBill(career))}</div>
          <div className="mt-1 text-[0.8rem] text-ink-soft">Budget {formatMoney(career.budget)}</div>
        </div>
        <div className="border-l border-ink/15 p-4 sm:p-5">
          <div className="label">Most valuable</div>
          <div className="mt-1.5 truncate text-[1.02rem] font-semibold leading-tight">{bestValue?.name || '—'}</div>
          <div className="mt-1.5 text-[0.8rem] text-ink-soft">
            {bestValue ? `${formatValue(bestValue.value)}, ${bestValue.rating} OVR, age ${bestValue.age}` : ''}
          </div>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="panel overflow-hidden" aria-label="Starting XI">
          <div className="px-4 pb-3 pt-4 sm:px-5 sm:pt-5">
            <div className="label">Starting XI</div>
            <h2 className="display mt-0.5 text-[1.65rem]">Your first eleven</h2>
            <p className="mt-1 max-w-[60ch] text-[0.86rem] leading-relaxed text-ink-soft">
              These eleven players start the next 3D match. Tap a player for details, or promote a substitute from the bench.
            </p>
          </div>
          <div className="border-t-[1.5px] border-ink">
            {GROUPS.map(([group, label]) => {
              const list = starters.filter((p: any) => ROLE_GROUP[p.slot] === group);
              if (!list.length) return null;
              return (
                <div key={group} className="border-b border-ink/10 last:border-b-0">
                  <div className="flex items-center gap-2 bg-paper px-3 pb-1.5 pt-2.5 sm:px-4">
                    <span className="label">{label}</span>
                    <span className="h-px flex-1 bg-ink/12" />
                    <span className="text-[11px] tabular text-ink-faint">{list.length}</span>
                  </div>
                  <div className="border-t border-ink/10">
                    {list.map((p: any) => <PlayerRow key={p.id} p={p} isStarter />)}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <div className="flex min-w-0 flex-col gap-5">
          <section className="panel overflow-hidden" aria-label="Substitutes">
            <div className="px-4 pb-3 pt-4 sm:px-5 sm:pt-5">
              <div className="label">Substitutes</div>
              <h2 className="display mt-0.5 text-[1.65rem]">Bench</h2>
              <p className="mt-1 text-[0.86rem] leading-relaxed text-ink-soft">
                Open a substitute to move them into the starting XI.
              </p>
            </div>
            <div className="border-t-[1.5px] border-ink">
              {bench.length ? bench.map((p: any) => <PlayerRow key={p.id} p={p} isStarter={false} />) : (
                <p className="px-4 py-6 text-center text-xs text-ink-soft">No substitutes in your squad.</p>
              )}
            </div>
            <div className="flex flex-col gap-1.5 border-t-[1.5px] border-ink bg-paper px-4 py-3 text-[0.8rem] sm:px-5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-ink-soft">Sell value</span>
                <span className="font-semibold">85% of market value</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-ink-soft">Board confidence</span>
                <span className="num text-[1.05rem]">{career.confidence}%</span>
              </div>
            </div>
          </section>

          <div className="panel-quiet flex gap-3 p-4 text-[0.82rem] leading-relaxed text-ink-soft">
            <Info className="mt-0.5 size-4 shrink-0 text-ink-soft" />
            <p>
              Selling a starter automatically promotes the best available substitute (or an academy player) into that
              role. New signings join the bench first. Squad lists follow public 2026/27 records; ratings and values
              are game estimates. Photos are free Wikimedia Commons images, credited on the player profile and the
              Licensing tab.
            </p>
          </div>
        </div>
      </div>

      {/* ---------- Player detail ---------- */}
      <Dialog open={!!detail} onOpenChange={(open) => { if (!open) setModal(null); }}>
        <DialogContent className="paper-dialog max-h-[92dvh] overflow-y-auto sm:max-w-lg">
          {detail ? (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <span className="label">Player profile</span>
                  <span className="chip h-5 px-1.5 text-[0.68rem]">{detail.starter ? 'Starter' : 'Substitute'}</span>
                </div>
                <DialogTitle className="display text-[2.1rem] leading-none">{detail.name}</DialogTitle>
                <DialogDescription className="text-[0.86rem] text-ink-soft">
                  Number {detail.number}, {roleName(detail).toLowerCase()}, age {detail.age}
                  {detail.nationality ? `, ${detail.nationality}` : ''}, {club.name}
                </DialogDescription>
              </DialogHeader>

              <div className="flex items-center gap-3 rounded-[12px] bg-paper p-3.5 sm:gap-4">
                <PlayerFace name={detail.name} face={detail.face} size="lg" onPhotoFail={() => setFaceFailed(detail.face)} />
                <div className="flex size-[68px] shrink-0 flex-col items-center justify-center rounded-[12px] bg-ink text-paper-2">
                  <span className="num text-[2.2rem]">{detail.rating}</span>
                  <span className="text-[0.62rem] font-semibold text-paper-2/70">OVR</span>
                </div>
                <dl className="grid flex-1 grid-cols-2 gap-x-3 gap-y-2 text-xs sm:grid-cols-3">
                  {[
                    ['Position', roleName(detail)],
                    ['Potential', `${detail.potential} OVR`],
                    ['Market value', formatValue(detail.value)],
                    ['Wage', formatWage(detail.wage)],
                    ['Sell value', formatValue(sellValue(detail))],
                    ['Nationality', detail.nationality || '—'],
                  ].map(([k, v]) => (
                    <div key={k as string} className="min-w-0">
                      <dt className="label">{k}</dt>
                      <dd className="mt-0.5 truncate font-semibold">{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              {showCredit && detailCredit ? (
                <p className="text-[0.72rem] leading-relaxed text-ink-faint">
                  Photo: {detailCredit.artist}, {detailCredit.license}, via Wikimedia Commons.{' '}
                  <a
                    href={detailCredit.creditUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-ink underline decoration-ink/30 underline-offset-2 hover:decoration-ink"
                  >
                    Source file
                  </a>
                </p>
              ) : (
                <p className="text-[0.72rem] leading-relaxed text-ink-faint">
                  No photo is shown for this player; the initials card stands in.
                </p>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <Meter label="Form" value={(detail.form / 5) * 100} display={`${detail.form.toFixed(1)} / 5`} />
                <Meter label="Morale" value={detail.morale} display={`${detail.morale}%`} />
              </div>

              <hr className="rule-soft" />

              <div>
                <div className="label mb-2">Season stats</div>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {([
                    ['Apps', detail.stats.apps],
                    ['Goals', detail.stats.goals],
                    ['Assists', detail.stats.assists],
                    ['Clean sheets', detail.stats.cleanSheets],
                    ['Yellows', detail.stats.yellows],
                    ['Reds', detail.stats.reds],
                  ] as [string, number][]).map(([label, value]) => (
                    <div key={label} className="well px-1.5 py-2 text-center">
                      <div className="num text-[1.4rem] leading-none">{value}</div>
                      <div className="mt-1 text-[0.64rem] font-medium leading-tight text-ink-soft">{label}</div>
                    </div>
                  ))}
                </div>
              </div>

              <DialogFooter className="flex-col gap-2 sm:flex-row">
                {!detail.starter ? (
                  <button type="button" className="btn btn-ink" onClick={() => setModal({ type: 'swap', id: detail.id })}>
                    <ArrowUpRight />
                    Move to XI
                  </button>
                ) : null}
                <button type="button" className="btn btn-danger" onClick={() => setModal({ type: 'sell', id: detail.id })}>
                  <CircleDollarSign />
                  Sell for {formatValue(sellValue(detail))}
                </button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* ---------- Promote substitute ---------- */}
      <Dialog open={!!swapPlayer && modal?.type === 'swap'} onOpenChange={(open) => { if (!open) setModal(null); }}>
        <DialogContent className="paper-dialog sm:max-w-md">
          {swapPlayer ? (
            <>
              <DialogHeader>
                <span className="label">Change starting XI</span>
                <DialogTitle className="display text-[1.8rem] leading-none">Bring in {swapPlayer.name}</DialogTitle>
                <DialogDescription className="text-[0.86rem] text-ink-soft">
                  Pick the starter to replace. {swapPlayer.name} ({swapPlayer.rating} OVR, {POS_LABEL[swapPlayer.pos]}) takes that role.
                </DialogDescription>
              </DialogHeader>
              <div className="scroll-thin flex max-h-[320px] flex-col gap-2 overflow-y-auto pr-1">
                {swapOptions.map((s: any) => (
                  <button
                    key={s.id}
                    type="button"
                    className="row-pick flex w-full items-center justify-between gap-3 rounded-[10px] border border-ink/15 bg-paper px-3 py-2.5 text-left transition-colors hover:border-ink"
                    onClick={() => doSwap(s.id)}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <PlayerFace name={s.name} face={s.face} size="xs" />
                      <span className={cn('pos-chip pos-' + ROLE_GROUP[s.slot])}>{s.slot}</span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold">{s.name}</span>
                        <span className="block text-[0.72rem] text-ink-soft">{ROLE_LABEL[s.slot]}, {s.stats.goals} goals this season</span>
                      </span>
                    </span>
                    <span className="ovr shrink-0">{s.rating}</span>
                  </button>
                ))}
              </div>
              <DialogFooter>
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => setModal({ type: 'detail', id: swapPlayer.id })}>
                  Back
                </button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* ---------- Sell confirmation ---------- */}
      <AlertDialog
        open={!!sellTarget && modal?.type === 'sell'}
        onOpenChange={(open) => {
          if (open) return;
          // Closing without selling (Keep player, Escape) returns to the player profile.
          if (!sellDone.current && modal?.type === 'sell') setModal({ type: 'detail', id: modal.id });
          else setModal(null);
          sellDone.current = false;
        }}
      >
        <AlertDialogContent className="paper-dialog sm:max-w-md">
          {sellTarget ? (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle className="display text-[1.9rem] leading-none">Sell {sellTarget.name}?</AlertDialogTitle>
                <AlertDialogDescription className="text-[0.9rem] leading-relaxed text-ink-soft">
                  {club.name} receive {formatValue(sellValue(sellTarget))} for the {sellTarget.age}-year-old {POS_LABEL[sellTarget.pos]?.toLowerCase() || 'player'}.
                  {sellTarget.starter ? ' A substitute will be promoted into the starting XI.' : ''} This cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="btn btn-paper">Keep player</AlertDialogCancel>
                <AlertDialogAction className="btn btn-danger" onClick={doSell}>Sell player</AlertDialogAction>
              </AlertDialogFooter>
            </>
          ) : null}
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
