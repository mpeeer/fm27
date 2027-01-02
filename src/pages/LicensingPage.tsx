import { useMemo, useState } from 'react';
import { CircleAlert, ExternalLink, Search, ShieldCheck } from 'lucide-react';
import { ClubCrest } from '@/components/ClubCrest';
import { LeagueLogo } from '@/components/LeagueLogo';
import { PlayerFace } from '@/components/PlayerFace';
import { PageHeader } from '@/components/Shared';
import { LEAGUES, LEAGUE_IDS, leagueTeams } from '../../js/clubs.js';
import { PLAYER_FACES } from '../../js/credits.js';

const CREDIT_PAGE = 48;

const SOFTWARE = [
  ['Three.js', 'MIT License', '3D match renderer'],
  ['React and React DOM', 'MIT License', 'User interface'],
  ['Vite', 'MIT License', 'Build tool and dev server'],
  ['Tailwind CSS', 'MIT License', 'Stylesheet utilities'],
  ['Radix UI and shadcn/ui', 'MIT License', 'Dialog, select, tabs and toggle primitives'],
  ['Lucide', 'ISC License', 'Interface icons'],
  ['Sonner', 'MIT License', 'Toast notifications'],
  ['Geist and Barlow Condensed', 'SIL Open Font License 1.1', 'Text and display typefaces (self-hosted)'],
];

export function LicensingPage() {
  const [query, setQuery] = useState('');
  const [visible, setVisible] = useState(CREDIT_PAGE);

  const credits = useMemo(
    () => Object.entries(PLAYER_FACES as Record<string, { file: string; artist: string; license: string; creditUrl: string }>)
      .sort((a, b) => a[0].localeCompare(b[0])),
    [],
  );
  const q = query.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!q) return credits;
    return credits.filter(([name, info]) =>
      name.toLowerCase().includes(q)
      || String(info.artist || '').toLowerCase().includes(q)
      || String(info.license || '').toLowerCase().includes(q),
    );
  }, [credits, q]);
  const shown = filtered.slice(0, visible);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Licensing and credits"
        lead="Golden Goal 27 is an independent fan project. It has no licence agreement or partnership with any league, club or player. Real names, crests and photos appear for identification and attribution only."
      >
        <span className="chip chip-outline">
          <ShieldCheck className="size-3.5" />
          Identification only
        </span>
      </PageHeader>

      <section className="panel-quiet flex items-start gap-3 p-4 text-[0.86rem] leading-relaxed text-ink-soft" aria-label="No licence agreement">
        <CircleAlert className="mt-0.5 size-4 shrink-0 text-ink-soft" />
        <p>
          <b className="font-semibold text-ink">No real licences are held.</b> Competition names and logos, club names,
          nicknames, home grounds, foundation years, colours and crests belong to their owners and are shown for
          identification only. Player photos are free Wikimedia Commons images used under the licence named next to
          each photo. Squad data follows public 2026/27 information; ratings, values, wages, styles and results are
          the game&apos;s own estimates.
        </p>
      </section>

      {/* ---------- Competitions and clubs ---------- */}
      <section aria-label="Competitions and clubs" className="grid gap-5 lg:grid-cols-2">
        {LEAGUE_IDS.map((id: string) => {
          const lg = (LEAGUES as any)[id];
          const teams = leagueTeams(id);
          return (
            <div key={id} className="panel overflow-hidden">
              <div className="club-band flex items-center gap-3 px-4 py-4 sm:px-5">
                <span className="flex h-[54px] w-[92px] shrink-0 items-center justify-center rounded-[10px] bg-paper-2 px-2.5 py-1.5 text-ink shadow-[2px_2px_0_rgba(10,22,17,0.35)]">
                  <LeagueLogo league={lg} className="max-h-full w-auto max-w-full" />
                </span>
                <div className="min-w-0">
                  <div className="display truncate text-[1.55rem] leading-none">{lg.name}</div>
                  <div className="mt-1 text-[0.78rem] font-medium opacity-90">{lg.tagline}</div>
                </div>
              </div>
              <ul className="grid gap-x-4 gap-y-0 border-t-[1.5px] border-ink px-3 py-2 sm:grid-cols-2 sm:px-4">
                {teams.map((t: any) => (
                  <li key={t.id} className="flex min-w-0 items-center gap-2.5 border-b border-ink/10 py-2 last:border-b-0">
                    <ClubCrest team={t} size="xs" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.84rem] font-semibold leading-tight text-ink">{t.name}</span>
                      <span className="block truncate text-[0.7rem] leading-tight text-ink-soft">{t.stadium}, est. {t.founded}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
        <p className="text-[0.78rem] leading-relaxed text-ink-faint lg:col-span-2">
          Club crests and competition logos are the trademarks of their respective owners. They are reproduced here
          without a licence from those owners, solely to identify each club and competition, and this project claims
          no rights in them. Women&apos;s Super League clubs that have no separate crest file use the crest of their
          parent club for identification (for example, Arsenal Women use the Arsenal crest). Club colours, nicknames
          and stadium names follow public records. The stadium models in the 3D match are original designs built from
          each club&apos;s colours; they are not copies of the real grounds.
        </p>
      </section>

      {/* ---------- What is real and what is estimated ---------- */}
      <section aria-label="Data notes" className="grid gap-4 md:grid-cols-2">
        <div className="panel p-4 sm:p-5">
          <div className="label">Public information</div>
          <h2 className="display mt-0.5 text-[1.6rem]">Taken from public records</h2>
          <ul className="mt-2.5 flex list-disc flex-col gap-1.5 pl-4 text-[0.86rem] leading-relaxed text-ink-soft">
            <li>Competitions, clubs, nicknames, cities, home grounds, foundation years and club colours.</li>
            <li>2026/27 first-team squad lists: player names, shirt numbers, positions, ages and nationalities.</li>
            <li>Official club crests and league logos (for identification only, see above).</li>
            <li>Free player photos from Wikimedia Commons, each with its author and licence.</li>
          </ul>
        </div>
        <div className="panel p-4 sm:p-5">
          <div className="label">Game estimates</div>
          <h2 className="display mt-0.5 text-[1.6rem]">Created for this game</h2>
          <ul className="mt-2.5 flex list-disc flex-col gap-1.5 pl-4 text-[0.86rem] leading-relaxed text-ink-soft">
            <li>Club strength, player ratings, potential, form, morale, market values and wages.</li>
            <li>Tactical styles, kit patterns in the 3D match, stadium designs and crowd scenes.</li>
            <li>Transfer fees, budgets, board objectives and confidence.</li>
            <li>Fixture lists, simulated results, match commentary and news stories.</li>
          </ul>
        </div>
      </section>

      {/* ---------- Player photo credits ---------- */}
      <section className="panel overflow-hidden" aria-label="Player photo credits">
        <div className="flex flex-col gap-3 px-4 pb-3 pt-4 sm:flex-row sm:items-end sm:justify-between sm:px-5 sm:pt-5">
          <div>
            <div className="label">Player photos</div>
            <h2 className="display mt-0.5 text-[1.65rem]">Photo credits</h2>
            <p className="mt-1 max-w-[62ch] text-[0.86rem] leading-relaxed text-ink-soft">
              {credits.length} player photos from Wikimedia Commons, cropped to a square. Each photo keeps its author and
              licence; select a credit to open the source file. Players without a free photo use an initials card.
              The same list is in <code className="text-[0.78rem]">public/faces/CREDITS.md</code>.
            </p>
          </div>
          <span className="chip chip-outline shrink-0">{credits.length} credits</span>
        </div>

        <div className="border-t-[1.5px] border-ink bg-paper px-4 py-4 sm:px-5">
          <label htmlFor="credit-search" className="label block">Search credits</label>
          <div className="relative mt-1.5 max-w-[420px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint" />
            <input
              id="credit-search"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setVisible(CREDIT_PAGE); }}
              placeholder="Player, photographer or licence"
              className="paper-input paper-input-search w-full"
              autoComplete="off"
            />
          </div>
          <p className="mt-1.5 text-[0.78rem] text-ink-faint" role="status">
            {filtered.length} of {credits.length} credits shown
          </p>
        </div>

        {shown.length ? (
          <>
            <ul className="scroll-thin grid max-h-[560px] gap-x-4 overflow-y-auto border-t border-ink/15 px-4 py-1 sm:grid-cols-2 sm:px-5">
              {shown.map(([name, info]) => (
                <li key={name} className="flex min-w-0 items-center gap-3 border-b border-ink/10 py-2.5 last:border-b-0">
                  <PlayerFace name={name} face={info.file.replace(/\.webp$/i, '')} size="xs" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.86rem] font-semibold leading-tight text-ink">{name}</span>
                    <span className="mt-0.5 block truncate text-[0.72rem] leading-tight text-ink-soft" title={`${info.artist}, ${info.license}`}>
                      {info.artist}, {info.license}
                    </span>
                  </span>
                  <a
                    href={info.creditUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 text-[0.74rem] font-semibold text-ink underline decoration-ink/30 underline-offset-2 hover:decoration-ink"
                    aria-label={`Source file for ${name} on Wikimedia Commons`}
                  >
                    Source
                    <ExternalLink className="size-3" />
                  </a>
                </li>
              ))}
            </ul>
            <div className="flex flex-col items-stretch gap-3 border-t-[1.5px] border-ink bg-paper px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <span className="text-[0.8rem] text-ink-soft">
                Showing {shown.length} of {filtered.length} credit{filtered.length === 1 ? '' : 's'}
              </span>
              {visible < filtered.length ? (
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setVisible((v) => v + CREDIT_PAGE)}>
                  Load more credits
                </button>
              ) : null}
            </div>
          </>
        ) : (
          <div className="border-t border-ink/15 px-4 py-10 text-center">
            <p className="display text-[1.4rem]">No credits match your search</p>
            <p className="mt-1 text-[0.82rem] text-ink-soft">Try a player name, photographer or licence.</p>
          </div>
        )}
      </section>

      {/* ---------- Software and fonts ---------- */}
      <section className="panel overflow-hidden" aria-label="Software notices">
        <div className="px-4 pb-3 pt-4 sm:px-5 sm:pt-5">
          <div className="label">Software</div>
          <h2 className="display mt-0.5 text-[1.65rem]">Tools and typefaces</h2>
        </div>
        <ul className="grid gap-x-6 border-t-[1.5px] border-ink px-4 py-2 sm:grid-cols-2 sm:px-5">
          {SOFTWARE.map(([name, license, use]) => (
            <li key={name} className="flex min-w-0 items-baseline justify-between gap-3 border-b border-ink/10 py-2 last:border-b-0">
              <span className="min-w-0">
                <span className="block truncate text-[0.86rem] font-semibold text-ink">{name}</span>
                <span className="block truncate text-[0.72rem] text-ink-soft">{use}</span>
              </span>
              <span className="shrink-0 text-[0.74rem] font-medium text-ink-soft">{license}</span>
            </li>
          ))}
        </ul>
      </section>

      <p className="text-[0.78rem] leading-relaxed text-ink-faint">
        Golden Goal 27 is not affiliated with, endorsed by or sponsored by the Premier League, the Women&apos;s Super
        League, the Football Association, any club, league or player. Requests to remove any name, crest or photo
        will be honoured. This page is a plain statement of how third-party material is used, not legal advice.
      </p>
    </div>
  );
}
