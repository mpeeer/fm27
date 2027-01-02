import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ClubCrest } from '@/components/ClubCrest';
import { LeagueLogo } from '@/components/LeagueLogo';
import { PlayerFace } from '@/components/PlayerFace';
import { FormChips, PageHeader, ordinal, ptsLabel } from '@/components/Shared';
import {
  TEAM_BY_ID, computeTable, formatValue, leagueName, leagueOf, seasonLabel, teamShort,
} from '../../js/career.js';

export function TablePage({ career }: { career: any }) {
  const table = computeTable(career);
  const club = TEAM_BY_ID[career.clubId];
  const userRow = table.find((r) => r.teamId === career.clubId);
  const scorers = [...career.players]
    .filter((p: any) => p.stats.goals > 0)
    .sort((a: any, b: any) => b.stats.goals - a.stats.goals || b.stats.assists - a.stats.assists || b.rating - a.rating)
    .slice(0, 12);
  const playedWeeks = career.week - (career.seasonOver ? 0 : 1);
  const tableCaption = career.seasonOver
    ? 'final table'
    : playedWeeks <= 0
      ? 'before matchday 1'
      : `after matchday ${Math.min(playedWeeks, career.totalWeeks)}`;
  const mostValuable = career.players
    .filter((p: any) => p.teamId === career.clubId)
    .sort((a: any, b: any) => b.value - a.value)[0];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Standings"
        lead="The live league table updates after every matchday. Win to climb toward your board objective and the title."
      >
        <span className="chip chip-outline">{seasonLabel(career.season)} season</span>
        <span className="chip">
          <ClubCrest team={club} size="xs" />
          {userRow && userRow.played > 0 ? `${userRow.position}${ordinal(userRow.position)} place, ${ptsLabel(userRow.pts)}` : club.name}
        </span>
      </PageHeader>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="panel overflow-hidden" aria-label="League table">
          <div className="flex items-end justify-between gap-3 px-4 pb-3 pt-4 sm:px-5 sm:pt-5">
            <div className="flex min-w-0 items-center gap-3">
              <LeagueLogo league={leagueOf(career)} className="h-8 w-auto max-w-[88px]" />
              <div className="min-w-0">
                <h2 className="display truncate text-[1.65rem]">{leagueName(career)}</h2>
                <p className="label mt-0.5">{seasonLabel(career.season)} season, {tableCaption}</p>
              </div>
            </div>
            <span className="chip chip-outline hidden shrink-0 sm:inline-flex">{table.length} clubs</span>
          </div>

          <div className="scroll-thin overflow-x-auto border-t-[1.5px] border-ink px-1.5 pb-1.5 sm:px-2.5">
            <table className="data-table min-w-[560px] sm:min-w-0">
              <thead>
                <tr>
                  <th className="w-9 c">#</th>
                  <th>Club</th>
                  <th className="w-10 c">P</th>
                  <th className="hidden w-10 c sm:table-cell">W</th>
                  <th className="hidden w-10 c sm:table-cell">D</th>
                  <th className="hidden w-10 c sm:table-cell">L</th>
                  <th className="hidden w-11 c md:table-cell">GF</th>
                  <th className="hidden w-11 c md:table-cell">GA</th>
                  <th className="w-11 c">GD</th>
                  <th className="w-12 c">Pts</th>
                  <th className="hidden w-32 lg:table-cell">Form</th>
                </tr>
              </thead>
              <tbody>
                {table.map((r) => {
                  const t = TEAM_BY_ID[r.teamId];
                  const isUser = r.teamId === career.clubId;
                  return (
                    <tr key={r.teamId} className={cn(isUser && 'row-user')}>
                      <td className="relative c">
                        {r.position <= 4 ? (
                          <span className="absolute inset-y-[22%] left-0 w-[3px] rounded-r-full bg-ink" aria-hidden="true" />
                        ) : null}
                        <span className={cn('num text-[1.15rem]', isUser ? 'text-ink' : 'text-ink-soft')}>{r.position}</span>
                      </td>
                      <td className="min-w-0">
                        <span className="flex min-w-0 items-center gap-2.5">
                          <ClubCrest team={t} size="xs" />
                          <span className={cn('min-w-0 truncate', isUser ? 'font-semibold text-ink' : 'font-medium')}>{t.name}</span>
                          {isUser ? <span className="chip chip-ink h-5 shrink-0 px-1.5 text-[0.66rem]">You</span> : null}
                        </span>
                      </td>
                      <td className="c tabular text-ink-soft">{r.played}</td>
                      <td className="hidden c tabular text-ink-soft sm:table-cell">{r.won}</td>
                      <td className="hidden c tabular text-ink-soft sm:table-cell">{r.drawn}</td>
                      <td className="hidden c tabular text-ink-soft sm:table-cell">{r.lost}</td>
                      <td className="hidden c tabular text-ink-soft md:table-cell">{r.gf}</td>
                      <td className="hidden c tabular text-ink-soft md:table-cell">{r.ga}</td>
                      <td className="c tabular text-ink-soft">{r.gd > 0 ? '+' : ''}{r.gd}</td>
                      <td className="c num text-[1.15rem]">{r.pts}</td>
                      <td className="hidden lg:table-cell"><FormChips form={r.form} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="flex min-w-0 flex-col gap-5">
          <section className="panel overflow-hidden" aria-label="Top scorers">
            <div className="px-4 pb-3 pt-4 sm:px-5 sm:pt-5">
              <div className="label flex items-center gap-1.5"><Star className="size-3.5 fill-gold text-gold" /> Golden boot</div>
              <h2 className="display mt-0.5 text-[1.65rem]">Top scorers</h2>
            </div>
            {scorers.length ? (
              <ol className="border-t-[1.5px] border-ink px-3 pb-1 sm:px-4">
                {scorers.map((p: any, i: number) => {
                  const t = TEAM_BY_ID[p.teamId];
                  return (
                    <li key={p.id} className="flex items-center gap-2.5 border-b border-ink/10 py-2.5 last:border-b-0">
                      <span className="num w-4 shrink-0 text-right text-[1.05rem] text-ink-faint">{i + 1}</span>
                      <PlayerFace name={p.name} face={p.face} size="xs" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-ink">{p.name}</span>
                        <span className="block text-[0.72rem] text-ink-soft">{teamShort(p.teamId)}, {p.pos}</span>
                      </span>
                      <span className="shrink-0 text-right leading-none">
                        <span className="num block text-[1.3rem]">{p.stats.goals}</span>
                        <span className="mt-1 block text-[0.68rem] text-ink-soft">{p.stats.assists} assists</span>
                      </span>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <div className="border-t-[1.5px] border-ink px-4 py-8 text-center sm:px-5">
                <Star className="mx-auto size-5 text-ink-faint" />
                <p className="display mt-2 text-[1.4rem]">No goals yet</p>
                <p className="mt-1 text-[0.82rem] text-ink-soft">Top scorers will appear after the first matchday.</p>
              </div>
            )}
          </section>

          <section className="panel p-4 sm:p-5" aria-label="Board objective">
            <div className="label">Board objective</div>
            <h2 className="display mt-1 text-[1.75rem] leading-[0.95]">{career.objective.label}</h2>
            <p className="mt-1.5 text-[0.86rem] leading-relaxed text-ink-soft">{career.objective.blurb}</p>

            <div className="mt-4">
              <div className="flex items-baseline justify-between">
                <span className="text-[0.84rem] text-ink-soft">Board confidence</span>
                <span className="num text-[1.2rem]">{career.confidence}%</span>
              </div>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-paper-3" role="progressbar" aria-valuenow={career.confidence} aria-valuemin={0} aria-valuemax={100} aria-label="Board confidence">
                <div className="h-full rounded-full bg-ink" style={{ width: `${career.confidence}%` }} />
              </div>
            </div>

            <dl className="mt-4 flex flex-col gap-2 border-t border-ink/12 pt-4 text-[0.86rem]">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-soft">Target</dt>
                <dd className="font-semibold">Top {career.objective.targetPos}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-soft">Current position</dt>
                <dd className="font-semibold">{userRow && userRow.played > 0 ? `${userRow.position}${ordinal(userRow.position)}` : 'Not started'}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="shrink-0 text-ink-soft">Most valuable player</dt>
                <dd className="min-w-0 truncate text-right font-semibold">
                  {mostValuable ? `${mostValuable.name}, ${formatValue(mostValuable.value)}` : '—'}
                </dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}
