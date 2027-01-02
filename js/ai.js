/* Team AI: outfield players, ball carriers and goalkeepers. */
import { PITCH as P, GOAL as G, TUNE, DEFAULT_STYLE } from './config.js';
import { clamp, angleLerp, pointSegDist, gauss } from './util.js';
import {
  attackDir, ownGoalX, oppGoalX, applyMove, steerTo, formationTarget,
  startTackle, kickBall, passTo, gkDistribute, isOffsidePosition, offsideLineX, teamStyle, windUpShot,
} from './actions.js';

const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const active = (p) => p && !p.sentOff;

function profileFor(state, team) {
  return state.aiProfiles[team];
}

function nearestOpponent(state, p, includeGK = false) {
  let best = null, bd = Infinity;
  for (const o of state.players) {
    if (!active(o) || o.team === p.team) continue;
    if (o.isGK && !includeGK) continue;
    const d = D(o, p);
    if (d < bd) { bd = d; best = o; }
  }
  return { opp: best, d: bd };
}

/** Predicted point where a loose ball can be met on the ground. */
function predictBall(ball, lead = 0.2) {
  const g = TUNE.gravity;
  if (ball.z > 0.5 || (ball.vz || 0) > 0) {
    const disc = (ball.vz || 0) * (ball.vz || 0) + 2 * g * ball.z;
    const t = ((ball.vz || 0) + Math.sqrt(Math.max(0, disc))) / g;
    const tLand = clamp(t, 0.05, 1.6);
    return {
      x: clamp(ball.x + ball.vx * tLand, P.x0 + 16, P.x1 - 16),
      y: clamp(ball.y + ball.vy * tLand, P.y0 + 16, P.y1 - 16),
      t: tLand,
    };
  }
  return {
    x: clamp(ball.x + ball.vx * lead, P.x0 + 16, P.x1 - 16),
    y: clamp(ball.y + ball.vy * lead, P.y0 + 16, P.y1 - 16),
    t: lead,
  };
}

/** Assign each off-ball defender a goal-side marking job. Called once per simulation step. */
export function updateMarks(state) {
  for (const team of [0, 1]) {
    const marks = {};
    const own = ownGoalX(team);
    const dir = attackDir(team);
    const presser = state.presser[team];
    const opps = state.players
      .filter((o) => active(o) && o.team !== team && !o.isGK && ((o.x - own) * dir) < P.w * 0.7)
      .sort((a, b) => ((a.x - own) * dir) - ((b.x - own) * dir));
    const markers = state.players
      .filter((m) => active(m) && m.team === team && !m.isGK && m.id !== presser)
      .sort((a, b) => {
        const rank = (p) => (p.role === 'LCB' || p.role === 'RCB' ? 0 : p.role === 'LB' || p.role === 'RB' ? 1 : p.role === 'LCM' || p.role === 'RCM' ? 2 : p.role === 'LM' || p.role === 'RM' ? 3 : 4);
        return rank(a) - rank(b);
      });
    const used = new Set();
    for (const o of opps) {
      let bestM = null, bd = 175;
      for (const m of markers) {
        if (used.has(m.id)) continue;
        const d = D(m, o);
        if (d < bd) { bd = d; bestM = m; }
      }
      if (bestM) {
        marks[bestM.id] = o.id;
        used.add(bestM.id);
      }
    }
    state.marks[team] = marks;
  }
}

/* ------------------------------------------------------------------ */
/* Shooting                                                            */
/* ------------------------------------------------------------------ */

export function aiShoot(state, p, profile, opts = {}) {
  const team = p.team;
  const dir = attackDir(team);
  const gk = state.players.find((x) => active(x) && x.team !== team && x.isGK);
  const dGoal = Math.hypot(oppGoalX(team) - p.x, P.cy - p.y);
  const corner = G.half - 3.5;
  let ty;
  if (opts.penalty) {
    // Penalties are placed inside the frame, away from the keeper's reach.
    const side = Math.random() < 0.5 ? -1 : 1;
    ty = P.cy + side * (G.half - 6) * (0.62 + Math.random() * 0.22);
    ty += gauss() * profile.shotError * 0.6;
  } else {
    const side = gk && Math.abs(gk.y - P.cy) > 5 ? (gk.y < P.cy ? 1 : -1) : (Math.random() < 0.5 ? -1 : 1);
    ty = P.cy + side * corner * (0.62 + Math.random() * 0.3);
    // Occasionally go near post instead of always far corner.
    if (Math.random() < 0.25) ty = P.cy - side * corner * (0.4 + Math.random() * 0.3);
    const errScale = 0.75 + clamp(dGoal / P.w, 0, 0.8);
    ty += gauss() * profile.shotError * errScale * 2.9;
  }
  const onTarget = Math.abs(ty - P.cy) < G.half - 2;
  const speed = (opts.penalty ? TUNE.shotSpeed + 70 : TUNE.shotSpeed) + Math.random() * 105 + (p.role === 'LST' || p.role === 'RST' ? 18 : 0);
  const loft = 12 + Math.random() * 46 + (ty !== P.cy ? 0 : 20);
  const spin = clamp((p.vy || 0) / 160, -1, 1) * 0.4 + (Math.random() - 0.5) * 0.25;
  p.shootCd = 1.6;
  if (opts.penalty) {
    kickBall(state, p, { x: oppGoalX(team) + dir * 8, y: ty, speed, kind: 'shot', onTarget, loft, spin });
    state.stats[team].shots++;
    if (onTarget) state.stats[team].onTarget++;
    return;
  }
  // Wind-up: the strike comes after a short backswing, so a defender can still block it.
  windUpShot(state, p, { ty, speed, loft, onTarget, windup: TUNE.windupMin + Math.random() * (TUNE.windupMax - TUNE.windupMin), spin });
}

export function aiPenalty(state, p, profile) {
  aiShoot(state, p, profile, { penalty: true });
}

/* ------------------------------------------------------------------ */
/* Passing                                                             */
/* ------------------------------------------------------------------ */

export function bestAIPass(state, p, profile, style) {
  const dir = attackDir(p.team);
  const own = ownGoalX(p.team);
  const { d: oppD } = nearestOpponent(state, p);
  const pressured = oppD < 58;
  let best = null;
  for (const t of state.players) {
    if (!active(t) || t.team !== p.team || t === p) continue;
    const dx = t.x - p.x, dy = t.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 38 || d > 640) continue;
    const lead = t.isGK ? 0 : 0.55;
    const px = clamp(t.x + t.vx * lead, P.x0 + 16, P.x1 - 16);
    const py = clamp(t.y + t.vy * lead, P.y0 + 16, P.y1 - 16);
    const forward = ((px - p.x) * dir) / P.w;
    const isOff = !t.isGK && isOffsidePosition(state, p.team, t, p.x);
    let oppNear = 170;
    for (const o of state.players) {
      if (!active(o) || o.team === p.team || o.isGK) continue;
      oppNear = Math.min(oppNear, Math.hypot(o.x - px, o.y - py));
    }
    let laneMin = 999;
    for (const o of state.players) {
      if (!active(o) || o.team === p.team) continue;
      if (o.isGK && !t.isGK && ((oppGoalX(p.team) - o.x) * dir) > 140) continue; // keeper only matters near goal
      const along = ((o.x - p.x) * dx + (o.y - p.y) * dy) / (d * d);
      if (along > 0.06 && along < 0.9) laneMin = Math.min(laneMin, pointSegDist(o.x, o.y, p.x, p.y, px, py));
    }
    if (laneMin < 17) continue;
    const laneOpen = clamp((laneMin - 17) / 24, 0, 1);
    const open = clamp(oppNear / 85, 0, 1);
    const targetAdv = ((px - own) * dir) / P.w;
    let score = forward * (1.05 + style.direct * 0.95) + open * 0.55 + laneOpen * 0.85 - d / 1300 + (isOff ? -0.45 : 0);
    if (t.isGK) score -= 0.65;
    if ((t.role === 'LST' || t.role === 'RST') && forward > 0.02) score += 0.16;
    if (targetAdv > 0.68 && forward > 0.02) score += 0.24;
    if (forward < -0.02) score -= pressured ? 0.05 : 0.26;
    if (t.role === 'LM' || t.role === 'RM') score += 0.06;
    const appeal = clamp(0.5 + sheer(laneOpen, open, forward) + (isOff ? -0.3 : 0), 0.12, 1.25);
    if (!best || score > best.score) {
      best = { target: t, score, appeal, d, laneOpen, oppNear, forward, isOff, pressured };
    }
  }
  return best;
}

function sheer(laneOpen, open, forward) {
  return laneOpen * 0.3 + open * 0.22 + clamp(forward, -0.4, 0.7) * 0.45;
}

/* ------------------------------------------------------------------ */
/* Ball carrier                                                        */
/* ------------------------------------------------------------------ */

function aiCarry(state, p, dt, profile) {
  const team = p.team;
  const dir = attackDir(team);
  const style = teamStyle(state, team);
  const goalX = oppGoalX(team);
  const own = ownGoalX(team);
  const ratingMod = 1 + (state.teams[team].rating - 4) * 0.012;
  const base = TUNE.outSpeed * profile.speed * ratingMod;
  const { opp, d: oppD } = nearestOpponent(state, p, true);
  const dg = Math.hypot(goalX - p.x, P.cy - p.y);
  const adv = ((p.x - own) * dir) / P.w;

  p.decideTimer -= dt;
  if (p.decideTimer <= 0) {
    p.decideTimer = (0.44 + profile.reaction * 0.65) / (0.75 + style.tempo * 0.35) * (0.8 + Math.random() * 0.45);
    const pressured = oppD < 52;
    const finalThird = adv > 0.66;

    // 1. Shot?
    const maxRange = 250 + style.direct * 70 + (p.role === 'LST' || p.role === 'RST' ? 55 : 0);
    const angleOk = Math.abs(p.y - P.cy) < 250;
    if (dg < maxRange && angleOk && p.shootCd <= 0) {
      let q = clamp(1 - dg / (maxRange + 70), 0.05, 1) * clamp(1 - Math.abs(p.y - P.cy) / 360, 0.25, 1);
      if (dg < 185) q *= 1.25;
      if (pressured) q *= 0.62;
      let blocked = 0;
      for (const o of state.players) {
        if (!active(o) || o.team === team || o.isGK) continue;
        const along = ((o.x - p.x) * (goalX - p.x) + (o.y - p.y) * (P.cy - p.y)) / ((dg * dg) || 1);
        if (along > 0.08 && along < 0.75) {
          const dist = pointSegDist(o.x, o.y, p.x, p.y, goalX, P.cy);
          if (dist < 24) blocked++;
        }
      }
      if (blocked >= 1) q *= blocked > 1 ? 0.25 : 0.55;
      const chance = profile.shootRate * (0.16 + q * 0.68) * (0.85 + style.direct * 0.25);
      if (Math.random() < chance) { aiShoot(state, p, profile); return; }
    }

    // 2. Pass?
    const pass = bestAIPass(state, p, profile, style);
    if (pass) {
      let want = (0.38 + style.tempo * 0.3) * (0.58 + pass.appeal * 0.42);
      if (pressured) want = Math.max(want, 0.86);
      if (p.role === 'LB' || p.role === 'LCB' || p.role === 'RCB' || p.role === 'RB') want = Math.max(want, 0.62);
      if (finalThird && pass.forward > 0.02) want = Math.max(want, 0.52);
      if (pass.isOff) want *= 0.9;
      if (pass.target.isGK) want *= 0.6;
      if (Math.random() < want) {
        const risk = (pressured ? 1.3 : 0.85) * (0.75 + pass.d / 700) * (pass.laneOpen < 0.5 ? 1.2 : 1);
        const err = profile.passError * risk;
        // Cross from wide in the final third.
        const wide = Math.abs(p.y - P.cy) > 235;
        if (wide && finalThird && !pass.target.isGK && Math.abs(pass.target.x - goalX) < 260 && Math.random() < 0.55) {
          passTo(state, p, pass.target, err, { flight: 1.0, lead: 0.45 });
        } else {
          passTo(state, p, pass.target, err, { lead: pass.d > 260 ? 0.85 : 0.62 });
        }
        return;
      }
    }

    // 3. Trapped on the touchline outside the final third: knock it down the line.
    // It often rolls out for a throw-in.
    if (adv < 0.66 && Math.abs(p.y - P.cy) > 205 && oppD < 64 && Math.random() < 0.78) {
      const side = p.y < P.cy ? -1 : 1;
      kickBall(state, p, { x: p.x + dir * 250, y: P.cy + side * (P.h / 2 + 36 + Math.random() * 60), speed: 420, kind: 'clear', loft: 195 });
      state.ball.lastTeam = team;
      return;
    }

    // 4. Clear the danger zone. A hurried clearance near the byline can go behind for a corner.
    if (adv < 0.23 && pressured) {
      if (adv < 0.16 && Math.random() < 0.5) {
        const side = p.y < P.cy ? -1 : 1;
        kickBall(state, p, { x: own - dir * 40, y: P.cy + side * (G.half + 52 + Math.random() * 90), speed: 400, kind: 'clear', loft: 205 });
        state.ball.lastTeam = team;
        return;
      }
      const tx = own + dir * P.w * 0.58;
      const ty = clamp(P.cy + (p.y < P.cy ? 150 : -150) + (Math.random() - 0.5) * 220, P.y0 + 50, P.y1 - 50);
      kickBall(state, p, { x: tx, y: ty, speed: 410, kind: 'clear', loft: 245 });
      state.ball.lastTeam = team;
      return;
    }
  }

  // Dribble toward goal and bend away from pressure.
  let targetY = P.cy + (p.y - P.cy) * 0.25;
  if (opp && oppD < 105) {
    const ahead = (opp.x - p.x) * dir > -18;
    if (ahead) {
      const side = p.y >= opp.y ? 1 : -1;
      targetY = opp.y + side * 88;
    }
  }
  if (Math.abs(p.y - P.cy) > 250) targetY = P.cy + Math.sign(p.y - P.cy) * 210;
  if (dg < 115) targetY = clamp(targetY, P.cy - 100, P.cy + 100);
  targetY = clamp(targetY, P.y0 + 46, P.y1 - 46);
  const tx = goalX + dir * 10;
  const dx = tx - p.x, dy = targetY - p.y;
  const dd = Math.hypot(dx, dy) || 1;
  const sprint = p.stamina > 0.34 && (oppD < 66 || (oppD > 190 && adv > 0.62 && p.stamina > 0.55));
  const face = Math.atan2(dy, dx);
  applyMove(p, dx / dd, dy / dd, sprint, base, dt, { face, speedMul: TUNE.ballCarryMul });
}

/* ------------------------------------------------------------------ */
/* Off-ball movement                                                   */
/* ------------------------------------------------------------------ */

/** Lateral bend (px) so an attacking run curves around the backline. */
function curveOffset(state, p, dir) {
  const line = offsideLineX(state, p.team);
  const behind = (line - p.x) * dir; // px behind the offside line (negative = beyond it)
  const near = clamp(1 - Math.abs(behind - 8) / 135, 0, 1);
  if (near <= 0) return 0;
  let mark = null, md = 170;
  for (const o of state.players) {
    if (!active(o) || o.team === p.team || o.isGK) continue;
    const d = D(o, p);
    if (d < md) { md = d; mark = o; }
  }
  if (!mark) return 0;
  // Wide players bend around the outside; central runners bend away from their marker.
  const sideSign = Math.abs(p.base[1]) > 0.5 ? (Math.sign(p.y - P.cy) || 1) : (p.y >= mark.y ? 1 : -1);
  return sideSign * 44 * near;
}

function supportRun(state, p, dt, base, style) {
  const team = p.team;
  const dir = attackDir(team);
  const goalX = oppGoalX(team);
  const ball = state.ball;
  const owner = ball.owner;
  const tgt = formationTarget(state, p);
  let tx = tgt.x, ty = tgt.y;
  const bp = clamp(((ball.x - ownGoalX(team)) * dir) / P.w, 0, 1);
  const group = p.role === 'LST' || p.role === 'RST' ? 'FWD' : (p.role === 'LCM' || p.role === 'RCM' || p.role === 'LM' || p.role === 'RM' ? 'MID' : 'DEF');
  const side = team === 0 ? 1 : -1;
  const manual = !!(p.manualRun && p.manualRun.timer > 0);

  if (manual) {
    // Manual run (RUN / R): a limited sprint into the channel. It bends around
    // the backline, stays onside while the ball is not played, and stops when
    // the timer runs out. Press again to re-trigger it.
    const line = offsideLineX(state, team);
    const seed = Math.abs(p.base[1]) > 0.2 ? Math.sign(p.base[1]) : 1;
    const flankSide = side * seed;
    const lane = flankSide * (group === 'FWD' ? 84 : 112);
    tx = p.x + dir * (group === 'FWD' ? 240 : 190);
    ty = P.cy + lane;
    if (owner && owner.team === team && (line - p.x) * dir > -2) {
      const cap = line - dir * 3;
      tx = dir > 0 ? Math.min(tx, cap) : Math.max(tx, cap);
    }
  } else if (group === 'FWD' && bp > 0.62) {
    // Attack the penalty area: near post and far post runs.
    const near = p.role === 'LST' ? -1 : 1;
    tx = goalX - dir * (60 + (p.role === 'LST' ? 0 : 14));
    ty = P.cy + side * near * 34 + (ball.y < P.cy ? 16 : -16);
  } else if (group === 'MID' && bp > 0.68) {
    const central = p.role === 'LCM' || p.role === 'RCM';
    if (central) {
      tx = goalX - dir * 175;
      ty = P.cy + (p.role === 'LCM' ? -52 : 52) * side;
    } else {
      tx = goalX - dir * 95;
      ty = P.cy + (p.role === 'LM' ? -150 : 150) * side;
    }
  } else if (group === 'DEF' && bp > 0.58) {
    if (p.role === 'LB' || p.role === 'RB') {
      const flankL = p.base[1];
      if (flankL * clamp((ball.y - P.cy) / (P.h / 2), -1, 1) > 0.1 && owner && owner.team === team && Math.abs(ball.x - p.x) < 330) {
        const nx = tx + dir * 90;
        tx = clamp(dir > 0 ? Math.min(nx, ball.x - 30) : Math.max(nx, ball.x + 30), P.x0 + 30, P.x1 - 30);
      }
    }
  }

  // Stay onside while the ball is not ahead of the run. Forwards mistime
  // their run now and then, which gives the occasional real offside.
  if (group !== 'DEF' && owner && owner.team === team) {
    const line = offsideLineX(state, team);
    const ahead = (tx - ball.x) * dir > 2;
    if (group === 'FWD') {
      p.runTimer = (p.runTimer === undefined ? 1 + Math.random() * 2 : p.runTimer) - dt;
      if (p.runTimer <= 0) {
        p.runTimer = 2.2 + Math.random() * 3.2;
        p.mistime = Math.random() < 0.45 ? 14 : 0;
      }
    }
    const allow = group === 'FWD' ? (p.mistime || 0) : 0;
    if (ahead) {
      tx = dir > 0 ? Math.min(tx, line - 2 + allow) : Math.max(tx, line + 2 - allow);
    }
  }

  if (!manual) {
    // Make room for the ball carrier.
    if (owner && owner.team === team) {
      const d = D(owner, p);
      if (d < 74) {
        const a = Math.atan2(p.y - owner.y, p.x - owner.x);
        tx = p.x + Math.cos(a) * 62;
        ty = p.y + Math.sin(a) * 62;
      }
    }
    // Wide players hold the touchline when their team has the ball, to stretch the pitch.
    if (owner && owner.team === team && (p.role === 'LM' || p.role === 'RM' || p.role === 'LB' || p.role === 'RB')) {
      ty += Math.sign(p.base[1]) * 42;
    }
  }

  // Curved attacking runs: bend around the backline / nearest defender near the offside line.
  if (owner && owner.team === team && (group === 'FWD' || group === 'MID' || manual)) {
    ty += curveOffset(state, p, dir);
  }

  let wantSprint = manual || ((group === 'FWD' || group === 'MID') && p.stamina > 0.4 && bp > 0.58);
  let speedMul = manual ? 1 : 0.96;
  // After a manual run ends the player halts his sprint and eases back into shape.
  if (p.runHalt > 0) { wantSprint = false; speedMul = 0.84; }
  tx = clamp(tx, P.x0 + 30, P.x1 - 30);
  ty = clamp(ty, P.y0 + 30, P.y1 - 30);
  steerTo(p, tx, ty, wantSprint, base, dt, { speedMul });
}

function defendTarget(state, p) {
  const tgt = formationTarget(state, p);
  const oppId = state.marks[p.team] ? state.marks[p.team][p.id] : undefined;
  if (oppId === undefined) return tgt;
  const opp = state.players.find((o) => o.id === oppId);
  if (!active(opp)) return tgt;
  const dir = attackDir(p.team);
  const ball = state.ball;
  const gx = opp.x - dir * 24;
  const gy = opp.y + clamp((ball.y - opp.y) * 0.12, -16, 16);
  let tx = gx, ty = gy;
  const dx = tgt.x - tx, dy = tgt.y - ty;
  const dd = Math.hypot(dx, dy);
  if (dd > 115) { tx += dx * (1 - 115 / dd); ty += dy * (1 - 115 / dd); }
  return { x: tx, y: ty };
}

/* ------------------------------------------------------------------ */
/* Goalkeeper                                                          */
/* ------------------------------------------------------------------ */

function updateGk(state, gk, dt) {
  const team = gk.team;
  const dirIn = team === 0 ? 1 : -1;
  const own = ownGoalX(team);
  const profile = profileFor(state, team);
  const ball = state.ball;
  const ratingMod = 1 + (state.teams[team].rating - 4) * 0.012;
  const gkSpeed = TUNE.gkSpeed * (0.85 + profile.gk * 0.3) * ratingMod;
  const mouthTop = P.cy - G.half + 5;
  const mouthBot = P.cy + G.half - 5;

  if (gk.gkHold > 0) {
    gk.gkHold -= dt;
    applyMove(gk, 0, 0, false, 0, dt, { noStamina: true });
    gk.dir = angleLerp(gk.dir, team === 0 ? 0 : Math.PI, Math.min(1, dt * 10));
    if (gk.gkHold <= 0) {
      if (state.phase === 'play') gkDistribute(state, gk);
      else gk.gkHold = 0.2;
    }
    return;
  }

  const dBallGoal = Math.hypot(ball.x - own, ball.y - P.cy) || 1;
  const adv = (ball.x - own) * dirIn;
  // Keeper stands on the line from the ball to the centre of the goal, a little off his line.
  let tx = own + dirIn * 20 + (ball.x - own) * (22 / dBallGoal);
  let ty = P.cy + (ball.y - P.cy) * (26 / dBallGoal);
  ty = clamp(ty, mouthTop, mouthBot);
  let sprint = false;
  let wantDive = 0;

  const shotThreat = !ball.owner && ball.vx * dirIn < -95 && adv > 12 && adv < 560;
  if (shotThreat && !gk.wasThreat) {
    gk.wasThreat = true;
    gk.reactTimer = profile.reaction * 0.62 + 0.04;
  } else if (!shotThreat) {
    gk.wasThreat = false;
    gk.reactTimer = 0;
  }
  if (shotThreat) {
    const tHit = (own - ball.x) / ball.vx;
    if (tHit > 0 && tHit < 1.8) {
      if (gk.reactTimer > 0) {
        // Hold position while reacting: do not drift towards the ball or leave the line.
        gk.reactTimer -= dt;
        tx = gk.x; ty = gk.y;
      } else {
        const yPred = ball.y + ball.vy * tHit;
        const tLand = Math.max(0, tHit - 0.22);
        const zPred = Math.max(0, ball.z + (ball.vz || 0) * tLand - 0.5 * TUNE.gravity * tLand * tLand);
        const onFrame = zPred < G.height + 8;
        ty = clamp(yPred, mouthTop, mouthBot);
        tx = own + dirIn * 15;
        sprint = true;
        wantDive = onFrame && tHit < 1.3 ? Math.min(1, 0.35 + (1 - tHit / 1.35) * 0.9) : 0;
      }
    }
  } else {
    // Claim lofted balls dropping into the box, and sweep loose balls in the area.
    const land = predictBall(ball, 0.25);
    const landAdv = (land.x - own) * dirIn;
    if (!ball.owner && ball.z > 8 && (landAdv < 150 && landAdv > 4) && Math.abs(land.y - P.cy) < 190 && land.t < 1.35) {
      const dLand = Math.hypot(land.x - gk.x, land.y - gk.y);
      if (dLand < 120) {
        tx = clamp(land.x, own + dirIn * 8, own + dirIn * 150);
        ty = clamp(land.y, P.y0 + 30, P.y1 - 30);
        sprint = true;
      }
    }
  }
  const inBox = adv < P.boxDepth - 8 && adv > -30;
  if (!shotThreat && inBox && !(ball.owner && ball.owner.team === team)) {
    const dBall = D(gk, ball);
    if (!ball.owner && ball.z < 22 && dBall < 105) {
      tx = clamp(ball.x, own + dirIn * 8, own + dirIn * 168);
      ty = clamp(ball.y, P.cy - G.half - 60, P.cy + G.half + 60);
      sprint = true;
    } else if (ball.owner && !ball.owner.isGK && dBall < 92) {
      tx = clamp(ball.x - dirIn * 8, own + dirIn * 8, own + dirIn * 150);
      ty = clamp(ball.y, P.cy - G.half - 30, P.cy + G.half + 30);
      sprint = true;
      wantDive = Math.max(wantDive, 0.5);
    }
  }

  const dx = tx - gk.x, dy = ty - gk.y;
  const d = Math.hypot(dx, dy);
  if (d > 2.5) applyMove(gk, dx / d, dy / d, sprint, gkSpeed * 0.95, dt, { noStamina: true });
  else applyMove(gk, 0, 0, false, gkSpeed, dt, { noStamina: true });
  gk.diving = gk.diving + (wantDive - gk.diving) * Math.min(1, dt * 12);
}

/* ------------------------------------------------------------------ */
/* Outfield brain                                                      */
/* ------------------------------------------------------------------ */

export function updateAI(state, p, dt) {
  if (!active(p) || p.sentOff) return;
  if (p.isGK) { updateGk(state, p, dt); return; }
  const team = p.team;
  const profile = profileFor(state, team);
  const style = teamStyle(state, team);
  const ratingMod = 1 + (state.teams[team].rating - 4) * 0.012;
  const base = TUNE.outSpeed * profile.speed * ratingMod;
  const ball = state.ball;
  const owner = ball.owner;

  if (owner === p) { aiCarry(state, p, dt, profile); return; }

  // Receiver of a pass: run onto the ball.
  if (ball.passTo === p && ball.passTeam === team) {
    const target = predictBall(ball, 0.22);
    const sx = owner ? ball.x : target.x;
    const sy = owner ? ball.y : target.y;
    steerTo(p, sx, sy, true, base, dt, { speedMul: 0.96 });
    return;
  }

  const oppHasBall = owner && owner.team !== team && !owner.sentOff;
  // Team-mates of a human player stay passive: they hold shape and mark, but
  // never press or tackle on their own. The user switches, jockeys and times tackles.
  const passive = !state.opts.autoUser && team === state.userTeam;

  if (oppHasBall) {
    const pressing = state.presser[team] === p.id && !(owner.isGK && owner.gkHold > 0) && !passive;
    if (pressing) {
      const lead = profile.reaction * 0.65;
      const tx = owner.x + owner.vx * lead, ty = owner.y + owner.vy * lead;
      const d = D(p, ball);
      const speedMul = d < 70 ? 0.9 : 0.98;
      steerTo(p, tx, ty, true, base, dt, { speedMul });
      p.decideTimer -= dt;
      if (d < 37 && p.tackleCooldown <= 0 && p.decideTimer <= 0) {
        const dot = (p.x - owner.x) * Math.cos(owner.dir) + (p.y - owner.y) * Math.sin(owner.dir);
        const fromBehind = dot < -4;
        const chance = profile.tackle * (0.5 + style.press * 0.45) * (0.4 + profile.reaction * 1.6) * (d < 28 ? 1 : 0.55);
        if (Math.random() < chance && (!fromBehind || d < 19)) {
          startTackle(state, p, Math.atan2(ball.y - p.y, ball.x - p.x));
        }
        p.decideTimer = 0.5 + Math.random() * 0.45;
      }
      return;
    }
    // Hold defensive shape and mark goal-side.
    let tgt = defendTarget(state, p);
    const own = ownGoalX(team);
    const dir = attackDir(team);
    const ballNear = (ball.x - own) * dir < P.w * 0.5;
    const markedOpp = state.marks[team] && state.marks[team][p.id] !== undefined;
    const urgent = ballNear && (p.role === 'LCB' || p.role === 'RCB' || p.role === 'LB' || p.role === 'RB' || markedOpp);
    steerTo(p, tgt.x, tgt.y, urgent && p.stamina > 0.24, base, dt, { speedMul: 0.94 });
    return;
  }

  if (owner && owner.team === team) {
    supportRun(state, p, dt, base, style);
    return;
  }

  // Loose ball. AI team-mates of a human player do not chase it on their own.
  if (state.presser[team] === p.id && !passive) {
    const target = predictBall(ball, 0.2);
    steerTo(p, target.x, target.y, true, base, dt, { speedMul: 0.98 });
    return;
  }
  const tgt = formationTarget(state, p);
  steerTo(p, tgt.x, tgt.y, false, base, dt, { speedMul: 0.9 });
}

/** Nearest active outfield player to a point; used for pressing and auto-switching. */
export function nearestOutfield(state, team, x, y) {
  let best = null, bd = Infinity;
  for (const p of state.players) {
    if (p.team !== team || p.isGK || p.sentOff) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

