import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ClubCrest } from '@/components/ClubCrest';
import { LeagueLogo } from '@/components/LeagueLogo';
import { PageHeader } from '@/components/Shared';
import {
  TEAM_BY_ID, getWeekFixtures, getUserFixture, isUserHome, leagueName, leagueOf, seasonLabel, stadiumName, teamName,
} from '../../js/career.js';

export function FixturesPage({ career }: { career: any }) {
  const nextFixture = getUserFixture(career);
  const [selectedWeek, setSelectedWeek] = useState<number>(nextFixture ? nextFixture.week : Math.min(career.week, career.totalWeeks));

  useEffect(() => {
    if (nextFixture) setSelectedWeek(nextFixture.week);
    else setSelectedWeek(career.totalWeeks);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [career.week, career.season, career.seasonOver]);

  const fixtures = getWeekFixtures(career, selectedWeek);
  const userFixture = nextFixture && nextFixture.week === selectedWeek ? nextFixture : null;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Fixtures and results"
        lead={`Every matchday of the ${leagueName(career)} season. Your club's fixtures are highlighted; all other results are simulated when you finish your match.`}
      >
        <span className="chip chip-outline">
          <LeagueLogo league={leagueOf(career)} className="h-4 w-auto max-w-[56px]" />
          {seasonLabel(career.season)} season
        </span>
        <span className="chip">Matchday {Math.min(career.week, career.totalWeeks)} of {career.totalWeeks}</span>
      </PageHeader>

      <section className="panel overflow-hidden" aria-label="Choose a matchday">
        <div className="flex items-center justify-between gap-2 px-3 py-3 sm:px-4">
          <button
            type="button"
            className="btn btn-outline btn-sm size-9 px-0"
            aria-label="Previous matchday"
            disabled={selectedWeek <= 1}
            onClick={() => setSelectedWeek((w) => Math.max(1, w - 1))}
          >
            <ChevronLeft />
          </button>
          <div className="text-center">
            <div className="label">Matchday</div>
            <div className="num mt-0.5 text-[1.7rem] leading-none">{selectedWeek}</div>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm size-9 px-0"
            aria-label="Next matchday"
            disabled={selectedWeek >= career.totalWeeks}
            onClick={() => setSelectedWeek((w) => Math.min(career.totalWeeks, w + 1))}
          >
            <ChevronRight />
          </button>
        </div>
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto border-t border-ink/12 bg-paper px-3 py-3 sm:px-4" role="group" aria-label="Matchdays">
          {Array.from({ length: career.totalWeeks }, (_, i) => i + 1).map((w) => {
            const active = w === selectedWeek;
            const isNext = nextFixture && w === nextFixture.week;
            const playedUser = career.fixtures.some((f: any) => f.week === w && f.played && (f.homeId === career.clubId || f.awayId === career.clubId));
            return (
              <button
                key={w}
                type="button"
                aria-pressed={active}
                aria-label={`Matchday ${w}${isNext ? ', next match' : ''}${playedUser ? ', played' : ''}`}
                onClick={() => setSelectedWeek(w)}
                className={cn(
                  'num relative flex h-9 min-w-9 shrink-0 items-center justify-center rounded-[8px] border-[1.5px] px-2 text-[1.05rem] transition-colors',
                  active
                    ? 'border-ink bg-ink text-paper-2'
                    : 'border-ink/15 bg-paper-2 text-ink-soft hover:border-ink hover:text-ink',
                )}
              >
                {w}
                {isNext ? (
                  <span className={cn('absolute right-1 top-1 size-1.5 rounded-full bg-club', active && 'bg-paper-2')} aria-hidden="true" />
                ) : null}
                {playedUser && !isNext ? (
                  <span className={cn('absolute bottom-1 left-1/2 h-[3px] w-3.5 -translate-x-1/2 rounded-full bg-club', active && 'bg-paper-2/70')} aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </div>
      </section>

      {userFixture ? (
        <div className="well flex flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-3 text-[0.86rem]">
          <span className="font-semibold text-ink">Your matchday {selectedWeek}</span>
          <span className="text-ink">{teamName(userFixture.homeId)} vs {teamName(userFixture.awayId)}</span>
          <span className="text-ink-soft">{stadiumName(userFixture.homeId)}, {isUserHome(career, userFixture) ? 'home' : 'away'}</span>
        </div>
      ) : null}

      <div className="grid gap-3.5 md:grid-cols-2">
        {fixtures.map((f: any) => {
          const home = TEAM_BY_ID[f.homeId];
          const away = TEAM_BY_ID[f.awayId];
          const isUser = f.homeId === career.clubId || f.awayId === career.clubId;
          const isNextUser = nextFixture && f.id === nextFixture.id;
          return (
            <article
              key={f.id}
              className={cn(
                'panel relative overflow-hidden rounded-[14px] p-3.5 sm:p-4',
                isNextUser && 'panel-press',
              )}
              style={isUser ? { boxShadow: 'inset 5px 0 0 var(--club)' } : undefined}
            >
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <span className="label">Matchday {f.week}</span>
                {isNextUser ? (
                  <span className="chip chip-ink h-5 px-1.5 text-[0.68rem]">Next match</span>
                ) : f.played ? (
                  <span className="label">Full time</span>
                ) : (
                  <span className="chip chip-outline h-5 px-1.5 text-[0.68rem]">To play</span>
                )}
              </div>

              <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-3">
                <div className="flex min-w-0 items-center justify-end gap-2 text-right">
                  <span className={cn('min-w-0 truncate text-[0.86rem] sm:text-[0.92rem]', f.homeId === career.clubId ? 'font-bold text-ink' : 'font-medium text-ink')}>
                    {home.name}
                  </span>
                  <ClubCrest team={home} size="sm" className="hidden sm:block" />
                  <ClubCrest team={home} size="xs" className="sm:hidden" />
                </div>
                <div className="flex w-12 shrink-0 items-center justify-center leading-none sm:w-16">
                  {f.played ? (
                    <span className="num text-[1.45rem] sm:text-[1.65rem]">{f.homeGoals}<span className="mx-1 text-ink-faint">–</span>{f.awayGoals}</span>
                  ) : (
                    <span className="text-[0.74rem] font-bold text-ink-faint">vs</span>
                  )}
                </div>
                <div className="flex min-w-0 items-center gap-2 text-left">
                  <ClubCrest team={away} size="xs" className="sm:hidden" />
                  <ClubCrest team={away} size="sm" className="hidden sm:block" />
                  <span className={cn('min-w-0 truncate text-[0.86rem] sm:text-[0.92rem]', f.awayId === career.clubId ? 'font-bold text-ink' : 'font-medium text-ink')}>
                    {away.name}
                  </span>
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-ink/12 pt-2 text-[0.74rem] text-ink-soft">
                <span className="truncate">{stadiumName(f.homeId)}</span>
                {isUser
                  ? <span className="shrink-0 font-semibold text-ink">{f.homeId === career.clubId ? 'Home' : 'Away'}</span>
                  : <span className="shrink-0">{leagueName(career)}</span>}
              </div>
            </article>
          );
        })}
      </div>

      {selectedWeek === 1 && career.week === 1 ? (
        <div className="panel-quiet px-4 py-3.5 text-[0.84rem] text-ink-soft">
          <b className="font-semibold text-ink">Season opener.</b> Matchday 1 is ready. Head back to the Hub to play the fixture in 3D or quick-sim it.
        </div>
      ) : null}
    </div>
  );
}
