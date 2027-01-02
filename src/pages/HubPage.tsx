import {
  CheckCircle2, ChevronRight, Flag, Play, SkipForward, Target, Trophy, Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { ClubCrest } from '@/components/ClubCrest';
import { FormChips, inkOn, ordinal, ptsLabel } from '@/components/Shared';
import {
  TEAM_BY_ID, computeTable, fixtureOpponent, formatMoney,
  formatWage, getUserFixture, isUserHome, leagueName, seasonLabel, squadRating, stadiumName, teamName, teamNote, wageBill,
} from '../../js/career.js';
import type { CareerPage } from '@/components/CareerShell';

export function HubPage({
  career,
  webglOk,
  onPlay,
  onSim,
  onOpenReview,
  onNavigate,
}: {
  career: any;
  webglOk: boolean;
  onPlay: (fixture: any) => void;
  onSim: (fixture: any) => void;
  onOpenReview: () => void;
  onNavigate: (page: CareerPage) => void;
}) {
  const club = TEAM_BY_ID[career.clubId];
  const fixture = getUserFixture(career);
  const table = computeTable(career);
  const row = table.find((r) => r.teamId === career.clubId);
  const objective = career.objective;
  const squad = career.players.filter((p: any) => p.teamId === career.clubId);
  const avgOvr = Math.round(squadRating(career, career.clubId));
  const topScorer = [...squad].sort((a: any, b: any) => b.stats.goals - a.stats.goals || b.rating - a.rating)[0];

  const homeTeam = fixture ? TEAM_BY_ID[fixture.homeId] : null;
  const awayTeam = fixture ? TEAM_BY_ID[fixture.awayId] : null;
  const userHome = fixture ? isUserHome(career, fixture) : false;
  const oppId = fixture ? fixtureOpponent(career, fixture) : null;
  const oppTeam = oppId ? TEAM_BY_ID[oppId] : null;
  const oppRow = oppId ? table.find((r) => r.teamId === oppId) : null;

  const snapshotRows = table.slice(0, 6);
  if (row && !snapshotRows.some((r) => r.teamId === row.teamId)) snapshotRows.push(row);

  const ranked = !!(row && row.played > 0);
  const objectiveGap = ranked && row ? Math.max(0, row.position - objective.targetPos) : 0;
  const confidenceLine = career.confidence >= 75
    ? 'The board is right behind you.'
    : career.confidence >= 50
      ? 'The board is watching closely.'
      : 'The board wants better results.';

  const stripClass = (i: number) => cn(
    'p-4 sm:p-5',
    i % 2 === 1 && 'border-l border-ink/15',
    i < 2 && 'border-b border-ink/15 lg:border-b-0',
    i > 0 && 'lg:border-l lg:border-ink/15',
  );

  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only">Career hub, {club.name}</h1>

      {/* ---------- Matchday: the next fixture ---------- */}
      {fixture && homeTeam && awayTeam && oppTeam ? (
        <section aria-label="Next match" className="panel panel-press overflow-hidden rounded-[18px]">
          <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
            {[{ team: homeTeam, home: true }, { team: awayTeam, home: false }].map(({ team, home }) => {
              const isUser = team.id === career.clubId;
              const tRow = table.find((r) => r.teamId === team.id);
              const onColor = inkOn(team.primary);
              return (
                <div
                  key={team.id}
                  className={cn(
                    'flex min-w-0 items-center gap-3 px-4 py-4 sm:px-5',
                    home ? 'order-1' : 'order-3 border-t-[1.5px] border-ink sm:border-t-0',
                  )}
                  style={{ background: team.primary, color: onColor }}
                >
                  <ClubCrest team={team} size="lg" />
                  <div className="min-w-0">
                    <div className="text-[0.72rem] font-semibold">{home ? 'Home team' : 'Away team'}</div>
                    <div className="display truncate text-[1.7rem] leading-none">{team.name}</div>
                    <div className="mt-1 flex items-center gap-2 text-[0.78rem] font-medium">
                      <span className="truncate">
                        {tRow && tRow.played > 0 ? `${tRow.position}${ordinal(tRow.position)} place, ${ptsLabel(tRow.pts)}` : `${Math.round(team.rating * 20)} rating`}
                      </span>
                      {isUser ? (
                        <span className="rounded-[5px] px-1.5 py-0.5 text-[0.68rem] font-bold leading-none" style={{ background: onColor, color: team.primary }}>
                          You
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
            <div className="order-2 flex flex-row items-center justify-center gap-3 border-t-[1.5px] border-ink bg-paper-2 px-4 py-3 sm:flex-col sm:gap-0.5 sm:border-x-[1.5px] sm:border-t-0 sm:px-5">
              <span className="label">Matchday {fixture.week}</span>
              <span className="display text-[2rem] leading-none">vs</span>
              <span className="text-[0.76rem] text-ink-soft">{stadiumName(homeTeam.id)}</span>
            </div>
          </div>

          <div className="grid gap-5 border-t-[1.5px] border-ink bg-paper-2 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-8">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="min-w-0">
                <div className="label">Your form</div>
                <div className="mt-1.5"><FormChips form={row?.form || []} /></div>
              </div>
              <div className="min-w-0">
                <div className="label">Opponent style</div>
                <div className="mt-1 text-[0.9rem] font-semibold leading-snug">{teamNote(oppId)}</div>
              </div>
              <div className="min-w-0">
                <div className="label">Opponent rating</div>
                <div className="mt-1 flex items-center gap-2">
                  <span className="num text-[1.3rem]">{Math.round(oppTeam.rating * 20)}</span>
                  <span className="text-[0.8rem] text-ink-soft">
                    {oppRow && oppRow.played > 0 ? `${oppRow.position}${ordinal(oppRow.position)} place` : `of ${table.length} clubs`}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row lg:flex-col">
              <button
                type="button"
                className="btn btn-ink btn-lg w-full sm:w-auto lg:w-[196px]"
                onClick={() => onPlay(fixture)}
                disabled={!webglOk}
                title={!webglOk ? 'WebGL 2 is not available in this browser' : 'Play this match in 3D'}
              >
                <Play className="fill-current" />
                Play match
              </button>
              <button
                type="button"
                className="btn btn-paper w-full sm:w-auto lg:w-[196px]"
                onClick={() => onSim(fixture)}
              >
                <SkipForward />
                Quick sim
              </button>
            </div>
          </div>

          <div className="border-t border-ink/15 bg-paper px-4 py-2.5 sm:px-5">
            {!webglOk ? (
              <p className="text-[0.8rem] font-medium text-red">
                WebGL 2 is not available, so 3D matches cannot start. Quick sim still works.
              </p>
            ) : (
              <p className="text-[0.78rem] text-ink-soft">
                Play match uses the full 3D match with your current starting XI. Quick sim decides it instantly.
              </p>
            )}
          </div>
        </section>
      ) : (
        <section className="panel panel-press overflow-hidden rounded-[18px]">
          <div className="club-band flex items-center gap-3 px-5 py-5 sm:px-6">
            <Trophy className="size-7" />
            <div className="display text-[1.7rem] leading-none">Season complete</div>
          </div>
          <div className="flex flex-col gap-4 bg-paper-2 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="max-w-[58ch]">
              <div className="label">{seasonLabel(career.season)} season</div>
              <p className="mt-1 text-[0.95rem] leading-relaxed text-ink-soft">
                {club.name} finished {row ? `${row.position}${ordinal(row.position)}` : 'the season'} on {row?.pts ?? 0} points.
                Check the final table, prize money and board verdict, then start the next campaign.
              </p>
            </div>
            <button type="button" className="btn btn-ink btn-lg shrink-0" onClick={onOpenReview}>
              <Trophy />
              Season review
            </button>
          </div>
        </section>
      )}

      {/* ---------- Club at a glance ---------- */}
      <section className="panel grid grid-cols-2 overflow-hidden lg:grid-cols-4" aria-label="Club overview">
        <div className={stripClass(0)}>
          <div className="label">League position</div>
          <div className="num mt-1.5 text-[2.2rem]">{row && row.played > 0 ? `${row.position}${ordinal(row.position)}` : 'Not started'}</div>
          <div className="mt-1 text-[0.8rem] text-ink-soft">
            {row && row.played > 0 ? `${row.pts} ${row.pts === 1 ? 'point' : 'points'} from ${row.played} ${row.played === 1 ? 'match' : 'matches'}, goal difference ${row.gd > 0 ? '+' : ''}${row.gd}` : 'Play a match to enter the table'}
          </div>
        </div>
        <div className={stripClass(1)}>
          <div className="label">Recent form</div>
          <div className="mt-2 flex h-[1.9rem] items-center"><FormChips form={row?.form || []} /></div>
          <div className="mt-1.5 text-[0.8rem] text-ink-soft">
            {row?.form?.length ? `Last ${row.form.length} league ${row.form.length === 1 ? 'match' : 'matches'}` : 'Your results will show here'}
          </div>
        </div>
        <div className={stripClass(2)}>
          <div className="label">Transfer budget</div>
          <div className="num mt-1.5 text-[2.2rem]">{formatMoney(career.budget)}</div>
          <div className="mt-1 text-[0.8rem] text-ink-soft">Wage bill {formatWage(wageBill(career))}</div>
        </div>
        <div className={stripClass(3)}>
          <div className="label">Squad rating</div>
          <div className="num mt-1.5 flex items-baseline gap-2 text-[2.2rem]">
            {avgOvr}<span className="font-sans text-[0.8rem] font-semibold text-ink-soft">OVR</span>
          </div>
          <div className="mt-1 truncate text-[0.8rem] text-ink-soft">
            {squad.length} players{topScorer && topScorer.stats.goals > 0 ? `, top scorer ${topScorer.name} (${topScorer.stats.goals})` : ''}
          </div>
        </div>
      </section>

      {/* ---------- Table, news, objective ---------- */}
      <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-5">
          <div className="panel overflow-hidden">
            <div className="flex items-end justify-between gap-3 px-4 pb-3 pt-4 sm:px-5 sm:pt-5">
              <div>
                <h2 className="display text-[1.65rem]">League table</h2>
                <p className="label mt-0.5">{leagueName(career)}, {seasonLabel(career.season)} season</p>
              </div>
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => onNavigate('table')}>
                Full table
                <ChevronRight />
              </button>
            </div>
            <div className="overflow-x-auto px-1.5 pb-1.5 sm:px-2.5">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="w-9 c">#</th>
                    <th>Club</th>
                    <th className="c w-10">Played</th>
                    <th className="c hidden w-12 sm:table-cell">GD</th>
                    <th className="c w-12">Pts</th>
                    <th className="hidden w-32 md:table-cell">Form</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshotRows.map((r) => {
                    const t = TEAM_BY_ID[r.teamId];
                    const isUser = r.teamId === career.clubId;
                    return (
                      <tr key={r.teamId} className={cn(isUser && 'row-user')}>
                        <td className="c num text-[1.15rem]">{r.position}</td>
                        <td>
                          <span className="flex min-w-0 items-center gap-2.5">
                            <ClubCrest team={t} size="xs" />
                            <span className={cn('truncate', isUser ? 'font-semibold' : 'font-medium')}>{t.name}</span>
                            {isUser ? <span className="chip chip-ink h-5 px-1.5 text-[0.66rem]">You</span> : null}
                          </span>
                        </td>
                        <td className="c tabular text-ink-soft">{r.played}</td>
                        <td className="c hidden tabular text-ink-soft sm:table-cell">{r.gd > 0 ? '+' : ''}{r.gd}</td>
                        <td className="c num text-[1.15rem]">{r.pts}</td>
                        <td className="hidden md:table-cell"><FormChips form={r.form} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel p-4 sm:p-5">
            <h2 className="display text-[1.65rem]">Club news</h2>
            <ul className="scroll-thin mt-2 flex max-h-[300px] flex-col overflow-y-auto pr-2">
              {career.news.slice(0, 12).map((item: any) => (
                <li key={item.id} className="news-item flex items-start gap-3 py-3">
                  <span
                    className="mt-[0.42rem] h-2 w-2 shrink-0 rounded-[3px]"
                    style={{ background: item.kind === 'board' ? 'var(--gold)' : item.kind === 'transfer' ? 'var(--club)' : 'var(--ink)' }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-[0.9rem] leading-snug text-ink">{item.text}</p>
                    <span className="label mt-1 block">
                      {item.kind === 'board' ? 'Board' : item.kind === 'transfer' ? 'Transfers' : item.kind === 'season' ? 'Season' : 'Club'} news, matchday {Math.min(item.week, career.totalWeeks)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <aside className="flex min-w-0 flex-col gap-5">
          <div className="panel p-4 sm:p-5">
            <div className="label">Board objective</div>
            <h2 className="display mt-1 text-[1.8rem] leading-[0.95]">{objective.label}</h2>
            <p className="mt-1.5 text-[0.86rem] leading-relaxed text-ink-soft">{objective.blurb}</p>

            <div className="mt-4">
              <div className="flex items-baseline justify-between">
                <span className="text-[0.84rem] text-ink-soft">Board confidence</span>
                <span className="num text-[1.2rem]">{career.confidence}%</span>
              </div>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-paper-3" role="progressbar" aria-valuenow={career.confidence} aria-valuemin={0} aria-valuemax={100} aria-label="Board confidence">
                <div className="h-full rounded-full bg-ink" style={{ width: `${career.confidence}%` }} />
              </div>
              <p className="mt-1.5 text-[0.78rem] text-ink-faint">{confidenceLine}</p>
            </div>

            <ul className="mt-4 flex flex-col gap-2.5 border-t border-ink/12 pt-4 text-[0.86rem] leading-snug">
              <li className="flex items-start gap-2.5">
                <Flag className="mt-0.5 size-4 shrink-0 text-ink-soft" />
                <span>{fixture ? <>Play or simulate <b className="font-semibold">matchday {fixture.week}</b> against {teamName(oppId)}.</> : 'The league season is complete.'}</span>
              </li>
              <li className="flex items-start gap-2.5">
                {ranked && objectiveGap === 0
                  ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ink-soft" />
                  : <Target className="mt-0.5 size-4 shrink-0 text-ink-soft" />}
                <span>
                  {!ranked
                    ? `Target: finish ${objective.targetPos}${ordinal(objective.targetPos)} or higher.`
                    : objectiveGap === 0
                      ? `You are inside the target: ${objective.label.toLowerCase()}.`
                      : `Climb ${objectiveGap} ${objectiveGap > 1 ? 'places' : 'place'} to reach ${objective.targetPos}${ordinal(objective.targetPos)} or higher.`}
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Users className="mt-0.5 size-4 shrink-0 text-ink-soft" />
                <span>{squad.length < 18 ? 'Add depth to your squad in the transfer market.' : 'Your squad has good depth for the run-in.'}</span>
              </li>
            </ul>

            <div className="mt-4 flex gap-2">
              <button type="button" className="btn btn-paper btn-sm flex-1" onClick={() => onNavigate('squad')}>Squad</button>
              <button type="button" className="btn btn-outline btn-sm flex-1" onClick={() => onNavigate('transfers')}>Transfers</button>
            </div>
          </div>

          <div className="panel p-4 sm:p-5">
            <div className="label">Your season</div>
            <div className="display mt-1 truncate text-[1.55rem]">{career.manager}</div>
            <dl className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <dt className="label">Matches played</dt>
                <dd className="num mt-0.5 text-[1.6rem]">{row?.played ?? 0}</dd>
              </div>
              <div>
                <dt className="label">Record</dt>
                <dd className="num mt-0.5 text-[1.6rem]">
                  {row ? `${row.won}W ${row.drawn}D ${row.lost}L` : '0W 0D 0L'}
                </dd>
              </div>
            </dl>
            <button type="button" className="btn btn-outline btn-sm mt-4 w-full" onClick={() => onNavigate('fixtures')}>
              View fixtures
              <ChevronRight />
            </button>
          </div>
        </aside>
      </section>
    </div>
  );
}
