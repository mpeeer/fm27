/* Golden Goal 3D — procedural textures (kits, faces, pitch, stadium dressing).
   Every texture is drawn in code; the game ships no image assets. */
import * as THREE from '../../vendor/three/three.module.js';
import { PITCH as P } from '../config.js';
import {
  PITCH_HX, PITCH_HZ, GOAL_HALF, APRON_HX, APRON_HZ,
  PX_PER_M, clamp, hashStr, rngFor, shade, mixCss,
} from './common.js';

const TAU = Math.PI * 2;
const FONT = '"Segoe UI", system-ui, Roboto, "Helvetica Neue", Arial, sans-serif';
const DISPLAY = '"Arial Black", "Arial Bold", Impact, "Segoe UI", sans-serif';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function canvasTexture(canvas, { aniso = 8, repeat = false, clamp: clampEdges = false } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  if (clampEdges) {
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
  }
  t.needsUpdate = true;
  return t;
}

function fitText(ctx, text, maxWidth, startPx, weight = 800, family = DISPLAY) {
  let px = startPx;
  while (px > 8) {
    ctx.font = `${weight} ${px}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    px -= 1;
  }
  return px;
}

/* ------------------------------------------------------------------ */
/* Pitch and apron                                                     */
/* ------------------------------------------------------------------ */

export function makeGrassTexture(aniso = 8) {
  const W = 2048, H = 1362;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const sx = W / (APRON_HX * 2), sy = H / (APRON_HZ * 2);
  const rng = rngFor(90210);

  x.fillStyle = '#1a5a36';
  x.fillRect(0, 0, W, H);

  x.save();
  x.scale(sx, sy);
  x.translate(APRON_HX, APRON_HZ); // work in metres, x ∈ [-58.4, 58.4], z ∈ [-38.8, 38.8]

  // Apron mowing bands.
  for (let i = 0; i < 24; i++) {
    x.fillStyle = i % 2 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.05)';
    x.fillRect(-APRON_HX, -APRON_HZ + i * (APRON_HZ * 2 / 24), APRON_HX * 2, APRON_HZ * 2 / 24 + 0.02);
  }

  const px0 = -PITCH_HX, px1 = PITCH_HX, pz0 = -PITCH_HZ, pz1 = PITCH_HZ;
  // Pitch base and mowing stripes (perpendicular to the halfway line, like real turf).
  x.save();
  x.beginPath();
  x.rect(px0, pz0, px1 - px0, pz1 - pz0);
  x.clip();
  x.fillStyle = '#2b8a4b';
  x.fillRect(px0, pz0, px1 - px0, pz1 - pz0);
  const stripes = 20;
  const sw = (px1 - px0) / stripes;
  for (let i = 0; i < stripes; i++) {
    x.fillStyle = i % 2 ? '#277f45' : '#2e9250';
    x.fillRect(px0 + i * sw, pz0, sw + 0.02, pz1 - pz0);
  }
  // Cross mowing sheen and floodlight pool.
  const pool = x.createRadialGradient(0, -4, 6, 0, 0, 66);
  pool.addColorStop(0, 'rgba(205,255,225,0.13)');
  pool.addColorStop(0.55, 'rgba(160,240,190,0.03)');
  pool.addColorStop(1, 'rgba(0,20,10,0.24)');
  x.fillStyle = pool;
  x.fillRect(px0, pz0, px1 - px0, pz1 - pz0);

  // Grass flecks / grain.
  for (let i = 0; i < 11000; i++) {
    const gx = px0 + rng() * (px1 - px0);
    const gz = pz0 + rng() * (pz1 - pz0);
    x.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.028)' : 'rgba(0,25,10,0.06)';
    x.fillRect(gx, gz, 0.05 + rng() * 0.05, 0.14 + rng() * 0.18);
  }
  // Subtle worn patches in the goalmouths and centre.
  for (const wx of [-50, 50, 0]) {
    const wear = x.createRadialGradient(wx, 0, 0.5, wx, 0, 7.5);
    wear.addColorStop(0, 'rgba(190,180,110,0.11)');
    wear.addColorStop(1, 'rgba(190,180,110,0)');
    x.fillStyle = wear;
    x.fillRect(wx - 8, -8, 16, 16);
  }
  x.restore();

  // Markings.
  const lw = 0.13;
  x.strokeStyle = 'rgba(248,250,246,0.94)';
  x.fillStyle = 'rgba(248,250,246,0.94)';
  x.lineWidth = lw;
  x.lineCap = 'butt';
  x.lineJoin = 'round';
  const rect = (ax, az, bx, bz) => { x.strokeRect(ax, az, bx - ax, bz - az); };
  rect(px0, pz0, px1, pz1);
  x.beginPath(); x.moveTo(0, pz0); x.lineTo(0, pz1); x.stroke();
  x.beginPath(); x.arc(0, 0, 9.15, 0, TAU); x.stroke();
  x.beginPath(); x.arc(0, 0, 0.28, 0, TAU); x.fill();

  const boxDepth = P.boxDepth / PX_PER_M, boxHalf = P.boxHalf / PX_PER_M;
  const sixDepth = P.sixDepth / PX_PER_M, sixHalf = P.sixHalf / PX_PER_M;
  const spotD = P.spot / PX_PER_M, circle = P.circle / PX_PER_M;
  for (const side of [-1, 1]) {
    const gx = side < 0 ? px0 : px1;
    // Penalty area and goal area.
    if (side < 0) {
      rect(px0, -boxHalf, px0 + boxDepth, boxHalf);
      rect(px0, -sixHalf, px0 + sixDepth, sixHalf);
    } else {
      rect(px1 - boxDepth, -boxHalf, px1, boxHalf);
      rect(px1 - sixDepth, -sixHalf, px1, sixHalf);
    }
    const spotX = gx - side * spotD;
    x.beginPath(); x.arc(spotX, 0, 0.22, 0, TAU); x.fill();
    // Penalty arc (only the part outside the box).
    const arcA = Math.acos((boxDepth - spotD) / circle);
    x.beginPath();
    if (side < 0) x.arc(spotX, 0, circle, -arcA, arcA);
    else x.arc(spotX, 0, circle, Math.PI - arcA, Math.PI + arcA);
    x.stroke();
    // Goal line mark (goal width) slightly brighter.
    x.beginPath();
    x.moveTo(gx, -GOAL_HALF); x.lineTo(gx, GOAL_HALF);
    x.lineWidth = lw * 1.5;
    x.stroke();
    x.lineWidth = lw;
  }
  // Corner arcs.
  const cr = 1.0;
  x.beginPath(); x.arc(px0, pz0, cr, 0, Math.PI / 2); x.stroke();
  x.beginPath(); x.arc(px1, pz0, cr, Math.PI / 2, Math.PI); x.stroke();
  x.beginPath(); x.arc(px1, pz1, cr, Math.PI, Math.PI * 1.5); x.stroke();
  x.beginPath(); x.arc(px0, pz1, cr, Math.PI * 1.5, TAU); x.stroke();

  // Technical areas (dashed) on the near touchline.
  x.strokeStyle = 'rgba(248,250,246,0.5)';
  x.lineWidth = 0.09;
  x.setLineDash([0.5, 0.35]);
  x.strokeRect(-20, pz1 + 1.1, 16, 1.9);
  x.strokeRect(4, pz1 + 1.1, 16, 1.9);
  x.setLineDash([]);

  x.restore();

  const t = canvasTexture(c, { aniso });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/* ------------------------------------------------------------------ */
/* Kit, number and name textures                                       */
/* ------------------------------------------------------------------ */

/* Torso lathe UV: u=0 back centre, 0.25 left side, 0.5 front centre, 0.75 right side, 1 back centre. */
export function makeKitTexture(team, isGK = false, aniso = 8) {
  const W = 512, H = 384;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const primary = isGK ? team.keeper : team.primary;
  const secondary = isGK ? team.keeperInk : team.secondary;
  const pattern = isGK ? 'solid' : team.pattern;

  x.fillStyle = primary;
  x.fillRect(0, 0, W, H);

  if (pattern === 'stripes') {
    const col = shade(secondary, -0.04);
    x.fillStyle = col;
    for (let sx = 10; sx < W; sx += 46) x.fillRect(sx, 0, 18, H);
  } else if (pattern === 'hoops') {
    const col = shade(secondary, -0.03);
    x.fillStyle = col;
    for (let y = 46; y < H; y += 96) x.fillRect(0, y, W, 36);
  } else if (pattern === 'halves') {
    // Left half of the front and right half of the back use the second colour.
    x.fillStyle = secondary;
    x.fillRect(128, 0, 128, H);
    x.fillRect(384, 0, 128, H);
  } else if (pattern === 'sash') {
    x.save();
    x.translate(W / 2, H / 2);
    x.rotate(-0.56);
    x.fillStyle = secondary;
    x.fillRect(-400, -34, 800, 68);
    x.fillStyle = 'rgba(0,0,0,0.12)';
    x.fillRect(-400, 34, 800, 4);
    x.fillRect(-400, -38, 800, 4);
    x.restore();
  } else if (isGK) {
    // Contrast shoulder yoke and side panel for goalkeeper kits.
    x.fillStyle = shade(secondary, -0.22);
    x.globalAlpha = 0.9;
    x.beginPath();
    x.moveTo(128, 0); x.lineTo(384, 0); x.lineTo(384, 30);
    x.quadraticCurveTo(256, 86, 128, 30);
    x.closePath(); x.fill();
    x.globalAlpha = 1;
    x.fillStyle = secondary;
    x.fillRect(246, 34, 20, 350);
  }

  // Cylindrical shading: darker edges at the sides, slight light on the chest.
  const sideShade = x.createLinearGradient(0, 0, W, 0);
  sideShade.addColorStop(0, 'rgba(0,0,0,0.2)');
  sideShade.addColorStop(0.16, 'rgba(0,0,0,0.02)');
  sideShade.addColorStop(0.34, 'rgba(255,255,255,0.08)');
  sideShade.addColorStop(0.5, 'rgba(255,255,255,0.12)');
  sideShade.addColorStop(0.66, 'rgba(255,255,255,0.08)');
  sideShade.addColorStop(0.84, 'rgba(0,0,0,0.02)');
  sideShade.addColorStop(1, 'rgba(0,0,0,0.2)');
  x.fillStyle = sideShade;
  x.fillRect(0, 0, W, H);

  const vertical = x.createLinearGradient(0, 0, 0, H);
  vertical.addColorStop(0, 'rgba(255,255,255,0.06)');
  vertical.addColorStop(0.55, 'rgba(255,255,255,0)');
  vertical.addColorStop(1, 'rgba(0,0,0,0.2)');
  x.fillStyle = vertical;
  x.fillRect(0, 0, W, H);

  // Collar at the front (canvas x=256).
  x.strokeStyle = shade(secondary, -0.12);
  x.lineWidth = 13;
  x.lineJoin = 'round';
  x.beginPath();
  x.moveTo(210, -4); x.lineTo(256, 28); x.lineTo(302, -4);
  x.stroke();
  x.strokeStyle = 'rgba(0,0,0,0.35)';
  x.lineWidth = 3;
  x.beginPath();
  x.moveTo(224, -2); x.lineTo(256, 19); x.lineTo(288, -2);
  x.stroke();

  // Hem stitch.
  x.fillStyle = 'rgba(0,0,0,0.28)';
  x.fillRect(0, H - 7, W, 2);

  return canvasTexture(c, { aniso });
}

export function makeNumberTexture(number, name, ink, aniso = 8) {
  const W = 256, H = 256;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  x.clearRect(0, 0, W, H);
  x.fillStyle = ink;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const surname = String(name || '').split(' ').slice(-1)[0].toUpperCase();
  fitText(x, surname, 218, 34, 700, FONT);
  x.fillText(surname, W / 2, 56);
  fitText(x, String(number), 196, 150, 900, DISPLAY);
  x.fillText(String(number), W / 2, 158);
  return canvasTexture(c, { aniso });
}

/* ------------------------------------------------------------------ */
/* Faces                                                               */
/* ------------------------------------------------------------------ */

const EYE_COLORS = ['#3a2a1c', '#4a6076', '#3e5d48', '#5b4532', '#2e4d63', '#5c6d7c'];

export function faceFeatures(player) {
  const rng = rngFor(hashStr(`${player.name}|${player.team}|${player.id}`));
  const eye = EYE_COLORS[Math.floor(rng() * EYE_COLORS.length)];
  const hairStyle = (Math.floor(rng() * 7) + (player.look.style || 0) + player.id) % 7; // 0 crop, 1 quiff, 2 buzz, 3 curls, 4 bun, 5 long, 6 bald
  const beardRoll = rng();
  const beard = beardRoll < 0.32 ? 'none' : beardRoll < 0.52 ? 'stubble' : beardRoll < 0.76 ? 'full' : beardRoll < 0.88 ? 'goatee' : 'moustache';
  return {
    eye,
    hairStyle,
    beard,
    brow: 0.82 + rng() * 0.45,
    browTilt: (rng() - 0.5) * 0.3,
    mouth: 0.84 + rng() * 0.28,
    smile: (rng() - 0.45) * 0.7,
    headScale: 0.95 + rng() * 0.08,
    jaw: 0.94 + rng() * 0.1,
    freckles: rng() < 0.18,
    part: rng() < 0.5 ? 1 : -1,
    stubbleAlpha: 0.12 + rng() * 0.1,
    faceWidth: 0.95 + rng() * 0.1,
  };
}

/* Equirectangular face texture for the 3D head. Front centre is at u = 0.25. */
export function makeFaceTexture(player, f, aniso = 8) {
  const W = 512, H = 256;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const skin = player.look.skin;
  const hair = player.look.hair;
  const cx = W * 0.25, cy = H * 0.5;
  const ex = 21 * f.faceWidth, ey = cy - 11;

  x.fillStyle = skin;
  x.fillRect(0, 0, W, H);

  // Warm shading around the face.
  const faceLight = x.createRadialGradient(cx - 8, cy - 18, 6, cx, cy, 92);
  faceLight.addColorStop(0, 'rgba(255,255,255,0.13)');
  faceLight.addColorStop(0.58, 'rgba(255,255,255,0)');
  faceLight.addColorStop(1, 'rgba(40,16,4,0.13)');
  x.fillStyle = faceLight;
  x.fillRect(cx - 95, 46, 190, 184);

  // Temple and cheek shading.
  const cheek = x.createLinearGradient(cx - 76, 0, cx + 76, 0);
  cheek.addColorStop(0, 'rgba(50,20,5,0.15)');
  cheek.addColorStop(0.2, 'rgba(50,20,5,0)');
  cheek.addColorStop(0.8, 'rgba(50,20,5,0)');
  cheek.addColorStop(1, 'rgba(50,20,5,0.15)');
  x.fillStyle = cheek;
  x.fillRect(cx - 82, 60, 164, 150);

  // Subtle jaw shadow.
  const jawGrad = x.createLinearGradient(0, cy + 52, 0, cy + 88);
  jawGrad.addColorStop(0, 'rgba(30,12,4,0)');
  jawGrad.addColorStop(1, 'rgba(30,12,4,0.17)');
  x.fillStyle = jawGrad;
  x.beginPath();
  x.ellipse(cx, cy + 46, 56 * f.jaw, 42, 0, 0, TAU);
  x.fill();

  // Cheek warmth.
  for (const s of [-1, 1]) {
    const g = x.createRadialGradient(cx + s * 43, cy + 24, 1, cx + s * 43, cy + 24, 22);
    g.addColorStop(0, 'rgba(190,80,60,0.15)');
    g.addColorStop(1, 'rgba(190,80,60,0)');
    x.fillStyle = g;
    x.fillRect(cx + s * 43 - 22, cy + 2, 44, 44);
  }

  /* ---- Hairline at the front ---- */
  if (f.hairStyle !== 6) {
    x.fillStyle = hair;
    x.globalAlpha = f.hairStyle === 2 ? 0.82 : 0.95;
    x.beginPath();
    x.moveTo(cx - 88, 0);
    x.lineTo(cx + 88, 0);
    x.lineTo(cx + 86, cy - 32 + (f.part > 0 ? 3 : 0));
    x.quadraticCurveTo(cx + 44, cy - 52, cx + f.part * 9, cy - 45);
    x.quadraticCurveTo(cx - 30, cy - 55, cx - 86, cy - 32 + (f.part < 0 ? 3 : 0));
    x.closePath();
    x.fill();
    x.globalAlpha = 1;
  }

  /* ---- Beard / stubble masks (below the mouth line, before features) ---- */
  const fw = f.faceWidth;
  const drawLowerMask = (alpha) => {
    x.save();
    x.globalAlpha = alpha;
    x.fillStyle = hair;
    x.beginPath();
    x.moveTo(cx - 57 * fw, cy + 23);
    x.quadraticCurveTo(cx - 58, cy + 58, cx - 34, cy + 76);
    x.quadraticCurveTo(cx, cy + 88, cx + 34, cy + 76);
    x.quadraticCurveTo(cx + 58, cy + 58, cx + 57 * fw, cy + 23);
    x.quadraticCurveTo(cx + 42, cy + 44, cx + 24, cy + 45);
    x.quadraticCurveTo(cx, cy + 52, cx - 24, cy + 45);
    x.quadraticCurveTo(cx - 42, cy + 44, cx - 57 * fw, cy + 23);
    x.closePath();
    x.fill();
    x.restore();
  };
  if (f.beard === 'full') drawLowerMask(0.2);
  else if (f.beard === 'stubble') drawLowerMask(f.stubbleAlpha * 0.62);
  else if (f.beard === 'goatee') {
    x.save();
    x.globalAlpha = 0.26;
    x.fillStyle = hair;
    x.beginPath();
    x.ellipse(cx, cy + 59, 21, 25, 0, 0, TAU);
    x.fill();
    x.restore();
  }

  /* ---- Eyebrows ---- */
  x.lineCap = 'round';
  for (const s of [-1, 1]) {
    const bx = cx + s * ex;
    x.strokeStyle = shade(hair, -0.12);
    x.lineWidth = 4.2 * f.brow;
    x.beginPath();
    x.moveTo(bx - s * 13, ey - 11 + f.browTilt * 5);
    x.quadraticCurveTo(bx, ey - 15.5, bx + s * 14, ey - 11 - f.browTilt * 4);
    x.stroke();
  }

  /* ---- Eyes ---- */
  for (const s of [-1, 1]) {
    const bx = cx + s * ex;
    x.save();
    // Eye socket shadow.
    x.fillStyle = 'rgba(50,20,8,0.1)';
    x.beginPath(); x.ellipse(bx, ey - 2, 14, 9.5, 0, 0, TAU); x.fill();
    // White of the eye.
    x.beginPath();
    x.ellipse(bx, ey, 9.4, 5.2, 0, 0, TAU);
    x.fillStyle = '#f4efe8';
    x.fill();
    x.save();
    x.clip();
    // Iris, pupil and catchlight.
    x.fillStyle = f.eye;
    x.beginPath(); x.arc(bx + s * 0.6, ey, 4.8, 0, TAU); x.fill();
    x.fillStyle = '#16110d';
    x.beginPath(); x.arc(bx + s * 0.6, ey, 2.3, 0, TAU); x.fill();
    x.fillStyle = 'rgba(255,255,255,0.92)';
    x.beginPath(); x.arc(bx + s * 0.6 - 1.5, ey - 1.6, 1.15, 0, TAU); x.fill();
    x.restore();
    // Upper lid and lashes.
    x.strokeStyle = 'rgba(35,18,10,0.82)';
    x.lineWidth = 2.2;
    x.beginPath();
    x.moveTo(bx - 9.6, ey);
    x.quadraticCurveTo(bx, ey - 7.1, bx + 9.6, ey);
    x.stroke();
    // Lower lid.
    x.strokeStyle = 'rgba(60,30,15,0.3)';
    x.lineWidth = 1.1;
    x.beginPath();
    x.moveTo(bx - 8.2, ey + 2.9);
    x.quadraticCurveTo(bx, ey + 6.1, bx + 8.2, ey + 2.9);
    x.stroke();
    x.restore();
  }

  /* ---- Nose ---- */
  x.strokeStyle = 'rgba(70,35,18,0.28)';
  x.lineWidth = 2.1;
  x.beginPath();
  x.moveTo(cx - 6, cy + 2);
  x.quadraticCurveTo(cx - 10, cy + 10, cx - 9, cy + 13);
  x.moveTo(cx + 6, cy + 2);
  x.quadraticCurveTo(cx + 10, cy + 10, cx + 9, cy + 13);
  x.stroke();
  x.fillStyle = 'rgba(255,255,255,0.14)';
  x.beginPath(); x.ellipse(cx, cy + 2, 3, 12, 0, 0, TAU); x.fill();
  x.fillStyle = 'rgba(255,255,255,0.2)';
  x.beginPath(); x.ellipse(cx, cy + 9, 4.2, 2.6, 0, 0, TAU); x.fill();
  x.fillStyle = 'rgba(45,20,10,0.5)';
  x.beginPath(); x.ellipse(cx - 7, cy + 14.5, 2.2, 1.5, 0.3, 0, TAU); x.fill();
  x.beginPath(); x.ellipse(cx + 7, cy + 14.5, 2.2, 1.5, -0.3, 0, TAU); x.fill();
  x.strokeStyle = 'rgba(70,35,18,0.3)';
  x.lineWidth = 1.6;
  x.beginPath();
  x.moveTo(cx - 12, cy + 16);
  x.quadraticCurveTo(cx, cy + 21, cx + 12, cy + 16);
  x.stroke();

  /* ---- Mouth ---- */
  const mw = 15 * f.mouth;
  const my = cy + 36;
  const lift = f.smile * 4;
  const lip = shade(mixCss(skin, '#8b4038', 0.55), -0.08);
  x.fillStyle = lip;
  x.beginPath();
  x.moveTo(cx - mw, my + lift * 0.4);
  x.quadraticCurveTo(cx - mw * 0.4, my - 5.5, cx, my - 2.2);
  x.quadraticCurveTo(cx + mw * 0.4, my - 5.5, cx + mw, my + lift * 0.4);
  x.quadraticCurveTo(cx, my - 0.2, cx - mw, my + lift * 0.4);
  x.closePath();
  x.fill();
  x.fillStyle = shade(mixCss(skin, '#a5524a', 0.6), 0.03);
  x.beginPath();
  x.moveTo(cx - mw, my + lift * 0.4);
  x.quadraticCurveTo(cx, my + 8 + lift, cx + mw, my + lift * 0.4);
  x.quadraticCurveTo(cx, my + 0.6, cx - mw, my + lift * 0.4);
  x.closePath();
  x.fill();
  x.strokeStyle = 'rgba(45,16,12,0.68)';
  x.lineWidth = 1.5;
  x.beginPath();
  x.moveTo(cx - mw * 0.9, my + lift * 0.35);
  x.quadraticCurveTo(cx, my + 0.8, cx + mw * 0.9, my + lift * 0.35);
  x.stroke();
  x.fillStyle = 'rgba(255,255,255,0.16)';
  x.beginPath(); x.ellipse(cx - 3, my + 4.2, mw * 0.36, 1.8, 0, 0, TAU); x.fill();

  /* ---- Moustache and extra beard texture ---- */
  const drawMoustache = (alpha) => {
    x.save();
    x.globalAlpha = alpha;
    x.fillStyle = hair;
    x.beginPath();
    x.moveTo(cx, my - 8.5);
    x.quadraticCurveTo(cx - mw * 0.9, my - 12, cx - mw * 1.12, my - 4);
    x.quadraticCurveTo(cx - mw * 0.55, my - 6, cx, my - 4.2);
    x.quadraticCurveTo(cx + mw * 0.55, my - 6, cx + mw * 1.12, my - 4);
    x.quadraticCurveTo(cx + mw * 0.9, my - 12, cx, my - 8.5);
    x.closePath();
    x.fill();
    x.restore();
  };
  if (f.beard === 'full' || f.beard === 'goatee' || f.beard === 'moustache') drawMoustache(0.5);
  else if (f.beard === 'stubble') drawMoustache(0.14);

  if (f.beard === 'full' || f.beard === 'goatee') {
    const rr = rngFor(hashStr(player.name + 'beard'));
    x.save();
    x.globalAlpha = 0.24;
    x.fillStyle = hair;
    for (let i = 0; i < 90; i++) {
      const s = rr() < 0.5 ? -1 : 1;
      const bx = cx + s * (10 + rr() * 46);
      const by = cy + 46 + rr() * 34 * (1 - Math.abs(bx - cx) / 78);
      x.fillRect(bx, by, 1.4, 2.4 + rr() * 2);
    }
    x.restore();
  }

  if (f.freckles) {
    x.fillStyle = 'rgba(110,60,30,0.3)';
    for (let i = 0; i < 14; i++) {
      const s = i % 2 ? -1 : 1;
      x.beginPath();
      x.arc(cx + s * (26 + (i % 5) * 5), cy + 16 + ((i * 7) % 13), 1.1, 0, TAU);
      x.fill();
    }
  }

  // Stubble speckle for non-shaven players.
  if (f.beard !== 'none') {
    const rr = rngFor(hashStr(player.name + 'stub'));
    x.fillStyle = 'rgba(0,0,0,0.07)';
    for (let i = 0; i < 70; i++) {
      x.fillRect(cx - 55 + rr() * 110, cy + 36 + rr() * 50, 1.1, 1.1);
    }
  }

  const t = canvasTexture(c, { aniso });
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/* Small front-facing portrait drawn into a HUD canvas. */
export function drawPortrait(canvas, player, team) {
  const W = 96, H = 96;
  if (canvas.width !== W) { canvas.width = W; canvas.height = H; }
  const x = canvas.getContext('2d');
  const f = faceFeatures(player);
  const skin = player.look.skin;
  const hair = player.look.hair;
  const ink = team ? team.ink : '#ffffff';
  const shirt = team ? team.primary : '#444';
  const trim = team ? team.secondary : '#aaa';

  x.clearRect(0, 0, W, H);
  // Dark neutral backdrop with a faint shirt-colour wash.
  const bg = x.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#22252b');
  bg.addColorStop(1, '#14161a');
  x.fillStyle = bg;
  x.fillRect(0, 0, W, H);
  x.fillStyle = shirt;
  x.globalAlpha = 0.22;
  x.fillRect(0, 0, W, H);
  x.globalAlpha = 1;

  // Shoulders / shirt.
  x.fillStyle = shirt;
  x.beginPath();
  x.moveTo(6, H); x.quadraticCurveTo(10, 76, 36, 72);
  x.lineTo(60, 72); x.quadraticCurveTo(86, 76, 90, H);
  x.closePath();
  x.fill();
  if (team && team.pattern === 'stripes') {
    x.save();
    x.beginPath();
    x.moveTo(6, H); x.quadraticCurveTo(10, 76, 36, 72);
    x.lineTo(60, 72); x.quadraticCurveTo(86, 76, 90, H);
    x.closePath();
    x.clip();
    x.fillStyle = trim;
    for (let sx = 12; sx < 94; sx += 16) x.fillRect(sx, 70, 6, 28);
    x.restore();
  } else if (team) {
    x.fillStyle = trim;
    x.beginPath();
    x.moveTo(36, 72); x.lineTo(48, 84); x.lineTo(60, 72);
    x.lineWidth = 4; x.strokeStyle = trim; x.stroke();
  }
  // Collar stripe in ink for keeper kits.
  x.fillStyle = 'rgba(0,0,0,0.25)';
  x.fillRect(44, 72, 8, 24);

  // Neck.
  x.fillStyle = shade(skin, -0.08);
  x.fillRect(40, 62, 16, 16);

  // Ears.
  x.fillStyle = shade(skin, -0.06);
  x.beginPath(); x.ellipse(24, 44, 5, 8, 0, 0, TAU); x.fill();
  x.beginPath(); x.ellipse(72, 44, 5, 8, 0, 0, TAU); x.fill();

  // Head.
  x.fillStyle = skin;
  x.beginPath();
  x.ellipse(48, 44, 22 * f.faceWidth, 27 * f.jaw, 0, 0, TAU);
  x.fill();
  // Jaw shading.
  const jg = x.createLinearGradient(0, 50, 0, 76);
  jg.addColorStop(0, 'rgba(40,16,5,0)');
  jg.addColorStop(1, 'rgba(40,16,5,0.24)');
  x.fillStyle = jg;
  x.beginPath(); x.ellipse(48, 46, 22 * f.faceWidth, 27 * f.jaw, 0, 0, TAU); x.fill();

  // Hair.
  if (f.hairStyle !== 6) {
    x.fillStyle = hair;
    x.beginPath();
    x.ellipse(48, 30, 23.5 * f.faceWidth, 15 + (f.hairStyle === 1 ? 3 : 0), 0, Math.PI, TAU);
    x.lineTo(72, 42);
    x.quadraticCurveTo(60, 27, 48, 26);
    x.quadraticCurveTo(34, 27, 25, 44);
    x.closePath();
    x.fill();
    if (f.hairStyle === 3) {
      x.beginPath(); x.ellipse(48, 19, 18, 9, 0, 0, TAU); x.fill();
    } else if (f.hairStyle === 4) {
      x.beginPath(); x.ellipse(48, 15, 8, 7, 0, 0, TAU); x.fill();
    } else if (f.hairStyle === 1) {
      x.beginPath(); x.ellipse(48 + f.part * 7, 18, 13, 7, f.part * 0.3, 0, TAU); x.fill();
    } else if (f.hairStyle === 5) {
      x.beginPath(); x.ellipse(48, 45, 24, 25, 0, 0, Math.PI); x.fill();
      x.fillStyle = skin; x.beginPath(); x.ellipse(48, 44, 21, 25, 0, 0, TAU); x.fill();
      x.fillStyle = jg; x.beginPath(); x.ellipse(48, 46, 21, 25, 0, 0, TAU); x.fill();
    }
  }

  // Eyebrows.
  x.lineCap = 'round';
  for (const s of [-1, 1]) {
    x.strokeStyle = shade(hair, -0.1);
    x.lineWidth = 2.3 * f.brow;
    x.beginPath();
    x.moveTo(48 + s * 12, 40 + f.browTilt * 2);
    x.lineTo(48 + s * 5, 38.4);
    x.stroke();
  }
  // Eyes.
  for (const s of [-1, 1]) {
    const bx = 48 + s * 9;
    x.fillStyle = '#f2ece4';
    x.beginPath(); x.ellipse(bx, 43.5, 4.6, 2.7, 0, 0, TAU); x.fill();
    x.fillStyle = f.eye;
    x.beginPath(); x.arc(bx + s * 0.3, 43.5, 2.3, 0, TAU); x.fill();
    x.fillStyle = '#16110d';
    x.beginPath(); x.arc(bx + s * 0.3, 43.5, 1.15, 0, TAU); x.fill();
    x.fillStyle = 'rgba(255,255,255,0.9)';
    x.beginPath(); x.arc(bx - 0.7, 42.6, 0.6, 0, TAU); x.fill();
    x.strokeStyle = 'rgba(35,18,10,0.8)';
    x.lineWidth = 1.2;
    x.beginPath(); x.moveTo(bx - 4.8, 43.2); x.quadraticCurveTo(bx, 40.4, bx + 4.8, 43.2); x.stroke();
  }
  // Nose.
  x.strokeStyle = 'rgba(70,35,18,0.36)';
  x.lineWidth = 1.4;
  x.beginPath(); x.moveTo(47, 48); x.quadraticCurveTo(45.5, 54, 46.5, 55.5); x.stroke();
  x.fillStyle = 'rgba(45,20,10,0.42)';
  x.beginPath(); x.arc(45.8, 56, 1.2, 0, TAU); x.fill();
  x.beginPath(); x.arc(50.2, 56, 1.2, 0, TAU); x.fill();
  // Mouth.
  x.strokeStyle = 'rgba(85,32,26,0.8)';
  x.lineWidth = 2.1;
  x.beginPath();
  x.moveTo(41, 62.5 + f.smile * 1.2);
  x.quadraticCurveTo(48, 64.6 + f.smile * 2.2, 55, 62.5 + f.smile * 1.2);
  x.stroke();
  // Beard.
  x.fillStyle = hair;
  if (f.beard === 'full' || f.beard === 'goatee') {
    x.globalAlpha = f.beard === 'full' ? 0.42 : 0.5;
    x.beginPath();
    x.moveTo(27, 48);
    x.quadraticCurveTo(29, 68, 39, 72);
    x.quadraticCurveTo(48, 76, 57, 72);
    x.quadraticCurveTo(67, 68, 69, 48);
    x.quadraticCurveTo(62, 58, 55, 58);
    x.quadraticCurveTo(48, 61, 41, 58);
    x.quadraticCurveTo(34, 58, 27, 48);
    x.closePath();
    x.fill();
    x.globalAlpha = 1;
  } else if (f.beard === 'stubble' || f.beard === 'moustache') {
    x.globalAlpha = f.beard === 'moustache' ? 0.62 : 0.18;
    x.beginPath();
    x.ellipse(48, 66, 17, 8, 0, 0, TAU);
    x.fill();
    x.globalAlpha = 1;
  }
}

/* ------------------------------------------------------------------ */
/* Ball, nets, LEDs, banners and big screen                            */
/* ------------------------------------------------------------------ */

export function makeBallTexture(aniso = 8) {
  const W = 256, H = 128;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const bg = x.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.5, '#f3f4f6'); bg.addColorStop(1, '#d9dce1');
  x.fillStyle = bg;
  x.fillRect(0, 0, W, H);
  const pent = (px, py, r, rot) => {
    x.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = rot + i * TAU / 5 - Math.PI / 2;
      const X = px + Math.cos(a) * r, Y = py + Math.sin(a) * r;
      if (i === 0) x.moveTo(X, Y); else x.lineTo(X, Y);
    }
    x.closePath();
    x.fillStyle = '#121419';
    x.fill();
    x.strokeStyle = 'rgba(60,64,72,0.5)';
    x.lineWidth = 1.4;
    x.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = rot + i * TAU / 5 - Math.PI / 2;
      x.lineTo(px + Math.cos(a) * (r + 5), py + Math.sin(a) * (r + 5));
    }
    x.stroke();
  };
  pent(64, 64, 14, 0.2);
  pent(0, 58, 11, 0.7); pent(128, 58, 11, 0.7); pent(192, 64, 14, 1.0); pent(256, 58, 11, 0.7);
  pent(32, 22, 10, 0.1); pent(96, 22, 10, 0.5); pent(160, 22, 10, 0.9); pent(224, 22, 10, 0.3);
  pent(64, 106, 12, 0.6); pent(192, 106, 12, 0.3);
  const t = canvasTexture(c, { aniso });
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function makeNetTexture(aniso = 8) {
  const S = 128;
  const c = makeCanvas(S, S);
  const x = c.getContext('2d');
  x.clearRect(0, 0, S, S);
  x.strokeStyle = 'rgba(246,249,255,0.92)';
  x.lineWidth = 1.5;
  const step = 16;
  for (let i = -S; i < S * 2; i += step) {
    x.beginPath(); x.moveTo(i, 0); x.lineTo(i + S, S); x.stroke();
    x.beginPath(); x.moveTo(i, S); x.lineTo(i + S, 0); x.stroke();
  }
  const t = canvasTexture(c, { aniso });
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function makeAdTexture(home, away, aniso = 8) {
  const W = 1024, H = 64;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0c1a2d'); g.addColorStop(0.5, '#12253d'); g.addColorStop(1, '#08121f');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  x.fillStyle = home.primary;
  x.fillRect(0, 0, 10, H);
  x.fillStyle = away.primary;
  x.fillRect(W - 10, 0, 10, H);
  x.fillStyle = 'rgba(255,255,255,0.1)';
  x.fillRect(0, 0, W, 3);
  const items = [
    ['GOLDEN GOAL', '#f5f4ef'],
    ['ELEVEN-A-SIDE', shade(home.primary, 0.35)],
    [`${home.name.toUpperCase()}  v  ${away.name.toUpperCase()}`, '#f5f4ef'],
    ['GOLDEN GOAL', '#f5f4ef'],
    ['MATCHDAY LIVE', shade(away.primary, 0.35)],
  ];
  x.textBaseline = 'middle';
  let total = 0;
  const gap = 34;
  for (const [txt] of items) { x.font = `800 30px ${DISPLAY}`; total += x.measureText(txt).width + gap; }
  let px = 12 + (W - total) / 2 + 14;
  for (const [txt, col] of items) {
    x.font = `800 30px ${DISPLAY}`;
    x.fillStyle = col;
    x.fillText(txt, px, H / 2 + 2);
    px += x.measureText(txt).width + gap;
  }
  const t = canvasTexture(c, { aniso });
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function makeBannerTexture(line1, line2, team, aniso = 8) {
  const W = 1024, H = 128;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const bg = x.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, shade(team.primary, -0.55));
  bg.addColorStop(1, '#0b0d11');
  x.fillStyle = bg;
  x.fillRect(0, 0, W, H);
  x.save();
  x.translate(0, H);
  x.transform(1, 0, -0.45, 1, 0, 0);
  x.fillStyle = team.primary;
  x.fillRect(40, -H, 190, H * 2);
  x.fillStyle = team.secondary;
  x.fillRect(240, -H, 14, H * 2);
  x.restore();
  x.fillStyle = team.ink || '#fff';
  x.font = `900 54px ${DISPLAY}`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  fitText(x, line1.toUpperCase(), 720, 54, 900, DISPLAY);
  x.fillText(line1.toUpperCase(), 720, 52);
  x.fillStyle = 'rgba(245,244,239,0.72)';
  x.font = `600 20px ${FONT}`;
  x.fillText(line2.toUpperCase(), 720, 98);
  x.strokeStyle = 'rgba(255,255,255,0.14)';
  x.lineWidth = 2;
  x.strokeRect(1, 1, W - 2, H - 2);
  return canvasTexture(c, { aniso });
}

export function makeTifoTexture(big, small, team, isHome, aniso = 8) {
  const W = 512, H = 256;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const base = isHome ? team.primary : shade(team.primary, -0.42);
  x.fillStyle = base;
  x.fillRect(0, 0, W, H);
  x.save();
  x.globalAlpha = 0.9;
  x.fillStyle = isHome ? team.secondary : shade(team.secondary, -0.2);
  x.translate(W / 2, H / 2);
  x.rotate(-0.5);
  x.fillRect(-420, -H, 64, H * 2);
  x.fillRect(-300, -H, 18, H * 2);
  x.fillRect(300, -H, 54, H * 2);
  x.restore();
  // Dark text plate for legibility.
  x.fillStyle = 'rgba(8,10,14,0.8)';
  x.fillRect(28, 46, W - 56, 118);
  x.fillStyle = '#f6f5f1';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  fitText(x, big.toUpperCase(), 420, 88, 900, DISPLAY);
  x.fillText(big.toUpperCase(), W / 2, 102);
  x.fillStyle = isHome ? shade(team.primary, 0.45) : '#d8d8d8';
  x.font = `700 26px ${FONT}`;
  x.fillText(small.toUpperCase(), W / 2, 148);
  x.strokeStyle = isHome ? team.primary : '#666';
  x.lineWidth = 10;
  x.strokeRect(5, 5, W - 10, H - 10);
  return canvasTexture(c, { aniso });
}

export function makeGlowTexture() {
  const S = 128;
  const c = makeCanvas(S, S);
  const x = c.getContext('2d');
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.22, 'rgba(232,242,255,0.72)');
  g.addColorStop(0.55, 'rgba(180,210,255,0.2)');
  g.addColorStop(1, 'rgba(160,200,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, S, S);
  return canvasTexture(c);
}

export function makeScreenTexture(aniso = 8) {
  const W = 768, H = 256;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const texture = canvasTexture(c, { aniso });
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return { canvas: c, ctx, texture };
}
