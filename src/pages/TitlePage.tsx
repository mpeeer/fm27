import { useState } from 'react';
import { ArrowRight, CircleAlert } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { ClubCrest } from '@/components/ClubCrest';
import { ordinal, ptsLabel } from '@/components/Shared';
import {
  LEAGUES, TEAM_BY_ID, computeTable, formatMoney, getUserFixture, leagueName, seasonLabel, teamName,
} from '../../js/career.js';

export function TitlePage({
  savedCareer,
  webglOk,
  onContinue,
  onNewCareer,
}: {
  savedCareer: any | null;
  webglOk: boolean;
  onContinue: () => void;
  onNewCareer: () => void;
}) {
  const [confirmNew, setConfirmNew] = useState(false);
  const save = savedCareer;
  const club = save ? TEAM_BY_ID[save.clubId] : null;
  const fixture = save ? getUserFixture(save) : null;
  const table = save ? computeTable(save) : [];
  const row = save ? table.find((r) => r.teamId === save.clubId) : null;

  const startNew = () => {
    if (save) setConfirmNew(true);
    else onNewCareer();
  };

  return (
    <div className="fixed inset-0 z-10 overflow-y-auto text-[#f5f6f2]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(8,18,13,0.94) 0%, rgba(8,18,13,0.82) 30%, rgba(8,18,13,0.32) 60%, rgba(8,18,13,0.04) 100%), linear-gradient(180deg, rgba(8,18,13,0.5) 0%, rgba(8,18,13,0) 20%, rgba(8,18,13,0) 62%, rgba(8,18,13,0.9) 100%)',
        }}
      />

      <div className="relative flex min-h-full flex-col">
        <header className="flex items-center justify-between gap-3 px-5 py-5 sm:px-10 sm:py-7">
          <div className="flex items-center gap-3">
            <span className="display flex h-10 w-10 items-center justify-center rounded-full border-[1.5px] border-[#f5f6f2] text-[1.15rem] leading-none">27</span>
            <span className="display text-[1.75rem] leading-none">Golden Goal</span>
          </div>
          <span className="text-[0.8rem] font-medium text-[#f5f6f2]/70">Manager career</span>
        </header>

        <main className="flex flex-1 items-center px-5 pb-8 pt-2 sm:px-10">
          <div className="w-full max-w-[600px]">
            <h1 className="display text-[clamp(3.2rem,8.6vw,6.2rem)] leading-[0.9] text-[#f5f6f2]">
              Take the<br />hot seat.
            </h1>
            <p className="mt-5 max-w-[42ch] text-pretty text-[1.02rem] leading-relaxed text-[#f5f6f2]/80">
              Pick a club, build your squad and play every matchday in full 3D.
            </p>

            {!webglOk ? (
              <div className="mt-6 flex max-w-[480px] items-start gap-3 rounded-xl border border-[#f5f6f2]/30 bg-[#0d1a14]/70 p-3.5 text-sm">
                <CircleAlert className="mt-0.5 size-4 shrink-0 text-[#ffb4a8]" />
                <div>
                  <div className="font-semibold">3D matches need WebGL 2</div>
                  <div className="mt-0.5 text-[#f5f6f2]/75">
                    Turn on hardware acceleration or try a current browser. You can still browse the career screens.
                  </div>
                </div>
              </div>
            ) : null}

            {save && club ? (
              <div className="ticket-mask panel panel-press group relative mt-8 w-full max-w-[520px] overflow-hidden rounded-[18px] transition-transform duration-150 hover:-translate-y-0.5">
                <div className="flex flex-col sm:flex-row">
                  <div className="min-w-0 flex-1 p-4 pr-4 sm:p-5">
                    <div className="label">Continue career</div>
                    <div className="mt-2.5 flex items-center gap-3">
                      <ClubCrest team={club} size="lg" />
                      <div className="min-w-0">
                        <div className="display truncate text-[1.65rem] leading-none">{club.name}</div>
                        <div className="mt-1 text-[0.8rem] font-medium text-ink-soft">{seasonLabel(save.season)} season</div>
                      </div>
                    </div>
                    <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-ink/15 pt-3">
                      <div className="min-w-0">
                        <dt className="label">League</dt>
                        <dd className="truncate text-[0.86rem] font-semibold">
                          {leagueName(save)} · {row ? `${row.position}${ordinal(row.position)} place, ${ptsLabel(row.pts)}` : 'season ready'}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="label">Next match</dt>
                        <dd className="truncate text-[0.86rem] font-semibold">
                          {fixture
                            ? `${fixture.homeId === save.clubId ? 'vs' : 'at'} ${teamName(fixture.homeId === save.clubId ? fixture.awayId : fixture.homeId)}`
                            : 'Season complete'}
                        </dd>
                      </div>
                    </dl>
                  </div>
                  <div className="flex w-full shrink-0 items-center justify-between gap-3 border-t-[1.5px] border-dashed border-ink/30 bg-ink p-3 text-paper-2 sm:w-[116px] sm:flex-col sm:items-stretch sm:justify-between sm:border-l-[1.5px] sm:border-t-0 sm:p-4">
                    <div className="flex items-baseline gap-2 sm:block">
                      <div className="text-[0.68rem] font-semibold text-paper-2/70">Budget</div>
                      <div className="num text-[1.15rem] sm:mt-0.5 sm:text-[1.3rem]">{formatMoney(save.budget)}</div>
                    </div>
                    <div className="flex items-center gap-1.5 text-[0.86rem] font-semibold">
                      Continue
                      <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onContinue}
                  className="absolute inset-0 rounded-[18px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f6f2]"
                >
                  <span className="sr-only">Continue career, {club.name}, {seasonLabel(save.season)} season</span>
                </button>
              </div>
            ) : null}

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={startNew}
                className={save ? 'btn btn-chalk btn-lg' : 'btn btn-chalk-solid btn-lg'}
              >
                {save ? 'Start a new career' : 'Start a career'}
              </button>
              {!save ? (
                <span className="text-[0.82rem] text-[#f5f6f2]/65">
                  {LEAGUES.men.clubs} Premier League clubs, {LEAGUES.women.clubs} Women's Super League clubs, real 2026/27 squads and a full 3D match engine
                </span>
              ) : null}
            </div>
          </div>
        </main>

        <footer className="flex flex-col gap-2 px-5 pb-5 text-[0.72rem] leading-relaxed text-[#f5f6f2]/55 sm:flex-row sm:items-end sm:justify-between sm:px-10">
          <p className="max-w-[64ch]">
            Golden Goal 27 is an independent fan project with no official licences. Real competition, club and
            player names, crests and squad lists are shown for identification only. Player photos are free Wikimedia
            Commons images with credits on the Licensing tab; ratings, values and results are game estimates.
          </p>
          <p className="hidden max-w-[40ch] text-right sm:block">
            Keyboard: WASD to move, Z pass, X shoot. Mouse: aim, left click pass, right click shoot
          </p>
        </footer>
      </div>

      <AlertDialog open={confirmNew} onOpenChange={setConfirmNew}>
        <AlertDialogContent className="paper-dialog sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="display text-3xl">Start a new career?</AlertDialogTitle>
            <AlertDialogDescription className="text-ink-soft">
              Your current {club?.name || 'club'} save ({seasonLabel(save?.season || 1)}) will be replaced.
              This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="btn btn-paper">Keep my save</AlertDialogCancel>
            <AlertDialogAction
              className="btn btn-ink"
              onClick={() => {
                setConfirmNew(false);
                onNewCareer();
              }}
            >
              Start new career
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
