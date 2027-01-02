import { ArrowRight, CalendarClock, SkipForward, Trophy } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ClubCrest } from '@/components/ClubCrest';
import { MatchScoreLine, inkOn, ordinal } from '@/components/Shared';
import {
  TEAM_BY_ID, computeTable, formatMoney, seasonLabel, stadiumName, teamName,
} from '../../js/career.js';

export function SimConfirmDialog({
  fixture,
  open,
  onCancel,
  onConfirm,
}: {
  fixture: any | null;
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const home = fixture ? TEAM_BY_ID[fixture.homeId] : null;
  const away = fixture ? TEAM_BY_ID[fixture.awayId] : null;
  return (
    <AlertDialog open={open} onOpenChange={(o) => { if (!o) onCancel(); }}>
      <AlertDialogContent className="paper-dialog sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="display text-[2rem] leading-[0.95]">Quick-sim matchday {fixture?.week}?</AlertDialogTitle>
          <AlertDialogDescription className="text-[0.9rem] leading-relaxed text-ink-soft">
            {home && away ? (
              <>
                {home.name} vs {away.name} at {stadiumName(home.id)} will be decided by team strength and form.
                You cannot play this fixture in 3D afterwards. Other matchday fixtures are simulated too.
              </>
            ) : (
              'The match will be decided instantly and added to the league table.'
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="btn btn-paper" onClick={onCancel}>Cancel</AlertDialogCancel>
          <AlertDialogAction className="btn btn-ink" onClick={onConfirm}>
            <SkipForward />
            Simulate match
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function SimResultDialog({
  result,
  onContinue,
}: {
  result: { fixture: any; reviewPending: boolean } | null;
  onContinue: () => void;
}) {
  const fixture = result?.fixture;
  if (!fixture) return null;
  const home = TEAM_BY_ID[fixture.homeId];
  const away = TEAM_BY_ID[fixture.awayId];
  const teams = [home, away];
  const score = [fixture.homeGoals, fixture.awayGoals];
  return (
    <Dialog open={!!result} onOpenChange={(open) => { if (!open) onContinue(); }}>
      <DialogContent className="paper-dialog match-dialog sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <span className="label">Quick sim, matchday {fixture.week}</span>
            <span className="chip h-5 px-1.5 text-[0.68rem]">Full time</span>
          </div>
          <DialogTitle className="display text-[2.1rem] leading-none">Simulated result</DialogTitle>
          <DialogDescription className="text-[0.88rem] text-ink-soft">
            The result has been added to the league table and player stats.
          </DialogDescription>
        </DialogHeader>
        <div className="rounded-[12px] bg-paper p-4">
          <MatchScoreLine teams={teams} score={score} />
        </div>
        <p className="text-[0.82rem] text-ink-soft">
          {teamName(fixture.homeId)} {fixture.homeGoals}–{fixture.awayGoals} {teamName(fixture.awayId)} at {stadiumName(fixture.homeId)}
        </p>
        <DialogFooter>
          <button type="button" className="btn btn-ink" onClick={onContinue}>
            Continue
            <ArrowRight />
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SeasonReviewDialog({
  career,
  open,
  onOpenChange,
  onNextSeason,
}: {
  career: any;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNextSeason: () => void;
}) {
  const review = career.review;
  if (!review) return null;
  const table = computeTable(career);
  const userRow = table.find((r) => r.teamId === career.clubId);
  const champion = TEAM_BY_ID[review.championId];
  const club = TEAM_BY_ID[career.clubId];
  const nextSeason = seasonLabel(career.season + 1);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="paper-dialog match-dialog max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <span className="label">Season review, {seasonLabel(career.season)}</span>
            <span className={cn('chip h-5 px-1.5 text-[0.68rem]', review.objectiveMet ? 'chip-ink' : 'chip-red')}>
              {review.objectiveMet ? 'Objective met' : 'Objective missed'}
            </span>
          </div>
          <DialogTitle className="display text-[2.4rem] leading-none sm:text-[2.8rem]">Season complete</DialogTitle>
          <DialogDescription className="text-[0.9rem] leading-relaxed text-ink-soft">
            {champion.name} are the {seasonLabel(career.season)} champions. {club.name} finish {review.userPosition}{ordinal(review.userPosition)} with {review.userPoints} points.
          </DialogDescription>
        </DialogHeader>

        <div
          className="flex items-center gap-3.5 rounded-[14px] border-[1.5px] border-ink p-4"
          style={{ background: champion.primary, color: inkOn(champion.primary) }}
        >
          <ClubCrest team={champion} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="text-[0.72rem] font-semibold">Champions</div>
            <div className="display truncate text-[1.8rem] leading-none">{champion.name}</div>
          </div>
          <Trophy className="size-8 shrink-0" />
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="well px-3 py-2.5">
            <div className="label">Final position</div>
            <div className="num mt-1.5 text-[1.7rem] leading-none">{review.userPosition}{ordinal(review.userPosition)}</div>
          </div>
          <div className="well px-3 py-2.5">
            <div className="label">Points</div>
            <div className="num mt-1.5 text-[1.7rem] leading-none">{review.userPoints}</div>
          </div>
          <div className="well px-3 py-2.5">
            <div className="label">Prize money</div>
            <div className="num mt-1.5 text-[1.7rem] leading-none">{formatMoney(review.prize)}</div>
          </div>
          <div className="well px-3 py-2.5">
            <div className="label">Board objective</div>
            <div className={cn('mt-1.5 text-[0.86rem] font-semibold leading-tight', !review.objectiveMet && 'text-red')}>
              {career.objective.label}
            </div>
          </div>
        </div>

        <div>
          <div className="label mb-2">Final table, top five</div>
          <div className="scroll-thin overflow-x-auto rounded-[12px] border border-ink/15 bg-paper">
            <table className="data-table min-w-[420px]">
              <thead>
                <tr>
                  <th className="w-10 c pl-3">#</th>
                  <th>Club</th>
                  <th className="w-12 c">P</th>
                  <th className="w-12 c">GD</th>
                  <th className="w-12 c">Pts</th>
                </tr>
              </thead>
              <tbody>
                {table.slice(0, 5).map((r) => {
                  const t = TEAM_BY_ID[r.teamId];
                  const isUser = r.teamId === career.clubId;
                  return (
                    <tr key={r.teamId} className={cn(isUser && 'row-user')}>
                      <td className="c pl-3"><span className="num text-[1.1rem]">{r.position}</span></td>
                      <td>
                        <span className="flex items-center gap-2">
                          <ClubCrest team={t} size="xs" />
                          <span className={cn(isUser ? 'font-semibold text-ink' : 'font-medium')}>{t.name}</span>
                          {isUser ? <span className="chip chip-ink h-5 px-1.5 text-[0.66rem]">You</span> : null}
                        </span>
                      </td>
                      <td className="c tabular text-ink-soft">{r.played}</td>
                      <td className="c tabular text-ink-soft">{r.gd > 0 ? '+' : ''}{r.gd}</td>
                      <td className="c num text-[1.1rem]">{r.pts}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {userRow && userRow.position > 5 ? (
            <p className="mt-2 text-[0.78rem] text-ink-soft">Full table is in the Table tab.</p>
          ) : null}
        </div>

        <hr className="rule-soft" />
        <p className="flex items-start gap-2.5 text-[0.82rem] leading-relaxed text-ink-soft">
          <CalendarClock className="mt-0.5 size-4 shrink-0 text-ink-soft" />
          <span>
            {club.name} receive {formatMoney(review.prize)} in prize money. Starting the {nextSeason} season ages every
            player by one year, develops young talents, resets season stats and generates a new fixture list. Your
            transfer budget of {formatMoney(career.budget)} carries over.
          </span>
        </p>

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
          <button type="button" className="btn btn-quiet" onClick={() => onOpenChange(false)}>
            Back to hub
          </button>
          <button type="button" className="btn btn-ink btn-lg" onClick={onNextSeason}>
            Start {nextSeason} season
            <ArrowRight />
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
