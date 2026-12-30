import * as THREE from 'three';
import { CENTER_Y, GOAL_HALF, PITCH_L, PITCH_W, type ArcadeState } from './arcade';
import { attackDirFor, cameraAlongPitch, WIDE_ASPECT, type CameraMode } from './cameraModes';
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

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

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

function makeSkyTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 256);
  const sky = ctx.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, '#02040a');
  sky.addColorStop(0.35, '#050c18');
  sky.addColorStop(0.55, '#0a1729');
  sky.addColorStop(0.72, '#152a44');
  sky.addColorStop(0.86, '#2b415c');
  sky.addColorStop(1, '#3c5069');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 64, 256);
  // Soft floodlight haze above the stands.
  const haze = ctx.createLinearGradient(0, 150, 0, 256);
  haze.addColorStop(0, 'rgba(140, 185, 255, 0)');
  haze.addColorStop(0.72, 'rgba(150, 192, 255, 0.16)');
  haze.addColorStop(1, 'rgba(150, 192, 255, 0.05)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 150, 64, 106);
  return makeTexture(canvas);
}

function makeFloodlightTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 96);
  ctx.fillStyle = '#05080e';
  ctx.fillRect(0, 0, 256, 96);
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 5; col += 1) {
      const x = 12 + col * 48;
      const y = 12 + row * 40;
      const glow = ctx.createRadialGradient(x + 18, y + 16, 2, x + 18, y + 16, 30);
      glow.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      glow.addColorStop(0.55, 'rgba(217, 236, 255, 0.55)');
      glow.addColorStop(1, 'rgba(150, 200, 255, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 6, y - 6, 48, 44);
      ctx.fillStyle = '#f4f9ff';
      ctx.fillRect(x + 2, y + 4, 32, 24);
    }
  }
  return makeTexture(canvas);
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

function addFloodlightMast(
  scene: THREE.Scene,
  x: number,
  z: number,
  height: number,
  steel: THREE.Material,
  lampTex: THREE.Texture,
  glowTex: THREE.Texture,
): void {
  const group = new THREE.Group();
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.72, height, 8), steel);
  mast.position.y = height / 2;
  group.add(mast);
  const head = new THREE.Group();
  head.position.set(0, height - 1.2, 0);
  head.rotation.y = Math.atan2(-x, -z);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(10.4, 3.4, 0.6), steel);
  head.add(frame);
  const lamps = new THREE.Mesh(
    new THREE.PlaneGeometry(9.6, 2.6),
    new THREE.MeshBasicMaterial({ map: lampTex, toneMapped: false }),
  );
  lamps.position.z = 0.32;
  head.add(lamps);
  group.add(head);
  group.position.set(x, 0, z);
  scene.add(group);
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xd8eaff,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  glow.position.set(x, height - 1.1, z);
  glow.scale.set(34, 17, 1);
  scene.add(glow);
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
  phase: number;
  yaw: number;
  lean: number;
}

interface PlayerGeos {
  torso: THREE.BufferGeometry;
  shorts: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  hair: THREE.BufferGeometry;
  sleeve: THREE.BufferGeometry;
  forearm: THREE.BufferGeometry;
  thigh: THREE.BufferGeometry;
  thighShorts: THREE.BufferGeometry;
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
    sleeve: new THREE.CylinderGeometry(0.062, 0.056, 0.22, 7).translate(0, -0.11, 0),
    forearm: new THREE.CylinderGeometry(0.052, 0.042, 0.36, 7).translate(0, -0.18, 0),
    thigh: new THREE.CylinderGeometry(0.092, 0.078, 0.38, 7).translate(0, -0.19, 0),
    thighShorts: new THREE.CylinderGeometry(0.108, 0.102, 0.17, 8).translate(0, -0.085, 0),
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

  const makeArm = (x: number, tilt: number) => {
    const arm = new THREE.Group();
    arm.position.set(x, 1.57, 0);
    arm.rotation.z = tilt;
    arm.add(new THREE.Mesh(geos.sleeve, mats.shirt));
    const forearm = new THREE.Mesh(geos.forearm, skinMat);
    forearm.position.y = -0.21;
    arm.add(forearm);
    upper.add(arm);
    return arm;
  };
  const armL = makeArm(-0.265, -0.17);
  const armR = makeArm(0.265, 0.17);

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
  const backNum = new THREE.Mesh(geos.number, numMat);
  backNum.position.set(0, 1.39, -0.214);
  backNum.rotation.y = Math.PI;
  upper.add(backNum);

  const makeLeg = (x: number) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.9, 0);
    root.add(leg);
    leg.add(new THREE.Mesh(geos.thigh, skinMat));
    leg.add(new THREE.Mesh(geos.thighShorts, mats.shorts));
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
    phase: 0,
    yaw: 0,
    lean: 0,
  };
}

/* ------------------------------------------------------------------ */
/*  Match view                                                         */
/* ------------------------------------------------------------------ */

export interface MatchView {
  resize(width: number, height: number, dpr: number): void;
  /** Change only the render resolution while the match runs (adaptive quality). */
  setDpr(dpr: number): void;
  /** Select the camera view. The next frame snaps to the new view. */
  setCameraMode(mode: CameraMode): void;
  /** alpha is the position in the current fixed step (0..1); the view interpolates motion between steps. */
  render(state: ArcadeState, dt: number, now: number, alpha?: number, stepLen?: number): void;
  /** Pitch point (x, y in metres from the top-left corner) under a screen position, or null if the ray misses the ground. */
  pitchAt(clientX: number, clientY: number): { x: number; y: number } | null;
  /** Shot aim (-1..1 across the goal) for a screen position, or null if the pointer has no clear direction. */
  pointerAim(clientX: number, clientY: number, attackDir: 1 | -1, ballY: number): number | null;
  dispose(): void;
}

const HALF_L = PITCH_L / 2;
const HALF_W = PITCH_W / 2;
// First-person camera definition, shared by the camera and the nearby-player hide check.
const FP_BACK = 0.35;
const FP_HEIGHT = 2.15;
const FP_HIDE_RADIUS = 2.3;

export function createMatchView(container: HTMLElement, kits: Kits): MatchView {
  // MSAA helps at 1x pixel density; high-density screens stay sharp with a capped pixel ratio and run faster without it.
  const highDensity = typeof window !== 'undefined' && (window.devicePixelRatio || 1) >= 1.5;
  const renderer = new THREE.WebGLRenderer({ antialias: !highDensity, alpha: false, powerPreference: 'high-performance' });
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
  scene.fog = new THREE.Fog(0x0b1627, 120, 320);

  const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.4, 420);
  camera.position.set(0, 26, 45);
  camera.lookAt(0, 0, -4.5);

  // Night sky dome, so low cameras see depth above the stands instead of a flat backdrop.
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(370, 32, 16),
    new THREE.MeshBasicMaterial({
      map: makeSkyTexture(),
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    }),
  );
  sky.renderOrder = -10;
  scene.add(sky);

  // Floodlit night lighting.
  scene.add(new THREE.HemisphereLight(0xc6ddff, 0x1d4c2b, 1.25));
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

  // Floodlight masts at the corners of the stadium, with glowing lamp heads.
  const floodTex = makeFloodlightTexture();
  const mastSteel = new THREE.MeshStandardMaterial({ color: 0x101724, roughness: 0.65, metalness: 0.35 });
  for (const [mx, mz] of [
    [-50, -(HALF_W + 13.5)],
    [50, -(HALF_W + 13.5)],
    [-50, HALF_W + 13.5],
    [50, HALF_W + 13.5],
  ]) {
    addFloodlightMast(scene, mx, mz, 31, mastSteel, floodTex, glowTex);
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
  // All 22 player blob shadows share one instanced mesh, so they cost a single draw call.
  const shadowGeo = new THREE.PlaneGeometry(1.9, 1.9);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowDummy = new THREE.Object3D();
  let playerShadows: THREE.InstancedMesh | null = null;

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
      );
      rig.phase = (i * 0.73) % 6;
      rigs.push(rig);
      rigById.set(p.id, rig);
      scene.add(rig.root);
    });
    playerShadows = new THREE.InstancedMesh(shadowGeo, shadowMat, state.players.length);
    playerShadows.renderOrder = 1;
    playerShadows.frustumCulled = false;
    scene.add(playerShadows);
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
  const aimLineGeo = new THREE.PlaneGeometry(1, 0.22);
  aimLineGeo.translate(0.5, 0, 0);
  aimLineGeo.rotateX(-Math.PI / 2);
  const aimMat = new THREE.MeshBasicMaterial({
    color: 0xd6ff3d,
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
  });
  const aimLine = new THREE.Mesh(aimLineGeo, aimMat);
  const aimRing = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.62, 28),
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
  let viewW = 1;
  let viewH = 1;
  let dprBase = 1;
  let camPos = new THREE.Vector3(0, 26, 45);
  let camLook = new THREE.Vector3(0, 0, -4.5);
  let camReady = false;
  let fov = 38;
  let cameraMode: CameraMode = 'pitch';
  let lastUserDir: 1 | -1 | 0 = 0;
  let lastCtrlId = '';
  let ballH = 0;
  let lastBallVx = 0;
  let lastBallVy = 0;
  let markerReady = false;
  const markerPos = new THREE.Vector3();
  const targetPos = new THREE.Vector3();
  const targetLook = new THREE.Vector3();
  const picker = new THREE.Raycaster();
  const pickNdc = new THREE.Vector2();
  const pickHit = new THREE.Vector3();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  const castPointer = (clientX: number, clientY: number): boolean => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    camera.updateMatrixWorld();
    pickNdc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    picker.setFromCamera(pickNdc, camera);
    return true;
  };

  const pitchAt = (clientX: number, clientY: number): { x: number; y: number } | null => {
    if (disposed || !castPointer(clientX, clientY)) return null;
    const hit = picker.ray.intersectPlane(groundPlane, pickHit);
    if (!hit) return null;
    return { x: hit.x + HALF_L, y: hit.z + HALF_W };
  };

  const setCameraMode = (mode: CameraMode) => {
    if (disposed || cameraMode === mode) return;
    cameraMode = mode;
    camReady = false;
  };

  const pointerAim = (clientX: number, clientY: number, attackDir: 1 | -1, ballY: number): number | null => {
    if (disposed || !castPointer(clientX, clientY)) return null;
    const ray = picker.ray;
    if (cameraAlongPitch(cameraMode, aspect >= WIDE_ASPECT)) {
      // Behind-the-play cameras: project the pointer ray onto the goal line, so pointing at a corner aims there.
      const goalX = attackDir === 1 ? HALF_L : -HALF_L;
      if (ray.direction.x * attackDir > 0.02) {
        const t = (goalX - ray.origin.x) / ray.direction.x;
        if (t > 0) {
          const goalZ = ray.origin.z + ray.direction.z * t;
          return clamp(goalZ / 3, -1, 1);
        }
      }
    }
    const hit = ray.intersectPlane(groundPlane, pickHit);
    if (hit) {
      // Side-on views: the pointer's ground lane across the pitch sets the aim relative to the ball.
      const laneY = hit.z + HALF_W;
      return clamp((laneY - ballY) / 6, -1, 1);
    }
    // Sky pointer in a side-on view: use the ground lane far ahead of the camera.
    const horizontal = Math.hypot(ray.direction.x, ray.direction.z);
    if (horizontal < 0.05) return null;
    const far = 40 / horizontal;
    const laneY = ray.origin.z + ray.direction.z * far + HALF_W;
    return clamp((laneY - ballY) / 6, -1, 1);
  };

  const applyResolution = () => {
    renderer.setPixelRatio(clamp(dprBase, 0.6, 1.5));
    renderer.setSize(Math.max(1, Math.round(viewW)), Math.max(1, Math.round(viewH)), false);
  };

  const resize = (width: number, height: number, dpr: number) => {
    if (disposed) return;
    aspect = Math.max(0.3, width / Math.max(1, height));
    viewW = Math.max(1, width);
    viewH = Math.max(1, height);
    dprBase = dpr;
    applyResolution();
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  };

  const setDpr = (dpr: number) => {
    if (disposed) return;
    dprBase = dpr;
    applyResolution();
  };

  const render = (state: ArcadeState, dtRaw: number, now: number, alpha = 1, stepLen = 1 / 60) => {
    if (disposed || renderer.getContext().isContextLost()) return;
    if (!rigsBuilt) buildRigs(state);
    const dt = Math.min(0.1, Math.max(0, dtRaw));
    const b = state.ball;
    // Draw slightly in the past between fixed simulation steps so motion stays smooth at any refresh rate.
    const back = state.status === 'live' ? stepLen * (1 - clamp(alpha, 0, 1)) : 0;
    // A pass or shot changes the ball velocity in one step; do not extrapolate the ball backwards on that frame.
    const ballJumped = Math.abs(b.vx - lastBallVx) + Math.abs(b.vy - lastBallVy) > 5;
    lastBallVx = b.vx;
    lastBallVy = b.vy;
    const bBack = ballJumped ? 0 : back;
    const bx = clamp(b.x - b.vx * bBack, -1.5, PITCH_L + 1.5) - HALF_L;
    const bz = clamp(b.y - b.vy * bBack, -1.5, PITCH_W + 1.5) - HALF_W;
    const playing = state.status !== 'halftime' && state.status !== 'fulltime';
    const userDir = attackDirFor(state.userTeam, state.half);
    // First-person camera point (just behind the controlled player's head). Own body and anyone crowding the lens are hidden.
    const ctrlState = state.players.find((p) => p.id === state.controlledId);
    const fpCamX = ctrlState ? ctrlState.x - HALF_L - userDir * FP_BACK : 0;
    const fpCamZ = ctrlState ? ctrlState.y - HALF_W : 0;

    // ---- Players ----
    let ctrlSpeedAmp = 0;
    for (let i = 0; i < state.players.length; i += 1) {
      const p = state.players[i];
      const rig = rigs[i];
      if (!rig) continue;
      const px = clamp(p.x - p.vx * back, 0.1, PITCH_L - 0.1) - HALF_L;
      const pz = clamp(p.y - p.vy * back, 0.1, PITCH_W - 0.1) - HALF_W;
      const nearFirstPerson = cameraMode === 'firstperson' && Math.hypot(px - fpCamX, pz - fpCamZ) < FP_HIDE_RADIUS;
      rig.root.visible = !(cameraMode === 'firstperson' && (p.id === state.controlledId || nearFirstPerson));
      rig.root.position.set(px, 0, pz);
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
        rig.yaw += diff * Math.min(1, dt * 13);
      }
      rig.root.rotation.y = rig.yaw;

      rig.phase += dt * (2.1 + speed * 1.8);
      const amp = Math.min(1, speed / 5.4) * 0.85;
      if (p.id === state.controlledId) ctrlSpeedAmp = amp;
      const swing = Math.sin(rig.phase);
      rig.legL.rotation.x = swing * amp;
      rig.legR.rotation.x = -swing * amp;
      rig.kneeL.rotation.x = Math.max(0, Math.sin(rig.phase + 0.85)) * amp * 1.1;
      rig.kneeR.rotation.x = Math.max(0, Math.sin(rig.phase + 0.85 + Math.PI)) * amp * 1.1;
      rig.armL.rotation.x = -swing * amp * 0.78;
      rig.armR.rotation.x = swing * amp * 0.78;
      // Sprint lean, a light torso twist with each stride and a slow idle sway keep the rigs alive.
      rig.lean += (Math.min(0.2, speed * 0.024) - rig.lean) * Math.min(1, dt * 7);
      rig.upper.rotation.x = rig.lean;
      rig.upper.rotation.y = Math.sin(rig.phase) * amp * 0.07 + Math.sin(now / 900 + i * 1.7) * 0.025 * (1 - amp);
      rig.upper.position.y = Math.abs(Math.cos(rig.phase)) * 0.028 * amp;
      if (playerShadows) {
        // A hidden first-person body must not leave its shadow behind.
        shadowDummy.scale.setScalar(rig.root.visible ? 1 : 0);
        shadowDummy.position.set(px, 0.022, pz);
        shadowDummy.updateMatrix();
        playerShadows.setMatrixAt(i, shadowDummy.matrix);
      }
    }
    if (playerShadows) playerShadows.instanceMatrix.needsUpdate = true;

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
    if (ctrl && playing && cameraMode !== 'firstperson') {
      marker.visible = true;
      const mx = ctrl.root.position.x;
      const mz = ctrl.root.position.z;
      if (!markerReady || Math.hypot(mx - markerPos.x, mz - markerPos.z) > 5.5) {
        markerPos.set(mx, 0, mz);
        markerReady = true;
      } else {
        // Glide between nearby players instead of teleporting on every switch.
        const k = 1 - Math.exp(-dt * 22);
        markerPos.x += (mx - markerPos.x) * k;
        markerPos.z += (mz - markerPos.z) * k;
      }
      marker.position.set(markerPos.x, 0, markerPos.z);
      const pulse = 1 + Math.sin(now / 170) * 0.07;
      ring.scale.setScalar(pulse);
      arrow.position.y = 2.72 + Math.sin(now / 250) * 0.09;
      // The floating arrow would block the view in the close cameras, so keep it for the overview cameras only.
      arrow.visible = cameraMode === 'tactical' || cameraMode === 'broadcast';
    } else {
      marker.visible = false;
      markerReady = false;
    }

    // ---- Shot aim guide ----
    const goalX = userDir === 1 ? HALF_L : -HALF_L;
    const aimZ = clamp(state.userAimY * 3, -GOAL_HALF + 0.3, GOAL_HALF - 0.3);
    const charging = playing && state.chargeActive && b.ownerId === state.controlledId && !!ctrl;
    if (charging && ctrl) {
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
    const ctrlX = ctrl ? ctrl.root.position.x : bx;
    const ctrlZ = ctrl ? ctrl.root.position.z : bz;
    if (userDir !== lastUserDir) {
      lastUserDir = userDir;
      camReady = false;
    }
    const ctrlId = ctrl ? ctrl.id : '';
    if (ctrlId !== lastCtrlId) {
      lastCtrlId = ctrlId;
      if (cameraMode === 'pitch' || cameraMode === 'firstperson') camReady = false;
    }
    const wide = aspect >= WIDE_ASPECT;
    let targetFov: number;
    let followRate: number;
    let fovRate = 7;
    if (cameraMode === 'firstperson' && ctrl) {
      // Eye-level camera on the controlled player, looking up the pitch toward the goal being attacked.
      const bob = Math.sin(ctrl.phase * 2) * ctrlSpeedAmp * 0.032;
      targetPos.set(
        clamp(ctrlX - userDir * FP_BACK, -HALF_L - 1, HALF_L + 1),
        FP_HEIGHT + bob,
        clamp(ctrlZ, -HALF_W + 1.2, HALF_W - 1.2),
      );
      const laneZ = clamp(ctrlZ + (bz - ctrlZ) * 0.35, -HALF_W + 1.5, HALF_W - 1.5);
      if (charging) {
        targetLook.set(
          ctrlX + userDir * 14 + (goalX - (ctrlX + userDir * 14)) * 0.4,
          1.15,
          laneZ + (aimZ - laneZ) * 0.5,
        );
      } else {
        targetLook.set(ctrlX + userDir * 18, 0.32, laneZ);
      }
      targetFov = wide ? 68 : 74;
      followRate = 12;
      fovRate = 9;
    } else if (cameraMode === 'pitch' || cameraMode === 'firstperson') {
      // On the Pitch: a low over-the-shoulder chase camera just behind the controlled player.
      const behind = wide ? 8.2 : 10.2;
      const height = wide ? 3.15 : 3.85;
      const side = wide ? 2.15 : 1.25;
      targetPos.set(
        clamp(ctrlX - userDir * behind, -HALF_L - 4.6, HALF_L + 4.6),
        height,
        clamp(ctrlZ + side * userDir, -HALF_W + 1.2, HALF_W - 1.2),
      );
      const laneZ = clamp(ctrlZ * 0.72 + bz * 0.28, -HALF_W + 1.5, HALF_W - 1.5);
      const focusZ = laneZ - userDir * 0.65;
      if (charging) {
        targetLook.set(
          clamp(ctrlX + userDir * 10.5 + (goalX - (ctrlX + userDir * 10.5)) * 0.35, -HALF_L - 1.5, HALF_L + 1.5),
          wide ? 1.1 : 0.85,
          focusZ + (aimZ - focusZ) * 0.45,
        );
      } else {
        targetLook.set(
          clamp(ctrlX + userDir * 10.5, -HALF_L - 1.5, HALF_L + 1.5),
          wide ? 1.05 : 0.55,
          clamp(focusZ, -HALF_W + 1.5, HALF_W - 1.5),
        );
      }
      targetFov = wide ? 56 : 62;
      followRate = 6.5;
      fovRate = 8;
    } else if (cameraMode === 'broadcast') {
      // Low side-on TV camera at the front of the stand: follows the ball along the pitch and tilts across it
      // to keep play in frame, with the goals, stands and sky all in view.
      const goalProx = clamp((Math.abs(bx) - 22) / 16, 0, 1);
      const followX = clamp(bx + clamp(b.vx * 0.22, -3.5, 3.5), -HALF_L + 8, HALF_L - 8);
      targetPos.set(
        followX * 0.9,
        (wide ? 5.4 : 6.8) - (wide ? 0.8 : 0.6) * goalProx,
        HALF_W + 5.8,
      );
      targetLook.set(followX * 0.95, 0.7, clamp(bz * 0.9, -HALF_W + 3, HALF_W - 3));
      targetFov = wide ? 50 - 4 * goalProx : 56;
      followRate = 4.6;
      fovRate = 6;
    } else if (wide) {
      // Tactical: high wide camera that tracks the ball and eases closer near the goals.
      const tx = clamp(bx + clamp(b.vx * 0.18, -5, 5), -HALF_L + 6, HALF_L - 6);
      const goalProx = clamp((Math.abs(bx) - 23) / 15, 0, 1);
      targetPos.set(tx, 28 - 1.8 * goalProx, bz + 27 - 2.4 * goalProx);
      targetLook.set(tx, 0.4, bz - 7 - 1.4 * goalProx);
      targetFov = 42 - 2 * goalProx;
      followRate = 3.6;
    } else {
      // Tactical on portrait screens: high behind-the-ball view, with the ball above the touch controls.
      targetPos.set(
        clamp(bx - userDir * 18, -HALF_L - 6, HALF_L + 6),
        16.5,
        clamp(bz * 0.94 + 2, -HALF_W + 5, HALF_W - 5),
      );
      targetLook.set(
        clamp(bx + userDir * 4.5, -HALF_L, HALF_L),
        0.5,
        clamp(bz * 0.96, -HALF_W + 4, HALF_W - 4),
      );
      targetFov = 52;
      followRate = 4.4;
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
      fov += (targetFov - fov) * Math.min(1, dt * fovRate);
    }
    const near = cameraMode === 'firstperson' && ctrl ? 0.07 : 0.35;
    let needsProjection = false;
    if (camera.near !== near) {
      camera.near = near;
      needsProjection = true;
    }
    camera.position.copy(camPos);
    camera.up.set(0, 1, 0);
    camera.lookAt(camLook);
    // A light head roll while running in first person adds life without getting in the way.
    if (cameraMode === 'firstperson' && ctrl) camera.rotation.z += Math.sin(ctrl.phase) * ctrlSpeedAmp * 0.004;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      needsProjection = true;
    }
    if (needsProjection) camera.updateProjectionMatrix();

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

  return { resize, setDpr, setCameraMode, render, pitchAt, pointerAim, dispose };
}
