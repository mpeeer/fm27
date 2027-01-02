/* Golden Goal 3D — shared scale, colour and math helpers. */
import { PITCH as P, GOAL as G } from '../config.js';

/* The match engine works in pixels; the 3D scene works in metres (105 m × 68 m pitch). */
export const PX_PER_M = P.w / 105;
export const M = 1 / PX_PER_M; // metres per world pixel
export const PITCH_HX = 52.5;
export const PITCH_HZ = (P.h / 2) * M;
export const GOAL_HALF = G.half * M;
export const GOAL_HEIGHT = G.height * M;
export const GOAL_DEPTH = G.depth * M;

export const APRON_HX = 58.4;
export const APRON_HZ = 38.8;
export const BOARD_Z = 37.5;
export const BOARD_X = 57.0;
export const STAND_FRONT_Z = 39.9;
export const STAND_FRONT_X = 60.2;

export const w2mX = (x) => (x - P.cx) * M;
export const w2mZ = (y) => (y - P.cy) * M;
export const w2mY = (z) => z * M;

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;

export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/* Small deterministic RNG (mulberry32). */
export function rngFor(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hexToRgb(hex) {
  const h = String(hex || '#000000').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToCss(r, g, b, a = 1) {
  const c = (v) => clamp(Math.round(v), 0, 255);
  return a >= 1 ? `rgb(${c(r)},${c(g)},${c(b)})` : `rgba(${c(r)},${c(g)},${c(b)},${a})`;
}

/* f < 0 darkens toward black, f > 0 lightens toward white. */
export function shade(hex, f) {
  const [r, g, b] = hexToRgb(hex);
  if (f >= 0) return rgbToCss(r + (255 - r) * f, g + (255 - g) * f, b + (255 - b) * f);
  return rgbToCss(r * (1 + f), g * (1 + f), b * (1 + f));
}

export function mixCss(a, b, t) {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return rgbToCss(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

/* Normalise a heading difference to [-PI, PI]. */
export function angleDelta(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/* Damped follow factor that is frame-rate independent. */
export function damp(current, target, speed, dt) {
  return current + (target - current) * (1 - Math.exp(-speed * dt));
}
