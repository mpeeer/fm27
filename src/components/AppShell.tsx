import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Building2,
  CalendarDays,
  ClipboardList,
  Dumbbell,
  Home,
  Inbox,
  LogOut,
  Menu,
  Scale,
  Telescope,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { CLUB_MAP, LEAGUES, TOTAL_ROUNDS } from '../game/data';
import { currentDateIso } from '../game/career';
import { formatDateLong, initials, moneyShort } from '../game/format';
import { teamName } from '../game/player';
import type { Career, PageId } from '../game/types';
import { Crest, MiniMark } from './Crest';

interface NavItem {
  id: PageId;
  label: string;
  icon: typeof Home;
}

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Club',
    items: [
      { id: 'home', label: 'Overview', icon: Home },
      { id: 'squad', label: 'Squad', icon: Users },
      { id: 'tactics', label: 'Tactics', icon: ClipboardList },
    ],
  },
  {
    label: 'Football',
    items: [
      { id: 'transfers', label: 'Transfers', icon: ArrowLeftRight },
      { id: 'training', label: 'Training', icon: Dumbbell },
      { id: 'scouting', label: 'Scouting', icon: Telescope },
      { id: 'season', label: 'Season', icon: Trophy },
    ],
  },
  {
    label: 'Operations',
    items: [
      { id: 'club', label: 'Club office', icon: Building2 },
      { id: 'licensing', label: 'Licensing', icon: Scale },
    ],
  },
];

interface AppShellProps {
  career: Career;
  page: PageId;
  unreadCount: number;
  matchLocked: boolean;
  onNavigate: (page: PageId) => void;
  onOpenInbox: () => void;
  onSaveExit: () => void;
  children: ReactNode;
}

export function AppShell({
  career,
  page,
  unreadCount,
  matchLocked,
  onNavigate,
  onOpenInbox,
  onSaveExit,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [page]);

  useEffect(() => {
    setMobileOpen(false);
  }, [matchLocked]);

  const club = CLUB_MAP[career.clubId];
  const fullClubName = teamName(career.userTeamId);
  const league = LEAGUES[career.leagueId];
  const dateLabel = formatDateLong(currentDateIso(career));
  const canGo = (target: PageId) => !matchLocked || target === page;

  const navigate = (target: PageId) => {
    if (!canGo(target)) return;
    onNavigate(target);
    setMobileOpen(false);
  };

  return (
    <div className="app-shell">
      <div
        className={`sidebar-overlay ${mobileOpen ? 'show' : ''}`}
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
      />
      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`} aria-label="Main navigation">
        <div className="sidebar-top">
          <button className="brand-button" onClick={() => navigate('home')} aria-label="Football 27 home">
            <MiniMark size={36} />
            <span className="brand-text">
              <strong>FOOTBALL 27</strong>
              <small>Manager edition</small>
            </span>
          </button>
          <button className="icon-btn sidebar-close" onClick={() => setMobileOpen(false)} aria-label="Close menu">
            <X size={19} />
          </button>
        </div>

        <div className="club-chip">
          <div className="club-chip-crest">
            <Crest club={club} size={40} />
          </div>
          <div className="club-chip-text">
            <strong>{fullClubName}</strong>
            <span>{league.shortName} · {career.seasonYear}/{String(career.seasonYear + 1).slice(2)}</span>
          </div>
        </div>

        <nav className="nav">
          {NAV_GROUPS.map((group) => (
            <div className="nav-group" key={group.label}>
              <p className="nav-label">{group.label}</p>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = page === item.id;
                return (
                  <button
                    key={item.id}
                    className={`nav-item ${active ? 'active' : ''}`}
                    onClick={() => navigate(item.id)}
                    disabled={!canGo(item.id)}
                    aria-current={active ? 'page' : undefined}
                  >
                    <Icon size={18} strokeWidth={active ? 2.3 : 1.9} />
                    <span>{item.label}</span>
                    {item.id === 'season' && career.seasonComplete && <span className="nav-new-dot" aria-label="Season complete" />}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="manager-card">
            <span className="manager-avatar">{initials(career.manager.name)}</span>
            <div>
              <strong>{career.manager.name}</strong>
              <span>Head coach</span>
            </div>
          </div>
          <button className="sidebar-exit" onClick={onSaveExit} disabled={matchLocked}>
            <LogOut size={16} />
            <span>Save & exit</span>
            <span className="autosave-flag"><i />Saved</span>
          </button>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-btn menu-btn" onClick={() => setMobileOpen(true)} aria-label="Open menu">
              <Menu size={20} />
            </button>
            <div className="topbar-date">
              <CalendarDays size={16} />
              <span>{dateLabel}</span>
            </div>
            <span className="topbar-round">
              {career.seasonComplete ? 'Season complete' : `Matchday ${Math.min(career.round + 1, TOTAL_ROUNDS)} of ${TOTAL_ROUNDS}`}
            </span>
          </div>
          <div className="topbar-actions">
            <div className="topbar-budget">
              <span>Transfer budget</span>
              <strong>{moneyShort(career.finances.transferBudget)}</strong>
            </div>
            <button className="icon-btn inbox-button" onClick={onOpenInbox} aria-label={`Open inbox, ${unreadCount} unread`}>
              <Inbox size={19} />
              {unreadCount > 0 && <span className="count-badge">{unreadCount > 9 ? '9+' : unreadCount}</span>}
            </button>
            {page !== 'matchday' && !matchLocked && (
              <>
                {career.seasonComplete ? (
                  <button className="btn btn-primary btn-sm topbar-cta" onClick={() => onNavigate('season')}>
                    Season review <ArrowRight size={16} />
                  </button>
                ) : (
                  <button className="btn btn-primary btn-sm topbar-cta" onClick={() => onNavigate('matchday')}>
                    Matchday {String(career.round + 1).padStart(2, '0')} <ArrowRight size={16} />
                  </button>
                )}
              </>
            )}
            {matchLocked && (
              <span className="live-chip">
                <i /> Match in progress
              </span>
            )}
          </div>
        </header>
        <main className={`page page-${page}`}>{children}</main>
      </div>
    </div>
  );
}
