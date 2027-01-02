import { useState } from 'react';
import { ArrowLeft, Check, Shield, Wallet } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ClubCrest } from '@/components/ClubCrest';
import { LeagueLogo } from '@/components/LeagueLogo';
import { PageHeader, inkOn } from '@/components/Shared';
import {
  LEAGUES, LEAGUE_IDS, TEAMS, DIFFICULTY, HALF_OPTIONS, leagueTeams, makeObjective, startingBudget, seasonLabel,
} from '../../js/career.js';

export function CreateCareerPage({
  onBack,
  onCreate,
}: {
  onBack: () => void;
  onCreate: (opts: { clubId: string; manager: string; difficulty: string; halfId: string }) => void;
}) {
  const [leagueId, setLeagueId] = useState('men');
  const [clubId, setClubId] = useState('arsenal');
  const [manager, setManager] = useState('Alex Morgan');
  const [difficulty, setDifficulty] = useState('normal');
  const [halfId, setHalfId] = useState('normal');
  const [nameError, setNameError] = useState(false);
  const clubs = leagueTeams(leagueId) as any[];
  const league: any = (LEAGUES as any)[leagueId] || LEAGUES.men;
  const team = clubs.find((t) => t.id === clubId) || clubs[0] || TEAMS[0];
  const objective = makeObjective(team.id);
  const diff = DIFFICULTY[difficulty] || DIFFICULTY.normal;
  const half = HALF_OPTIONS.find((h) => h.id === halfId) || HALF_OPTIONS[1];

  const pickLeague = (id: string) => {
    if (id === leagueId) return;
    setLeagueId(id);
    const next = leagueTeams(id) as any[];
    if (!next.some((t) => t.id === clubId)) setClubId(next[0].id);
  };

  const submit = () => {
    if (!manager.trim()) {
      setNameError(true);
      return;
    }
    setNameError(false);
    onCreate({ clubId, manager: manager.trim(), difficulty, halfId });
  };

  return (
    <div
      className="career-bg fixed inset-0 z-10 overflow-y-auto"
      style={{ '--club': team.primary, '--club-ink': team.ink || '#10241c' } as React.CSSProperties}
    >
      <div className="shell-band" />
      <div className="mx-auto max-w-[1240px] px-4 pb-14 pt-4 sm:px-6 sm:pt-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <button type="button" className="btn btn-quiet btn-sm" onClick={onBack}>
            <ArrowLeft />
            Back to title
          </button>
          <span className="chip chip-outline">{seasonLabel(1)} season</span>
        </div>

        <PageHeader
          title="Choose your club"
          lead="Pick a competition and the club you will manage this season. Every club brings its real 2026/27 squad, colours, crest, home ground and board objective."
        />

        <section aria-label="Choose a league" className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {LEAGUE_IDS.map((id: string) => {
            const lg: any = (LEAGUES as any)[id];
            const active = id === leagueId;
            return (
              <button
                key={id}
                type="button"
                onClick={() => pickLeague(id)}
                aria-pressed={active}
                className={cn(
                  'panel flex items-center gap-3 rounded-[14px] px-3.5 py-3 text-left transition-all duration-150',
                  active
                    ? 'panel-press -translate-y-0.5'
                    : 'hover:-translate-y-0.5 hover:shadow-[5px_5px_0_color-mix(in_oklab,var(--ink)_12%,transparent)]',
                )}
              >
                <span className="flex h-[52px] w-[88px] shrink-0 items-center justify-center rounded-[10px] border-[1.5px] border-ink/20 bg-paper-2 px-2.5 py-1.5">
                  <LeagueLogo league={lg} className="max-h-full w-auto max-w-full" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="display block truncate text-[1.35rem] leading-none">{lg.name}</span>
                  <span className="mt-1 block truncate text-[0.76rem] text-ink-soft">{lg.clubs} clubs · {lg.tagline}</span>
                </span>
                {active ? (
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-ink text-paper-2">
                    <Check className="size-3.5" />
                  </span>
                ) : null}
              </button>
            );
          })}
        </section>

        <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section aria-label="Club list" className="grid content-start gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
            {clubs.map((t) => {
              const selected = t.id === team.id;
              const obj = makeObjective(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setClubId(t.id)}
                  aria-pressed={selected}
                  className={cn(
                    'panel group relative flex flex-col overflow-hidden rounded-[14px] p-0 text-left transition-all duration-150',
                    selected
                      ? 'panel-press -translate-y-0.5'
                      : 'hover:-translate-y-0.5 hover:shadow-[5px_5px_0_color-mix(in_oklab,var(--ink)_12%,transparent)]',
                  )}
                >
                  <span
                    className="flex h-[78px] items-center justify-between px-3.5"
                    style={{ background: t.primary, color: inkOn(t.primary) }}
                  >
                    <ClubCrest team={t} size="lg" />
                    <span className="text-right leading-none">
                      <span className="block text-[0.68rem] font-semibold">Club rating</span>
                      <span className="num mt-1 block text-[1.7rem]">{Math.round(t.rating * 20)}</span>
                    </span>
                  </span>
                  <span className="flex flex-1 flex-col p-3.5">
                    <span className="flex items-center gap-2">
                      <span className="display min-w-0 flex-1 truncate text-[1.4rem] leading-none">{t.name}</span>
                      {selected ? (
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-ink text-paper-2">
                          <Check className="size-3.5" />
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-1 truncate text-[0.8rem] text-ink-soft">{t.nickname} · {t.city}</span>
                    <span className="mt-1 truncate text-[0.76rem] text-ink-faint">{t.stadium}, est. {t.founded}</span>
                    <span className="mt-3 flex items-center justify-between gap-2 border-t border-ink/12 pt-2.5 text-[0.78rem] text-ink-soft">
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <Shield className="size-3.5 shrink-0" />
                        <span className="truncate">{obj.label}</span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-ink">
                        <Wallet className="size-3.5" />£{startingBudget(t.rating)}m
                      </span>
                    </span>
                  </span>
                </button>
              );
            })}
          </section>

          <aside>
            <div className="panel panel-press p-4 sm:p-5 lg:sticky lg:top-5">
              <div className="flex items-center gap-3">
                <ClubCrest team={team} size="md" />
                <div className="min-w-0">
                  <div className="label">Your club</div>
                  <div className="display truncate text-[1.5rem] leading-none">{team.name}</div>
                </div>
              </div>

              <div className="mt-3 flex items-center gap-2 border-b border-ink/12 pb-3 text-[0.8rem] text-ink-soft">
                <LeagueLogo league={league} className="h-5 w-auto max-w-[72px]" />
                <span className="truncate">{league.name}</span>
              </div>

              <p className="mt-3 text-[0.84rem] leading-relaxed text-ink-soft">{team.bio}</p>

              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-[0.8rem]">
                <div className="min-w-0">
                  <dt className="label">Stadium</dt>
                  <dd className="mt-0.5 truncate font-semibold">{team.stadium}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="label">Founded</dt>
                  <dd className="mt-0.5 truncate font-semibold">{team.founded}</dd>
                </div>
              </dl>

              <div className="mt-4 flex flex-col gap-4">
                <div>
                  <label htmlFor="manager-name" className="label block">Manager name</label>
                  <input
                    id="manager-name"
                    value={manager}
                    maxLength={28}
                    autoComplete="off"
                    onChange={(e) => {
                      setManager(e.target.value);
                      if (e.target.value.trim()) setNameError(false);
                    }}
                    aria-invalid={nameError}
                    aria-describedby="manager-name-note"
                    placeholder="Your name"
                    className={cn('paper-input mt-1.5 w-full', nameError && 'border-red')}
                  />
                  {nameError ? (
                    <p id="manager-name-note" role="alert" className="mt-1.5 text-[0.78rem] font-medium text-red">Enter a manager name to continue.</p>
                  ) : (
                    <p id="manager-name-note" className="mt-1.5 text-[0.78rem] text-ink-faint">Shown in board updates and matchday screens.</p>
                  )}
                </div>

                <div>
                  <div className="label">Opponent level</div>
                  <ToggleGroup
                    type="single"
                    aria-label="Opponent level"
                    value={difficulty}
                    onValueChange={(v) => { if (v) setDifficulty(v); }}
                    className="seg mt-1.5 grid-cols-3"
                  >
                    {Object.values(DIFFICULTY).map((d: any) => (
                      <ToggleGroupItem key={d.id} value={d.id}>{d.label}</ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                  <p className="mt-1.5 text-[0.78rem] text-ink-faint">{diff.label}: {diff.blurb}</p>
                </div>

                <div>
                  <div className="label">Half length</div>
                  <ToggleGroup
                    type="single"
                    aria-label="Half length"
                    value={halfId}
                    onValueChange={(v) => { if (v) setHalfId(v); }}
                    className="seg mt-1.5 grid-cols-3"
                  >
                    {HALF_OPTIONS.map((h: any) => (
                      <ToggleGroupItem key={h.id} value={h.id}>{h.label}</ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                  <p className="mt-1.5 text-[0.78rem] text-ink-faint">
                    {half.hint}: {half.label} real minutes per half, shown as 45 match minutes.
                    {halfId === 'short' ? ' Quick careers.' : halfId === 'long' ? ' Full matches.' : ' Balanced pace.'}
                  </p>
                </div>
              </div>

              <dl className="mt-4 flex flex-col gap-1.5 border-t border-ink/12 pt-4 text-[0.86rem]">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-ink-soft">League</dt>
                  <dd className="font-semibold">{league.name}, {clubs.length} clubs</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-ink-soft">Season length</dt>
                  <dd className="font-semibold">{(clubs.length - 1) * 2} matchdays</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-ink-soft">Board objective</dt>
                  <dd className="font-semibold">{objective.label}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-ink-soft">Transfer budget</dt>
                  <dd className="font-semibold">£{startingBudget(team.rating)}m</dd>
                </div>
              </dl>

              <button type="button" className="btn btn-ink btn-lg mt-4 w-full" onClick={submit}>
                Start career
              </button>
              <p className="mt-2.5 text-center text-[0.76rem] text-ink-faint">
                Progress saves in this browser. You can return to the title screen at any time.
              </p>
            </div>

            <p className="mt-4 text-[0.76rem] leading-relaxed text-ink-faint">
              No official licences are held. Club names, nicknames, grounds, crests and 2026/27 squad lists are shown
              for identification only. Player photos are free Wikimedia Commons images; credits and licence notes are
              on the Licensing tab in your career. Ratings, budgets and objectives are game estimates.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}
