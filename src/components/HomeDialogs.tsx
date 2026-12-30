import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Check, Crosshair, Gamepad2, Keyboard, MousePointer2, Shield, Smartphone, X } from 'lucide-react';
import { CLUB_MAP, LEAGUES, clubsForLeague, totalRoundsFor } from '../game/data';
import { teamShortName } from '../game/player';
import type { Career, LeagueId } from '../game/types';
import { Crest, LeagueLogo } from './Crest';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface HomeDialogProps {
  eyebrow: string;
  title: string;
  description: string;
  titleId: string;
  variant: 'setup' | 'guide';
  footer?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Shared modal shell for the home-screen dialogs. It locks page scroll, makes the
 * page behind it inert, traps Tab inside the panel, closes on Escape or a backdrop
 * press, and gives focus back to the control that opened it.
 */
function HomeDialog({ eyebrow, title, description, titleId, variant, footer, onClose, children }: HomeDialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const panel = panelRef.current;
    const root = document.getElementById('root');
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    const wasInert = root?.hasAttribute('inert') ?? false;
    const previousAriaHidden = root?.getAttribute('aria-hidden') ?? null;

    document.body.style.overflow = 'hidden';
    if (root) {
      root.setAttribute('inert', '');
      root.setAttribute('aria-hidden', 'true');
    }
    panel?.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        closeRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (root) {
        if (!wasInert) root.removeAttribute('inert');
        if (previousAriaHidden === null) root.removeAttribute('aria-hidden');
        else root.setAttribute('aria-hidden', previousAriaHidden);
      }
      if (previouslyFocused?.isConnected) previouslyFocused.focus({ preventScroll: true });
    };
  }, []);

  const trapFocus = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return;
    const panel = panelRef.current;
    if (!panel) return;
    const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.getClientRects().length > 0);
    if (items.length === 0) {
      event.preventDefault();
      panel.focus();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey) {
      if (document.activeElement === first || document.activeElement === panel) {
        event.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const stopBackdrop = (event: MouseEvent<HTMLDivElement>) => {
    event.stopPropagation();
  };

  return createPortal(
    <div className="home-modal" onMouseDown={onClose}>
      <div
        className={`home-dialog ${variant === 'guide' ? 'gd-dialog' : 'hs-dialog'}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        ref={panelRef}
        onMouseDown={stopBackdrop}
        onKeyDown={trapFocus}
      >
        <header className="home-dialog-head">
          <div>
            <span className="home-dialog-eyebrow">{eyebrow}</span>
            <h2 id={titleId}>{title}</h2>
            <p>{description}</p>
          </div>
          <button type="button" className="home-dialog-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>
        <div className="home-dialog-body">{children}</div>
        {footer}
      </div>
    </div>,
    document.body,
  );
}

interface StartCareerDialogProps {
  savedCareer: Career | null;
  onClose: () => void;
  onStart: (input: { clubId: string; leagueId: LeagueId; managerName: string }) => void;
}

export function StartCareerDialog({ savedCareer, onClose, onStart }: StartCareerDialogProps) {
  const [leagueId, setLeagueId] = useState<LeagueId>('men');
  const [clubId, setClubId] = useState(() => clubsForLeague('men')[0].id);
  const [managerName, setManagerName] = useState('Jamie Hale');
  const [confirmReplace, setConfirmReplace] = useState(false);
  const clubs = clubsForLeague(leagueId);
  const selected = CLUB_MAP[clubId] ?? clubs[0];
  const savedShort = savedCareer ? teamShortName(savedCareer.userTeamId) : '';
  const ready = managerName.trim().length > 0;

  const handleSubmit = () => {
    if (!ready) return;
    if (savedCareer && !confirmReplace) {
      setConfirmReplace(true);
      return;
    }
    onStart({ clubId, leagueId, managerName: managerName.trim() });
  };

  const footer = (
    <footer className="home-dialog-foot">
      <span>Football 27 is an independent game, not affiliated with any league, club or player.</span>
      <span>2027/28 season</span>
    </footer>
  );

  return (
    <HomeDialog
      eyebrow="New career"
      title="Start your career"
      description="Pick a league and a club. You can start a new career at any time from the home screen."
      titleId="hs-title"
      variant="setup"
      footer={footer}
      onClose={onClose}
    >
      <form
        className="hs-form"
        onSubmit={(event) => {
          event.preventDefault();
          handleSubmit();
        }}
      >
        <div className="hs-field">
          <span className="hs-label">Choose a league</span>
          <div className="hs-leagues" role="group" aria-label="League">
            {(['men', 'women'] as LeagueId[]).map((lg) => (
              <button
                key={lg}
                type="button"
                className={`hs-league${leagueId === lg ? ' active' : ''}`}
                onClick={() => {
                  setLeagueId(lg);
                  setClubId(clubsForLeague(lg)[0].id);
                  setConfirmReplace(false);
                }}
                aria-pressed={leagueId === lg}
              >
                <LeagueLogo leagueId={lg} height={24} />
                <strong>{LEAGUES[lg].name}</strong>
                <span>
                  {clubsForLeague(lg).length} clubs · {totalRoundsFor(lg)} matchdays
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="hs-field">
          <div className="hs-label-row">
            <span className="hs-label" id="hs-club-label">
              Choose your club
            </span>
            <span className="hs-hint">{selected.stadium}</span>
          </div>
          <div className="hs-club-grid" role="group" aria-labelledby="hs-club-label">
            {clubs.map((club) => {
              const active = club.id === clubId;
              return (
                <button
                  key={club.id}
                  type="button"
                  className={`hs-club${active ? ' active' : ''}`}
                  onClick={() => {
                    setClubId(club.id);
                    setConfirmReplace(false);
                  }}
                  aria-pressed={active}
                  title={`${club.name} · ${club.city} · Squad strength ${club.strength}`}
                >
                  <Crest club={club} size={28} />
                  <span className="hs-club-text">
                    <strong>{club.shortName}</strong>
                    <small>STR {club.strength}</small>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="hs-field">
          <label className="hs-label" htmlFor="home-manager-name">
            Your name
          </label>
          <input
            id="home-manager-name"
            className="hs-input"
            value={managerName}
            onChange={(event) => {
              setManagerName(event.target.value);
              setConfirmReplace(false);
            }}
            maxLength={28}
            placeholder="Enter your name"
            autoComplete="off"
          />
        </div>

        {savedCareer && (
          <p className={`hs-warning${confirmReplace ? ' is-confirm' : ''}`} role={confirmReplace ? 'alert' : undefined}>
            {confirmReplace
              ? `Click again to replace your saved ${savedShort} career. This cannot be undone.`
              : `Starting a new career replaces your saved ${savedShort} career on this device.`}
          </p>
        )}

        <button type="submit" className="hs-submit" disabled={!ready}>
          {savedCareer ? (confirmReplace ? 'Replace saved career' : 'Start new career') : 'Start your career'}
          <ArrowRight size={18} />
        </button>
        <p className="hs-note">
          <Shield size={13} /> Autosaves on this device. No account needed. <Crosshair size={13} /> Real 2026/27 squads;
          ratings are game estimates.
        </p>
      </form>
    </HomeDialog>
  );
}

interface ControlsDialogProps {
  onClose: () => void;
}

export function ControlsDialog({ onClose }: ControlsDialogProps) {
  const footer = (
    <footer className="home-dialog-foot gd-foot">
      <span>Press H at any time on the home screen to open this guide.</span>
      <button type="button" className="home-cta gd-done" onClick={onClose}>
        <span className="home-cta-key" aria-hidden="true">
          <Check size={14} />
        </span>
        <span>Got it</span>
      </button>
    </footer>
  );

  return (
    <HomeDialog
      eyebrow="How to play"
      title="Take the controls"
      description="One player is yours. Your team-mates and the opponents play with AI. Every league match is 11 v 11."
      titleId="gd-title"
      variant="guide"
      footer={footer}
      onClose={onClose}
    >
      <div className="gd-grid">
        <section className="gd-card">
          <h3 className="gd-card-head">
            <MousePointer2 size={15} /> Mouse
          </h3>
          <ul className="gd-list">
            <li>
              <span>Run</span>
              <span className="gd-keys">
                <kbd>Move mouse</kbd>
              </span>
            </li>
            <li>
              <span>Pass or tackle</span>
              <span className="gd-keys">
                <kbd>Left click</kbd>
              </span>
            </li>
            <li>
              <span>Shoot</span>
              <span className="gd-keys">
                <kbd>Hold right click</kbd>
              </span>
            </li>
            <li>
              <span>Switch player</span>
              <span className="gd-keys">
                <kbd>Middle click</kbd>
              </span>
            </li>
          </ul>
        </section>

        <section className="gd-card">
          <h3 className="gd-card-head">
            <Keyboard size={15} /> Keyboard
          </h3>
          <ul className="gd-list">
            <li>
              <span>Move</span>
              <span className="gd-keys">
                <kbd>W A S D</kbd>
                <kbd>Arrows</kbd>
              </span>
            </li>
            <li>
              <span>Pass or tackle</span>
              <span className="gd-keys">
                <kbd>E</kbd>
              </span>
            </li>
            <li>
              <span>Shoot</span>
              <span className="gd-keys">
                <kbd>Hold Space</kbd>
              </span>
            </li>
            <li>
              <span>Sprint or trigger a run</span>
              <span className="gd-keys">
                <kbd>Shift</kbd>
              </span>
            </li>
            <li>
              <span>Switch player</span>
              <span className="gd-keys">
                <kbd>Tab</kbd>
              </span>
            </li>
            <li>
              <span>Camera · controls · pause</span>
              <span className="gd-keys">
                <kbd>C</kbd>
                <kbd>H</kbd>
                <kbd>Esc</kbd>
              </span>
            </li>
          </ul>
        </section>

        <section className="gd-card">
          <h3 className="gd-card-head">
            <Smartphone size={15} /> Touch
          </h3>
          <ul className="gd-list">
            <li>
              <span>Move</span>
              <span className="gd-keys">
                <kbd>Left stick</kbd>
              </span>
            </li>
            <li>
              <span>Pass or tackle</span>
              <span className="gd-keys">
                <kbd>Pass</kbd>
              </span>
            </li>
            <li>
              <span>Sprint, switch, shoot</span>
              <span className="gd-keys">
                <kbd>Action buttons</kbd>
              </span>
            </li>
            <li>
              <span>Change camera</span>
              <span className="gd-keys">
                <kbd>Camera button</kbd>
              </span>
            </li>
          </ul>
        </section>

        <section className="gd-card">
          <h3 className="gd-card-head">
            <Gamepad2 size={15} /> Matchday tips
          </h3>
          <ul className="gd-tips">
            <li>Start a career, pick your club, then play its next fixture from the career hub.</li>
            <li>Play every match yourself, or simulate a fixture from the pre-match screen.</li>
            <li>With the ball, hold Sprint to send a team-mate on a forward run.</li>
            <li>Without the ball, press Pass or E to make a tackle yourself.</li>
          </ul>
        </section>
      </div>
    </HomeDialog>
  );
}
