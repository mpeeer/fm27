import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Gamepad2,
  MoreHorizontal,
  Play,
  Plus,
  RefreshCw,
  Settings2,
  Trophy,
} from 'lucide-react';
import { CLUB_MAP, assetUrl, clubsForLeague, totalRoundsFor } from '../game/data';
import { teamName, teamShortName } from '../game/player';
import type { Career, LeagueId } from '../game/types';
import { Crest } from '../components/Crest';
import { useLiveData } from '../components/LiveData';
import { ControlsDialog, StartCareerDialog } from '../components/HomeDialogs';
import type { ScreenId } from '../navigation';

interface TitlePageProps {
  savedCareer: Career | null;
  onStart: (input: { clubId: string; leagueId: LeagueId; managerName: string }) => void;
  onContinue: (screen?: ScreenId) => void;
}

type SlideId = 'matchday' | 'transfers' | 'kickoff' | 'guide' | 'seasons' | 'leagues' | 'career' | 'live';
type SlideAction = 'hub' | 'transfers' | 'league' | 'setup' | 'controls' | 'refresh';

interface HomeSlide {
  id: SlideId;
  label: string;
  mark: string;
  markClass?: string;
  meta: string;
  title: string;
  sub: string;
  cta: string;
  action: SlideAction;
  secondary?: { label: string; action: SlideAction };
  busy?: boolean;
}

// The seventh slot is the default feature, so the menu keeps the same rhythm as the reference layout.
const MENU_ORDER: SlideId[] = ['matchday', 'transfers', 'kickoff', 'guide', 'seasons', 'leagues', 'career', 'live'];
// Matches the stacked layout in styles-fc27.css: narrow windows, portrait tablets and short landscape phones.
const STACKED_QUERY =
  '(max-width: 1100px) and (max-aspect-ratio: 11/10), (max-width: 819px), (max-width: 1100px) and (max-height: 520px)';

export function TitlePage({ savedCareer, onStart, onContinue }: TitlePageProps) {
  const [slideId, setSlideId] = useState<SlideId>('career');
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const { status: liveStatus, refresh: refreshLive } = useLiveData();
  const rootRef = useRef<HTMLDivElement>(null);
  const optionsRef = useRef<HTMLDivElement>(null);
  const optionsBtnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLElement>(null);

  const savedRounds = savedCareer ? totalRoundsFor(savedCareer.leagueId) : 0;
  const savedMatchday = savedCareer ? Math.min(savedCareer.round + 1, savedRounds) : 0;
  const savedComplete = savedCareer?.seasonComplete ?? false;
  const savedTeamShort = savedCareer ? teamShortName(savedCareer.userTeamId) : '';
  const savedTeamFull = savedCareer ? teamName(savedCareer.userTeamId) : '';
  const savedClub = savedCareer ? CLUB_MAP[savedCareer.clubId] ?? clubsForLeague(savedCareer.leagueId)[0] : null;
  const savedProgress = savedComplete ? 'Season complete' : `Matchday ${savedMatchday} of ${savedRounds}`;

  const liveMeta =
    liveStatus === 'live'
      ? 'Feed online · refreshes every 30 s'
      : liveStatus === 'checking'
        ? 'Checking the live feed…'
        : 'Feed offline · built-in squads in use';
  const liveOptionLabel =
    liveStatus === 'live' ? 'Feed online' : liveStatus === 'checking' ? 'Checking the feed…' : 'Offline · built-in squads in use';

  const nextMatchCta = savedComplete ? 'Open career hub' : 'Play next match';
  const savedSecondary: { label: string; action: SlideAction } = { label: 'New career', action: 'setup' };
  const freshSecondary: { label: string; action: SlideAction } = { label: 'How to play', action: 'controls' };

  const slides: Record<SlideId, HomeSlide> = {
    matchday: {
      id: 'matchday',
      label: 'Matchday',
      mark: '11v11',
      markClass: 'is-compact',
      meta: 'Full 11-v-11 matches · Four camera views',
      title: 'Every match, under the lights.',
      sub: '11 v 11 · Four cameras · Full-time reports',
      cta: savedCareer ? nextMatchCta : 'Start your career',
      action: savedCareer ? 'hub' : 'setup',
      secondary: savedCareer ? savedSecondary : freshSecondary,
    },
    transfers: {
      id: 'transfers',
      label: 'Transfers',
      mark: 'DEAL',
      markClass: 'is-compact',
      meta: 'Market and free agents · Live talks',
      title: 'Build the squad. Beat the window.',
      sub: 'Live talks · Tension meter · Signing reveals',
      cta: savedCareer ? 'Open transfers' : 'Start your career',
      action: savedCareer ? 'transfers' : 'setup',
      secondary: savedCareer ? savedSecondary : freshSecondary,
    },
    kickoff: {
      id: 'kickoff',
      label: 'Kick Off',
      mark: '90′',
      meta: 'Every league match · Home and away',
      title: 'Step onto the pitch.',
      sub: 'Pass · Sprint · Tackle · Shoot',
      cta: savedCareer ? nextMatchCta : 'Start your career',
      action: savedCareer ? 'hub' : 'setup',
      secondary: savedCareer ? savedSecondary : freshSecondary,
    },
    guide: {
      id: 'guide',
      label: 'How to Play',
      mark: '?',
      meta: 'Mouse · Keyboard · Touch',
      title: 'Pick it up in minutes.',
      sub: 'Simple controls · Smart team-mates · Full matches',
      cta: 'Open controls guide',
      action: 'controls',
    },
    seasons: {
      id: 'seasons',
      label: 'Seasons',
      mark: '38',
      meta: 'Premier League: 38 matchdays · WSL: 26',
      title: 'One season. Every matchday.',
      sub: 'Play every round · Chase the title · Go again',
      cta: savedCareer ? 'View league' : 'Start your career',
      action: savedCareer ? 'league' : 'setup',
      secondary: savedCareer ? savedSecondary : freshSecondary,
    },
    leagues: {
      id: 'leagues',
      label: 'Leagues',
      mark: '2',
      meta: '34 clubs · 680 real players',
      title: 'Two leagues. One stage.',
      sub: 'Premier League · Women’s Super League',
      cta: savedCareer ? 'View league' : 'Start your career',
      action: savedCareer ? 'league' : 'setup',
      secondary: savedCareer ? savedSecondary : freshSecondary,
    },
    career: {
      id: 'career',
      label: 'Career Mode',
      mark: 'F27',
      meta: savedCareer ? `${savedTeamFull} · ${savedProgress}` : '34 clubs · 680 real players',
      title: 'Take the club all the way.',
      sub: 'Play every match · Sign new stars · Win the league',
      cta: savedCareer ? 'Continue career' : 'Start your career',
      action: savedCareer ? 'hub' : 'setup',
      secondary: savedCareer ? savedSecondary : freshSecondary,
    },
    live: {
      id: 'live',
      label: 'Live Data',
      mark: 'LIVE',
      markClass: 'is-compact',
      meta: liveMeta,
      title: 'Real squads. Always up to date.',
      sub: 'Auto-refresh · Every 30 seconds · No reload',
      cta: liveStatus === 'checking' ? 'Checking live data…' : 'Check live data',
      action: 'refresh',
      secondary: freshSecondary,
      busy: liveStatus === 'checking',
    },
  };

  const active = slides[slideId];

  const runAction = useCallback(
    (action: SlideAction) => {
      setOptionsOpen(false);
      switch (action) {
        case 'hub':
          onContinue('hub');
          break;
        case 'transfers':
          onContinue('transfers');
          break;
        case 'league':
          onContinue('league');
          break;
        case 'setup':
          setSetupOpen(true);
          break;
        case 'controls':
          setControlsOpen(true);
          break;
        case 'refresh':
          refreshLive();
          break;
      }
    },
    [onContinue, refreshLive],
  );

  const stepSlide = useCallback((direction: number) => {
    setOptionsOpen(false);
    setSlideId((current) => {
      const index = MENU_ORDER.indexOf(current);
      return MENU_ORDER[(index + direction + MENU_ORDER.length) % MENU_ORDER.length];
    });
  }, []);

  const selectSlide = (id: SlideId) => {
    setSlideId(id);
    setOptionsOpen(false);
  };

  // On the stacked layout the menu scrolls sideways: keep the active mode in view,
  // including when the window is resized or a tablet is rotated into portrait.
  useEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const stacked = window.matchMedia(STACKED_QUERY);
    const centerActive = () => {
      if (!stacked.matches) return;
      const item = menu.querySelector<HTMLElement>('.home-menu-item.is-active');
      if (!item) return;
      const left = item.offsetLeft - (menu.clientWidth - item.clientWidth) / 2;
      menu.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
    };
    centerActive();
    let frame = 0;
    const onResize = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(centerActive);
    };
    stacked.addEventListener('change', centerActive);
    window.addEventListener('resize', onResize);
    return () => {
      window.cancelAnimationFrame(frame);
      stacked.removeEventListener('change', centerActive);
      window.removeEventListener('resize', onResize);
    };
  }, [slideId]);

  // Close the Options popover on an outside press.
  useEffect(() => {
    if (!optionsOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (optionsRef.current && !optionsRef.current.contains(event.target as Node)) setOptionsOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [optionsOpen]);

  // Opening the popover moves focus to its first action. Escape returns focus to the trigger.
  useEffect(() => {
    if (!optionsOpen) return;
    optionsRef.current?.querySelector<HTMLButtonElement>('.home-options-item')?.focus({ preventScroll: true });
  }, [optionsOpen]);

  const openOption = (action: 'controls' | 'live' | 'setup') => {
    setOptionsOpen(false);
    optionsBtnRef.current?.focus({ preventScroll: true });
    if (action === 'live') {
      setSlideId('live');
      refreshLive();
    } else if (action === 'controls') {
      setControlsOpen(true);
    } else {
      setSetupOpen(true);
    }
  };

  // Home-screen shortcuts: left/right browse features, H opens the guide, Enter runs the primary action.
  // Dialogs own the keyboard while open, and the Options popover only handles Escape here.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (setupOpen || controlsOpen) return;
      if (optionsOpen) {
        if (event.key === 'Escape') {
          event.preventDefault();
          setOptionsOpen(false);
          optionsBtnRef.current?.focus({ preventScroll: true });
        }
        return;
      }
      const target = event.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      if (typing) return;
      if (event.key === 'Escape') return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepSlide(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepSlide(1);
      } else if (event.key === 'h' || event.key === 'H') {
        event.preventDefault();
        setOptionsOpen(false);
        setControlsOpen(true);
      } else if (event.key === 'Enter' && (!target || target === document.body || target === rootRef.current)) {
        event.preventDefault();
        runAction(active.action);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active.action, controlsOpen, optionsOpen, runAction, setupOpen, stepSlide]);

  const hubSub = savedCareer
    ? `${savedCareer.manager.name} · ${savedProgress}`
    : 'Pick a club · Start a career';

  return (
    <div className="home" ref={rootRef}>
      <div className="home-bg" aria-hidden="true">
        <picture className="home-bg-pic">
          <source srcSet={assetUrl('home-hero.webp')} type="image/webp" />
          <img className="home-bg-img" src={assetUrl('home-hero.jpg')} alt="" draggable={false} decoding="async" />
        </picture>
      </div>
      <div className="home-shade" aria-hidden="true" />

      <header className="home-top">
        <div className="home-brand" aria-label="Football 27">
          <span className="home-brand-mark" aria-hidden="true">
            F<b>27</b>
          </span>
          <span className="home-brand-div" aria-hidden="true" />
          <span className="home-brand-text">
            <strong>Football 27</strong>
            <span>2027/28</span>
          </span>
        </div>

        <div className="home-actions">
          <button
            type="button"
            className="home-round"
            onClick={() => setControlsOpen(true)}
            aria-label="How to play"
            title="How to play"
          >
            <Gamepad2 size={18} />
          </button>
          <div className="home-arrows">
            <button
              type="button"
              className="home-round"
              onClick={() => stepSlide(-1)}
              aria-label="Previous feature"
              title="Previous feature (Left arrow)"
            >
              <ChevronLeft size={19} />
            </button>
            <button
              type="button"
              className="home-round"
              onClick={() => stepSlide(1)}
              aria-label="Next feature"
              title="Next feature (Right arrow)"
            >
              <ChevronRight size={19} />
            </button>
          </div>

          <div className="home-options" ref={optionsRef}>
            <button
              type="button"
              className="home-options-btn"
              ref={optionsBtnRef}
              onClick={() => setOptionsOpen((open) => !open)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown' && !optionsOpen) {
                  event.preventDefault();
                  setOptionsOpen(true);
                }
              }}
              aria-expanded={optionsOpen}
              aria-controls="home-options-menu"
            >
              <span className="home-options-dots" aria-hidden="true">
                <MoreHorizontal size={19} />
              </span>
              <span>Options</span>
            </button>
            {optionsOpen && (
              <div className="home-options-menu" id="home-options-menu">
                <button type="button" className="home-options-item" onClick={() => openOption('controls')}>
                  <Gamepad2 size={17} />
                  <span>
                    <strong>How to play</strong>
                    <small>Controls for mouse, keys and touch</small>
                  </span>
                </button>
                <button type="button" className="home-options-item" onClick={() => openOption('live')}>
                  <RefreshCw size={17} className={liveStatus === 'checking' ? 'is-spinning' : undefined} />
                  <span>
                    <strong>Check live data</strong>
                    <small>{liveOptionLabel}</small>
                  </span>
                </button>
                <button type="button" className="home-options-item" onClick={() => openOption('setup')}>
                  <Plus size={17} />
                  <span>
                    <strong>{savedCareer ? 'Start a new career' : 'Start your career'}</strong>
                    <small>{savedCareer ? `Replaces your saved ${savedTeamShort} career` : 'Pick a league and a club'}</small>
                  </span>
                </button>
                <div className="home-options-sep" role="separator" />
                <p className="home-options-about">
                  Football 27 is an independent game. Not affiliated with any league, club or player.
                </p>
              </div>
            )}
          </div>
        </div>
      </header>

      <nav className="home-rail" aria-label="Shortcuts">
        <button
          type="button"
          className="home-rail-btn"
          onClick={() => setSetupOpen(true)}
          aria-label={savedCareer ? 'Start a new career' : 'Start your career'}
          title="New career"
        >
          <Settings2 size={15} />
        </button>
        <button
          type="button"
          className="home-rail-btn"
          onClick={() => {
            setSlideId('live');
            refreshLive();
          }}
          aria-label="Check live data"
          title="Check live data"
        >
          <RefreshCw size={14} className={liveStatus === 'checking' ? 'is-spinning' : undefined} />
        </button>
        <button
          type="button"
          className="home-rail-btn"
          onClick={() => selectSlide('leagues')}
          aria-label="Leagues"
          title="Leagues"
        >
          <Trophy size={14} />
        </button>
      </nav>

      <nav className="home-menu" aria-label="Modes and features" ref={menuRef}>
        {MENU_ORDER.map((id) => {
          const item = slides[id];
          const isActive = id === slideId;
          return (
            <button
              key={id}
              type="button"
              className={`home-menu-item${isActive ? ' is-active' : ''}`}
              onClick={() => selectSlide(id)}
              aria-current={isActive ? 'true' : undefined}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      <section className="home-feature" aria-label="Featured">
        <div className="home-feature-inner" key={active.id}>
          <span className={`home-feature-mark${active.markClass ? ` ${active.markClass}` : ''}`} aria-hidden="true">
            {active.mark}
          </span>
          <p className="home-feature-meta">{active.meta}</p>
          <h1 className="home-feature-title">{active.title}</h1>
          <p className="home-feature-sub">{active.sub}</p>
          <div className="home-feature-actions">
            <button
              type="button"
              className={`home-cta${active.busy ? ' is-busy' : ''}`}
              onClick={() => runAction(active.action)}
              disabled={active.busy}
            >
              <span className="home-cta-key" aria-hidden="true">
                {active.action === 'refresh' ? (
                  <RefreshCw size={13} className={active.busy ? 'is-spinning' : undefined} />
                ) : (
                  <Play size={12} fill="currentColor" strokeWidth={1} />
                )}
              </span>
              <span>{active.cta}</span>
            </button>
            {active.secondary && (
              <button type="button" className="home-feature-link" onClick={() => runAction(active.secondary!.action)}>
                {active.secondary.label}
              </button>
            )}
          </div>
        </div>
      </section>

      <button
        type="button"
        className="home-help"
        onClick={() => setControlsOpen(true)}
        aria-label="Help and controls"
        title="Help and controls"
      >
        <CircleHelp size={20} />
      </button>

      <aside className="home-hub" aria-label="Quick start">
        <button
          type="button"
          className="home-hub-card"
          onClick={() => runAction(savedCareer ? 'hub' : 'setup')}
          title={savedCareer ? `Continue ${savedTeamFull} career` : 'Start a career'}
        >
          <span className="home-hub-art" aria-hidden="true">
            {savedClub ? <Crest club={savedClub} size={34} /> : <b>F27</b>}
          </span>
          <span className="home-hub-text">
            <strong>{savedCareer ? savedTeamShort : 'Career mode'}</strong>
            <span>{hubSub}</span>
          </span>
          <span className="home-hub-go" aria-hidden="true">
            <ChevronRight size={15} />
          </span>
        </button>
        <div className="home-hints" aria-hidden="true">
          <span className="home-hint">
            <kbd>H</kbd> Controls
          </span>
          <span className="home-hint">
            <kbd>←</kbd>
            <kbd>→</kbd> Browse
          </span>
          <span className="home-hint">
            <kbd>Tab</kbd> Select
          </span>
        </div>
      </aside>

      {setupOpen && (
        <StartCareerDialog savedCareer={savedCareer} onClose={() => setSetupOpen(false)} onStart={onStart} />
      )}
      {controlsOpen && <ControlsDialog onClose={() => setControlsOpen(false)} />}
    </div>
  );
}
