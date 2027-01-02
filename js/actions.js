/* Shared football primitives used by both the match engine and the AI. */
import { PITCH as P, BALL, TUNE, ROLE_GROUP, DEFAULT_STYLE } from './config.js';
import { clamp, angleLerp, pointSegDist, gauss } from './util.js';

const BR = BALL.r;

export const attackDir = (team) => (team === 0 ? 1 : -1);
export const ownGoalX = (team) => (team === 0 ? P.x0 : P.x1);
export const oppGoalX = (team) => (team === 0 ? P.x1 : P.x0);

export function teamStyle(state, team) {
  return (state.teams[team] && state.teams[team].style) || DEFAULT_STYLE;
}

/** World position of a formation slot. Left-sided roles are mirrored for the away side. */
export function formationSpot(team, base) {
  const dir = attackDir(team);
  const own = ownGoalX(team);
  const side = team === 0 ? 1 : -1;
  return {
    x: own + dir * base[0] * P.w,
    y: P.cy + side * base[1] * (P.h / 2 - 26),
  };
}

export function clampToField(p, margin = 13) {
  if (p.isGK) {
    const own = ownGoalX(p.team);
    const dirIn = p.team === 0 ? 1 : -1;
    const lo = Math.min(own + dirIn * 5, own + dirIn * 178);
    const hi = Math.max(own + dirIn * 5, own + dirIn * 178);
    p.x = clamp(p.x, lo, hi);
    p.y = clamp(p.y, P.y0 + 12, P.y1 - 12);
    return;
  }
  const minX = P.x0 + margin;
  const maxX = P.x1 - margin;
  const minY = P.y0 + margin;
  const maxY = P.y1 - margin;
  if (p.x < minX) { p.x = minX; if (p.vx < 0) p.vx = 0; }
  if (p.x > maxX) { p.x = maxX; if (p.vx > 0) p.vx = 0; }
  if (p.y < minY) { p.y = minY; if (p.vy < 0) p.vy = 0; }
  if (p.y > maxY) { p.y = maxY; if (p.vy > 0) p.vy = 0; }
}

/**
 * Steer a player with weight: velocity changes are smooth, sprints build up
 * over time, sharp turns at speed cost momentum and a player who is still
 * recovering from a fall cannot accelerate or turn at full rate.
 * opts: { face, speedMul, noStamina }
 */
export function applyMove(p, mx, my, sprint, baseSpeed, dt, opts = {}) {
  const mag = Math.hypot(mx, my);
  const canSprint = sprint && p.stamina > 0.2;
  const stMod = opts.noStamina ? 1 : 0.8 + 0.2 * p.stamina;
  const recover = p.recoverTimer > 0 ? TUNE.recoverMul : 1;
  if (mag > 0.001) {
    const nx = mx / mag, ny = my / mag;
    // Deliberate acceleration: a full sprint takes time to build. Keepers get up to speed faster.
    const rampTime = opts.noStamina ? 0.25 : TUNE.sprintRamp;
    if (canSprint) p.sprintRamp = Math.min(1, (p.sprintRamp || 0) + dt / rampTime);
    else p.sprintRamp = Math.max(0, (p.sprintRamp || 0) - dt * 2.6);
    const boost = (TUNE.sprintMul - 1) * (p.sprintRamp || 0);
    let sp = baseSpeed * (1 + boost) * stMod * (opts.speedMul || 1) * recover;
    const cur = Math.hypot(p.vx, p.vy);
    // Momentum: changing direction hard at speed costs speed and grip.
    let sharp = 0;
    if (cur > 24) {
      const align = (p.vx * nx + p.vy * ny) / cur;
      sharp = clamp((0.72 - align) / 1.2, 0, 1);
      sp *= 1 - TUNE.turnDrag * sharp * clamp(cur / (TUNE.outSpeed * 1.1), 0, 1);
    }
    const k = Math.min(1, dt * TUNE.accel * (1 - 0.3 * sharp) * (0.7 + 0.3 * recover));
    p.vx += (nx * sp - p.vx) * k;
    p.vy += (ny * sp - p.vy) * k;
    // Facing lags behind the stick, more so at high speed.
    if (opts.face !== undefined) {
      p.dir = angleLerp(p.dir, opts.face, Math.min(1, dt * TUNE.turnRate));
    } else {
      const faceRate = TUNE.turnRate * (1 - 0.35 * clamp(cur / (TUNE.outSpeed * 1.15), 0, 1));
      p.dir = angleLerp(p.dir, Math.atan2(ny, nx), Math.min(1, dt * faceRate));
    }
    p.sprinting = canSprint && (p.sprintRamp || 0) > 0.25;
    if (!opts.noStamina) {
      p.stamina = canSprint
        ? Math.max(0.1, p.stamina - 0.07 * dt)
        : Math.min(1, p.stamina + 0.045 * dt);
    }
  } else {
    p.vx *= Math.exp(-TUNE.stopRate * dt);
    p.vy *= Math.exp(-TUNE.stopRate * dt);
    p.sprintRamp = Math.max(0, (p.sprintRamp || 0) - dt * 3.5);
    p.sprinting = false;
    if (!opts.noStamina && p.stamina < 1) p.stamina = Math.min(1, p.stamina + 0.095 * dt);
  }
}

export function steerTo(p, tx, ty, sprint, baseSpeed, dt, opts = {}) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 5) {
    applyMove(p, 0, 0, false, baseSpeed, dt, opts);
    return;
  }
  const slow = d < 30 ? 0.35 + 0.65 * (d / 30) : 1;
  applyMove(p, dx / d, dy / d, sprint, baseSpeed * slow, dt, opts);
}

const active = (p) => p && !p.sentOff;

/** X coordinate of the second-last opponent (the offside line) for the attacking team. */
export function offsideLineX(state, team) {
  const dir = attackDir(team);
  const xs = state.players
    .filter((o) => o.team !== team && !o.sentOff)
    .map((o) => o.x)
    .sort((a, b) => (dir > 0 ? b - a : a - b));
  const secondLast = xs.length >= 2 ? xs[1] : oppGoalX(team);
  return dir > 0 ? Math.max(P.cx, secondLast) : Math.min(P.cx, secondLast);
}

export function isOffsidePosition(state, team, player, ballX) {
  if (!active(player) || player.isGK) return false;
  const dir = attackDir(team);
  const bx = ballX === undefined ? state.ball.x : ballX;
  if ((player.x - P.cx) * dir <= 2) return false;           // own half
  if ((player.x - bx) * dir <= 4) return false;             // not ahead of the ball
  const line = offsideLineX(state, team);
  return (player.x - line) * dir > 5;
}

/** Where a player wants to stand in open play, based on the ball and team style. */
export function formationTarget(state, p) {
  const team = p.team;
  const dir = attackDir(team);
  const own = ownGoalX(team);
  const ball = state.ball;
  const owner = ball.owner;
  const teamBall = !!(owner && owner.team === team);
  const oppBall = !!(owner && owner.team !== team);
  const bp = clamp(((ball.x - own) * dir) / P.w, 0, 1);
  const bl = clamp((ball.y - P.cy) / (P.h / 2), -1, 1);
  const style = teamStyle(state, team);
  const group = ROLE_GROUP[p.role];
  const base = p.base;
  let t = base[0];
  let l = base[1];
  const lineShift = (style.line - 0.5) * 0.09;

  if (group === 'DEF') {
    const line = clamp(0.13 + bp * 0.34 + (teamBall ? 0.05 : -0.02) + lineShift, 0.1, 0.58);
    t = line + (base[0] - 0.17) * 0.4;
    if (teamBall) {
      l = l * (0.68 + style.width * 0.14) + bl * 0.15;
      if ((p.role === 'LB' || p.role === 'RB') && bp > 0.55) {
        const sameFlank = l * bl > 0 || Math.abs(bl) < 0.22;
        t += sameFlank ? 0.1 : 0.03;
      }
    } else {
      l = l * 0.66 + bl * 0.22;
    }
  } else if (group === 'MID') {
    let tt = 0.25 + bp * 0.44 + lineShift * 0.7;
    if (teamBall) tt += 0.05;
    else if (oppBall) tt -= 0.04;
    if (p.role === 'LM' || p.role === 'RM') {
      t = clamp(tt + 0.05, 0.27, 0.82);
      l = l * (0.74 + style.width * 0.24) + bl * 0.18;
    } else {
      t = clamp(tt + (base[0] - 0.37) * 0.5, 0.25, 0.75);
      l = l * 0.82 + bl * 0.28;
    }
    if (oppBall) l = l * 0.86 + bl * 0.2;
  } else if (group === 'FWD') {
    const tt = 0.5 + bp * 0.37 + (teamBall ? 0.06 : oppBall ? -0.06 : 0.01);
    t = clamp(tt + (base[0] - 0.6) * 0.4, 0.36, 0.9);
    l = l + bl * 0.14;
    if (teamBall) {
      const cap = offsideLineX(state, team);
      const x = own + dir * t * P.w;
      const capped = dir > 0 ? Math.min(x, cap - 3) : Math.max(x, cap + 3);
      t = clamp(((capped - own) * dir) / P.w, 0.36, 0.92);
    }
  }

  return {
    x: own + dir * clamp(t, 0.05, 0.94) * P.w,
    y: P.cy + (team === 0 ? 1 : -1) * clamp(l, -0.93, 0.93) * (P.h / 2 - 26),
  };
}

/** Kick the ball toward a point. kind: 'shot' | 'pass' | 'clear'. */
export function kickBall(state, p, { x, y, speed, kind, onTarget = false, quiet = false, loft = 0, noOffside = false, spin = 0 }) {
  const ball = state.ball;
  const ang = Math.atan2(y - p.y, x - p.x);
  const nx = Math.cos(ang), ny = Math.sin(ang);
  const px = p.x + nx * (TUNE.playerR + 5);
  const py = p.y + ny * (TUNE.playerR + 5);
  ball.x = clamp(px, P.x0 - 4, P.x1 + 4);
  ball.y = clamp(py, P.y0 - 4, P.y1 + 4);
  ball.z = 0;
  ball.vz = loft;
  ball.spin = spin;
  ball.vx = nx * speed;
  ball.vy = ny * speed;
  ball.owner = null;
  ball.passTo = null;
  ball.passTeam = null;
  ball.passFrom = null;
  ball.offside = null;
  ball.shot = kind === 'shot' ? { team: p.team, onTarget: !!onTarget } : null;
  ball.lastTouch = p;
  ball.lastTeam = p.team;
  p.kickLock = 0.42;
  p.charging = 0;
  if (kind === 'shot') {
    state.lastPass = state.lastPass && state.lastPass.team === p.team ? state.lastPass : null;
    state.events.push({
      type: 'shot', team: p.team, power: clamp((speed - 360) / 300, 0, 1),
      x: ball.x, y: ball.y,
    });
  } else if (!quiet) {
    state.events.push({ type: 'pass', team: p.team, x: ball.x, y: ball.y, speed });
  }
  return { nx, ny };
}

/** Select the best pass target for player p, biased by the aim vector. */
export function choosePassTarget(state, p, aimX, aimY) {
  const len = Math.hypot(aimX, aimY);
  if (len < 0.01) { aimX = Math.cos(p.dir); aimY = Math.sin(p.dir); }
  else { aimX /= len; aimY /= len; }
  const dir = attackDir(p.team);
  let best = null;
  for (const t of state.players) {
    if (t.sentOff || t.team !== p.team || t === p || t.isGK) continue;
    const dx = t.x - p.x, dy = t.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 44 || d > 600) continue;
    const nx = dx / d, ny = dy / d;
    const align = nx * aimX + ny * aimY;
    if (align < -0.4 && d > 130) continue;
    const offside = isOffsidePosition(state, p.team, t, p.x);
    const forward = nx * dir;
    let oppD = 999, lane = 999;
    for (const o of state.players) {
      if (o.sentOff || o.team === p.team) continue;
      if (o.isGK) continue;
      const od = Math.hypot(o.x - t.x, o.y - t.y);
      if (od < oppD) oppD = od;
      const along = ((o.x - p.x) * dx + (o.y - p.y) * dy) / (d * d);
      if (along > 0.08 && along < 0.9) lane = Math.min(lane, pointSegDist(o.x, o.y, p.x, p.y, t.x, t.y));
    }
    const open = clamp(oppD / 90, 0, 1);
    const blocked = lane < 20;
    let score = align * 1.5 + forward * 0.65 + open * 0.7 - d / 1200 + (t.role === 'LST' || t.role === 'RST' ? 0.1 : 0);
    if (blocked) score -= 1.4;
    if (offside) score -= 0.85; // possible, but only when the aim clearly picks that run
    if (score > 0.12 && (!best || score > best.score)) best = { target: t, score };
  }
  return best ? best.target : null;
}

/** Side spin that curls a lofted ball toward the middle of the penalty box. */
export function crossSpinFor(team, targetY) {
  // Positive spin bends a ball moving right toward +y, and a ball moving left toward -y.
  return clamp((targetY - P.cy) / 160, -1, 1) * (team === 0 ? -0.6 : 0.6);
}

/** Send a pass toward team-mate t, leading the run. err adds AI inaccuracy in px. */
export function passTo(state, p, t, err = 0, opts = {}) {
  const lead = opts.lead !== undefined ? opts.lead : 0.62;
  const ex = err ? gauss() * err : 0;
  const ey = err ? gauss() * err : 0;
  let tx = clamp(t.x + t.vx * lead + ex, P.x0 + 18, P.x1 - 18);
  let ty = clamp(t.y + t.vy * lead + ey, P.y0 + 18, P.y1 - 18);
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy) || 1;
  let speed, loft = opts.loft || 0;
  let spin = opts.spin || 0;
  if (opts.flight) {
    speed = clamp(d / opts.flight, 190, 560);
    if (!opts.loft) loft = 0.5 * TUNE.gravity * opts.flight;
    // Lofted balls curl toward the middle when no spin is given.
    if (opts.spin === undefined) spin = crossSpinFor(p.team, ty);
  } else {
    speed = clamp(150 + d * 0.46, 180, TUNE.passSpeed);
  }
  kickBall(state, p, { x: tx, y: ty, speed, kind: 'pass', quiet: opts.quiet, loft, noOffside: opts.noOffside, spin });
  const ball = state.ball;
  ball.passTo = t;
  ball.passTeam = p.team;
  ball.passFrom = p.id;
  if (!opts.noOffside && isOffsidePosition(state, p.team, t, p.x)) {
    ball.offside = { team: p.team, playerId: t.id };
  }
  state.stats[p.team].passes++;
  return { tx, ty, speed };
}

/** Start a sliding tackle in a direction (radians). */
export function startTackle(state, p, angle) {
  if (p.tackleCooldown > 0 || p.state !== 'idle' || p.isGK || p.sentOff) return false;
  p.dir = angle;
  p.state = 'tackle';
  p.stateTimer = 0.4;
  p.tackleCooldown = 1.15;
  p.tackleResolved = false;
  p.vx = Math.cos(angle) * TUNE.slideSpeed;
  p.vy = Math.sin(angle) * TUNE.slideSpeed;
  p.charging = 0;
  p.pendingShot = null;
  p.jockeying = false;
  state.events.push({ type: 'slide', x: p.x, y: p.y });
  return true;
}

/**
 * Start a shot wind-up. The player plants a foot and pulls the leg back;
 * the kick itself happens when the wind-up timer runs out, so a defender can
 * still close him down and block it.
 */
export function windUpShot(state, p, { ty, speed, loft, onTarget, windup, spin = 0 }) {
  const dir = attackDir(p.team);
  p.state = 'windup';
  p.stateTimer = windup;
  p.pendingShot = { tx: oppGoalX(p.team) + dir * 8, ty, speed, loft, onTarget, spin };
  p.vx *= 0.5;
  p.vy *= 0.5;
  p.sprinting = false;
  p.jockeying = false;
  p.charging = Math.max(0.45, Math.min(1, p.charging || 0.5));
}

/** Keeper restarts play after gathering the ball: short pass when open, long kick when pressed. */
export function gkDistribute(state, gk) {
  const team = gk.team;
  const dir = attackDir(team);
  const own = ownGoalX(team);
  let short = null, shortScore = -Infinity;
  let target = null, targetScore = -Infinity;
  for (const t of state.players) {
    if (t.sentOff || t.team !== team || t.isGK) continue;
    const d = Math.hypot(t.x - gk.x, t.y - gk.y);
    let oppD = 160, lane = 999;
    for (const o of state.players) {
      if (o.sentOff || o.team === team) continue;
      oppD = Math.min(oppD, Math.hypot(o.x - t.x, o.y - t.y));
      if (o.isGK) continue;
      const along = ((o.x - gk.x) * (t.x - gk.x) + (o.y - gk.y) * (t.y - gk.y)) / (d * d || 1);
      if (along > 0.08 && along < 0.9) lane = Math.min(lane, pointSegDist(o.x, o.y, gk.x, gk.y, t.x, t.y));
    }
    const prog = ((t.x - own) * dir) / P.w;
    const open = clamp(oppD / 70, 0, 1.4);
    const near = d < 330 && lane > 28 && open > 0.6 ? open * 1.1 - d / 500 : -Infinity;
    if (near > shortScore) { shortScore = near; short = t; }
    const longScore = prog * 1.1 + open * 0.7 - Math.abs(d - 520) / 600;
    if (longScore > targetScore) { targetScore = longScore; target = t; }
  }
  gk.gkHold = 0;
  if (short && Math.random() < 0.72) {
    passTo(state, gk, short, 7, { lead: 0.4 });
    state.events.push({ type: 'gkthrow', team });
    return;
  }
  if (target) {
    passTo(state, gk, target, 22, { flight: 1.5, lead: 0.9 });
    state.events.push({ type: 'gkkick', team });
  }
}

/** Goal-area spot for a team's penalty kick. */
export function penaltySpotX(attackingTeam) {
  return oppGoalX(attackingTeam) - attackDir(attackingTeam) * P.spot;
}

/** Clear the short-lived state fields that belong to one passage of play. */
export function resetPlayerTransient(p) {
  p.vx = 0;
  p.vy = 0;
  p.kickLock = 0;
  p.tackleResolved = false;
  p.charging = 0;
  p.throughCharge = 0;
  p.gkHold = 0;
  p.diving = 0;
  p.sprinting = false;
  p.sprintRamp = 0;
  p.pendingShot = null;
  p.settleTimer = 0;
  p.recoverTimer = 0;
  p.contactCd = 0;
  p.openTouchTimer = 0;
  p.dribbleDist = 12;
  p.touchTimer = 0;
  p.touchSide = 0;
  p.manualRun = null;
  p.runHalt = 0;
  p.jockeying = false;
}

/** Reset helper used by set pieces. */
export function parkPlayer(p, x, y, dir) {
  p.x = clamp(x, P.x0 + 14, P.x1 - 14);
  p.y = clamp(y, P.y0 + 14, P.y1 - 14);
  if (p.isGK) {
    const own = ownGoalX(p.team);
    const dirIn = p.team === 0 ? 1 : -1;
    const lo = Math.min(own + dirIn * 5, own + dirIn * 178);
    const hi = Math.max(own + dirIn * 5, own + dirIn * 178);
    p.x = clamp(p.x, lo, hi);
    p.y = clamp(p.y, P.y0 + 12, P.y1 - 12);
  }
  p.state = 'idle';
  p.stateTimer = 0;
  resetPlayerTransient(p);
  if (dir !== undefined) p.dir = dir;
}

