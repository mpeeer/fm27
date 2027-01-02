/* Keyboard, mouse and touch input. Produces a per-frame input object for the engine.
   Mouse and keyboard work together: move with WASD or the arrow keys, aim with the
   pointer, left click to pass (hold for a through ball) or slide tackle, right click
   to shoot (hold for power) or sprint when defending, middle click to switch player. */

const MOUSE_AIM_IDLE_MS = 2500; // aim returns to the keyboard after this long without mouse use
const THROUGH_HOLD_MS = 170;    // left button held this long with the ball becomes a through ball

export function createInput({ onPause, onMute, hasBall } = {}) {
  const keys = new Set();
  const pressed = { pass: false, tackle: false, switch: false, run: false };
  const ac = new AbortController();
  const signal = ac.signal;

  // Touch state
  let joyId = null;
  let joyX = 0, joyY = 0;
  let touchShoot = false;
  let touchSprint = false;
  let touchThrough = false;

  // Mouse state (desktop pointer)
  const mouse = {
    seen: false, x: -1, y: -1, lastUse: -1e9,
    downL: false, downR: false, rmbShot: false, lmbBall: false, lmbAt: 0, lmbHeld: false,
  };

  const MOVE_KEYS = new Set([
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
    'KeyW', 'KeyA', 'KeyS', 'KeyD',
    'Space', 'ShiftLeft', 'ShiftRight',
    'KeyZ', 'KeyJ', 'KeyX', 'KeyK', 'KeyC', 'KeyL', 'KeyQ', 'KeyF', 'KeyR',
  ]);

  function onKeyDown(e) {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const code = e.code;
    // Space still activates focused buttons in menus and overlays; during a match it is the shoot key.
    if (MOVE_KEYS.has(code) && !(code === 'Space' && !document.body.classList.contains('in-match'))) e.preventDefault();
    if (code === 'KeyP' || code === 'Escape') {
      if (!e.repeat && onPause) onPause();
      return;
    }
    if (code === 'KeyM') {
      if (!e.repeat && onMute) onMute();
      return;
    }
    if (e.repeat) { keys.add(code); return; }
    keys.add(code);
    if (code === 'KeyZ' || code === 'KeyJ') pressed.pass = true;
    else if (code === 'KeyC' || code === 'KeyL') pressed.tackle = true;
    else if (code === 'KeyQ') pressed.switch = true;
    else if (code === 'KeyR') pressed.run = true;
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function clearKeys() {
    keys.clear();
    pressed.pass = false;
    pressed.tackle = false;
    pressed.switch = false;
    pressed.run = false;
    touchShoot = false;
    touchSprint = false;
    touchThrough = false;
    joyId = null;
    joyX = 0;
    joyY = 0;
    mouse.downL = false;
    mouse.downR = false;
    mouse.rmbShot = false;
    mouse.lmbBall = false;
    mouse.lmbHeld = false;
    const knob = document.getElementById('tjoy-knob');
    if (knob) knob.style.transform = 'translate(-50%, -50%)';
    const sprintBtn = document.getElementById('tbtn-sprint');
    if (sprintBtn) sprintBtn.classList.remove('is-on');
  }

  window.addEventListener('keydown', onKeyDown, { signal });
  window.addEventListener('keyup', onKeyUp, { signal });
  window.addEventListener('blur', clearKeys, { signal });

  /* ---------------- Mouse ---------------- */

  const inMatch = () => document.body.classList.contains('in-match') && !document.body.classList.contains('overlay-open');
  const isUiTarget = (t) => !!(t && typeof t.closest === 'function' && t.closest('button, a, input, textarea, select, [role="dialog"], [role="alertdialog"]'));
  const onBallNow = () => { try { return !!(hasBall && hasBall()); } catch (err) { return false; } };

  function trackMouse(e) {
    mouse.seen = true;
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.lastUse = performance.now();
  }

  // Aim tracks the pointer only over the pitch in a live match, never over menu, HUD or dialog controls.
  const aiming = (e) => inMatch() && !isUiTarget(e.target);

  function onPointerMove(e) {
    if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    if (aiming(e)) trackMouse(e);
  }

  function onPointerDown(e) {
    if (e.pointerType !== 'mouse') return;
    if (!aiming(e)) return;
    trackMouse(e);
    if (e.button === 0) {
      e.preventDefault();
      if (onBallNow()) {
        // Left button with the ball: a quick click is a pass, holding it is a through ball.
        mouse.downL = true;
        mouse.lmbBall = true;
        mouse.lmbAt = mouse.lastUse;
        mouse.lmbHeld = false;
      } else {
        pressed.tackle = true; // slide tackle when defending
      }
    } else if (e.button === 2) {
      e.preventDefault();
      // The right button's job is fixed when it goes down: shoot with the ball, sprint without it.
      mouse.downR = true;
      mouse.rmbShot = onBallNow();
    } else if (e.button === 1) {
      e.preventDefault();
      pressed.switch = true;
    }
  }

  function onPointerUp(e) {
    if (e.pointerType !== 'mouse') return;
    if (aiming(e)) trackMouse(e);
    if (e.button === 0 && mouse.downL) {
      const onBall = mouse.lmbBall;
      // Click or hold is decided at release, so slow frames cannot turn a held click into a pass.
      const held = mouse.lmbHeld || performance.now() - mouse.lmbAt >= THROUGH_HOLD_MS;
      mouse.downL = false;
      mouse.lmbHeld = false;
      mouse.lmbBall = false;
      // A quick left click with the ball is a pass; a held one releases as a through ball.
      if (!held && onBall && aiming(e)) pressed.pass = true;
    } else if (e.button === 2) {
      mouse.downR = false;
      mouse.rmbShot = false;
    }
  }

  function onPointerCancel(e) {
    if (e.pointerType !== 'mouse') return;
    mouse.downL = false;
    mouse.downR = false;
    mouse.rmbShot = false;
    mouse.lmbBall = false;
    mouse.lmbHeld = false;
  }

  window.addEventListener('pointermove', onPointerMove, { signal, passive: true });
  window.addEventListener('pointerdown', onPointerDown, { signal });
  window.addEventListener('pointerup', onPointerUp, { signal });
  window.addEventListener('pointercancel', onPointerCancel, { signal });
  // Keep the browser context menu and middle-click autoscroll out of the match.
  window.addEventListener('contextmenu', (e) => {
    if (inMatch() && !isUiTarget(e.target)) e.preventDefault();
  }, { signal });
  window.addEventListener('mousedown', (e) => {
    if (e.button === 1 && inMatch() && !isUiTarget(e.target)) e.preventDefault();
  }, { signal });

  // Mark the document as touch-driven as soon as a touch happens.
  window.addEventListener('touchstart', () => document.body.classList.add('is-touch'), { passive: true, once: true, signal });
  if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
    document.body.classList.add('is-touch');
  }

  function bindTouch() {
    const joy = document.getElementById('tjoy');
    const knob = document.getElementById('tjoy-knob');
    if (joy) {
      const setFromEvent = (e) => {
        const r = joy.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        let dx = e.clientX - cx, dy = e.clientY - cy;
        const max = r.width * 0.42;
        const len = Math.hypot(dx, dy);
        if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
        joyX = dx / max;
        joyY = dy / max;
        if (knob) knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      };
      joy.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        document.body.classList.add('is-touch');
        joyId = e.pointerId;
        try { joy.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        setFromEvent(e);
      }, { signal });
      joy.addEventListener('pointermove', (e) => {
        if (e.pointerId !== joyId) return;
        e.preventDefault();
        setFromEvent(e);
      }, { signal });
      const end = (e) => {
        if (e.pointerId !== joyId) return;
        joyId = null;
        joyX = 0;
        joyY = 0;
        if (knob) knob.style.transform = 'translate(-50%, -50%)';
      };
      joy.addEventListener('pointerup', end, { signal });
      joy.addEventListener('pointercancel', end, { signal });
    }

    const bindTap = (id, fn) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        document.body.classList.add('is-touch');
        fn(e, el);
      }, { signal });
    };
    bindTap('tbtn-pass', () => { pressed.pass = true; });
    bindTap('tbtn-slide', () => { pressed.tackle = true; });
    bindTap('tbtn-run', () => { pressed.run = true; });
    bindTap('tbtn-shoot', () => { touchShoot = true; });
    bindTap('tbtn-through', () => { touchThrough = true; });

    const holdBtn = (id, release) => {
      const el = document.getElementById(id);
      if (!el) return;
      const end = (e) => { e.preventDefault(); release(); };
      el.addEventListener('pointerup', end, { signal });
      el.addEventListener('pointercancel', end, { signal });
      el.addEventListener('pointerleave', end, { signal });
    };
    holdBtn('tbtn-shoot', () => { touchShoot = false; });
    holdBtn('tbtn-through', () => { touchThrough = false; });
    const sprintBtn = document.getElementById('tbtn-sprint');
    if (sprintBtn) {
      sprintBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        document.body.classList.add('is-touch');
        touchSprint = !touchSprint;
        sprintBtn.classList.toggle('is-on', touchSprint);
      }, { signal });
    }
  }
  bindTouch();

  function sample() {
    let ax = 0, ay = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) ax -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) ax += 1;
    if (keys.has('ArrowUp') || keys.has('KeyW')) ay -= 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) ay += 1;
    if (joyId !== null && (Math.abs(joyX) > 0.08 || Math.abs(joyY) > 0.08)) {
      ax = joyX;
      ay = joyY;
    }
    const now = performance.now();
    // Mouse buttons: hold the left button on the ball to charge a through ball.
    if (mouse.downL && mouse.lmbBall && !mouse.lmbHeld && now - mouse.lmbAt >= THROUGH_HOLD_MS) mouse.lmbHeld = true;
    const mouseThrough = mouse.downL && mouse.lmbBall && mouse.lmbHeld;
    const mouseShot = mouse.downR && mouse.rmbShot;
    const mouseActive = mouse.seen && (now - mouse.lastUse < MOUSE_AIM_IDLE_MS || mouse.downL || mouse.downR);
    const out = {
      ax, ay,
      sprint: keys.has('ShiftLeft') || keys.has('ShiftRight') || touchSprint || (mouse.downR && !mouseShot),
      shootDown: keys.has('KeyX') || keys.has('KeyK') || keys.has('Space') || touchShoot || mouseShot,
      throughDown: keys.has('KeyF') || touchThrough || mouseThrough,
      pass: pressed.pass,
      tackle: pressed.tackle,
      switch: pressed.switch,
      run: pressed.run,
      mouseX: mouse.x,
      mouseY: mouse.y,
      mouseActive,
    };
    pressed.pass = false;
    pressed.tackle = false;
    pressed.switch = false;
    pressed.run = false;
    return out;
  }

  function destroy() {
    ac.abort();
    clearKeys();
  }

  return { sample, clearKeys, destroy };
}
