import { ArrowRight, LogOut, Play, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { MatchScoreLine, ScorersList, StatRows } from '@/components/Shared';
import { TEAM_BY_ID } from '../../js/config.js';

const LOCK = {
  onEscapeKeyDown: (e: Event) => e.preventDefault(),
  onInteractOutside: (e: Event) => e.preventDefault(),
};

export function PauseDialog({
  open,
  meta,
  score,
  onResume,
  onRestart,
  onQuit,
}: {
  open: boolean;
  meta: any;
  score: number[];
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
}) {
  const teams = meta ? [TEAM_BY_ID[meta.homeId], TEAM_BY_ID[meta.awayId]].filter(Boolean) : [];
  return (
    <Dialog open={open}>
      <DialogContent className="paper-dialog match-dialog max-h-[92vh] overflow-y-auto sm:max-w-lg" showCloseButton={false} {...LOCK}>
        <DialogHeader>
          <span className="label">Match paused</span>
          <DialogTitle className="display text-[2.3rem] leading-none">Paused</DialogTitle>
          <DialogDescription className="text-[0.88rem] text-ink-soft">The clock is stopped. Resume when you are ready.</DialogDescription>
        </DialogHeader>

        {teams.length === 2 ? (
          <div className="rounded-[12px] bg-paper p-3.5">
            <MatchScoreLine teams={teams} score={score} />
          </div>
        ) : null}

        <hr className="rule-soft" />
        <div className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
          <div>
            <div className="label mb-1.5">Keyboard</div>
            <div className="flex flex-col gap-1.5 text-[0.76rem] text-ink-soft">
              <span className="flex items-start gap-1.5"><kbd>WASD</kbd><span>Move, or use the arrow keys</span></span>
              <span className="flex items-start gap-1.5"><kbd>Shift</kbd><span>Sprint</span></span>
              <span className="flex items-start gap-1.5"><kbd>Z</kbd><span>Pass</span></span>
              <span className="flex items-start gap-1.5"><kbd>X</kbd><span>Shoot, hold for power</span></span>
              <span className="flex items-start gap-1.5"><kbd>W</kbd><kbd>S</kbd><span>Aim while charging a shot</span></span>
              <span className="flex items-start gap-1.5"><kbd>F</kbd><span>Through ball, hold</span></span>
              <span className="flex items-start gap-1.5"><kbd>C</kbd><span>Slide tackle or burst</span></span>
              <span className="flex items-start gap-1.5"><kbd>R</kbd><span>Team-mate run</span></span>
              <span className="flex items-start gap-1.5"><kbd>Q</kbd><span>Switch player</span></span>
              <span className="flex items-start gap-1.5"><kbd>V</kbd><span>Camera, or 1 to 4</span></span>
              <span className="flex items-start gap-1.5"><kbd>P</kbd><span>Pause or resume, or Esc</span></span>
              <span className="flex items-start gap-1.5"><kbd>M</kbd><span>Mute</span></span>
            </div>
          </div>
          <div>
            <div className="label mb-1.5">Mouse</div>
            <div className="flex flex-col gap-1.5 text-[0.76rem] text-ink-soft">
              <span className="flex items-start gap-1.5"><kbd>Pointer</kbd><span>Aim passes, through balls and shots</span></span>
              <span className="flex items-start gap-1.5"><kbd>Left click</kbd><span>Pass. Hold it for a through ball</span></span>
              <span className="flex items-start gap-1.5"><kbd>Left click</kbd><span>Slide tackle when defending</span></span>
              <span className="flex items-start gap-1.5"><kbd>Right click</kbd><span>Shoot with the ball. Hold for power</span></span>
              <span className="flex items-start gap-1.5"><kbd>Right click</kbd><span>Sprint when defending. Hold</span></span>
              <span className="flex items-start gap-1.5"><kbd>Middle click</kbd><span>Switch player</span></span>
            </div>
            <p className="mt-2.5 text-[0.72rem] leading-relaxed text-ink-faint">
              Keep moving with WASD or the arrow keys while you aim with the mouse. A ring on the pitch marks the aim point.
            </p>
          </div>
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-col">
          <button type="button" className="btn btn-ink btn-lg w-full" onClick={onResume}>
            <Play className="fill-current" />
            Resume match
          </button>
          <div className="grid w-full grid-cols-2 gap-2">
            <button type="button" className="btn btn-paper" onClick={onRestart}>
              <RotateCcw />
              Restart
            </button>
            <button type="button" className="btn btn-quiet" onClick={onQuit}>
              <LogOut />
              Exit to hub
            </button>
          </div>
          <p className="text-center text-[0.74rem] text-ink-faint">
            Exit to hub abandons this match. No result is recorded.
          </p>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function HalfTimeDialog({
  open,
  summary,
  onStartSecondHalf,
  onQuit,
}: {
  open: boolean;
  summary: any;
  onStartSecondHalf: () => void;
  onQuit: () => void;
}) {
  if (!summary) return null;
  const userTeam = summary.userTeam || 0;
  const ug = summary.score[userTeam], og = summary.score[1 - userTeam];
  const lead = ug > og ? `${summary.teams[userTeam].short} lead at the break` : ug === og ? 'Level at the break' : `${summary.teams[1 - userTeam].short} lead at the break`;
  return (
    <Dialog open={open}>
      <DialogContent className="paper-dialog match-dialog max-h-[92vh] overflow-y-auto sm:max-w-xl" showCloseButton={false} {...LOCK}>
        <DialogHeader>
          <span className="label">Half time, {lead}</span>
          <DialogTitle className="display text-[2.4rem] leading-none">Half time</DialogTitle>
          <DialogDescription className="text-[0.88rem] text-ink-soft">
            Take a look at the first-half numbers, then start the second half.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-[12px] border border-ink/15 bg-paper p-4">
          <MatchScoreLine teams={summary.teams} score={summary.score} caption="Half time" />
        </div>

        <div>
          <div className="label mb-2.5">First-half stats</div>
          <StatRows stats={summary.stats} />
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
          <button type="button" className="btn btn-quiet" onClick={onQuit}>
            <LogOut />
            Exit to hub
          </button>
          <button type="button" className="btn btn-ink btn-lg" onClick={onStartSecondHalf}>
            Start second half
            <ArrowRight />
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function FullTimeDialog({
  open,
  summary,
  onContinue,
}: {
  open: boolean;
  summary: any;
  onContinue: () => void;
}) {
  if (!summary) return null;
  const userTeam = summary.userTeam || 0;
  const opp = 1 - userTeam;
  const ug = summary.score[userTeam], og = summary.score[opp];
  const outcome = ug > og ? 'Victory' : ug === og ? 'Draw' : 'Defeat';
  const points = ug > og ? '+3 points' : ug === og ? '+1 point' : 'No points';
  const headline = ug > og
    ? `${summary.teams[userTeam].name} win`
    : ug === og
      ? `${summary.teams[0].short} ${summary.score[0]}–${summary.score[1]} ${summary.teams[1].short}`
      : `${summary.teams[opp].name} win`;

  return (
    <Dialog open={open}>
      <DialogContent className="paper-dialog match-dialog max-h-[92vh] overflow-y-auto sm:max-w-3xl" showCloseButton={false} {...LOCK}>
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <span className="label">Full time, {headline}</span>
            <span className={cn('chip h-5 px-1.5 text-[0.68rem]', ug > og ? 'chip-ink' : ug === og ? '' : 'chip-red')}>
              {points}
            </span>
          </div>
          <DialogTitle className="display text-[2.7rem] leading-none">{outcome}</DialogTitle>
          <DialogDescription className="text-[0.88rem] text-ink-soft">
            Review the match stats, then add the result to your career.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-[12px] border border-ink/15 bg-paper p-4 sm:p-5">
          <MatchScoreLine teams={summary.teams} score={summary.score} caption="Full time" />
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <div className="label mb-2.5">Match stats</div>
            <StatRows stats={summary.stats} full />
          </div>
          <div>
            <div className="label mb-2.5">Goals and cards</div>
            <ScorersList summary={summary} />
          </div>
        </div>

        <DialogFooter className="sm:justify-between">
          <p className="max-w-[46ch] text-[0.76rem] leading-relaxed text-ink-faint">
            The result is added to the league table and your season record. Other matchday fixtures are simulated when you continue.
          </p>
          <button type="button" className="btn btn-ink btn-lg" onClick={onContinue}>
            Continue
            <ArrowRight />
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
