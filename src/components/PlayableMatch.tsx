import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Camera, CircleStop, Keyboard, Pause, Play, SkipForward } from 'lucide-react';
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
import { drawRadar } from '../game/radar';
import { attackDirFor, cameraAlongPitch, cameraModeOption, isWideView, nextCameraMode, type CameraMode } from '../game/cameraModes';
import type { ClubBrand, MatchReport } from '../game/types';
import { Crest } from './Crest';

interface PlayableMatchProps {
  initialState: ArcadeState;
  homeClub: ClubBrand;
  awayClub: ClubBrand;
  homeName: string;
  awayName: string;
  initialCamera: CameraMode;
  onCameraChange: (camera: CameraMode) => void;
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
  ctrlRole: string;
  lastGoal: ArcadeGoal | null;
}

interface KeyChip {
  keys: string;
  label: string;
  /** Mouse chips are hidden when the device has no fine pointer. */
  mouse?: boolean;
}

const KEY_CHIPS: KeyChip[] = [
  { keys: 'Mouse', label: 'Move', mouse: true },
  { keys: 'WASD / Arrows', label: 'Move' },
  { keys: 'Shift', label: 'Sprint / trigger run' },
  { keys: 'Left click / E', label: 'Pass / Tackle', mouse: true },
  { keys: 'Right click (hold)', label: 'Shoot and aim', mouse: true },
  { keys: 'Space (hold)', label: 'Shoot' },
  { keys: 'Arrows + Space', label: 'Aim shot' },
  { keys: 'Middle click / Tab', label: 'Switch player', mouse: true },
  { keys: 'C', label: 'Change camera' },
  { keys: 'H', label: 'Controls' },
  { keys: 'Esc', label: 'Pause' },
];

// The slim bar along the bottom shows only the four actions used every few seconds.
const QUICK_CHIPS: KeyChip[] = [
  { keys: 'Mouse / WASD', label: 'Move' },
  { keys: 'Left click / E', label: 'Pass / Tackle' },
  { keys: 'Right click / Space', label: 'Shoot' },
  { keys: 'Shift', label: 'Sprint' },
];

const ROLE_LABEL: Record<string, string> = { GK: 'Goalkeeper', DEF: 'Defender', MID: 'Midfielder', FWD: 'Forward' };
const CONTROLS_SEEN_KEY = 'f27.match.controlsSeen';
// Mouse tuning: the player parks inside the steer dead zone, and the pointer switches from keyboard after this travel.
const MOUSE_STEER_DEADZONE = 1.15;
const MOUSE_SWITCH_DISTANCE = 6;

export function PlayableMatch({
  initialState,
  homeClub,
  awayClub,
  homeName,
  awayName,
  initialCamera,
  onCameraChange,
  onExit,
  onSimulateRest,
  onFullTime,
}: PlayableMatchProps) {
  const stateRef = useRef<ArcadeState>(initialState);
  const state = stateRef.current;
  const wrapRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<MatchView | null>(null);
  const keysRef = useRef({ up: false, down: false, left: false, right: false, sprint: false, shoot: false });
  const edgesRef = useRef({ pass: false, shootUp: false, switchPlayer: false });
  const touchRef = useRef({ x: 0, y: 0, sprint: false });
  const mouseRef = useRef({
    x: 0,
    y: 0,
    inside: false,
    travel: 0,
    mode: 'keyboard' as 'keyboard' | 'mouse',
    shoot: false,
    aimY: 0,
    passPending: false,
  });
  const pausedRef = useRef(false);
  const finishedRef = useRef(false);
  const glErrorRef = useRef(false);
  const radarRef = useRef<HTMLCanvasElement>(null);
  const smoothRef = useRef({ x: 0, y: 0 });
  const qualityRef = useRef(1);
  const wideRef = useRef(true);
  const lastEvIndexRef = useRef(-1);
  const pillTimerRef = useRef(0);
  const helpOpenRef = useRef(false);
  const cameraRef = useRef<CameraMode>(initialCamera);
  const onFullTimeRef = useRef(onFullTime);
  const onSimulateRestRef = useRef(onSimulateRest);
  const onExitRef = useRef(onExit);
  const onCameraChangeRef = useRef(onCameraChange);
  onFullTimeRef.current = onFullTime;
  onSimulateRestRef.current = onSimulateRest;
  onExitRef.current = onExit;
  onCameraChangeRef.current = onCameraChange;

  const kits = useMemo(() => buildKits(homeClub, awayClub), [homeClub, awayClub]);
  const kitsRef = useRef(kits);
  kitsRef.current = kits;

  const [paused, setPaused] = useState(false);
  const [glError, setGlError] = useState(false);
  const [eventPill, setEventPill] = useState('');
  const [cameraMode, setCameraMode] = useState<CameraMode>(initialCamera);
  const [cameraToast, setCameraToast] = useState<CameraMode | null>(null);
  const cameraToastTimerRef = useRef(0);
  const cameraModeInfo = cameraModeOption(cameraMode);
  const [showControls, setShowControls] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(CONTROLS_SEEN_KEY) !== '1';
    } catch {
      return true;
    }
  });
  helpOpenRef.current = showControls;
  const [touchMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window;
  });
  const [mouseCapable] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia?.('(any-pointer: fine)').matches ?? true;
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
    ctrlRole: state.players.find((p) => p.id === state.controlledId)?.role ?? '',
    lastGoal: null,
  }));

  const setPause = useCallback((value: boolean) => {
    pausedRef.current = value;
    setPaused(value);
  }, []);

  const markControlsSeen = useCallback(() => {
    try {
      window.localStorage.setItem(CONTROLS_SEEN_KEY, '1');
    } catch {
      // Storage can be blocked in private mode; the overlay still closes.
    }
  }, []);

  const closeControls = useCallback(() => {
    setShowControls(false);
    markControlsSeen();
  }, [markControlsSeen]);

  const cycleCamera = useCallback(() => {
    const next = nextCameraMode(cameraRef.current);
    cameraRef.current = next;
    setCameraMode(next);
    viewRef.current?.setCameraMode(next);
    onCameraChangeRef.current(next);
    setCameraToast(next);
    window.clearTimeout(cameraToastTimerRef.current);
    cameraToastTimerRef.current = window.setTimeout(() => setCameraToast(null), 1500);
  }, []);

  // Keep the HUD in sync with the engine (throttled).
  const syncHud = useCallback(() => {
    const s = stateRef.current;
    const ctrl = s.players.find((p) => p.id === s.controlledId);
    const evIndex = s.events.length - 1;
    const lastEv = evIndex >= 0 ? s.events[evIndex] : null;
    // Short event pill: saves, corners and big chances show for a moment, then clear.
    if (s.status === 'live' && lastEv && lastEv.type !== 'goal' && lastEv.type !== 'halftime' && lastEv.type !== 'fulltime') {
      if (evIndex !== lastEvIndexRef.current) {
        lastEvIndexRef.current = evIndex;
        setEventPill(lastEv.text);
        window.clearTimeout(pillTimerRef.current);
        pillTimerRef.current = window.setTimeout(() => setEventPill(''), 2400);
      }
    } else if (s.status === 'goal' || s.status === 'fulltime' || s.status === 'halftime') {
      // Allow a fresh message to show once play restarts.
      lastEvIndexRef.current = -1;
    }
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
        ctrlRole: ctrl ? ctrl.role : '',
        lastGoal: s.lastGoal,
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
        prev.ctrlNumber === next.ctrlNumber &&
        prev.ctrlRole === next.ctrlRole &&
        prev.lastGoal === next.lastGoal
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  useEffect(
    () => () => {
      window.clearTimeout(pillTimerRef.current);
      window.clearTimeout(cameraToastTimerRef.current);
    },
    [],
  );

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
    view.setCameraMode(cameraRef.current);
    viewRef.current = view;
    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(1.5, window.devicePixelRatio || 1) * qualityRef.current;
      const width = Math.max(200, rect.width);
      const height = Math.max(160, rect.height);
      wideRef.current = isWideView(width, height);
      view?.resize(width, height, dpr);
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
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
    };
    const useKeys = () => {
      mouseRef.current.mode = 'keyboard';
      mouseRef.current.travel = 0;
    };
    const down = (e: KeyboardEvent) => {
      const code = e.code;
      if (nativeButtonKey(e)) return;
      if (code === 'Escape' && helpOpenRef.current) {
        closeControls();
        e.preventDefault();
        return;
      }
      if (code === 'Escape') {
        const st = stateRef.current.status;
        if (st === 'halftime' || st === 'fulltime') return;
        if (!e.repeat) setPause(!pausedRef.current);
        e.preventDefault();
        return;
      }
      if (code === 'KeyH' && helpOpenRef.current) {
        closeControls();
        e.preventDefault();
        return;
      }
      if (pausedRef.current || helpOpenRef.current) return;
      if (code === 'KeyH') {
        if (!e.repeat) setShowControls(true);
        e.preventDefault();
        return;
      }
      if (code === 'KeyC') {
        if (!e.repeat) cycleCamera();
        e.preventDefault();
        return;
      }
      const k = keysRef.current;
      let handled = true;
      if (code === 'ArrowUp' || code === 'KeyW') {
        k.up = true;
        useKeys();
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        k.down = true;
        useKeys();
      } else if (code === 'ArrowLeft' || code === 'KeyA') {
        k.left = true;
        useKeys();
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        k.right = true;
        useKeys();
      } else if (code === 'ShiftLeft' || code === 'ShiftRight') k.sprint = true;
      else if (code === 'Space') {
        // Space is the shoot button: hold to fill the power bar, release to shoot.
        if (!e.repeat) k.shoot = true;
      } else if (code === 'KeyE') {
        // E passes to a team-mate, or tackles when the other team has the ball.
        if (!e.repeat) edgesRef.current.pass = true;
      } else if (code === 'Tab' || code === 'KeyQ') {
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
      else if (code === 'Space') {
        if (k.shoot) {
          k.shoot = false;
          if (!mouseRef.current.shoot) edgesRef.current.shootUp = true;
        }
      }
    };
    const blur = () => {
      keysRef.current = { up: false, down: false, left: false, right: false, sprint: false, shoot: false };
      const m = mouseRef.current;
      m.shoot = false;
      m.inside = false;
      m.passPending = false;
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
  }, [setPause, closeControls, cycleCamera]);

  // Mouse: the pointer steers the controlled player; left, right and middle buttons mirror E, Space and Tab.
  useEffect(() => {
    const endShoot = (release: boolean) => {
      const m = mouseRef.current;
      if (!m.shoot) return;
      m.shoot = false;
      if (release && !keysRef.current.shoot) edgesRef.current.shootUp = true;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const m = mouseRef.current;
      const dx = e.clientX - m.x;
      const dy = e.clientY - m.y;
      m.x = e.clientX;
      m.y = e.clientY;
      const wrap = wrapRef.current;
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const onField = wrap !== null && el instanceof HTMLCanvasElement && wrap.contains(el);
      if (onField || m.shoot) {
        if (onField) m.inside = true;
        // Only deliberate pointer movement while no direction key or stick is held hands control to the mouse,
        // so a small bump while playing on the keyboard never makes the player chase the pointer.
        const k = keysRef.current;
        const t = touchRef.current;
        const keysHeld = k.up || k.down || k.left || k.right;
        const stickHeld = Math.abs(t.x) > 0.01 || Math.abs(t.y) > 0.01;
        if (!m.shoot && !keysHeld && !stickHeld) {
          m.travel += Math.hypot(dx, dy);
          if (m.travel > MOUSE_SWITCH_DISTANCE) {
            m.travel = 0;
            m.mode = 'mouse';
          }
        } else if (!m.shoot) {
          m.travel = 0;
        }
      } else {
        m.inside = false;
      }
      // The right button was released outside the page: cancel the wind-up instead of firing a stray shot.
      if (m.shoot && (e.buttons & 2) === 0) endShoot(false);
    };
    const up = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 2) return;
      endShoot(true);
    };
    const cancel = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      endShoot(false);
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const wrap = wrapRef.current;
      if (e.target instanceof HTMLCanvasElement && wrap?.contains(e.target)) return;
      const m = mouseRef.current;
      m.inside = false;
      m.mode = 'keyboard';
      m.travel = 0;
    };
    const leave = () => {
      const m = mouseRef.current;
      m.inside = false;
      m.travel = 0;
      m.shoot = false;
    };
    const contextMenu = (e: MouseEvent) => e.preventDefault();
    const mouseDown = (e: MouseEvent) => {
      if (e.button === 1 || e.button === 2) e.preventDefault();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('pointerdown', down);
    document.documentElement.addEventListener('mouseleave', leave);
    window.addEventListener('contextmenu', contextMenu);
    window.addEventListener('mousedown', mouseDown);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('pointerdown', down);
      document.documentElement.removeEventListener('mouseleave', leave);
      window.removeEventListener('contextmenu', contextMenu);
      window.removeEventListener('mousedown', mouseDown);
    };
  }, []);

  // Main loop: fixed-step simulation, interpolated 3D render, radar and adaptive resolution.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let lastHud = 0;
    let frameNo = 0;
    let perfTime = 0;
    let perfFrames = 0;
    let warmup = 1.6;
    const step = 1 / 60;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dtReal = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      const s = stateRef.current;
      frameNo += 1;
      // The match also waits while the controls sheet is open, so nobody concedes while reading.
      const frozen = pausedRef.current || glErrorRef.current || helpOpenRef.current;
      let alpha = 1;

      if (!frozen) {
        acc += dtReal;
        // Ease the input vector so keyboard taps, stick moves and pointer moves become fluid arcs instead of sudden jerks.
        const k = keysRef.current;
        const t = touchRef.current;
        const m = mouseRef.current;
        const view = viewRef.current;
        const keyX = (k.right ? 1 : 0) - (k.left ? 1 : 0);
        const keyY = (k.down ? 1 : 0) - (k.up ? 1 : 0);
        const padX = clamp(keyX + t.x, -1, 1);
        const padY = clamp(keyY + t.y, -1, 1);
        const dir = attackDirFor(s.userTeam, s.half);
        const stickActive = Math.abs(t.x) > 0.01 || Math.abs(t.y) > 0.01;
        // Mouse aim only applies while the stick is idle; a touch stick always uses stick aim.
        const pointerActive = m.mode === 'mouse' && !stickActive;
        // On-pitch cameras look down the pitch, so keys and the stick turn to match the screen:
        // forward runs toward the goal and right runs across the pitch. Mouse input is already screen based.
        const alongPitch = cameraAlongPitch(cameraRef.current, wideRef.current);
        let rawX = alongPitch ? -padY * dir : padX;
        let rawY = alongPitch ? padX * dir : padY;
        const chargingNow = k.shoot || m.shoot;
        if (view && pointerActive) {
          if (chargingNow) {
            const aim = view.pointerAim(m.x, m.y, dir, s.ball.y);
            if (aim !== null) m.aimY = aim;
          }
          if (padX === 0 && padY === 0 && m.inside) {
            const hit = view.pitchAt(m.x, m.y);
            const ctrl = s.players.find((p) => p.id === s.controlledId);
            if (ctrl && hit) {
              const dx = hit.x - ctrl.x;
              const dy = hit.y - ctrl.y;
              const d = Math.hypot(dx, dy);
              // A small dead zone around the player lets the pointer park him instead of making him jitter.
              // A click always takes the exact direction to the pointer so a short pass is not lost.
              if (d > 0.05 && (m.passPending || d > MOUSE_STEER_DEADZONE)) {
                rawX = dx / d;
                rawY = dy / d;
              }
            }
          }
        }
        const sm = smoothRef.current;
        if (m.passPending) {
          // A mouse pass uses the direction to the pointer at the click, not the eased movement vector.
          sm.x = rawX;
          sm.y = rawY;
          m.passPending = false;
        }
        const ease = 1 - Math.exp(-dtReal * (rawX === 0 && rawY === 0 ? 26 : 20));
        sm.x += (rawX - sm.x) * ease;
        sm.y += (rawY - sm.y) * ease;
        if (rawX === 0 && Math.abs(sm.x) < 0.04) sm.x = 0;
        if (rawY === 0 && Math.abs(sm.y) < 0.04) sm.y = 0;

        let aimY: number | undefined;
        if (pointerActive) aimY = m.aimY;
        else if (alongPitch) {
          // Across the goal is left/right on screen in on-pitch views; Up/Down still work as a fallback.
          aimY = Math.abs(padX) > 0.2 ? clamp(padX * dir, -1, 1) : clamp(padY, -1, 1);
        }
        let steps = 0;
        while (acc >= step && steps < 5) {
          acc -= step;
          steps += 1;
          const e = edgesRef.current;
          const first = steps === 1;
          const input: ArcadeInput = {
            dx: sm.x,
            dy: sm.y,
            sprint: k.sprint || t.sprint,
            pass: first && e.pass,
            shootDown: k.shoot || m.shoot,
            shootUp: first && e.shootUp,
            switchPlayer: first && e.switchPlayer,
            aimY,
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
        alpha = Math.min(1, Math.max(0, acc / step));

        // Adaptive resolution: drop the pixel ratio in small steps if frames run slow, raise it again when there is headroom.
        if (warmup > 0) {
          warmup -= dtReal;
        } else {
          perfTime += dtReal;
          perfFrames += 1;
          if (perfTime >= 1.4) {
            const avg = perfTime / perfFrames;
            perfTime = 0;
            perfFrames = 0;
            const cur = qualityRef.current;
            let next = cur;
            if (avg > 0.024 && cur > 0.65) next = Math.max(0.65, cur - 0.17);
            else if (avg < 0.014 && cur < 1) next = Math.min(1, cur + 0.17);
            if (Math.abs(next - cur) > 0.01) {
              qualityRef.current = next;
              viewRef.current?.setDpr(Math.min(1.5, window.devicePixelRatio || 1) * next);
            }
          }
        }
      } else {
        // Drop button presses that arrive while the game is frozen.
        edgesRef.current.pass = false;
        edgesRef.current.shootUp = false;
        edgesRef.current.switchPlayer = false;
        mouseRef.current.passPending = false;
        if (!glErrorRef.current) {
          smoothRef.current.x = 0;
          smoothRef.current.y = 0;
        }
        acc = Math.min(acc, step);
      }

      viewRef.current?.render(s, dtReal, now, alpha, step);
      if (frameNo % 2 === 0) drawRadar(radarRef.current, s, kitsRef.current);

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
      // Touching the stick takes movement and aim back from the mouse, even on a hybrid device.
      mouseRef.current.mode = 'keyboard';
      mouseRef.current.travel = 0;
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

  // Mouse buttons on the pitch: left = pass/tackle, middle = switch player, right = hold to charge a shot.
  const onFieldPointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || !(event.target instanceof HTMLCanvasElement)) return;
    const m = mouseRef.current;
    m.x = event.clientX;
    m.y = event.clientY;
    m.inside = true;
    m.mode = 'mouse';
    m.travel = 0;
    if (event.button === 0) {
      m.passPending = true;
      edgesRef.current.pass = true;
      event.preventDefault();
    } else if (event.button === 1) {
      edgesRef.current.switchPlayer = true;
      event.preventDefault();
    } else if (event.button === 2) {
      m.shoot = true;
      event.preventDefault();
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
  const oppHighlight =
    s.players.find((p) => p.team !== userTeam && p.role === 'FWD') ?? s.players.find((p) => p.team !== userTeam);
  const goalScorer = hud.lastGoal ? s.players.find((p) => p.id === hud.lastGoal?.scorerId) : null;
  const goalAssist = hud.lastGoal ? s.players.find((p) => p.id === hud.lastGoal?.assistId) : null;
  const goalTeamName = hud.lastGoal ? (hud.lastGoal.team === 0 ? homeShort : awayShort) : '';
  const halfLengthLabel = s.half === 1 ? '1st half' : '2nd half';
  const showBanner = hud.status === 'goal' && hud.lastGoal;
  const showKickoff = hud.status === 'kickoff';
  const keyChips = mouseCapable ? KEY_CHIPS : KEY_CHIPS.filter((chip) => !chip.mouse);
  const controlsNote = mouseCapable
    ? `Move the mouse to run toward the pointer. Left click passes, or tackles when the other team has the ball. Team-mates hold their shape and jockey until you switch to them and tackle. Hold right click to fill the power bar, move the pointer to aim, then release to shoot. On the keyboard, use WASD or arrows, E to pass or tackle, and hold Space to shoot and aim with the arrow keys or mouse. With the ball, hold Shift to send a team-mate on a forward run. Press C or use the camera button to change the view.${touchMode ? ' On a touch screen, use the left stick and the Sprint, Switch, Pass and Shoot buttons. Pass tackles when you do not have the ball, and Sprint starts a team-mate run when you have it.' : ''}`
    : 'Left stick moves. Sprint runs and, with the ball, sends a team-mate on a forward run. Pass passes, or tackles when you do not have the ball. Hold Shoot to fill the power bar, push the stick to aim, then release. Use the camera button to change the view.';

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
        <div className="fc-hud-score">
          <span className="fc-hsc-crest">
            <Crest club={homeClub} size={30} />
          </span>
          <span className="fc-hsc-team">{homeShort}</span>
          <span className="fc-hsc-goals">{hud.score[0]}</span>
          <span className="fc-hsc-clock">
            <strong>{hud.minute}'</strong>
            <small>{halfLengthLabel}</small>
          </span>
          <span className="fc-hsc-goals">{hud.score[1]}</span>
          <span className="fc-hsc-team">{awayShort}</span>
          <span className="fc-hsc-crest">
            <Crest club={awayClub} size={30} />
          </span>
        </div>
        {eventPill && (
          <div className="play-event-pill" key={eventPill} role="status">
            {eventPill}
          </div>
        )}
        {touchMode && (
          <div className="play-ctrl-mobile">
            <span className="play-ctrl-chip">
              <b>{hud.ctrlNumber}</b> {hud.ctrlName}
            </span>
            <span className="play-stamina" aria-label="Stamina">
              <i style={{ width: `${Math.round(hud.stamina * 100)}%` }} />
            </span>
          </div>
        )}
      </div>

      <div className="play-canvas-wrap" ref={wrapRef} onPointerDown={onFieldPointerDown}>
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
            <span>Power</span>
            <i>
              <b style={{ width: `${Math.round(hud.charge * 100)}%` }} />
            </i>
            <span className="charge-aim">{touchMode ? 'Aim: stick' : 'Aim: mouse / arrows'}</span>
          </div>
        )}

        {cameraToast && (
          <div className="cam-toast" role="status">
            <Camera size={13} /> Camera: {cameraModeOption(cameraToast).label}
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

      <div className="fc-hud-radar" aria-hidden="true">
        <div className="radar-wrap">
          <canvas ref={radarRef} width={344} height={184} className="match-radar" />
        </div>
      </div>

      <div className="fc-hud-card fc-hud-user">
        <span className="fc-hcard-crest">
          <Crest club={userTeam === 0 ? homeClub : awayClub} size={36} />
        </span>
        <div className="fc-hcard-body">
          <span className="fc-hcard-name">
            <b>{hud.ctrlNumber}</b> {hud.ctrlName}
          </span>
          <span className="fc-hcard-bar">
            <i style={{ width: `${Math.round(hud.stamina * 100)}%` }} />
          </span>
          <span className="fc-hcard-role">{ROLE_LABEL[hud.ctrlRole] ?? hud.ctrlRole}</span>
        </div>
      </div>

      <div className="fc-hud-card fc-hud-opp">
        <div className="fc-hcard-body">
          <span className="fc-hcard-name">
            {oppHighlight ? (
              <>
                <b>{oppHighlight.number}</b> {oppHighlight.name}
              </>
            ) : (
              awayShort
            )}
          </span>
          <span className="fc-hcard-bar is-opp">
            <i style={{ width: '72%' }} />
          </span>
          <span className="fc-hcard-role">
            {userTeam === 0 ? awayShort : homeShort} · CPU
          </span>
        </div>
        <span className="fc-hcard-crest">
          <Crest club={userTeam === 0 ? awayClub : homeClub} size={36} />
        </span>
      </div>

      {!touchMode && (
        <div className="play-keybar">
          {QUICK_CHIPS.map((chip) => (
            <span className="key-chip" key={chip.label}>
              <kbd>{chip.keys}</kbd> {chip.label}
            </span>
          ))}
          <button type="button" className="keybar-more" onClick={() => setShowControls(true)}>
            <Keyboard size={13} /> All controls
          </button>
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
                  if (!mouseRef.current.shoot) edgesRef.current.shootUp = true;
                }
                setTouchHeld((h) => ({ ...h, shoot: false }));
              }}
              onPointerCancel={() => {
                if (keysRef.current.shoot) {
                  keysRef.current.shoot = false;
                  if (!mouseRef.current.shoot) edgesRef.current.shootUp = true;
                }
                setTouchHeld((h) => ({ ...h, shoot: false }));
              }}
            >
              Shoot
            </button>
          </div>
        </div>
      )}

      <div className="play-actions">
        <button
          type="button"
          className="play-icon-btn cam-btn"
          onClick={cycleCamera}
          aria-label={`Change camera. Current view: ${cameraModeInfo.label}`}
          title={`Camera: ${cameraModeInfo.label} (C)`}
        >
          <Camera size={18} />
          <span className="cam-btn-label">{cameraModeInfo.short}</span>
        </button>
        <button
          type="button"
          className="play-icon-btn"
          onClick={() => setShowControls(true)}
          aria-label="Match controls"
          title="Match controls (H)"
        >
          <Keyboard size={18} />
        </button>
        <button
          type="button"
          className="play-icon-btn"
          onClick={() => setPause(true)}
          aria-label="Pause match"
          title="Pause (Esc)"
        >
          <Pause size={18} />
        </button>
      </div>

      {showControls && !glError && (
        <div className="match-overlay controls-overlay" role="dialog" aria-label="Match controls">
          <div className="overlay-card">
            <span className="overlay-kicker">In-match view</span>
            <h2 className="overlay-title">How to play</h2>
            <div className="ctrl-grid">
              {keyChips.map((chip) => (
                <span className="key-chip" key={chip.keys}>
                  <kbd>{chip.keys}</kbd> {chip.label}
                </span>
              ))}
            </div>
            <p className="overlay-text ctrl-note">{controlsNote}</p>
            <button type="button" className="btn btn-primary btn-lg" onClick={closeControls} autoFocus>
              <Play size={18} /> {s.status === 'kickoff' ? 'Kick off' : 'Back to match'}
            </button>
          </div>
        </div>
      )}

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
              <button className="btn btn-ghost" onClick={() => onExitRef.current()}>
                <ArrowLeft size={16} /> Quit without result
              </button>
            </div>
            <div className="pause-controls">
              {keyChips.map((chip) => (
                <span className="key-chip" key={chip.keys}>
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
