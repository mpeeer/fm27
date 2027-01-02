/* Golden Goal 3D — Three.js match renderer.
   Public API matches the old 2D renderer, plus camera controls and HUD portraits. */
import * as THREE from '../vendor/three/three.module.js';
import { PITCH as P } from './config.js';
import { createStadium } from './render3d/stadium.js';
import { createPlayerVisual, posePlayer, disposePlayerVisual } from './render3d/players.js';
import { makeBallTexture, drawPortrait } from './render3d/textures.js';
import {
  w2mX, w2mZ, w2mY, M, PX_PER_M, PITCH_HX, GOAL_HALF,
  clamp, damp, angleDelta,
} from './render3d/common.js';

const TAU = Math.PI * 2;

const CAMERAS = [
  { id: 'broadcast', name: 'Broadcast' },
  { id: 'tactical', name: 'Tactical' },
  { id: 'player', name: 'Player' },
  { id: 'orbit', name: 'Orbit' },
];

const REF_TEAM = {
  id: 'ref', name: 'Referee', short: 'REF',
  primary: '#15171b', secondary: '#f1d24a', shorts: '#101114', ink: '#f1d24a',
  keeper: '#15171b', keeperInk: '#f1d24a', pattern: 'solid',
};

export function createRenderer(canvas) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
  const maxAniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
  gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFSoftShadowMap;
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.04;
  gl.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#071021');
  scene.fog = new THREE.Fog('#0a1526', 150, 340);

  const camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 500);
  const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* Landscape screens narrower than 16:9 get a wider vertical FOV to keep a
     similar horizontal view (4:3, 5:4). Narrower windows use portrait presets. */
  function fovForAspect(vfovDeg) {
    const baseAspect = 16 / 9;
    const a = camera.aspect;
    if (a >= baseAspect) return vfovDeg;
    const t = Math.tan(THREE.MathUtils.degToRad(vfovDeg / 2)) * baseAspect;
    return Math.min(84, THREE.MathUtils.radToDeg(2 * Math.atan(t / Math.max(0.35, a))));
  }

  /* ------------------------------------------------------------------ */
  /* Lighting                                                            */
  /* ------------------------------------------------------------------ */

  const hemi = new THREE.HemisphereLight(0xb9d2ff, 0x243a2d, 1.15);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xfff1dc, 2.5);
  key.position.set(36, 62, 28);
  key.target.position.set(0, 0, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -68;
  key.shadow.camera.right = 68;
  key.shadow.camera.top = 46;
  key.shadow.camera.bottom = -46;
  key.shadow.camera.near = 10;
  key.shadow.camera.far = 150;
  key.shadow.bias = -0.00045;
  key.shadow.normalBias = 0.035;
  key.shadow.radius = 2;
  scene.add(key, key.target);

  const fill = new THREE.DirectionalLight(0x86acff, 0.7);
  fill.position.set(-42, 40, -32);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(0xffe8c8, 0.55);
  rim.position.set(-8, 34, -48);
  scene.add(rim);

  /* Automatic quality scaling: step down resolution and shadow size on slow devices. */
  const DPR_CAPS = [2, 1.5, 1];
  let quality = 0;
  let perfEma = 16, perfFrames = 0, lastFrameMs = performance.now();
  function applyQuality() {
    const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAPS[quality]);
    if (gl.getPixelRatio() !== dpr) {
      gl.setPixelRatio(dpr);
      gl.setSize(Math.max(1, window.innerWidth), Math.max(1, window.innerHeight), false);
    }
    const size = quality === 0 ? 2048 : 1024;
    if (key.shadow.mapSize.x !== size) {
      key.shadow.mapSize.set(size, size);
      if (key.shadow.map) {
        key.shadow.map.dispose();
        key.shadow.map = null;
      }
    }
  }

  // Stars above the stadium.
  {
    const count = 420;
    const pos = new Float32Array(count * 3);
    let seed = 1337;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed & 0xffff) / 0xffff; };
    for (let i = 0; i < count; i++) {
      const az = rnd() * TAU, el = 0.28 + rnd() * 1.15, r = 230;
      pos[i * 3] = Math.cos(az) * Math.cos(el) * r;
      pos[i * 3 + 1] = Math.sin(el) * r + 20;
      pos[i * 3 + 2] = Math.sin(az) * Math.cos(el) * r;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({
      color: 0xcfe0ff, size: 1.1, sizeAttenuation: true, transparent: true, opacity: 0.75, depthWrite: false, fog: false, toneMapped: false,
    }));
    scene.add(stars);
  }

  /* ------------------------------------------------------------------ */
  /* Ball, user marker, referee                                          */
  /* ------------------------------------------------------------------ */

  const ballTex = makeBallTexture(maxAniso);
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.17, 36, 24),
    new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.32, metalness: 0.05 }),
  );
  ball.castShadow = true;
  scene.add(ball);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.48, 0.58, 48),
    new THREE.MeshBasicMaterial({ color: 0xf2f1ed, transparent: true, opacity: 0.62, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.025;
  ring.visible = false;
  ring.renderOrder = 1;
  scene.add(ring);

  const refP = {
    id: 9001, team: 2, number: 0, name: 'Referee', isGK: false,
    look: { skin: '#e3b28a', hair: '#2b1d13', style: 1 },
    dir: 0, vx: 0, vy: 0, anim: 0, state: 'idle', stateTimer: 0, kickLock: 0, charging: 0, gkHold: 0, diving: 0, sprinting: false, sentOff: false,
  };
  const refV = createPlayerVisual(refP, REF_TEAM, { aniso: maxAniso, isRef: true });
  const refPos = { x: -4, z: 7.5 };
  refV.root.position.set(refPos.x, 0, refPos.z);
  refV.rotY = Math.PI / 2;
  scene.add(refV.root);

  /* ------------------------------------------------------------------ */
  /* Stadium and squads (rebuilt when teams change)                      */
  /* ------------------------------------------------------------------ */

  const playersGroup = new THREE.Group();
  playersGroup.name = 'players';
  scene.add(playersGroup);

  let stadium = null;
  let stadiumKey = '';
  let matchRef = null;
  let visuals = [];

  function ensureStadium(state) {
    const h = state.teams[0], a = state.teams[1];
    const k = `${h.id}|${a.id}`;
    if (stadium && k === stadiumKey) return;
    if (stadium) {
      scene.remove(stadium.group);
      stadium.dispose();
    }
    stadium = createStadium({ home: h, away: a, aniso: maxAniso });
    scene.add(stadium.group);
    stadiumKey = k;
    snapCam = true;
  }

  function ensurePlayers(state) {
    if (matchRef === state) return;
    for (const v of visuals) disposePlayerVisual(v);
    visuals = [];
    matchRef = state;
    for (const p of state.players) {
      const v = createPlayerVisual(p, state.teams[p.team], { aniso: maxAniso });
      v.root.rotation.y = Math.PI / 2 - p.dir;
      v.rotY = v.root.rotation.y;
      playersGroup.add(v.root);
      visuals.push(v);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Particles: confetti, sparks, dust                                   */
  /* ------------------------------------------------------------------ */

  const dummy = new THREE.Object3D();

  // Confetti.
  const CONFETTI_MAX = 260;
  const confMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.105, 0.185),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, toneMapped: false }),
    CONFETTI_MAX,
  );
  confMesh.frustumCulled = false;
  scene.add(confMesh);
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < CONFETTI_MAX; i++) {
    confMesh.setMatrixAt(i, zero);
    confMesh.setColorAt(i, new THREE.Color('#ffffff'));
  }
  confMesh.instanceMatrix.needsUpdate = true;
  if (confMesh.instanceColor) confMesh.instanceColor.needsUpdate = true;
  const confSlots = [];
  for (let i = CONFETTI_MAX - 1; i >= 0; i--) confSlots.push(i);
  const confetti = [];
  let confColorDirty = false;

  function spawnConfetti(x, y, z, colors, count = 130) {
    const cols = colors.map((c) => new THREE.Color(c));
    for (let i = 0; i < count && confSlots.length; i++) {
      const slot = confSlots.pop();
      const c = cols[Math.floor(Math.random() * cols.length)];
      confetti.push({
        slot,
        px: x + (Math.random() - 0.5) * 1.2, py: y + Math.random() * 1.4, pz: z + (Math.random() - 0.5) * 2.2,
        vx: (Math.random() - 0.5) * 7.5, vy: 2.4 + Math.random() * 7.5, vz: (Math.random() - 0.5) * 7.5,
        rx: Math.random() * TAU, ry: Math.random() * TAU, rz: Math.random() * TAU,
        sx: (Math.random() - 0.5) * 13, sy: (Math.random() - 0.5) * 13, sz: (Math.random() - 0.5) * 13,
        life: 0, max: 2.3 + Math.random() * 1.5, size: 0.7 + Math.random() * 0.75, ph: Math.random() * TAU,
      });
      confMesh.setColorAt(slot, c);
      confColorDirty = true;
    }
  }

  function updateConfetti(dt, time) {
    if (!confetti.length) return;
    for (let i = confetti.length - 1; i >= 0; i--) {
      const p = confetti[i];
      p.life += dt;
      if (p.life >= p.max || p.py < 0.04) {
        confMesh.setMatrixAt(p.slot, zero);
        confSlots.push(p.slot);
        confetti[i] = confetti[confetti.length - 1];
        confetti.pop();
        continue;
      }
      p.vy -= 5.4 * dt;
      if (p.vy < -1.9) p.vy = -1.9;
      p.vx += Math.sin(time * 3.1 + p.ph) * 1.1 * dt;
      p.vz += Math.cos(time * 2.6 + p.ph) * 1.1 * dt;
      p.vx *= Math.exp(-0.55 * dt);
      p.vz *= Math.exp(-0.55 * dt);
      p.px += p.vx * dt; p.py += p.vy * dt; p.pz += p.vz * dt;
      p.rx += p.sx * dt; p.ry += p.sy * dt; p.rz += p.sz * dt;
      dummy.position.set(p.px, p.py, p.pz);
      dummy.rotation.set(p.rx, p.ry, p.rz);
      const fade = Math.min(1, (p.max - p.life) * 2.5);
      dummy.scale.set(p.size * fade, p.size * fade, p.size);
      dummy.updateMatrix();
      confMesh.setMatrixAt(p.slot, dummy.matrix);
    }
    confMesh.instanceMatrix.needsUpdate = true;
    if (confColorDirty && confMesh.instanceColor) {
      confMesh.instanceColor.needsUpdate = true;
      confColorDirty = false;
    }
  }

  // Generic point burst pool (sparks and grass dust).
  function makeBurst(max, size, additive, gravity, drag) {
    const pos = new Float32Array(max * 3);
    const col = new Float32Array(max * 3);
    for (let i = 0; i < max; i++) pos[i * 3 + 1] = -999;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size, vertexColors: true, transparent: true, opacity: additive ? 0.95 : 0.5, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    const items = [];
    const free = [];
    for (let i = max - 1; i >= 0; i--) free.push(i);
    function spawn(x, y, z, hex, count, speed, life, up = 0.6) {
      const c = new THREE.Color(hex);
      for (let i = 0; i < count && free.length; i++) {
        const slot = free.pop();
        const a = Math.random() * TAU;
        const el = Math.random() * Math.PI * 0.5;
        const sp = speed * (0.35 + Math.random() * 0.9);
        items.push({
          slot, px: x, py: y, pz: z,
          vx: Math.cos(a) * Math.cos(el) * sp, vy: Math.sin(el) * sp + up, vz: Math.sin(a) * Math.cos(el) * sp,
          life: 0, max: life * (0.65 + Math.random() * 0.7), r: c.r, g: c.g, b: c.b,
        });
      }
    }
    function update(dt) {
      if (!items.length) return;
      for (let i = items.length - 1; i >= 0; i--) {
        const p = items[i];
        p.life += dt;
        const fade = 1 - p.life / p.max;
        if (fade <= 0) {
          pos[p.slot * 3 + 1] = -999;
          col[p.slot * 3] = col[p.slot * 3 + 1] = col[p.slot * 3 + 2] = 0;
          free.push(p.slot);
          items[i] = items[items.length - 1];
          items.pop();
          continue;
        }
        p.vy -= gravity * dt;
        p.vx *= Math.exp(-drag * dt); p.vz *= Math.exp(-drag * dt);
        p.px += p.vx * dt; p.py += p.vy * dt; p.pz += p.vz * dt;
        if (p.py < 0.03) { p.py = 0.03; p.vy = Math.abs(p.vy) * 0.2; p.vx *= 0.5; p.vz *= 0.5; }
        pos[p.slot * 3] = p.px; pos[p.slot * 3 + 1] = p.py; pos[p.slot * 3 + 2] = p.pz;
        const k = fade * fade;
        col[p.slot * 3] = p.r * k; col[p.slot * 3 + 1] = p.g * k; col[p.slot * 3 + 2] = p.b * k;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    }
    return { spawn, update };
  }
  const sparks = makeBurst(240, 0.16, true, 8.5, 1.6);
  const dust = makeBurst(160, 0.42, false, 1.8, 2.4);

  /* ------------------------------------------------------------------ */
  /* Camera                                                              */
  /* ------------------------------------------------------------------ */

  let camIndex = 0;
  let camMode = CAMERAS[0].id;
  let snapCam = true;
  let camReady = false;
  let curFov = 44;
  let orbitT = 0;
  let shake = 0;
  let flash = 0;
  const camPos = new THREE.Vector3(0, 27, 48);
  const camTgt = new THREE.Vector3(0, 2, 0);
  const wantPos = new THREE.Vector3();
  const wantTgt = new THREE.Vector3();
  let lastBallState = null;

  function cameraLabel() {
    return CAMERAS[camIndex] ? CAMERAS[camIndex].name : 'Broadcast';
  }

  function applyCamera(mode) {
    let idx = CAMERAS.findIndex((c) => c.id === mode);
    if (idx < 0 && typeof mode === 'number') idx = clamp(mode | 0, 0, CAMERAS.length - 1);
    if (idx >= 0) {
      camIndex = idx;
      camMode = CAMERAS[idx].id;
    }
    orbitT = 0;
    snapCam = true;
    return cameraLabel();
  }

  function cycleCamera(dir = 1) {
    camIndex = (camIndex + dir + CAMERAS.length) % CAMERAS.length;
    camMode = CAMERAS[camIndex].id;
    orbitT = 0;
    snapCam = true;
    return cameraLabel();
  }

  function setCamera(mode) {
    return applyCamera(mode);
  }
  function getCameraMode() { return camMode; }
  function getCameraName() { return cameraLabel(); }

  /* Where a screen point (client pixels) lands on the pitch plane, in engine coordinates.
     Used by mouse aim so the pointer, the reticle and the kick direction always agree.
     A pointer above the horizon maps to the far pitch edge in the same horizontal direction. */
  const pointerNdc = new THREE.Vector3();
  function pointerToPitch(clientX, clientY) {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    camera.updateMatrixWorld();
    pointerNdc.set((clientX / w) * 2 - 1, -(clientY / h) * 2 + 1, 0.5).unproject(camera);
    const ox = camera.position.x, oy = camera.position.y, oz = camera.position.z;
    const dx = pointerNdc.x - ox, dy = pointerNdc.y - oy, dz = pointerNdc.z - oz;
    const t = Math.abs(dy) < 1e-6 ? -1 : -oy / dy;
    const cx = ox / M + P.cx, cy = oz / M + P.cy;
    if (t > 0) {
      return { x: clamp((ox + dx * t) / M + P.cx, P.x0 - 140, P.x1 + 140), y: clamp((oz + dz * t) / M + P.cy, P.y0 - 140, P.y1 + 140) };
    }
    // Pointer above the horizon (player and orbit views): aim at the far pitch edge in its horizontal direction.
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) return null;
    return {
      x: clamp(cx + (dx / len) * 1e5, P.x0 - 140, P.x1 + 140),
      y: clamp(cy + (dz / len) * 1e5, P.y0 - 140, P.y1 + 140),
    };
  }

  /* ------------------------------------------------------------------ */
  /* Engine events -> effects                                            */
  /* ------------------------------------------------------------------ */

  function goalMouth(e) {
    const side = e.team === 0 ? 1 : -1;
    const gy = clamp(w2mZ(e.y), -GOAL_HALF + 0.2, GOAL_HALF - 0.2);
    return { side, x: side * (PITCH_HX + 0.5), y: Math.max(0.5, w2mY(lastBallState ? lastBallState.z : 0) + 0.5), z: gy };
  }

  function onEvents(evts) {
    if (!evts || !evts.length) return;
    for (const e of evts) {
      if (!e || !e.type) continue;
      switch (e.type) {
        case 'goal': {
          const g = goalMouth(e);
          if (stadium) {
            stadium.rippleGoal(g.side);
            stadium.celebrate();
          }
          shake = Math.max(shake, 0.62);
          flash = 1;
          sparks.spawn(g.x, 1.4, g.z, '#ffe6a0', 34, 5.5, 0.85, 1.2);
          break;
        }
        case 'shot': {
          shake = Math.max(shake, 0.1 + 0.22 * (e.power || 0));
          if (e.x !== undefined) dust.spawn(w2mX(e.x), 0.12, w2mZ(e.y), '#7fa988', 5, 1.6, 0.5, 1.0);
          break;
        }
        case 'save': {
          if (!e.quiet) {
            shake = Math.max(shake, 0.26);
            sparks.spawn(w2mX(e.x), 1.1, w2mZ(e.y), '#7ff5df', 14, 3.4, 0.5, 0.7);
          }
          break;
        }
        case 'post':
        case 'bar': {
          shake = Math.max(shake, 0.42);
          sparks.spawn(w2mX(e.x), e.type === 'bar' ? 2.6 : 1.2, w2mZ(e.y), '#ffd65a', 16, 3.8, 0.55, 0.8);
          break;
        }
        case 'card':
          sparks.spawn(w2mX(e.x), 1.3, w2mZ(e.y), e.card === 'red' ? '#ff5a4a' : '#ffd65a', 8, 2.2, 0.55, 0.6);
          break;
        case 'foul':
          dust.spawn(w2mX(e.x), 0.12, w2mZ(e.y), '#a7c4ad', 9, 2.2, 0.7, 1.1);
          break;
        case 'tackle':
          dust.spawn(w2mX(e.x), 0.1, w2mZ(e.y), '#a7c4ad', 12, 2.6, 0.75, 1.2);
          break;
        case 'burst':
          dust.spawn(w2mX(e.x), 0.1, w2mZ(e.y), '#b8d2be', 10, 3.0, 0.7, 1.2);
          break;
        case 'shoulder':
          dust.spawn(w2mX(e.x), 0.1, w2mZ(e.y), '#b8d2be', 5, 1.8, 0.5, 1.0);
          break;
        case 'poke':
          dust.spawn(w2mX(e.x), 0.1, w2mZ(e.y), '#b8d2be', 6, 2.2, 0.6, 1.0);
          break;
        case 'touch':
          dust.spawn(w2mX(e.x), 0.1, w2mZ(e.y), '#b8d2be', 4, 1.4, 0.4, 0.8);
          break;
        case 'bounce':
          dust.spawn(w2mX(e.x), 0.1, w2mZ(e.y), '#b8d2be', 3, 1.3, 0.45, 0.7);
          break;
        default:
          break;
      }
    }
  }

  function onGoalConfetti(state, e) {
    const t = state.teams[e.team] || state.teams[0];
    const g = goalMouth(e);
    spawnConfetti(g.x, 1.6, g.z, [t.primary, t.secondary, '#ffd65a', '#fff4d0', '#2ee6c5'], 175);
  }

  /* ------------------------------------------------------------------ */
  /* Frame                                                               */
  /* ------------------------------------------------------------------ */

  let time = 0;

  function render(state, dtReal, opts = {}) {
    if (!state) return;
    const dt = clamp(dtReal || 0.016, 0.0001, 0.05);
    time += dt;
    lastBallState = state.ball;

    const nowMs = performance.now();
    const rawMs = nowMs - lastFrameMs;
    lastFrameMs = nowMs;
    if (rawMs > 0 && rawMs < 500) {
      perfEma = perfEma * 0.94 + rawMs * 0.06;
      perfFrames++;
    }
    if (time > 3.5 && perfFrames > 45 && perfEma > 36 && quality < DPR_CAPS.length - 1) {
      quality++;
      applyQuality();
      perfEma = 20;
      perfFrames = 20;
    }

    ensureStadium(state);
    ensurePlayers(state);

    /* Ball */
    const bx = w2mX(state.ball.x), bz = w2mZ(state.ball.y);
    const by = Math.max(0, w2mY(state.ball.z)) + 0.17;
    ball.position.set(bx, by, bz);
    const bvx = state.ball.vx * M, bvz = state.ball.vy * M;
    const bSpeed = Math.hypot(bvx, bvz);
    if (bSpeed > 0.05) {
      const inv = 1 / bSpeed;
      ball.rotateOnWorldAxis(new THREE.Vector3(bvz * inv, 0, -bvx * inv), (bSpeed * dt) / 0.17);
    }
    // Side spin adds a visible curl rotation while the ball is in the air.
    const bSpin = state.ball.spin || 0;
    if (Math.abs(bSpin) > 0.02) ball.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), -bSpin * dt * 1.6);
    const ballEnv = { time, ballMX: bx, ballMZ: bz, ballY: by };

    /* Players */
    let userP = null, userV = null;
    for (let i = 0; i < state.players.length; i++) {
      const p = state.players[i];
      const v = visuals[i];
      if (!v) continue;
      if (p.sentOff) { v.root.visible = false; continue; }
      v.root.visible = true;
      v.root.position.set(w2mX(p.x), 0, w2mZ(p.y));
      const targetRot = Math.PI / 2 - p.dir;
      v.rotY += angleDelta(targetRot, v.rotY) * (1 - Math.exp(-18 * dt));
      v.root.rotation.y = v.rotY;
      posePlayer(v, p, dt, ballEnv);
      if (p.id === state.userId && !p.sentOff) { userP = p; userV = v; }
    }

    // User marker.
    if (userP) {
      ring.visible = opts.dim ? false : true;
      ring.position.set(userV.root.position.x, 0.03, userV.root.position.z);
      const pul = reduceMotion ? 1 : 1 + 0.05 * Math.sin(time * 4.2);
      ring.scale.set(pul, pul, pul);
    } else {
      ring.visible = false;
    }

    /* Referee */
    {
      const tx = clamp(bx * 0.6 - 4.5, -44, 44);
      const tz = clamp(bz * 0.5 + 6.5, -27, 27);
      const dx = tx - refPos.x, dz = tz - refPos.z;
      const dist = Math.hypot(dx, dz);
      let sp = 0;
      if (dist > 0.06) {
        sp = Math.min(7.0, 1.4 + dist * 0.9);
        const step = Math.min(dist, sp * dt);
        const nx = dx / dist, nz = dz / dist;
        refPos.x += nx * step;
        refPos.z += nz * step;
        refP.dir = Math.atan2(nz, nx);
        refP.vx = nx * sp * PX_PER_M;
        refP.vy = nz * sp * PX_PER_M;
        refP.anim = (refP.anim || 0) + sp * PX_PER_M * 0.058 * dt;
      } else {
        refP.vx = 0; refP.vy = 0;
      }
      refV.root.position.set(refPos.x, 0, refPos.z);
      const rr = Math.PI / 2 - refP.dir;
      refV.rotY += angleDelta(rr, refV.rotY) * (1 - Math.exp(-10 * dt));
      refV.root.rotation.y = refV.rotY;
      posePlayer(refV, refP, dt, ballEnv);
    }

    /* Stadium dressing */
    if (stadium) {
      stadium.setNarrow(camera.aspect < 0.85);
      stadium.update(dt, time, state);
    }

    /* Particles */
    updateConfetti(dt, time);
    sparks.update(dt);
    dust.update(dt);
    flash *= Math.exp(-3.8 * dt);
    gl.toneMappingExposure = 1.04 + flash * 0.25;

    /* Camera */
    const uP = userP;
    // Windows narrower than 4:3 (portrait phones, square and tall windows)
    // use a higher, farther preset; wider screens use the sideline cameras.
    const portrait = camera.aspect < 1.3;
    let fovTarget;
    // Default pose is the broadcast view. The player camera falls back to it
    // when there is no user player yet.
    if (portrait) {
      wantPos.set(clamp(bx * 0.82, -24, 24), 72, 62);
      wantTgt.set(clamp(bx * 0.9, -32, 32), 0, 6);
      fovTarget = 50;
    } else {
      // High, wide touchline view: the camera sits 5 m to the right of the
      // ball's line and 13 m behind the near touchline, so the halfway line
      // slants right of centre and the far touchline stays just below the top
      // edge (stands and boards stay in view).
      wantPos.set(clamp(bx * 0.76 + 5, -30, 35), 31, 47);
      wantTgt.set(clamp(bx * 0.9, -32, 32), 0, 6);
      fovTarget = 38;
    }
    switch (camMode) {
      case 'tactical': {
        if (portrait) {
          wantPos.set(clamp(bx * 0.4, -10, 10), 118, 66);
          wantTgt.set(clamp(bx * 0.55, -16, 16), 0, 4);
          fovTarget = 46;
        } else {
          wantPos.set(clamp(bx * 0.4, -9, 9), 74, 40);
          wantTgt.set(clamp(bx * 0.55, -14, 14), 0, 4);
          fovTarget = 45;
        }
        break;
      }
      case 'player': {
        if (uP) {
          const ux = w2mX(uP.x), uz = w2mZ(uP.y);
          const fx = Math.cos(uP.dir), fz = Math.sin(uP.dir);
          wantPos.set(
            clamp(ux - fx * 10.5 - fz * 1.2, -56.5, 56.5),
            5.6,
            clamp(uz - fz * 10.5 + fx * 1.2, -36.5, 36.0),
          );
          wantTgt.set(
            clamp(ux + fx * 7.5, -55, 55),
            1.3,
            clamp(uz + fz * 7.5, -35, 35),
          );
          fovTarget = 48;
        }
        break;
      }
      case 'orbit': {
        orbitT += dt;
        const ang = reduceMotion ? 0.85 : 0.85 + orbitT * 0.12;
        const r = 12.5;
        wantPos.set(
          clamp(bx + Math.cos(ang) * r, -57.2, 57.2),
          4.4,
          clamp(bz + Math.sin(ang) * r, -37.2, 36.5),
        );
        wantTgt.set(bx, 1.0, bz);
        fovTarget = 34;
        break;
      }
      case 'broadcast':
      default:
        break;
    }

    if (snapCam || !camReady) {
      camPos.copy(wantPos);
      camTgt.copy(wantTgt);
      curFov = fovTarget;
      camReady = true;
      snapCam = false;
    } else {
      const ps = camMode === 'player' ? 6.5 : camMode === 'orbit' ? 3.0 : camMode === 'tactical' ? 3.2 : 2.4;
      const ts = camMode === 'player' ? 8.0 : camMode === 'orbit' ? 5.0 : camMode === 'tactical' ? 4.4 : 3.4;
      camPos.lerp(wantPos, 1 - Math.exp(-ps * dt));
      camTgt.lerp(wantTgt, 1 - Math.exp(-ts * dt));
      curFov = damp(curFov, fovTarget, camMode === 'player' ? 4 : 2.5, dt);
    }

    // Narrow presets use their own FOV; landscape views expand the vertical
    // FOV slightly on 4:3 and 5:4 screens so the horizontal framing holds.
    camera.fov = portrait ? curFov : fovForAspect(curFov);
    camera.updateProjectionMatrix();
    camera.position.copy(camPos);
    if (shake > 0.002) {
      camera.position.x += (Math.random() - 0.5) * shake * 0.55;
      camera.position.y += (Math.random() - 0.5) * shake * 0.4;
      camera.position.z += (Math.random() - 0.5) * shake * 0.45;
      shake *= Math.exp(-5.2 * dt);
    } else if (shake) {
      shake = 0;
    }
    camera.lookAt(camTgt);

    gl.render(scene, camera);
  }

  function resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_CAPS[quality]));
    gl.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();

  function drawPortraitFor(player, target, state) {
    if (!player || !target) return;
    const team = state && state.teams ? state.teams[player.team] : null;
    drawPortrait(target, player, team);
  }

  return {
    resize,
    render,
    onEvents,
    onGoalConfetti,
    cycleCamera,
    setCamera,
    getCameraMode,
    getCameraName,
    pointerToPitch,
    cameraModes: CAMERAS.map((c) => c.name),
    cameraIds: CAMERAS.map((c) => c.id),
    drawPortrait: drawPortraitFor,
  };
}
