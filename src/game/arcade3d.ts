import * as THREE from 'three';
import { CENTER_Y, GOAL_HALF, PITCH_L, PITCH_W, type ArcadeState } from './arcade';
import type { ClubBrand } from './types';

/* ------------------------------------------------------------------ */
/*  Kits                                                               */
/* ------------------------------------------------------------------ */

export interface Kit {
  main: string;
  trim: string;
  text: string;
}

export interface Kits {
  home: Kit;
  away: Kit;
  homeGk: Kit;
  awayGk: Kit;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [120, 120, 120];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function colourDistance(a: string, b: string): number {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return Math.abs(r1 - r2) + Math.abs(g1 - g2) + Math.abs(b1 - b2);
}

function textOn(hex: string): string {
  return luminance(hex) > 0.56 ? '#0a0d12' : '#ffffff';
}

/** Shorts colour that always contrasts with the shirt. */
function shortsOn(kit: Kit): string {
  if (colourDistance(kit.main, kit.trim) > 95) return kit.trim;
  return luminance(kit.main) > 0.55 ? '#131a26' : '#f1f4f8';
}

export function buildKits(home: ClubBrand, away: ClubBrand): Kits {
  const hp = home.colors.primary;
  const hs = home.colors.secondary;
  const ap = away.colors.primary;
  const as = away.colors.secondary;
  const homeKit: Kit = { main: hp, trim: hs, text: textOn(hp) };
  let awayMain = ap;
  if (colourDistance(hp, ap) < 120) {
    if (colourDistance(hp, as) > 130 && luminance(as) < 0.82) awayMain = as;
    else awayMain = '#f2f5f8';
  }
  const awayTrim = colourDistance(awayMain, as) > 60 ? as : '#0c0f14';
  const awayKit: Kit = { main: awayMain, trim: awayTrim, text: textOn(awayMain) };
  return {
    home: homeKit,
    away: awayKit,
    homeGk: { main: '#ff8a1f', trim: '#1a0f05', text: '#160a02' },
    awayGk: { main: '#b48bff', trim: '#150c2b', text: '#100720' },
  };
}

/* ------------------------------------------------------------------ */
/*  Texture helpers                                                    */
/* ------------------------------------------------------------------ */

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas is not available');
  return [canvas, ctx];
}

function makeTexture(canvas: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

const LED_W = 2048;
const LED_H = 96;
const LED_SEGMENTS: { bg: string; fg: string; text: string }[] = [
  { bg: '#d6ff3d', fg: '#0a1004', text: 'FOOTBALL 27' },
  { bg: '#0a0e15', fg: '#27e1ff', text: 'PLAY THE MATCH' },
  { bg: '#27e1ff', fg: '#04121a', text: 'CAREER MODE' },
  { bg: '#0a0e15', fg: '#d6ff3d', text: 'LIVE THE CAREER' },
  { bg: '#ff2f87', fg: '#14030a', text: 'FOOTBALL 27' },
  { bg: '#0a0e15', fg: '#ffffff', text: 'SIGN · PLAY · WIN' },
  { bg: '#7a5cff', fg: '#f2eeff', text: 'MATCHDAY' },
  { bg: '#0a0e15', fg: '#d6ff3d', text: 'FOOTBALL 27' },
];

function paintLedBoard(ctx: CanvasRenderingContext2D): void {
  const segW = LED_W / LED_SEGMENTS.length;
  LED_SEGMENTS.forEach((seg, i) => {
    const x = i * segW;
    ctx.fillStyle = seg.bg;
    ctx.fillRect(x, 0, segW + 1, LED_H);
    // LED pixel grid.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    for (let gx = x; gx < x + segW; gx += 6) ctx.fillRect(gx, 0, 1.5, LED_H);
    for (let gy = 0; gy < LED_H; gy += 6) ctx.fillRect(x, gy, segW, 1.2);
    // Slanted accent block.
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = seg.fg;
    ctx.beginPath();
    ctx.moveTo(x + 6, LED_H);
    ctx.lineTo(x + 24, LED_H);
    ctx.lineTo(x + 40, 0);
    ctx.lineTo(x + 22, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = seg.fg;
    ctx.font = 'italic 900 58px "Barlow Condensed", "Arial Narrow", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(seg.text, x + 52, LED_H / 2 + 3, segW - 62);
  });
}

function makeLedBoardTexture(): { texture: THREE.CanvasTexture; repaint: () => void } {
  const [canvas, ctx] = makeCanvas(LED_W, LED_H);
  paintLedBoard(ctx);
  const texture = makeTexture(canvas);
  const repaint = () => {
    paintLedBoard(ctx);
    texture.needsUpdate = true;
  };
  return { texture, repaint };
}

function makeCrowdTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const [canvas, ctx] = makeCanvas(W, H);
  ctx.fillStyle = '#060a12';
  ctx.fillRect(0, 0, W, H);
  const shirts = ['#141c2e', '#1c2842', '#24345a', '#2f4370', '#3c4a66', '#4b5875', '#6a6f86', '#b9c2d6', '#7a3a4a', '#4a2b55', '#2c3a30', '#8a6a3f'];
  const heads = ['#c79a76', '#a87a58', '#7c563a', '#5d4030', '#d9b28f', '#1a1410', '#26201a'];
  let seed = 90210;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  // Rows of supporters: small shirt-and-head figures on each tier.
  let row = 0;
  for (let y = 8; y < H - 2; y += 8) {
    const offset = row % 2 === 0 ? 0 : 3;
    // Tier step in shadow.
    ctx.fillStyle = '#03060c';
    ctx.fillRect(0, y + 4, W, 3);
    for (let x = 3 + offset; x < W; x += 6) {
      if (x % 64 < 8) continue; // aisles
      const px = x + (rnd() - 0.5) * 1.6;
      const py = y + (rnd() - 0.5) * 1.4;
      const roll = rnd();
      let shirt = shirts[Math.floor(rnd() * shirts.length)];
      if (roll > 0.992) shirt = '#d6ff3d';
      else if (roll > 0.982) shirt = '#27e1ff';
      else if (roll > 0.972) shirt = '#ff2f87';
      ctx.globalAlpha = 0.72 + rnd() * 0.28;
      ctx.fillStyle = shirt;
      ctx.fillRect(px - 2, py - 1, 4, 5);
      ctx.fillStyle = heads[Math.floor(rnd() * heads.length)];
      ctx.beginPath();
      ctx.arc(px, py - 2.4, 1.55, 0, Math.PI * 2);
      ctx.fill();
    }
    row += 1;
  }
  ctx.globalAlpha = 1;
  const tex = makeTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeNetTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(244, 255, 250, 0.9)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 128; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  const tex = makeTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeGlowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.35, 'rgba(255, 255, 255, 0.55)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return makeTexture(canvas, false);
}

function makeBallTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#f4f6f1';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#141821';
  const spots: [number, number, number][] = [
    [40, 38, 13],
    [128, 64, 15],
    [214, 36, 13],
    [84, 98, 12],
    [172, 100, 12],
    [12, 92, 11],
    [246, 90, 11],
    [40, 38, 13],
    [128, 8, 9],
    [128, 120, 9],
  ];
  for (const [cx, cy, r] of spots) {
    ctx.beginPath();
    for (let k = 0; k < 5; k += 1) {
      const a = -Math.PI / 2 + (k * Math.PI * 2) / 5;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(20, 24, 33, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 64);
  ctx.lineTo(256, 64);
  ctx.stroke();
  return makeTexture(canvas);
}

function makeNumberTexture(number: number, colour: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 64);
  ctx.clearRect(0, 0, 64, 64);
  ctx.fillStyle = colour;
  ctx.font = 'italic 900 52px "Barlow Condensed", "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(number), 32, 34, 58);
  return makeTexture(canvas);
}

/* ------------------------------------------------------------------ */
/*  Pitch texture                                                      */
/* ------------------------------------------------------------------ */

function makePitchTexture(): THREE.CanvasTexture {
  const W = 2048;
  const H = 1326;
  const [canvas, ctx] = makeCanvas(W, H);
  const sx = W / PITCH_L;
  const sy = H / PITCH_W;
  const X = (m: number) => m * sx;
  const Y = (m: number) => m * sy;

  // Mowing stripes along the length.
  const stripes = 18;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#1b7a3f' : '#166b37';
    ctx.fillRect((i * W) / stripes, 0, W / stripes + 1, H);
  }
  // Subtle cross mow bands.
  for (let j = 1; j < 9; j += 2) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
    ctx.fillRect(0, (j * H) / 9, W, H / 9);
  }
  // Grass grain.
  let seed = 20262027;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 24000; i += 1) {
    const gx = rnd() * W;
    const gy = rnd() * H;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255, 255, 255, 0.03)' : 'rgba(0, 0, 0, 0.055)';
    ctx.fillRect(gx, gy, 1.4 + rnd() * 2.2, 1.2);
  }
  // Floodlight pool in the middle and darker edges.
  const pool = ctx.createRadialGradient(W * 0.5, H * 0.48, 40, W * 0.5, H * 0.5, W * 0.62);
  pool.addColorStop(0, 'rgba(255, 255, 224, 0.1)');
  pool.addColorStop(0.55, 'rgba(255, 255, 224, 0.03)');
  pool.addColorStop(1, 'rgba(0, 2, 14, 0.3)');
  ctx.fillStyle = pool;
  ctx.fillRect(0, 0, W, H);
  // Worn patches in the goal mouths and centre.
  for (const [mx, my, mr] of [
    [4, 34, 5.5],
    [101, 34, 5.5],
    [52.5, 34, 6.5],
  ]) {
    const wear = ctx.createRadialGradient(X(mx), Y(my), 0, X(mx), Y(my), mr * sx);
    wear.addColorStop(0, 'rgba(92, 70, 28, 0.14)');
    wear.addColorStop(1, 'rgba(92, 70, 28, 0)');
    ctx.fillStyle = wear;
    ctx.beginPath();
    ctx.arc(X(mx), Y(my), mr * sx, 0, Math.PI * 2);
    ctx.fill();
  }

  const lw = Math.max(3.2, 0.13 * sx);
  const pad = lw / 2 + 1;
  const strokeMark = (build: () => void) => {
    ctx.save();
    ctx.translate(1.4, 1.8);
    ctx.strokeStyle = 'rgba(3, 16, 8, 0.4)';
    ctx.lineWidth = lw + 3;
    build();
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 252, 247, 0.95)';
    ctx.lineWidth = lw;
    ctx.lineCap = 'butt';
    build();
    ctx.stroke();
    ctx.restore();
  };

  // Boundary, halfway line and centre circle.
  strokeMark(() => {
    ctx.beginPath();
    ctx.rect(pad, pad, W - pad * 2, H - pad * 2);
    ctx.moveTo(X(PITCH_L / 2), pad);
    ctx.lineTo(X(PITCH_L / 2), H - pad);
  });
  strokeMark(() => {
    ctx.beginPath();
    ctx.arc(X(PITCH_L / 2), Y(CENTER_Y), 9.15 * sx, 0, Math.PI * 2);
  });
  // Penalty areas, six-yard boxes and penalty arcs.
  const boxY = Y(CENTER_Y - 20.16);
  const boxH = 40.32 * sy;
  const sixY = Y(CENTER_Y - 9.16);
  const sixH = 18.32 * sy;
  strokeMark(() => {
    ctx.beginPath();
    ctx.rect(pad, boxY, X(16.5) - pad, boxH);
    ctx.rect(W - pad - (X(16.5) - pad), boxY, X(16.5) - pad, boxH);
    ctx.rect(pad, sixY, X(5.5) - pad, sixH);
    ctx.rect(W - pad - (X(5.5) - pad), sixY, X(5.5) - pad, sixH);
  });
  const arc = Math.acos(5.5 / 9.15);
  strokeMark(() => {
    ctx.beginPath();
    ctx.arc(X(11), Y(CENTER_Y), 9.15 * sx, -arc, arc);
    ctx.moveTo(X(PITCH_L - 11) + 9.15 * sx * Math.cos(Math.PI - arc), Y(CENTER_Y) + 9.15 * sy * Math.sin(Math.PI - arc));
    ctx.arc(X(PITCH_L - 11), Y(CENTER_Y), 9.15 * sx, Math.PI - arc, Math.PI + arc);
  });
  // Corner arcs.
  strokeMark(() => {
    ctx.beginPath();
    ctx.arc(pad, pad, 1 * sx, 0, Math.PI / 2);
    ctx.moveTo(W - pad - 1 * sx, pad);
    ctx.arc(W - pad, pad, 1 * sx, Math.PI / 2, Math.PI);
    ctx.moveTo(W - pad - 1 * sx, H - pad);
    ctx.arc(W - pad, H - pad, 1 * sx, Math.PI, Math.PI * 1.5);
    ctx.moveTo(pad + 1 * sx, H - pad);
    ctx.arc(pad, H - pad, 1 * sx, Math.PI * 1.5, Math.PI * 2);
  });
  // Spots.
  ctx.fillStyle = 'rgba(244, 252, 247, 0.95)';
  for (const [mx, my, mr] of [
    [PITCH_L / 2, CENTER_Y, 0.3],
    [11, CENTER_Y, 0.26],
    [PITCH_L - 11, CENTER_Y, 0.26],
  ]) {
    ctx.beginPath();
    ctx.arc(X(mx), Y(my), mr * sx, 0, Math.PI * 2);
    ctx.fill();
  }
  return makeTexture(canvas);
}

/* ------------------------------------------------------------------ */
/*  Static stadium pieces                                              */
/* ------------------------------------------------------------------ */

function buildNetPanel(w: number, h: number, netTex: THREE.Texture, rx: number, ry: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(w, h);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * rx, uv.getY(i) * ry);
  const mat = new THREE.MeshBasicMaterial({
    map: netTex,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  return new THREE.Mesh(geo, mat);
}

function buildGoal(dir: 1 | -1, netTex: THREE.Texture, frameMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const xLine = dir * (PITCH_L / 2);
  const depth = 1.9;
  const h = 2.44;
  const postGeo = new THREE.CylinderGeometry(0.07, 0.07, h, 10);
  for (const z of [-GOAL_HALF, GOAL_HALF]) {
    const post = new THREE.Mesh(postGeo, frameMat);
    post.position.set(xLine, h / 2, z);
    g.add(post);
  }
  const barGeo = new THREE.CylinderGeometry(0.07, 0.07, GOAL_HALF * 2 + 0.14, 10);
  barGeo.rotateX(Math.PI / 2);
  const bar = new THREE.Mesh(barGeo, frameMat);
  bar.position.set(xLine, h, 0);
  g.add(bar);

  // Back net.
  const back = buildNetPanel(GOAL_HALF * 2, h, netTex, 6, 2.2);
  back.position.set(xLine + dir * depth, h / 2, 0);
  back.rotation.y = Math.PI / 2;
  g.add(back);
  // Roof net.
  const roof = buildNetPanel(depth, GOAL_HALF * 2, netTex, 1.6, 6);
  roof.rotation.x = -Math.PI / 2;
  roof.position.set(xLine + (dir * depth) / 2, h, 0);
  g.add(roof);
  // Side nets.
  for (const z of [-GOAL_HALF, GOAL_HALF]) {
    const side = buildNetPanel(depth, h, netTex, 1.6, 2.2);
    side.position.set(xLine + (dir * depth) / 2, h / 2, z);
    g.add(side);
  }
  return g;
}

function addStand(
  scene: THREE.Scene,
  crowdTex: THREE.Texture,
  x: number,
  z: number,
  rotY: number,
  width: number,
  height: number,
  depth: number,
  repeatX: number,
): void {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;
  const a = 0.6;
  const geo = new THREE.PlaneGeometry(width, height);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i += 1) uv.setX(i, uv.getX(i) * repeatX);
  const crowd = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ map: crowdTex, color: 0x8b97b0 }),
  );
  crowd.rotation.x = -a;
  crowd.position.set(0, 1.3 + (height / 2) * Math.cos(a), -(height / 2) * Math.sin(a));
  group.add(crowd);

  // Front wall.
  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(width, 1.4, 0.5),
    new THREE.MeshStandardMaterial({ color: 0x0b1019, roughness: 0.9 }),
  );
  wall.position.set(0, 0.7, 0.22);
  group.add(wall);

  // Roof and glowing floodlight rim.
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.7, depth),
    new THREE.MeshStandardMaterial({ color: 0x080c14, roughness: 0.85 }),
  );
  roof.position.set(0, 1.3 + height * Math.cos(a) + 0.8, -(depth / 2) - 1.2);
  group.add(roof);
  const rim = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.28, 0.3),
    new THREE.MeshBasicMaterial({ color: 0xcfe6ff, toneMapped: false }),
  );
  rim.position.set(0, 1.3 + height * Math.cos(a) + 0.3, -1.05);
  group.add(rim);
  scene.add(group);
}

const SKIN_TONES = ['#f2c9a5', '#e2af86', '#c78c61', '#9c6742', '#70482d'];
const HAIR_TONES = ['#14100d', '#231810', '#3a2a1b', '#0d0d10'];

interface TeamMats {
  shirt: THREE.MeshStandardMaterial;
  shorts: THREE.MeshStandardMaterial;
  sock: THREE.MeshStandardMaterial;
}

function kitMats(kit: Kit): TeamMats {
  return {
    shirt: new THREE.MeshStandardMaterial({ color: kit.main, roughness: 0.72 }),
    shorts: new THREE.MeshStandardMaterial({ color: shortsOn(kit), roughness: 0.72 }),
    sock: new THREE.MeshStandardMaterial({ color: kit.main, roughness: 0.8 }),
  };
}

interface PlayerRig {
  id: string;
  root: THREE.Group;
  upper: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  kneeL: THREE.Group;
  kneeR: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  shadow: THREE.Mesh;
  phase: number;
  yaw: number;
}

interface PlayerGeos {
  torso: THREE.BufferGeometry;
  shorts: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  hair: THREE.BufferGeometry;
  arm: THREE.BufferGeometry;
  thigh: THREE.BufferGeometry;
  shin: THREE.BufferGeometry;
  boot: THREE.BufferGeometry;
  number: THREE.BufferGeometry;
}

function makePlayerGeos(): PlayerGeos {
  return {
    torso: new THREE.CapsuleGeometry(0.205, 0.36, 4, 10),
    shorts: new THREE.CylinderGeometry(0.2, 0.185, 0.26, 10),
    head: new THREE.SphereGeometry(0.135, 12, 10),
    hair: new THREE.SphereGeometry(0.143, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    arm: new THREE.CylinderGeometry(0.056, 0.046, 0.56, 6).translate(0, -0.28, 0),
    thigh: new THREE.CylinderGeometry(0.095, 0.08, 0.38, 7).translate(0, -0.19, 0),
    shin: new THREE.CylinderGeometry(0.074, 0.058, 0.42, 7).translate(0, -0.21, 0),
    boot: new THREE.BoxGeometry(0.11, 0.08, 0.24),
    number: new THREE.PlaneGeometry(0.34, 0.34),
  };
}

/* ------------------------------------------------------------------ */
/*  Player rig                                                         */
/* ------------------------------------------------------------------ */

const RIG_SCALE = 0.94;

function buildPlayerRig(
  id: string,
  mats: TeamMats,
  skinMat: THREE.Material,
  hairMat: THREE.Material,
  bootMat: THREE.Material,
  number: number,
  textColour: string,
  geos: PlayerGeos,
  shadowMat: THREE.Material,
): PlayerRig {
  const root = new THREE.Group();
  root.scale.setScalar(RIG_SCALE);
  const upper = new THREE.Group();
  root.add(upper);

  const torso = new THREE.Mesh(geos.torso, mats.shirt);
  torso.position.y = 1.32;
  upper.add(torso);
  const shorts = new THREE.Mesh(geos.shorts, mats.shorts);
  shorts.position.y = 0.95;
  upper.add(shorts);
  const head = new THREE.Mesh(geos.head, skinMat);
  head.position.y = 1.86;
  upper.add(head);
  const hair = new THREE.Mesh(geos.hair, hairMat);
  hair.position.y = 1.875;
  upper.add(hair);

  const armL = new THREE.Group();
  armL.position.set(-0.265, 1.57, 0);
  armL.rotation.z = -0.17;
  armL.add(new THREE.Mesh(geos.arm, mats.shirt));
  upper.add(armL);
  const armR = new THREE.Group();
  armR.position.set(0.265, 1.57, 0);
  armR.rotation.z = 0.17;
  armR.add(new THREE.Mesh(geos.arm, mats.shirt));
  upper.add(armR);

  const numTex = makeNumberTexture(number, textColour);
  const numMat = new THREE.MeshBasicMaterial({
    map: numTex,
    transparent: true,
    alphaTest: 0.12,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const frontNum = new THREE.Mesh(geos.number, numMat);
  frontNum.position.set(0, 1.39, 0.214);
  upper.add(frontNum);
  const backNum = new THREE.Mesh(geos.number, numMat);
  backNum.position.set(0, 1.39, -0.214);
  backNum.rotation.y = Math.PI;
  upper.add(backNum);

  const makeLeg = (x: number) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.9, 0);
    root.add(leg);
    leg.add(new THREE.Mesh(geos.thigh, mats.shorts));
    const knee = new THREE.Group();
    knee.position.y = -0.38;
    leg.add(knee);
    knee.add(new THREE.Mesh(geos.shin, mats.sock));
    const boot = new THREE.Mesh(geos.boot, bootMat);
    boot.position.set(0, -0.455, 0.055);
    knee.add(boot);
    return { leg, knee };
  };
  const left = makeLeg(-0.105);
  const right = makeLeg(0.105);

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), shadowMat);
  shadow.rotation.x = -Math.PI / 2;

  return {
    id,
    root,
    upper,
    legL: left.leg,
    legR: right.leg,
    kneeL: left.knee,
    kneeR: right.knee,
    armL,
    armR,
    shadow,
    phase: 0,
    yaw: 0,
  };
}

/* ------------------------------------------------------------------ */
/*  Match view                                                         */
/* ------------------------------------------------------------------ */

export interface MatchView {
  resize(width: number, height: number, dpr: number): void;
  render(state: ArcadeState, dt: number, now: number): void;
  dispose(): void;
}

const HALF_L = PITCH_L / 2;
const HALF_W = PITCH_W / 2;

export function createMatchView(container: HTMLElement, kits: Kits): MatchView {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.setClearColor(0x050a12, 1);

  const canvas = renderer.domElement;
  canvas.className = 'play-canvas';
  canvas.setAttribute('aria-label', '3D football match');
  canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050a12);
  scene.fog = new THREE.Fog(0x050a12, 130, 280);

  const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.4, 420);
  camera.position.set(0, 26, 45);
  camera.lookAt(0, 0, -4.5);

  // Floodlit night lighting.
  scene.add(new THREE.HemisphereLight(0xc6ddff, 0x1d4c2b, 1.15));
  const keyLight = new THREE.DirectionalLight(0xfff5e4, 2.6);
  keyLight.position.set(30, 64, 32);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0x9cc4ff, 0.9);
  fillLight.position.set(-42, 40, -34);
  scene.add(fillLight);
  scene.add(new THREE.AmbientLight(0x46566e, 0.5));

  // Textures.
  const glowTex = makeGlowTexture();
  const pitchTex = makePitchTexture();
  pitchTex.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());

  // Ground and pitch.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(340, 280),
    new THREE.MeshStandardMaterial({ color: 0x08120d, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.06;
  scene.add(ground);
  const pitch = new THREE.Mesh(
    new THREE.PlaneGeometry(PITCH_L, PITCH_W),
    new THREE.MeshStandardMaterial({ map: pitchTex, roughness: 0.93, metalness: 0 }),
  );
  pitch.rotation.x = -Math.PI / 2;
  scene.add(pitch);

  // Goals.
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0xf5f9f7,
    roughness: 0.35,
    metalness: 0.1,
    emissive: 0x202826,
  });
  const netTex = makeNetTexture();
  scene.add(buildGoal(-1, netTex, frameMat));
  scene.add(buildGoal(1, netTex, frameMat));

  // LED advertising boards.
  const { texture: ledTex, repaint: repaintLed } = makeLedBoardTexture();
  const addBoard = (length: number, x: number, z: number, rotY: number, repeats: number) => {
    const tex = ledTex.clone();
    tex.needsUpdate = true;
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(repeats, 1);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(length, 1.05),
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
    );
    face.position.set(x, 0.62, z);
    face.rotation.y = rotY;
    scene.add(face);
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(length + 0.4, 1.15, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x04070c, roughness: 0.85 }),
    );
    back.position.set(x, 0.58, z);
    back.rotation.y = rotY;
    back.translateZ(-0.14);
    scene.add(back);
  };
  addBoard(102, 0, -(HALF_W + 3.4), 0, 5);
  addBoard(102, 0, HALF_W + 3.4, Math.PI, 5);
  addBoard(72, -(HALF_L + 3.2), 0, Math.PI / 2, 3.5);
  addBoard(72, HALF_L + 3.2, 0, -Math.PI / 2, 3.5);

  // Crowd stands.
  const crowdTex = makeCrowdTexture();
  addStand(scene, crowdTex, 0, -(HALF_W + 6.5), 0, 112, 14, 10, 2.5);
  addStand(scene, crowdTex, 0, HALF_W + 6.5, Math.PI, 112, 14, 10, 2.5);
  addStand(scene, crowdTex, -(HALF_L + 6.2), 0, Math.PI / 2, 78, 12, 9, 2);
  addStand(scene, crowdTex, HALF_L + 6.2, 0, -Math.PI / 2, 78, 12, 9, 2);

  // Floodlight glows above the stands.
  const glowMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xcde3ff,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  for (const [gx, gz] of [
    [-50, -(HALF_W + 16)],
    [50, -(HALF_W + 16)],
    [-50, HALF_W + 16],
    [50, HALF_W + 16],
  ]) {
    const sprite = new THREE.Sprite(glowMat);
    sprite.position.set(gx, 18, gz);
    sprite.scale.set(30, 15, 1);
    scene.add(sprite);
  }

  // Shared player assets.
  const geos = makePlayerGeos();
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x0e1117, roughness: 0.6 });
  const skinMats = SKIN_TONES.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.78 }));
  const hairMats = HAIR_TONES.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.88 }));
  const homeMats = kitMats(kits.home);
  const awayMats = kitMats(kits.away);
  const homeGkMats = kitMats(kits.homeGk);
  const awayGkMats = kitMats(kits.awayGk);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: 0x000000,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });

  const rigs: PlayerRig[] = [];
  const rigById = new Map<string, PlayerRig>();
  let rigsBuilt = false;

  const buildRigs = (state: ArcadeState) => {
    state.players.forEach((p, i) => {
      const isGk = p.role === 'GK';
      const mats = p.team === 0 ? (isGk ? homeGkMats : homeMats) : isGk ? awayGkMats : awayMats;
      const kit = p.team === 0 ? (isGk ? kits.homeGk : kits.home) : isGk ? kits.awayGk : kits.away;
      const rig = buildPlayerRig(
        p.id,
        mats,
        skinMats[i % skinMats.length],
        hairMats[(i * 3 + 1) % hairMats.length],
        bootMat,
        p.number,
        kit.text,
        geos,
        shadowMat,
      );
      rig.phase = (i * 0.73) % 6;
      rigs.push(rig);
      rigById.set(p.id, rig);
      scene.add(rig.root);
      scene.add(rig.shadow);
    });
    rigsBuilt = true;
  };

  // Ball.
  const ballMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.17, 18, 14),
    new THREE.MeshStandardMaterial({ map: makeBallTexture(), roughness: 0.48, metalness: 0.04 }),
  );
  scene.add(ballMesh);
  const ballShadowMat = shadowMat.clone();
  ballShadowMat.opacity = 0.5;
  const ballShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), ballShadowMat);
  ballShadow.rotation.x = -Math.PI / 2;
  scene.add(ballShadow);

  // Controlled player marker.
  const marker = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xd6ff3d,
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.64, 0.84, 40), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  ring.renderOrder = 4;
  marker.add(ring);
  const arrowGeo = new THREE.ConeGeometry(0.25, 0.42, 4);
  arrowGeo.rotateY(Math.PI / 4);
  const arrow = new THREE.Mesh(arrowGeo, new THREE.MeshBasicMaterial({ color: 0xd6ff3d, toneMapped: false }));
  arrow.rotation.x = Math.PI;
  arrow.position.y = 2.72;
  marker.add(arrow);
  scene.add(marker);

  // Aim guide while charging a shot.
  const aimLineGeo = new THREE.PlaneGeometry(1, 0.16);
  aimLineGeo.translate(0.5, 0, 0);
  aimLineGeo.rotateX(-Math.PI / 2);
  const aimMat = new THREE.MeshBasicMaterial({
    color: 0xd6ff3d,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
  });
  const aimLine = new THREE.Mesh(aimLineGeo, aimMat);
  const aimRing = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.48, 28),
    new THREE.MeshBasicMaterial({
      color: 0xd6ff3d,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  aimRing.rotation.x = -Math.PI / 2;
  const aimGroup = new THREE.Group();
  aimGroup.add(aimLine);
  aimGroup.add(aimRing);
  aimGroup.visible = false;
  scene.add(aimGroup);

  // View state.
  let aspect = 16 / 9;
  let disposed = false;
  let camPos = new THREE.Vector3(0, 26, 45);
  let camLook = new THREE.Vector3(0, 0, -4.5);
  let camReady = false;
  let fov = 38;
  let ballH = 0;
  const targetPos = new THREE.Vector3();
  const targetLook = new THREE.Vector3();

  const resize = (width: number, height: number, dpr: number) => {
    if (disposed) return;
    aspect = Math.max(0.3, width / Math.max(1, height));
    renderer.setPixelRatio(Math.min(2, Math.max(1, dpr)));
    renderer.setSize(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)), false);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  };

  const render = (state: ArcadeState, dtRaw: number, now: number) => {
    if (disposed || renderer.getContext().isContextLost()) return;
    if (!rigsBuilt) buildRigs(state);
    const dt = Math.min(0.1, Math.max(0, dtRaw));
    const b = state.ball;
    const bx = b.x - HALF_L;
    const bz = b.y - HALF_W;
    const playing = state.status !== 'halftime' && state.status !== 'fulltime';

    // ---- Players ----
    for (let i = 0; i < state.players.length; i += 1) {
      const p = state.players[i];
      const rig = rigs[i];
      if (!rig) continue;
      rig.root.position.set(p.x - HALF_L, 0, p.y - HALF_W);
      const speed = Math.hypot(p.vx, p.vy);
      let dx = p.dirX;
      let dz = p.dirY;
      if (speed > 1.2) {
        const blend = Math.min(1, speed / 3);
        dx = dx * (1 - blend) + p.vx * blend;
        dz = dz * (1 - blend) + p.vy * blend;
      }
      if (Math.hypot(dx, dz) > 0.05) {
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - rig.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        rig.yaw += diff * Math.min(1, dt * 11);
      }
      rig.root.rotation.y = rig.yaw;

      rig.phase += dt * (2.1 + speed * 1.8);
      const amp = Math.min(1, speed / 5.4) * 0.85;
      const swing = Math.sin(rig.phase);
      rig.legL.rotation.x = swing * amp;
      rig.legR.rotation.x = -swing * amp;
      rig.kneeL.rotation.x = Math.max(0, Math.sin(rig.phase + 0.85)) * amp * 1.1;
      rig.kneeR.rotation.x = Math.max(0, Math.sin(rig.phase + 0.85 + Math.PI)) * amp * 1.1;
      rig.armL.rotation.x = -swing * amp * 0.78;
      rig.armR.rotation.x = swing * amp * 0.78;
      rig.upper.position.y = Math.abs(Math.cos(rig.phase)) * 0.028 * amp;
      rig.shadow.position.set(rig.root.position.x, 0.022, rig.root.position.z);
    }

    // ---- Ball ----
    const ballSpeed = Math.hypot(b.vx, b.vy);
    let targetH = 0;
    if (!b.ownerId && ballSpeed > 11) targetH = Math.min(1.25, (ballSpeed - 11) * 0.055 + 0.14);
    ballH += (targetH - ballH) * Math.min(1, dt * 7);
    ballMesh.position.set(bx, 0.17 + ballH, bz);
    ballMesh.rotation.z -= (b.vx * dt) / 0.17;
    ballMesh.rotation.x += (b.vy * dt) / 0.17;
    ballShadow.position.set(bx, 0.026, bz);
    const ballShadowScale = 1 - Math.min(0.42, ballH * 0.3);
    ballShadow.scale.setScalar(ballShadowScale);
    ballShadowMat.opacity = 0.5 - Math.min(0.28, ballH * 0.2);

    // ---- Controlled player marker ----
    const ctrl = rigById.get(state.controlledId);
    if (ctrl && playing) {
      marker.visible = true;
      marker.position.set(ctrl.root.position.x, 0, ctrl.root.position.z);
      const pulse = 1 + Math.sin(now / 170) * 0.07;
      ring.scale.setScalar(pulse);
      arrow.position.y = 2.72 + Math.sin(now / 250) * 0.09;
    } else {
      marker.visible = false;
    }

    // ---- Shot aim guide ----
    const userDir: 1 | -1 = state.userTeam === 0 ? (state.half === 1 ? 1 : -1) : state.half === 1 ? -1 : 1;
    if (playing && state.chargeActive && b.ownerId === state.controlledId && ctrl) {
      const goalX = userDir === 1 ? HALF_L : -HALF_L;
      const aimZ = Math.max(-GOAL_HALF + 0.25, Math.min(GOAL_HALF - 0.25, state.userAimY * 3));
      const tx = goalX - userDir * 1.7;
      const ddx = tx - bx;
      const ddz = aimZ - bz;
      const len = Math.hypot(ddx, ddz) || 1;
      aimLine.position.set(bx, 0.05, bz);
      aimLine.scale.set(len, 1, 1);
      aimLine.rotation.y = Math.atan2(-ddz, ddx);
      aimRing.position.set(tx, 0.055, aimZ);
      aimGroup.visible = true;
    } else {
      aimGroup.visible = false;
    }

    // ---- Camera ----
    const leadX = bx + Math.max(-7, Math.min(7, b.vx * 0.22));
    let targetFov: number;
    let followRate: number;
    if (aspect >= 1.15) {
      // Tracking broadcast camera: follows the ball along the pitch and across its width.
      const tx = Math.max(-HALF_L + 6, Math.min(HALF_L - 6, leadX));
      targetPos.set(tx, 28, bz + 27);
      targetLook.set(tx, 0.4, bz - 7);
      targetFov = 42;
      followRate = 3.4;
    } else {
      // Behind-the-ball camera for portrait screens: the ball sits above the touch controls.
      targetPos.set(
        Math.max(-HALF_L - 6, Math.min(HALF_L + 6, bx - userDir * 18)),
        16.5,
        Math.max(-HALF_W + 5, Math.min(HALF_W - 5, bz * 0.94 + 2)),
      );
      targetLook.set(
        Math.max(-HALF_L, Math.min(HALF_L, bx + userDir * 4.5)),
        0.5,
        Math.max(-HALF_W + 4, Math.min(HALF_W - 4, bz * 0.96)),
      );
      targetFov = 52;
      followRate = 4.2;
    }
    if (!camReady) {
      camPos.copy(targetPos);
      camLook.copy(targetLook);
      fov = targetFov;
      camReady = true;
    } else {
      const k = 1 - Math.exp(-dt * followRate);
      camPos.lerp(targetPos, k);
      camLook.lerp(targetLook, k);
      fov += (targetFov - fov) * Math.min(1, dt * 6);
    }
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    renderer.render(scene, camera);
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    const geoSet = new Set<THREE.BufferGeometry>();
    const matSet = new Set<THREE.Material>();
    const texSet = new Set<THREE.Texture>();
    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) geoSet.add(mesh.geometry);
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((m) => matSet.add(m));
      else if (mat) matSet.add(mat);
    });
    geoSet.forEach((g) => g.dispose());
    matSet.forEach((m) => {
      const record = m as unknown as Record<string, unknown>;
      for (const key of Object.keys(record)) {
        const value = record[key];
        if (value && (value as THREE.Texture).isTexture) texSet.add(value as THREE.Texture);
      }
      m.dispose();
    });
    texSet.forEach((t) => t.dispose());
    scene.clear();
    renderer.dispose();
    renderer.forceContextLoss();
    if (canvas.parentElement) canvas.parentElement.removeChild(canvas);
  };

  // Redraw the LED boards once the display font is ready.
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    document.fonts.ready
      .then(() => {
        if (!disposed) repaintLed();
      })
      .catch(() => undefined);
  }

  return { resize, render, dispose };
}
