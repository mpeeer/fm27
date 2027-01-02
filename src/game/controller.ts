/* Imperative game controller: wraps the match engine, 3D renderer, audio and input.
   React mounts the canvas and UI, then talks to the game through this object. */
// @ts-nocheck
import { TEAMS, STEP, assetUrl } from '../../js/config.js';
import { faceFor } from '../../js/credits.js';
import { createMatch, stepMatch, startSecondHalf as engineStartSecondHalf, getUserPlayer, matchClock } from '../../js/engine.js';
import { createRenderer } from '../../js/render.js';
import { createAudio } from '../../js/audio.js';
import { createInput } from '../../js/input.js';

const ROLE_LABEL = {
  GK: 'Goalkeeper', LB: 'Left back', LCB: 'Centre back', RCB: 'Centre back', RB: 'Right back',
  LM: 'Left midfield', LCM: 'Central midfield', RCM: 'Central midfield', RM: 'Right midfield',
  LST: 'Striker', RST: 'Striker',
};
const PAUSABLE = ['play', 'kickoff', 'goal', 'restart', 'penalty'];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function fmtClock(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function summarizeMatch(state, meta = {}) {
  return {
    fixtureId: meta.fixtureId || null,
    week: meta.week || null,
    teams: state.teams.map((t) => ({
      id: t.id, name: t.name, short: t.short, primary: t.primary, secondary: t.secondary, ink: t.ink, pattern: t.pattern,
    })),
    score: [...state.score],
    stats: state.stats.map((s) => ({ ...s })),
    goals: state.goals.map((g) => ({ ...g })),
    bookings: state.bookings.map((b) => ({ ...b })),
    half: state.half,
    userTeam: state.userTeam || 0,
    halfLength: state.halfLength,
  };
}

export function createGameController(canvas, initialHandlers = {}) {
  let renderer = null;
  let rendererError = null;
  try {
    renderer = createRenderer(canvas);
  } catch (err) {
    rendererError = err;
    console.warn('Golden Goal: WebGL 2 renderer could not start.', err);
  }
  const audio = createAudio();
  const handlers = { ...initialHandlers };

  const api = {
    available: !!renderer,
    error: rendererError,
    setHandlers(next) { Object.assign(handlers, next); },
    startMatch, stopMatch, setPaused, startSecondHalf, restartMatch,
    setBackgroundEnabled, cycleCamera, setCamera, getCameraName, cameraIds,
    toggleMute, isMuted: () => audio.isMuted(), unlockAudio: () => audio.unlock(), sfxClick: () => { try { audio.sfx.click(); } catch (e) { /* ignore */ } },
    drawPortrait, destroy, getMatch: () => match, getAttract: () => attract, getCameraMode,
    pointerToPitch: (x: number, y: number) => (renderer && renderer.pointerToPitch ? renderer.pointerToPitch(x, y) : null),
    getAim: () => lastAim,
    get paused() { return paused; },
    get backgrounds() { return backgroundEnabled; },
  };

  let attract = newAttract();
  let match = null;
  let lastMatchOpts = null;
  let matchMeta = {};
  let paused = false;
  let backgroundEnabled = true;
  let acc = 0;
  let last = performance.now();
  let lastHud = 0;
  let rafId = 0;
  let destroyed = false;
  let lastAim: { x: number; y: number } | null = null;
  let reticleEl: HTMLElement | null = null;
  let reticleOn = false;

  function newAttract() {
    const a = TEAMS[Math.floor(Math.random() * TEAMS.length)];
    const pool = (TEAMS as any[]).filter((t) => t.league === a.league && t.id !== a.id);
    const b = pool[Math.floor(Math.random() * pool.length)] || TEAMS[0];
    return createMatch({
      homeTeamId: a.id, awayTeamId: b.id, halfLength: 600, difficulty: 'normal', autoUser: true, mode: 'attract',
    });
  }

  function makeHud(state) {
    const u = getUserPlayer(state);
    const s0 = state.stats[0].possession, s1 = state.stats[1].possession;
    const tot = s0 + s1;
    const p0 = tot > 0 ? Math.round((s0 / tot) * 100) : 50;
    const face = u ? faceFor(u.name) : null;
    return {
      score: [state.score[0], state.score[1]],
      clock: fmtClock(matchClock(state)),
      half: state.half,
      possession: p0,
      teams: [
        { short: state.teams[0].short, primary: state.teams[0].primary, secondary: state.teams[0].secondary },
        { short: state.teams[1].short, primary: state.teams[1].primary, secondary: state.teams[1].secondary },
      ],
      user: u ? {
        key: `${state.teams[0].id}|${state.teams[1].id}|${u.id}|${u.name}`,
        name: u.name, number: u.number, role: ROLE_LABEL[u.role] || u.role,
        photo: face ? assetUrl(`faces/${face.file}`) : null,
        stamina: clamp(u.stamina, 0, 1),
      } : null,
      charging: !!(state.userAiming && state.userCharge > 0),
      charge: clamp(state.userCharge || 0, 0, 1),
      chargeLabel: state.userChargeKind === 'through' ? 'Through ball' : 'Shot power',
      phase: state.phase,
    };
  }

  function startMatch(opts = {}) {
    const clean = {
      homeTeamId: opts.homeTeamId,
      awayTeamId: opts.awayTeamId,
      userTeam: opts.userTeam === 1 ? 1 : 0,
      halfLength: opts.halfLength || 270,
      difficulty: opts.difficulty || 'normal',
      fixtureId: opts.fixtureId || null,
      week: opts.week || null,
    };
    lastMatchOpts = clean;
    matchMeta = { fixtureId: clean.fixtureId, week: clean.week };
    match = createMatch({
      homeTeamId: clean.homeTeamId, awayTeamId: clean.awayTeamId, halfLength: clean.halfLength,
      difficulty: clean.difficulty, autoUser: false, mode: 'match', userTeam: clean.userTeam,
    });
    paused = false;
    acc = 0;
    last = performance.now();
    lastHud = 0;
    faceDrawnKey = '';
    if (renderer) renderer.setCamera('broadcast');
    handlers.onCamera?.(renderer ? renderer.getCameraName() : 'Broadcast');
    document.body.classList.add('in-match');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    audio.unlock();
    handlers.onHud?.(makeHud(match));
    return match;
  }

  function stopMatch() {
    match = null;
    lastMatchOpts = null;
    matchMeta = {};
    paused = false;
    faceDrawnKey = '';
    lastAim = null;
    showReticle(false);
    document.body.classList.remove('in-match');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    attract = newAttract();
    acc = 0;
    last = performance.now();
    if (renderer) renderer.resize();
    handlers.onHud?.(null);
  }

  function restartMatch() {
    if (!lastMatchOpts) return;
    startMatch(lastMatchOpts);
  }

  function setPaused(v) {
    if (!match) return;
    paused = !!v;
    acc = 0;
    last = performance.now();
    if (!paused) audio.unlock();
  }

  function startSecondHalf() {
    if (match && match.phase === 'half') {
      engineStartSecondHalf(match);
      acc = 0;
      last = performance.now();
    }
  }

  function setBackgroundEnabled(v) {
    backgroundEnabled = !!v;
    if (backgroundEnabled) last = performance.now();
  }

  function toggleMute() {
    audio.unlock();
    audio.setMuted(!audio.isMuted());
    handlers.onMute?.(audio.isMuted());
    return audio.isMuted();
  }

  /* Camera controls. */
  function cycleCamera() {
    if (!renderer) return 'Unavailable';
    const name = renderer.cycleCamera(1);
    handlers.onCamera?.(name);
    return name;
  }
  function setCamera(mode) {
    if (!renderer) return 'Unavailable';
    const name = renderer.setCamera(mode);
    handlers.onCamera?.(name);
    return name;
  }
  function getCameraName() {
    return renderer ? renderer.getCameraName() : 'Unavailable';
  }
  function cameraIds() {
    return renderer ? renderer.cameraIds : [];
  }
  function getCameraMode() {
    return renderer ? renderer.getCameraMode() : null;
  }

  /* HUD face portrait. */
  let faceDrawnKey = '';
  function drawPortrait(canvasEl) {
    if (!renderer || !match || !canvasEl) return;
    const u = getUserPlayer(match);
    if (!u) return;
    const key = `${match.teams[0].id}|${match.teams[1].id}|${u.id}|${u.name}`;
    if (key === faceDrawnKey) return;
    try {
      renderer.drawPortrait(u, canvasEl, match);
      faceDrawnKey = key;
    } catch (err) { /* portrait is optional */ }
  }

  /* Mouse aim ring: follows the pointer while the mouse is aiming on the pitch. */
  function showReticle(on: boolean, x = 0, y = 0) {
    if (on) {
      if (!reticleEl || !reticleEl.isConnected) reticleEl = document.getElementById('mh-reticle');
      if (reticleEl) {
        reticleEl.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
        if (!reticleEl.classList.contains('is-on')) reticleEl.classList.add('is-on');
      }
    }
    if (reticleOn !== on) {
      if (!on && reticleEl) reticleEl.classList.remove('is-on');
      document.body.classList.toggle('mouse-aim', on);
      reticleOn = on;
    }
  }

  function onPauseKey() {
    handlers.onPauseRequest?.();
  }

  const input = createInput({
    onPause: onPauseKey,
    onMute: () => toggleMute(),
    hasBall: () => {
      const u = match && getUserPlayer(match);
      return !!(u && match.ball && match.ball.owner === u);
    },
  });

  function frame(now) {
    if (destroyed) return;
    rafId = requestAnimationFrame(frame);
    const rawDt = (now - last) / 1000;
    last = now;
    if (!Number.isFinite(rawDt)) return;
    const dtReal = Math.min(0.05, Math.max(0.0001, rawDt));
    const isMatch = !!match;
    if (!isMatch && !backgroundEnabled) return;

    const active = match || attract;
    const running = !paused && PAUSABLE.includes(active.phase);
    const inputFrame = isMatch ? input.sample() : null;
    // Mouse aim: map the pointer onto the pitch so passes and shots go where it points.
    let aim: { x: number; y: number } | null = null;
    if (isMatch && inputFrame && inputFrame.mouseActive && renderer && renderer.pointerToPitch) {
      aim = renderer.pointerToPitch(inputFrame.mouseX, inputFrame.mouseY);
      if (aim) inputFrame.aim = aim;
    }
    lastAim = isMatch ? aim : null;
    showReticle(isMatch && !!aim && running, inputFrame ? inputFrame.mouseX : 0, inputFrame ? inputFrame.mouseY : 0);

    acc += dtReal;
    let steps = 0;
    let first = true;
    while (acc >= STEP && steps < 5) {
      if (running) {
        let fi = null;
        if (isMatch) {
          fi = first ? inputFrame : { ...inputFrame, pass: false, tackle: false, switch: false, run: false };
        }
        stepMatch(active, fi, STEP);
      }
      first = false;
      acc -= STEP;
      steps++;
    }
    if (acc > STEP) acc = 0;

    // Attract mode loops forever.
    if (!isMatch && (attract.phase === 'half' || attract.phase === 'full')) {
      attract = newAttract();
    }

    const evts = active.events.splice(0);
    if (evts.length) {
      if (renderer) {
        renderer.onEvents(evts);
        for (const e of evts) {
          if (e.type === 'goal') renderer.onGoalConfetti(active, e);
        }
      }
      audio.handleEvents(evts, { silent: !isMatch });
      handlers.onEvents?.(evts, active, isMatch);
    }
    audio.update(active);
    if (renderer) renderer.render(active, dtReal, { dim: !isMatch });
    if (isMatch && now - lastHud >= 70) {
      lastHud = now;
      handlers.onHud?.(makeHud(active));
    }
  }

  function destroy() {
    destroyed = true;
    cancelAnimationFrame(rafId);
    if (match) stopMatch();
    showReticle(false);
    if (input && input.destroy) input.destroy();
  }

  rafId = requestAnimationFrame(frame);
  return api;
}
