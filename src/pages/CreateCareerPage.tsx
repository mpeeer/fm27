import { useState } from 'react';
import { ArrowLeft, Check, Shield, Wallet } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ClubCrest } from '@/components/ClubCrest';
import { PageHeader, inkOn } from '@/components/Shared';
import {
  TEAMS, DIFFICULTY, HALF_OPTIONS, makeObjective, startingBudget, seasonLabel,
} from '../../js/career.js';

export function CreateCareerPage({
  onBack,
  onCreate,
}: {
  onBack: () => void;
  onCreate: (opts: { clubId: string; manager: string; difficulty: string; halfId: string }) => void;
}) {
  const [clubId, setClubId] = useState('harbour');
  const [manager, setManager] = useState('Alex Morgan');
  const [difficulty, setDifficulty] = useState('normal');
  const [halfId, setHalfId] = useState('normal');
  const [nameError, setNameError] = useState(false);
  const team = TEAMS.find((t) => t.id === clubId) || TEAMS[0];
  const objective = makeObjective(team.id);
  const diff = DIFFICULTY[difficulty] || DIFFICULTY.normal;
  const half = HALF_OPTIONS.find((h) => h.id === halfId) || HALF_OPTIONS[1];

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
          lead="Pick the club you will manage this season. Every club has its own colours, squad, rating and board objective."
        />

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section aria-label="Club list" className="grid content-start gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
            {TEAMS.map((t) => {
              const selected = t.id === clubId;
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
                      <span className="num mt-1 block text-[1.7rem]">{t.rating.toFixed(1)}</span>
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
                    <span className="mt-1 text-[0.8rem] text-ink-soft">{t.city}</span>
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
              All 12 clubs, squads, kits, crests and stadiums are fictional and original. Real leagues, clubs and
              player likenesses need official licences, so they are not part of this game.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}
