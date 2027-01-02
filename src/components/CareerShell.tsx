import type { ReactNode } from 'react';
import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ClubCrest } from '@/components/ClubCrest';
import {
  TEAM_BY_ID, formatMoney, seasonLabel, getUserFixture,
} from '../../js/career.js';

export type CareerPage = 'hub' | 'squad' | 'transfers' | 'fixtures' | 'table' | 'licensing';

const NAV: { id: CareerPage; label: string }[] = [
  { id: 'hub', label: 'Hub' },
  { id: 'squad', label: 'Squad' },
  { id: 'transfers', label: 'Transfers' },
  { id: 'fixtures', label: 'Fixtures' },
  { id: 'table', label: 'Table' },
  { id: 'licensing', label: 'Licensing' },
];

export function CareerShell({
  career,
  page,
  onPageChange,
  onExit,
  children,
}: {
  career: any;
  page: CareerPage;
  onPageChange: (page: CareerPage) => void;
  onExit: () => void;
  children: ReactNode;
}) {
  const club = TEAM_BY_ID[career.clubId];
  const fixture = getUserFixture(career);
  return (
    <Tabs value={page} onValueChange={(v) => onPageChange(v as CareerPage)} className="gap-0">
      <div className="sticky top-0 z-30">
        <div className="shell-band" />
        <div className="border-b-[1.5px] border-ink bg-paper">
          <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
            <div className="flex h-[70px] items-center gap-3">
              <button
                type="button"
                onClick={() => onPageChange('hub')}
                className="flex min-w-0 items-center gap-3 rounded-lg text-left"
                aria-label="Go to the career hub"
              >
                <ClubCrest team={club} size="md" />
                <span className="min-w-0 leading-none">
                  <span className="display block truncate text-[1.55rem] leading-none">{club.name}</span>
                  <span className="mt-1.5 flex items-center gap-2 text-[0.76rem] font-medium text-ink-soft">
                    <span className="whitespace-nowrap">{seasonLabel(career.season)} season</span>
                    <span className="h-3 w-px bg-ink/25" aria-hidden="true" />
                    <span className="whitespace-nowrap">
                      {fixture ? `Matchday ${Math.min(career.week, career.totalWeeks)} of ${career.totalWeeks}` : 'Season complete'}
                    </span>
                  </span>
                </span>
              </button>

              <div className="ml-auto flex items-center gap-2">
                <div className="hidden h-10 items-center gap-2 rounded-[10px] bg-paper-3 px-3 sm:flex">
                  <span className="label">Budget</span>
                  <span className="num text-[1.1rem]">{formatMoney(career.budget)}</span>
                </div>
                <Button className="btn btn-quiet btn-sm" onClick={onExit} title="Save and exit to the title screen" aria-label="Save and exit to title screen">
                  <LogOut />
                  <span className="hidden sm:inline">Save and exit</span>
                </Button>
              </div>
            </div>

            <TabsList className="nav-tabs" aria-label="Career sections">
              {NAV.map((item) => (
                <TabsTrigger key={item.id} value={item.id}>
                  {item.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
        </div>
      </div>

      <TabsContent
        value={page}
        className="career-bg min-h-[calc(100vh-126px)] outline-none"
        style={{ '--club': club.primary, '--club-ink': club.ink || '#fff' } as React.CSSProperties}
      >
        <div className="mx-auto w-full max-w-[1240px] px-4 py-6 sm:px-6 sm:py-8">{children}</div>
      </TabsContent>
    </Tabs>
  );
}
