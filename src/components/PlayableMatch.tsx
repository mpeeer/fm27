import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CircleStop, Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import { clamp } from '../game/format';
import {
  arcadePossession,
  buildArcadeReport,
  simulateArcadeRest,
  startSecondHalf,
  stepArcade,
  type ArcadeGoal,
  type ArcadeInput,
  type ArcadeState,
  type ArcadeTeamStats,
} from '../game/arcade';
import { buildKits, createMatchView, type MatchView } from '../game/arcade3d';
import type { ClubBrand, MatchReport } from '../game/types';
import { Crest } from './Crest';

interface PlayableMatchProps {
  initialState: ArcadeState;
  homeClub: ClubBrand;
  awayClub: ClubBrand;
  homeName: string;
  awayName: string;
  onExit: () => void;
  onSimulateRest: (report: MatchReport) => void;
  onFullTime: (report: MatchReport) => void;
}

interface HudState {
  status: ArcadeState['status'];
  minute: number;
  half: 1 | 2;
  score: [number, number];
  charge: number;
  chargeActive: boolean;
  stamina: number;
  ctrlName: string;
  ctrlNumber: number;
  lastGoal: ArcadeGoal | null;
  lastEvent: string;
}

const KEY_CHIPS: { keys: string; label: string }[] = [
  { keys: 'WASD / Arrows', label: 'Move' },
  { keys: 'Shift', label: 'Sprint' },
  { keys: 'Space', label: 'Pass / Tackle' },
  { keys: 'K (hold)', label: 'Shoot' },
  { keys: 'Q / E', label: 'Switch player' },
  { keys: 'Esc', label: 'Pause' },
];

export function PlayableMatch({ initialState, homeClub, awayClub, homeName, awayName, onExit, onSimulateRest, onFullTime }: PlayableMatchProps) {
  const stateRef = useRef<ArcadeState>(initialState);
  const state = stateRef.current;
  const wrapRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<MatchView | null>(null);
  const keysRef = useRef({ up: false, down: false, left: false, right: false, sprint: false, shoot: false });
  const edgesRef = useRef({ pass: false, shootUp: false, switchPlayer: false });
  const touchRef = useRef({ x: 0, y: 0, sprint: false });
  const pausedRef = useRef(false);
  const finishedRef = useRef(false);
  const glErrorRef = useRef(false);
  const onFullTimeRef = useRef(onFullTime);
  const onSimulateRestRef = useRef(onSimulateRest);
  const onExitRef = useRef(onExit);
  onFullTimeRef.current = onFullTime;
  onSimulateRestRef.current = onSimulateRest;
  onExitRef.current = onExit;

  const kits = useMemo(() => buildKits(homeClub, awayClub), [homeClub, awayClub]);
  const kitsRef = useRef(kits);
  kitsRef.current = kits;

  const [paused, setPaused] = useState(false);
  const [glError, setGlError] = useState(false);
  const [touchMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window;
  });
  const [stick, setStick] = useState({ x: 0, y: 0, active: false });
  const [touchHeld, setTouchHeld] = useState({ sprint: false, shoot: false });
  const [hud, setHud] = useState<HudState>(() => ({
    status: state.status,
    minute: 0,
    half: 1,
    score: [0, 0],
    charge: 0,
    chargeActive: false,
    stamina: 1,
    ctrlName: state.players.find((p) => p.id === state.controlledId)?.name ?? '',
    ctrlNumber: state.players.find((p) => p.id === state.controlledId)?.number ?? 0,
    lastGoal: null,
    lastEvent: '',
  }));

  const setPause = useCallback((value: boolean) => {
    pausedRef.current = value;
    setPaused(value);
  }, []);

  // Keep the HUD in sync with the engine (throttled).
  const syncHud = useCallback(() => {
    const s = stateRef.current;
    const ctrl = s.players.find((p) => p.id === s.controlledId);
    const ev = s.events.length ? s.events[s.events.length - 1].text : '';
    setHud((prev) => {
      const minute = Math.min(90, Math.floor(s.minute));
      const next: HudState = {
        status: s.status,
        minute,
        half: s.half,
        score: [s.score[0], s.score[1]],
        charge: s.chargeActive ? s.charge : 0,
        chargeActive: s.chargeActive,
        stamina: ctrl ? ctrl.stamina : 1,
        ctrlName: ctrl ? ctrl.name : '',
        ctrlNumber: ctrl ? ctrl.number : 0,
        lastGoal: s.lastGoal,
        lastEvent: ev,
      };
      if (
        prev.status === next.status &&
        prev.minute === next.minute &&
        prev.half === next.half &&
        prev.score[0] === next.score[0] &&
        prev.score[1] === next.score[1] &&
        Math.abs(prev.charge - next.charge) < 0.08 &&
        prev.chargeActive === next.chargeActive &&
        Math.abs(prev.stamina - next.stamina) < 0.04 &&
        prev.ctrlName === next.ctrlName &&
        prev.lastEvent === next.lastEvent &&
        prev.lastGoal === next.lastGoal
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  // 3D view lifecycle: create the Three.js scene on the canvas wrap, keep it sized, dispose on exit.
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    let view: MatchView | null = null;
    try {
      view = createMatchView(wrap, kitsRef.current);
    } catch (error) {
      console.error('3D match view failed to start', error);
      glErrorRef.current = true;
      setGlError(true);
      return;
    }
    viewRef.current = view;
    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      view?.resize(Math.max(200, rect.width), Math.max(160, rect.height), Math.min(2, window.devicePixelRatio || 1));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    return () => {
      ro.disconnect();
      viewRef.current = null;
      view?.dispose();
    };
  }, []);

  // Keyboard.
  useEffect(() => {
    // Space and Enter on a focused button (for example "Start second half") keep their normal click action.
    const nativeButtonKey = (e: KeyboardEvent) =>
      (e.code === 'Space' || e.code === 'Enter') &&
      e.target instanceof HTMLElement &&
      e.target.closest('button, a, input, select, textarea, [role="button"]') !== null;
    const prevent = (e: KeyboardEvent) => {
      if (nativeButtonKey(e)) return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    };
    const down = (e: KeyboardEvent) => {
      const code = e.code;
      if (nativeButtonKey(e)) return;
      if (code === 'Escape' || code === 'KeyP') {
        const st = stateRef.current.status;
        if (st === 'halftime' || st === 'fulltime') return;
        if (!e.repeat) setPause(!pausedRef.current);
        e.preventDefault();
        return;
      }
      if (pausedRef.current) return;
      const k = keysRef.current;
      let handled = true;
      if (code === 'ArrowUp' || code === 'KeyW') k.up = true;
      else if (code === 'ArrowDown' || code === 'KeyS') k.down = true;
      else if (code === 'ArrowLeft' || code === 'KeyA') k.left = true;
      else if (code === 'ArrowRight' || code === 'KeyD') k.right = true;
      else if (code === 'ShiftLeft' || code === 'ShiftRight') k.sprint = true;
      else if (code === 'Space') {
        if (!e.repeat) edgesRef.current.pass = true;
      } else if (code === 'KeyK' || code === 'KeyF' || code === 'KeyJ') {
        if (!e.repeat) k.shoot = true;
      } else if (code === 'KeyQ' || code === 'KeyE') {
        if (!e.repeat) edgesRef.current.switchPlayer = true;
      } else handled = false;
      if (handled) prevent(e);
    };
    const up = (e: KeyboardEvent) => {
      const code = e.code;
      const k = keysRef.current;
      if (code === 'ArrowUp' || code === 'KeyW') k.up = false;
      else if (code === 'ArrowDown' || code === 'KeyS') k.down = false;
      else if (code === 'ArrowLeft' || code === 'KeyA') k.left = false;
      else if (code === 'ArrowRight' || code === 'KeyD') k.right = false;
      else if (code === 'ShiftLeft' || code === 'ShiftRight') k.sprint = false;
      else if (code === 'KeyK' || code === 'KeyF' || code === 'KeyJ') {
        if (k.shoot) {
          k.shoot = false;
          edgesRef.current.shootUp = true;
        }
      }
    };
    const blur = () => {
      keysRef.current = { up: false, down: false, left: false, right: false, sprint: false, shoot: false };
    };
    const vis = () => {
      if (document.hidden) blur();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', vis);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [setPause]);

  // Main loop: fixed-step simulation + 3D render.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let lastHud = 0;
    const step = 1 / 60;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dtReal = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      const s = stateRef.current;

      // Without a 3D view the match waits (the overlay offers Exit and Simulate rest) instead of running unseen.
      if (!pausedRef.current && !glErrorRef.current) {
        acc += dtReal;
        let steps = 0;
        while (acc >= step && steps < 5) {
          acc -= step;
          steps += 1;
          const k = keysRef.current;
          const t = touchRef.current;
          const e = edgesRef.current;
          const first = steps === 1;
          const input: ArcadeInput = {
            dx: clamp((k.right ? 1 : 0) - (k.left ? 1 : 0) + t.x, -1, 1),
            dy: clamp((k.down ? 1 : 0) - (k.up ? 1 : 0) + t.y, -1, 1),
            sprint: k.sprint || t.sprint,
            pass: first && e.pass,
            shootDown: k.shoot,
            shootUp: first && e.shootUp,
            switchPlayer: first && e.switchPlayer,
          };
          stepArcade(s, step, input, false);
          if (s.status === 'fulltime') break;
        }
        if (steps > 0) {
          edgesRef.current.pass = false;
          edgesRef.current.shootUp = false;
          edgesRef.current.switchPlayer = false;
        }
        if (s.status === 'halftime') acc = 0;
        if (s.status === 'fulltime' && !finishedRef.current) {
          finishedRef.current = true;
          onFullTimeRef.current(buildArcadeReport(s));
        }
      }

      viewRef.current?.render(s, dtReal, now);

      if (now - lastHud > 70) {
        lastHud = now;
        syncHud();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [syncHud]);

  // Touch joystick.
  const onStickPointer = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const max = rect.width / 2 - 14;
    const apply = (clientX: number, clientY: number) => {
      let dx = (clientX - cx) / max;
      let dy = (clientY - cy) / max;
      const len = Math.hypot(dx, dy);
      if (len > 1) {
        dx /= len;
        dy /= len;
      }
      touchRef.current.x = dx;
      touchRef.current.y = dy;
      setStick({ x: dx, y: dy, active: true });
    };
    if (event.type === 'pointerdown') {
      el.setPointerCapture(event.pointerId);
      apply(event.clientX, event.clientY);
    } else if (event.type === 'pointermove') {
      if (event.buttons === 0 && event.pointerType === 'mouse') return;
      apply(event.clientX, event.clientY);
    } else {
      touchRef.current.x = 0;
      touchRef.current.y = 0;
      setStick({ x: 0, y: 0, active: false });
    }
  }, []);

  const handleSimulateRest = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setPause(false);
    simulateArcadeRest(stateRef.current);
    onSimulateRestRef.current(buildArcadeReport(stateRef.current));
  };

  const handleSecondHalf = () => {
    startSecondHalf(stateRef.current);
    syncHud();
  };

  const s = stateRef.current;
  const homeShort = homeName;
  const awayShort = awayName;
  const userTeam = s.userTeam;
  const [homePoss, awayPoss] = arcadePossession(s);
  const stHome: ArcadeTeamStats = s.stats[0];
  const stAway: ArcadeTeamStats = s.stats[1];
  const passPct = (st: ArcadeTeamStats) => (st.passes > 0 ? Math.round((st.passesCompleted / st.passes) * 100) : 80);
  const goalScorer = hud.lastGoal ? s.players.find((p) => p.id === hud.lastGoal?.scorerId) : null;
  const goalAssist = hud.lastGoal ? s.players.find((p) => p.id === hud.lastGoal?.assistId) : null;
  const goalTeamName = hud.lastGoal ? (hud.lastGoal.team === 0 ? homeShort : awayShort) : '';
  const halfLengthLabel = s.half === 1 ? '1st half' : '2nd half';
  const showBanner = hud.status === 'goal' && hud.lastGoal;
  const showKickoff = hud.status === 'kickoff';

  const statRows: { label: string; home: number | string; away: number | string }[] = [
    { label: 'Possession', home: `${homePoss}%`, away: `${awayPoss}%` },
    { label: 'Shots', home: stHome.shots, away: stAway.shots },
    { label: 'On target', home: stHome.onTarget, away: stAway.onTarget },
    { label: 'Expected goals', home: stHome.xg.toFixed(2), away: stAway.xg.toFixed(2) },
    { label: 'Pass accuracy', home: `${passPct(stHome)}%`, away: `${passPct(stAway)}%` },
    { label: 'Corners', home: stHome.corners, away: stAway.corners },
  ];

  return (
    <div className={`play-root${userTeam === 0 ? ' user-home' : ' user-away'}`}>
      <div className="play-hud">
        <div className="scoreboard">
          <div className="sb-team sb-home">
            <Crest club={homeClub} size={30} />
            <span className="sb-name">{homeShort}</span>
          </div>
          <div className="sb-middle">
            <span className="sb-score">{hud.score[0]}</span>
            <span className="sb-clock">
              <strong>{hud.minute}'</strong>
              <small>{halfLengthLabel}</small>
            </span>
            <span className="sb-score">{hud.score[1]}</span>
          </div>
          <div className="sb-team sb-away">
            <span className="sb-name">{awayShort}</span>
            <Crest club={awayClub} size={30} />
          </div>
        </div>
        <div className="play-ticker">
          <span className="play-ctrl-chip">
            <b>{hud.ctrlNumber}</b> {hud.ctrlName}
          </span>
          <span className="play-event">{hud.lastEvent}</span>
          <span className="play-stamina" aria-label="Stamina">
            <i style={{ width: `${Math.round(hud.stamina * 100)}%` }} />
          </span>
        </div>
      </div>

      <div className="play-canvas-wrap" ref={wrapRef}>
        <div className="play-vignette" aria-hidden="true" />

        {showKickoff && (
          <div className="play-kickoff">
            <span>KICK-OFF</span>
            <small>{s.kickoffTeam === 0 ? homeShort : awayShort} to start</small>
          </div>
        )}

        {showBanner && hud.lastGoal && (
          <div className={`goal-banner ${hud.lastGoal.team === 0 ? 'goal-home' : 'goal-away'}`}>
            <span className="goal-word">GOAL!</span>
            <strong>{goalScorer ? goalScorer.name : goalTeamName}</strong>
            <small>
              {goalTeamName} · {hud.lastGoal.minute}'
              {goalAssist ? ` · assist ${goalAssist.name}` : ''}
            </small>
          </div>
        )}

        {hud.chargeActive && (
          <div className="charge-meter" aria-hidden="true">
            <span>POWER</span>
            <i>
              <b style={{ width: `${Math.round(hud.charge * 100)}%` }} />
            </i>
          </div>
        )}

        {hud.status === 'halftime' && (
          <div className="match-overlay">
            <div className="overlay-card">
              <span className="overlay-kicker">Half-time</span>
              <h2 className="overlay-score">
                <Crest club={homeClub} size={40} />
                <span>
                  {homeShort} {hud.score[0]}–{hud.score[1]} {awayShort}
                </span>
                <Crest club={awayClub} size={40} />
              </h2>
              <div className="overlay-stats">
                {statRows.map((row) => (
                  <div className="overlay-stat-row" key={row.label}>
                    <b>{row.home}</b>
                    <span>{row.label}</span>
                    <b>{row.away}</b>
                  </div>
                ))}
              </div>
              <button className="btn btn-primary btn-lg" onClick={handleSecondHalf} autoFocus>
                <Play size={18} /> Start second half
              </button>
            </div>
          </div>
        )}

        {glError && (
          <div className="match-overlay">
            <div className="overlay-card">
              <span className="overlay-kicker">Match view</span>
              <h2 className="overlay-title">3D view unavailable</h2>
              <p className="overlay-text">This device could not start WebGL. You can still simulate this match.</p>
              <div className="pause-actions">
                <button className="btn btn-primary btn-lg" onClick={handleSimulateRest}>
                  <SkipForward size={17} /> Simulate match
                </button>
                <button className="btn btn-ghost" onClick={() => onExitRef.current()}>
                  <ArrowLeft size={16} /> Back to career
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {!touchMode && (
        <div className="play-keybar">
          {KEY_CHIPS.map((chip) => (
            <span className="key-chip" key={chip.label}>
              <kbd>{chip.keys}</kbd> {chip.label}
            </span>
          ))}
        </div>
      )}

      {touchMode && (
        <div className="touch-controls">
          <div
            className={`touch-stick${stick.active ? ' active' : ''}`}
            onPointerDown={onStickPointer}
            onPointerMove={onStickPointer}
            onPointerUp={onStickPointer}
            onPointerCancel={onStickPointer}
            aria-label="Move"
          >
            <div className="touch-stick-nub" style={{ transform: `translate(${stick.x * 26}px, ${stick.y * 26}px)` }} />
          </div>
          <div className="touch-buttons">
            <button
              className={`touch-btn touch-sprint${touchHeld.sprint ? ' active' : ''}`}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                touchRef.current.sprint = true;
                setTouchHeld((h) => ({ ...h, sprint: true }));
              }}
              onPointerUp={() => {
                touchRef.current.sprint = false;
                setTouchHeld((h) => ({ ...h, sprint: false }));
              }}
              onPointerCancel={() => {
                touchRef.current.sprint = false;
                setTouchHeld((h) => ({ ...h, sprint: false }));
              }}
            >
              Sprint
            </button>
            <button
              className="touch-btn touch-switch"
              onPointerDown={() => {
                edgesRef.current.switchPlayer = true;
              }}
            >
              Switch
            </button>
            <button
              className="touch-btn touch-pass"
              onPointerDown={() => {
                edgesRef.current.pass = true;
              }}
            >
              Pass
            </button>
            <button
              className={`touch-btn touch-shoot${touchHeld.shoot ? ' active' : ''}`}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                keysRef.current.shoot = true;
                setTouchHeld((h) => ({ ...h, shoot: true }));
              }}
              onPointerUp={() => {
                if (keysRef.current.shoot) {
                  keysRef.current.shoot = false;
                  edgesRef.current.shootUp = true;
                }
                setTouchHeld((h) => ({ ...h, shoot: false }));
              }}
              onPointerCancel={() => {
                if (keysRef.current.shoot) {
                  keysRef.current.shoot = false;
                  edgesRef.current.shootUp = true;
                }
                setTouchHeld((h) => ({ ...h, shoot: false }));
              }}
            >
              Shoot
            </button>
          </div>
        </div>
      )}

      <button className="play-pause-btn" onClick={() => setPause(true)} aria-label="Pause match">
        <Pause size={18} />
      </button>

      {paused && (
        <div className="match-overlay pause-overlay">
          <div className="overlay-card">
            <span className="overlay-kicker">Paused</span>
            <h2 className="overlay-score">
              <span>
                {homeShort} {hud.score[0]}–{hud.score[1]} {awayShort}
              </span>
            </h2>
            <div className="pause-actions">
              <button className="btn btn-primary btn-lg" onClick={() => setPause(false)} autoFocus>
                <Play size={18} /> Resume
              </button>
              <button className="btn btn-secondary" onClick={handleSimulateRest}>
                <SkipForward size={17} /> Simulate rest of match
              </button>
              <button className="btn btn-secondary" onClick={() => setPause(false)}>
                <RotateCcw size={16} /> Back to match
              </button>
              <button className="btn btn-ghost" onClick={() => onExitRef.current()}>
                <ArrowLeft size={16} /> Quit without result
              </button>
            </div>
            <div className="pause-controls">
              {KEY_CHIPS.map((chip) => (
                <span className="key-chip" key={chip.label}>
                  <kbd>{chip.keys}</kbd> {chip.label}
                </span>
              ))}
              {touchMode && (
                <span className="key-chip">
                  <kbd>Touch</kbd> Left stick moves, Pass / Shoot / Switch / Sprint on the right
                </span>
              )}
            </div>
            <p className="pause-note">
              <CircleStop size={13} /> Quitting leaves the fixture unplayed. You can play it again from the career hub.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
