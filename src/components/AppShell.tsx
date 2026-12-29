import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  ArrowRight,
  Bookmark,
  CalendarDays,
  Check,
  ChevronDown,
  CirclePlay,
  GripVertical,
  Inbox,
  LogOut,
  Menu,
  Settings2,
  Star,
  X,
} from 'lucide-react';
import { CLUB_MAP, LEAGUES, totalRoundsFor } from '../game/data';
import { currentDateIso } from '../game/career';
import { formatDateLong, initials, moneyShort } from '../game/format';
import { teamName } from '../game/player';
import type { Career } from '../game/types';
import {
  AREAS,
  AREA_SCREENS,
  SCREEN_MAP,
  areaOf,
  type AreaId,
  type ScreenDef,
  type ScreenId,
} from '../navigation';
import type { Prefs } from '../preferences';
import { Crest, LeagueLogo, MiniMark } from './Crest';
import { LiveBadge } from './LiveData';
import { useFocusTrap } from './useFocusTrap';

interface AppShellProps {
  career: Career;
  screen: ScreenId;
  unreadCount: number;
  matchLocked: boolean;
  prefs: Prefs;
  onNavigate: (screen: ScreenId) => void;
  onSaveExit: () => void;
  onOpenPrefs: () => void;
  onEditBookmarks: () => void;
  onToggleBookmark: (screen: ScreenId) => void;
  onReorderBookmarks: (bookmarks: ScreenId[]) => void;
  controlPanel: ReactNode;
  children: ReactNode;
}

export function AppShell({
  career,
  screen,
  unreadCount,
  matchLocked,
  prefs,
  onNavigate,
  onSaveExit,
  onOpenPrefs,
  onEditBookmarks,
  onToggleBookmark,
  onReorderBookmarks,
  controlPanel,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<AreaId | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const navRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const caretRefs = useRef<Partial<Record<AreaId, HTMLButtonElement | null>>>({});
  useFocusTrap(sheetRef, mobileOpen);

  useEffect(() => {
    setOpenMenu(null);
    setMobileOpen(false);
    setDragIndex(null);
    setDragOver(null);
  }, [screen]);

  useEffect(() => {
    setOpenMenu(null);
  }, [matchLocked]);

  useEffect(() => {
    if (!openMenu) return;
    const onDown = (event: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(event.target as Node)) setOpenMenu(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [openMenu]);

  // Move focus to the first screen whenever a primary dropdown opens.
  useEffect(() => {
    if (!openMenu) return;
    const frame = window.requestAnimationFrame(() => {
      menuRef.current?.querySelector<HTMLElement>('.primary-menu-item')?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [openMenu]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const club = CLUB_MAP[career.clubId];
  const fullClubName = teamName(career.userTeamId);
  const league = LEAGUES[career.leagueId];
  const dateLabel = formatDateLong(currentDateIso(career));
  const roundLabel = career.seasonComplete
    ? 'Season complete'
    : `Matchday ${Math.min(career.round + 1, totalRoundsFor(career.leagueId))} of ${totalRoundsFor(career.leagueId)}`;
  const activeArea = areaOf(screen);
  const isMatchday = activeArea === 'matchday';
  const currentScreens: ScreenDef[] = activeArea === 'matchday' ? [SCREEN_MAP.matchday] : AREA_SCREENS[activeArea];
  const bookmarked = prefs.bookmarks.includes(screen);

  const canGo = (target: ScreenId) => !matchLocked || target === screen;

  const navigate = (target: ScreenId) => {
    if (!canGo(target)) return;
    setMobileOpen(false);
    setOpenMenu(null);
    onNavigate(target);
  };

  const moveBookmark = (from: number, to: number) => {
    const last = prefs.bookmarks.length - 1;
    if (from === to || from < 0 || to < 0 || from > last || to > last) return;
    const next = [...prefs.bookmarks];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onReorderBookmarks(next);
  };

  // Arrow keys move through a primary dropdown, Escape closes it and returns focus to its arrow.
  const onMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>, areaId: AreaId) => {
    const menu = menuRef.current;
    if (!menu) return;
    const items = Array.from(menu.querySelectorAll<HTMLElement>('.primary-menu-item'));
    if (items.length === 0) return;
    const index = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      items[(index + 1) % items.length].focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      items[(index - 1 + items.length) % items.length].focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      items[0].focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1].focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setOpenMenu(null);
      window.requestAnimationFrame(() => caretRefs.current[areaId]?.focus());
    } else if (event.key === 'Tab') {
      setOpenMenu(null);
    }
  };

  const countFor = (id: ScreenId): number | null => {
    if (id === 'portal/messages') return unreadCount > 0 ? unreadCount : null;
    if (id === 'squad/shortlist' || id === 'recruitment/shortlist') return career.shortlist.length > 0 ? career.shortlist.length : null;
    if (id === 'recruitment/free-agents') return career.freeAgents.length > 0 ? career.freeAgents.length : null;
    if (id === 'club/competitions' && career.seasonComplete) return -1;
    return null;
  };

  const clubStyle = {
    '--club-primary': club.colors.primary,
    '--club-secondary': club.colors.secondary,
    '--club-accent': club.colors.accent,
  } as CSSProperties;

  return (
    <div className="app-shell" data-density={prefs.density} style={clubStyle}>
      <header className="top-shell">
        <div className="club-strip" aria-hidden="true" />
        <div className="topbar-main">
          <div className="brand-zone">
            <button
              className="brand-button"
              onClick={() => navigate('portal/overview')}
              disabled={matchLocked}
              aria-label="Football 27 Portal"
            >
              <MiniMark size={34} />
              <span className="brand-text">
                <strong>FOOTBALL 27</strong>
                <small>Manager edition</small>
              </span>
            </button>
            <div className="club-chip-top" title={fullClubName}>
              <Crest club={club} size={28} />
              <div>
                <strong>{club.shortName}</strong>
                <span className="club-chip-meta">
                  <LeagueLogo leagueId={career.leagueId} height={11} />
                  {league.shortName} · {career.seasonYear}/{String(career.seasonYear + 1).slice(2)}
                </span>
              </div>
            </div>
          </div>

          <div className="primary-wrap" ref={navRef}>
            <nav className="primary-nav" aria-label="Primary">
              {AREAS.map((area) => {
                const AreaIcon = area.icon;
                const activeAreaHere = activeArea === area.id;
                const menuOpen = openMenu === area.id;
                return (
                  <div className={`primary-item ${activeAreaHere ? 'current' : ''} ${menuOpen ? 'open' : ''}`} key={area.id}>
                    <button
                      className={`primary-link ${activeAreaHere ? 'active' : ''}`}
                      onClick={() => navigate(prefs.landing[area.id])}
                      disabled={matchLocked}
                      aria-current={activeAreaHere ? 'true' : undefined}
                    >
                      <AreaIcon size={15} />
                      <span>{area.label}</span>
                    </button>
                    <button
                      ref={(element) => {
                        caretRefs.current[area.id] = element;
                      }}
                      className="primary-caret"
                      onClick={() => setOpenMenu(menuOpen ? null : area.id)}
                      disabled={matchLocked}
                      aria-label={`${area.label} screens`}
                      aria-expanded={menuOpen}
                      aria-haspopup="menu"
                    >
                      <ChevronDown size={13} />
                    </button>
                    {menuOpen && (
                      <div
                        ref={menuRef}
                        className="primary-menu"
                        role="menu"
                        aria-label={`${area.label} screens`}
                        onKeyDown={(event) => onMenuKeyDown(event, area.id)}
                      >
                        <p className="primary-menu-head">
                          <span>{area.label}</span>
                          <small>{area.blurb}</small>
                        </p>
                        {AREA_SCREENS[area.id].map((item) => {
                          const ItemIcon = item.icon;
                          const active = screen === item.id;
                          const badge = countFor(item.id);
                          return (
                            <button
                              key={item.id}
                              role="menuitem"
                              className={`primary-menu-item ${active ? 'active' : ''}`}
                              onClick={() => navigate(item.id)}
                            >
                              <span className="primary-menu-icon">
                                <ItemIcon size={16} />
                              </span>
                              <span className="primary-menu-copy">
                                <strong>
                                  {item.label}
                                  {badge !== null && badge > 0 && <span className="menu-count">{badge}</span>}
                                  {badge === -1 && <span className="menu-count">New</span>}
                                </strong>
                                <small>{item.blurb}</small>
                              </span>
                              {active && <Check size={15} className="primary-menu-check" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
          </div>

          <div className="topbar-actions">
            <div className="topbar-budget">
              <span>Budget</span>
              <strong>{moneyShort(career.finances.transferBudget)}</strong>
            </div>
            <button
              className="icon-btn inbox-button"
              onClick={() => navigate('portal/messages')}
              disabled={matchLocked}
              aria-label={`Open messages, ${unreadCount} unread`}
              title="Messages"
            >
              <Inbox size={19} />
              {unreadCount > 0 && <span className="count-badge">{unreadCount > 9 ? '9+' : unreadCount}</span>}
            </button>
            <button
              className="icon-btn save-exit-btn"
              onClick={onSaveExit}
              disabled={matchLocked}
              aria-label="Save and exit"
              title="Save & exit"
            >
              <LogOut size={18} />
            </button>
            <button
              className="icon-btn prefs-btn"
              onClick={onOpenPrefs}
              aria-label="Preferences"
              title="Preferences"
            >
              <Settings2 size={18} />
            </button>
            {!isMatchday && !matchLocked && (
              <>
                {career.seasonComplete ? (
                  <button className="btn btn-primary btn-sm topbar-cta" onClick={() => navigate('club/competitions')}>
                    Season review <ArrowRight size={15} />
                  </button>
                ) : (
                  <button className="btn btn-primary btn-sm topbar-cta" onClick={() => navigate('matchday')}>
                    Matchday {String(career.round + 1).padStart(2, '0')} <ArrowRight size={15} />
                  </button>
                )}
              </>
            )}
            {matchLocked && (
              <span className="live-chip">
                <i /> Match live
              </span>
            )}
            <button className="icon-btn menu-btn" onClick={() => setMobileOpen(true)} aria-label="Open full menu">
              <Menu size={19} />
            </button>
          </div>
        </div>

        <div className="subbar">
          <nav className="secondary-nav" aria-label="Secondary">
            {currentScreens.map((item) => {
              const ItemIcon = item.icon;
              const active = screen === item.id;
              const badge = countFor(item.id);
              return (
                <button
                  key={item.id}
                  className={`secondary-link ${active ? 'active' : ''}`}
                  onClick={() => navigate(item.id)}
                  disabled={!canGo(item.id)}
                  aria-current={active ? 'page' : undefined}
                >
                  <ItemIcon size={15} />
                  <span>{item.label}</span>
                  {badge !== null && badge > 0 && <span className="sub-count">{badge}</span>}
                  {badge === -1 && <span className="sub-count">New</span>}
                </button>
              );
            })}
          </nav>
          <div className="subbar-tools">
            <LiveBadge />
            <span className="subbar-date">
              <CalendarDays size={14} />
              <span>{dateLabel}</span>
            </span>
            <span className="topbar-round">{roundLabel}</span>
            {!isMatchday && (
              <button
                className={`bookmark-toggle ${bookmarked ? 'on' : ''}`}
                onClick={() => onToggleBookmark(screen)}
                aria-pressed={bookmarked}
                title={bookmarked ? 'Remove this screen from bookmarks' : 'Bookmark this screen'}
              >
                <Star size={14} fill={bookmarked ? 'currentColor' : 'none'} />
                <span>{bookmarked ? 'Bookmarked' : 'Bookmark'}</span>
              </button>
            )}
          </div>
        </div>

        {prefs.bookmarks.length > 0 && (
          <div className="bookmark-bar" aria-label="Bookmarks bar">
            <span className="bookmark-label">
              <Bookmark size={13} /> Bookmarks
            </span>
            <div className="bookmark-list">
              {prefs.bookmarks.map((id, index) => {
                const item = SCREEN_MAP[id];
                const ItemIcon = item.icon;
                const active = screen === id;
                const dragging = dragIndex === index;
                const dropTarget = dragOver === index && dragIndex !== null && dragIndex !== index;
                return (
                  <span
                    key={id}
                    className={`bookmark-chip ${active ? 'active' : ''} ${dragging ? 'dragging' : ''} ${dropTarget ? 'drag-over' : ''}`}
                    draggable
                    title="Drag to reorder"
                    onDragStart={(event) => {
                      setDragIndex(index);
                      event.dataTransfer.effectAllowed = 'move';
                      event.dataTransfer.setData('text/plain', id);
                    }}
                    onDragOver={(event) => {
                      if (dragIndex === null) return;
                      event.preventDefault();
                      event.dataTransfer.dropEffect = 'move';
                      if (dragOver !== index) setDragOver(index);
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      if (dragIndex !== null) moveBookmark(dragIndex, index);
                      setDragIndex(null);
                      setDragOver(null);
                    }}
                    onDragEnd={() => {
                      setDragIndex(null);
                      setDragOver(null);
                    }}
                  >
                    <span className="bookmark-grip" aria-hidden="true">
                      <GripVertical size={12} />
                    </span>
                    <button
                      className="bookmark-go"
                      onClick={() => navigate(id)}
                      disabled={!canGo(id)}
                      aria-current={active ? 'page' : undefined}
                    >
                      <ItemIcon size={13} />
                      <span>{item.label}</span>
                    </button>
                    <button
                      className="bookmark-remove"
                      onClick={() => onToggleBookmark(id)}
                      aria-label={`Remove ${item.label} bookmark`}
                    >
                      <X size={12} />
                    </button>
                  </span>
                );
              })}
            </div>
            <button className="bookmark-edit" onClick={onEditBookmarks}>
              Edit
            </button>
          </div>
        )}
      </header>

      <div className="app-main">
        <main className={`page page-${screen.replace('/', '-')}`}>
          {controlPanel}
          {children}
        </main>
      </div>

      {mobileOpen && (
        <div className="nav-sheet-backdrop" onClick={() => setMobileOpen(false)}>
          <aside
            ref={sheetRef}
            tabIndex={-1}
            className="nav-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="All screens"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="nav-sheet-head">
              <div className="brand-zone">
                <MiniMark size={32} />
                <span className="brand-text">
                  <strong>FOOTBALL 27</strong>
                  <small>All screens</small>
                </span>
              </div>
              <button className="icon-btn" onClick={() => setMobileOpen(false)} aria-label="Close menu">
                <X size={18} />
              </button>
            </div>
            <div className="nav-sheet-manager">
              <span className="manager-avatar">{initials(career.manager.name)}</span>
              <div>
                <strong>{career.manager.name}</strong>
                <span>{fullClubName} · {club.shortName}</span>
              </div>
            </div>
            <div className="nav-sheet-body">
              {AREAS.map((area) => {
                const AreaIcon = area.icon;
                return (
                  <section className="nav-sheet-group" key={area.id}>
                    <p className="nav-sheet-heading">
                      <AreaIcon size={14} /> {area.label}
                      <small>{area.blurb}</small>
                    </p>
                    {AREA_SCREENS[area.id].map((item) => {
                      const ItemIcon = item.icon;
                      const active = screen === item.id;
                      const badge = countFor(item.id);
                      return (
                        <button
                          key={item.id}
                          className={`nav-sheet-link ${active ? 'active' : ''}`}
                          onClick={() => navigate(item.id)}
                          disabled={!canGo(item.id)}
                        >
                          <ItemIcon size={16} />
                          <span>{item.label}</span>
                          {badge !== null && badge > 0 && <span className="sub-count">{badge}</span>}
                          {badge === -1 && <span className="sub-count">New</span>}
                        </button>
                      );
                    })}
                  </section>
                );
              })}
              <section className="nav-sheet-group">
                <p className="nav-sheet-heading">
                  <CirclePlay size={14} /> Matchday
                  <small>Pre-match, live match and report</small>
                </p>
                <button
                  className={`nav-sheet-link ${screen === 'matchday' ? 'active' : ''}`}
                  onClick={() => navigate('matchday')}
                  disabled={!canGo('matchday')}
                >
                  <CirclePlay size={16} />
                  <span>Matchday centre</span>
                </button>
              </section>
            </div>
            <div className="nav-sheet-foot">
              <button
                className="btn btn-default btn-sm"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenPrefs();
                }}
              >
                <Settings2 size={15} /> Preferences
              </button>
              <button className="btn btn-default btn-sm" onClick={onSaveExit} disabled={matchLocked}>
                <LogOut size={15} /> Save & exit
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
