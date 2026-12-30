// Radar for the in-match view: a small top-down map of the pitch drawn on a 2D canvas.
import { CENTER_Y, PITCH_L, PITCH_W, type ArcadeState } from './arcade';
import type { Kits } from './arcade3d';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Paint the whole radar (pitch markings, 22 players, the controlled player ring and the ball). */
export function drawRadar(canvas: HTMLCanvasElement | null, s: ArcadeState, kits: Kits): void {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  const padX = W * 0.05;
  const padY = H * 0.09;
  const scale = Math.min((W - padX * 2) / PITCH_L, (H - padY * 2) / PITCH_W);
  const pw = PITCH_L * scale;
  const ph = PITCH_W * scale;
  const ox = (W - pw) / 2;
  const oy = (H - ph) / 2;
  const X = (x: number) => ox + x * scale;
  const Y = (y: number) => oy + y * scale;

  // Turf with mowing stripes.
  ctx.fillStyle = 'rgba(21, 92, 52, 0.95)';
  ctx.fillRect(ox, oy, pw, ph);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  for (let i = 0; i < 10; i += 2) ctx.fillRect(ox + (pw / 10) * i, oy, pw / 10, ph);

  // Pitch markings.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.lineWidth = Math.max(1.2, W / 170);
  ctx.strokeRect(ox, oy, pw, ph);
  ctx.beginPath();
  ctx.moveTo(X(PITCH_L / 2), oy);
  ctx.lineTo(X(PITCH_L / 2), oy + ph);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(X(PITCH_L / 2), Y(CENTER_Y), 9.15 * scale, 0, Math.PI * 2);
  ctx.stroke();
  const boxW = 16.5 * scale;
  const boxH = 40.32 * scale;
  const sixW = 5.5 * scale;
  const sixH = 18.32 * scale;
  ctx.strokeRect(ox, Y(CENTER_Y) - boxH / 2, boxW, boxH);
  ctx.strokeRect(ox + pw - boxW, Y(CENTER_Y) - boxH / 2, boxW, boxH);
  ctx.strokeRect(ox, Y(CENTER_Y) - sixH / 2, sixW, sixH);
  ctx.strokeRect(ox + pw - sixW, Y(CENTER_Y) - sixH / 2, sixW, sixH);

  // Players, in kit colours.
  const r = W / 62;
  for (const p of s.players) {
    const kit = p.team === 0 ? (p.role === 'GK' ? kits.homeGk : kits.home) : p.role === 'GK' ? kits.awayGk : kits.away;
    ctx.beginPath();
    ctx.arc(X(clamp(p.x, 0, PITCH_L)), Y(clamp(p.y, 0, PITCH_W)), r, 0, Math.PI * 2);
    ctx.fillStyle = kit.main;
    ctx.fill();
    ctx.lineWidth = Math.max(1, W / 200);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.stroke();
  }
  const cp = s.players.find((p) => p.id === s.controlledId);
  if (cp) {
    ctx.beginPath();
    ctx.arc(X(clamp(cp.x, 0, PITCH_L)), Y(clamp(cp.y, 0, PITCH_W)), r * 1.75, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(2, W / 90);
    ctx.strokeStyle = '#d6ff3d';
    ctx.stroke();
  }
  // Ball on top of everything.
  ctx.beginPath();
  ctx.arc(X(clamp(s.ball.x, 0, PITCH_L)), Y(clamp(s.ball.y, 0, PITCH_W)), r * 0.95, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = Math.max(1.2, W / 120);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
  ctx.stroke();
}
