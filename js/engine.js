/* Golden Goal — deterministic 11-a-side match engine (no DOM, no timers). */
import {
  PITCH as P, GOAL as G, BALL, TUNE, ROLES, NUMBERS, FORMATION, ROLE_GROUP,
  TEAMS, TEAM_BY_ID, DIFFICULTY,
} from './config.js';
import { clamp, angleLerp, pointSegDist } from './util.js';
import {
  applyMove, attackDir, ownGoalX, oppGoalX, clampToField, kickBall, choosePassTarget,
  passTo, startTackle, formationSpot, parkPlayer, formationTarget,
  teamStyle, penaltySpotX, windUpShot, isOffsidePosition, resetPlayerTransient, crossSpinFor,
} from './actions.js';
import { updateAI, nearestOutfield, updateMarks, aiShoot, aiPenalty, bestAIPass } from './ai.js';

const BR = BALL.r;
const PR = TUNE.playerR;
const SKINS = ['#f4cfa8', '#e2ab7c', '#c68a58', '#99633c', '#6b4528', '#f8dcc0'];
const HAIRS = ['#231811', '#0f0d0c', '#5a3a1e', '#c79a52', '#8b8b8b', '#3a2316'];

export const POSTS = [
  { x: P.x0, y: P.cy - G.half },
  { x: P.x0, y: P.cy + G.half },
  { x: P.x1, y: P.cy - G.half },
  { x: P.x1, y: P.cy + G.half },
];

const active = (p) => p && !p.sentOff;
const activeOf = (state, team) => state.players.filter((p) => p.team === team && !p.sentOff);

function makeStats() {
  return {
    shots: 0, onTarget: 0, saves: 0, passes: 0, passesCompleted: 0, tackles: 0,
    fouls: 0, corners: 0, offsides: 0, yellows: 0, reds: 0, possession: 0,
  };
}

function makePlayers(teamIdx, team) {
  return ROLES.map((role, i) => ({
    id: teamIdx * 11 + i,
    team: teamIdx,
    role,
    group: ROLE_GROUP[role],
    base: FORMATION[role],
    isGK: role === 'GK',
    name: team.roster[i] || `Player ${i + 1}`,
    number: NUMBERS[role],
    x: 0, y: 0, vx: 0, vy: 0,
    dir: teamIdx === 0 ? 0 : Math.PI,
    stamina: 1,
    state: 'idle',
    stateTimer: 0,
    tackleCooldown: 0,
    tackleResolved: false,
    kickLock: 0,
    shootCd: 0,
    burstCooldown: 0,
    decideTimer: Math.random() * 0.3,
    charging: 0,
    throughCharge: 0,
    sprintRamp: 0,
    recoverTimer: 0,
    contactCd: 0,
    openTouchTimer: 0,
    settleTimer: 0,
    pendingShot: null,
    dribbleDist: 12,
    touchTimer: 0,
    touchSide: 0,
    manualRun: null,
    runHalt: 0,
    jockeying: false,
    gkHold: 0,
    diving: 0,
    wasThreat: false,
    reactTimer: 0,
    runTimer: undefined,
    mistime: 0,
    anim: Math.random() * 6,
    sprinting: false,
    sentOff: false,
    fouls: 0,
    cards: { yellow: 0, red: 0 },
    look: {
      skin: SKINS[(teamIdx * 3 + i * 2 + (team.roster[i].charCodeAt(0) % 3)) % SKINS.length],
      hair: HAIRS[(i * 2 + teamIdx * 2 + ((team.roster[i].charCodeAt(1) || 0) % 5)) % HAIRS.length],
      style: (i + teamIdx) % 3,
    },
  }));
}

export function createMatch(options = {}) {
  let home = TEAM_BY_ID[options.homeTeamId] || TEAMS[0];
  let away = TEAM_BY_ID[options.awayTeamId] || TEAMS[1];
  if (home.id === away.id) away = TEAMS.find((t) => t.id !== home.id) || TEAMS[1];
  const difficulty = DIFFICULTY[options.difficulty] ? options.difficulty : 'normal';
  const halfLength = clamp(Number(options.halfLength) || 270, 15, 600);
  const state = {
    opts: {
      homeTeamId: home.id, awayTeamId: away.id, halfLength, difficulty,
      autoUser: !!options.autoUser, mode: options.mode || 'match',
      userTeam: options.userTeam === 1 ? 1 : 0,
    },
    userTeam: options.userTeam === 1 ? 1 : 0,
    teams: [home, away],
    home, away,
    diff: DIFFICULTY[difficulty],
    aiProfiles: [DIFFICULTY.normal, DIFFICULTY[difficulty]],
    players: [],
    ball: {
      x: P.cx, y: P.cy, z: 0, vx: 0, vy: 0, vz: 0, rot: 0, spin: 0,
      owner: null, lastTouch: null, lastTeam: null, passTo: null, passTeam: null,
      passFrom: null, shot: null, offside: null,
    },
    score: [0, 0],
    goals: [],
    bookings: [],
    stats: [makeStats(), makeStats()],
    half: 1,
    halfLength,
    secondsLeft: halfLength,
    overtime: 0,
    phase: 'kickoff',
    phaseTimer: 1.3,
    kickoffTeam: 0,
    nextKickoffTeam: 0,
    userId: null,
    userHold: null,
    userCharge: 0,
    userChargeKind: 'shoot',
    userAiming: false,
    userAim: null,
    switchCd: 0,
    switchHold: 0,
    runCd: 0,
    presser: [null, null],
    marks: [{}, {}],
    restart: null,
    penalty: null,
    throwExempt: -1,
    goalFx: null,
    lastPass: null,
    events: [],
    time: 0,
    result: null,
  };
  state.players = [...makePlayers(0, home), ...makePlayers(1, away)];
  resetKickoff(state, 0);
  return state;
}

/** Match clock in seconds (0:00 – 45:00 in the first half, up to 90:00+). */
export function matchClock(state) {
  const elapsed = (state.half - 1) * state.halfLength + (state.halfLength - Math.max(0, state.secondsLeft));
  return clamp((elapsed / (state.halfLength * 2)) * 90 * 60, 0, 110 * 60);
}

export function matchMinute(state) {
  return clamp(Math.floor(matchClock(state) / 60) + 1, 1, 90);
}

export function getUserPlayer(state) {
  if (state.userId === null || state.userId === undefined) return null;
  return state.players.find((p) => p.id === state.userId) || null;
}

/* ------------------------------------------------------------------ */
/* Kick-off                                                            */
/* ------------------------------------------------------------------ */

export function resetKickoff(state, kickingTeam) {
  const ball = state.ball;
  ball.x = P.cx; ball.y = P.cy; ball.z = 0;
  ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.spin = 0;
  ball.owner = null; ball.passTo = null; ball.passTeam = null; ball.passFrom = null;
  ball.shot = null; ball.offside = null;
  ball.lastTouch = null; ball.lastTeam = kickingTeam;
  state.throwExempt = -1;

  for (const p of state.players) {
    if (p.sentOff) continue;
    p.dir = p.team === 0 ? 0 : Math.PI;
    resetPlayerTransient(p);
    p.state = 'idle'; p.stateTimer = 0;
    p.tackleCooldown = 0; p.shootCd = 0; p.burstCooldown = 0;
    p.decideTimer = 0.4 + Math.random() * 0.35;
    if (p.isGK) {
      const sp = formationSpot(p.team, [0.04, 0]);
      p.x = sp.x; p.y = sp.y;
    } else {
      let t0 = p.group === 'FWD' ? 0.4 : p.group === 'MID' ? Math.min(0.36, p.base[0] * 0.8) : clamp(p.base[0] * 0.72, 0.08, 0.36);
      const sp = formationSpot(p.team, [t0, p.base[1]]);
      p.x = sp.x; p.y = sp.y;
    }
    clampToField(p);
  }

  // Kicker: an active striker, or the nearest active outfield player.
  let kicker = state.players.find((p) => active(p) && p.team === kickingTeam && p.role === 'RST')
    || state.players.find((p) => active(p) && p.team === kickingTeam && p.group === 'FWD');
  if (!kicker) kicker = nearestOutfield(state, kickingTeam, P.cx, P.cy);
  if (kicker) {
    const dir = attackDir(kickingTeam);
    kicker.x = P.cx - dir * 16; kicker.y = P.cy;
    kicker.dir = kickingTeam === 0 ? 0 : Math.PI;
    ball.owner = kicker; ball.lastTouch = kicker; ball.lastTeam = kickingTeam;
  }
  // Teammates and opponents outside the centre circle for the other striker.
  for (const p of state.players) {
    if (!active(p) || p === kicker || p.isGK) continue;
    if (p.group === 'FWD') {
      const off = p.team === kickingTeam ? 0.43 : 0.39;
      const sp = formationSpot(p.team, [off, p.base[1] * 1.15]);
      p.x = sp.x; p.y = sp.y;
      clampToField(p);
    }
  }

  state.phase = 'kickoff';
  state.phaseTimer = 1.3;
  state.kickoffTeam = kickingTeam;
  state.overtime = 0;
  state.restart = null;
  state.penalty = null;
  state.userHold = null;
  stopCharge(state);
  state.switchCd = 0;
  state.switchHold = 0;
  state.runCd = 0;
  state.presser = [null, null];
  state.marks = [{}, {}];
  state.lastPass = null;

  const ut = state.userTeam || 0;
  if (kickingTeam === ut && kicker) {
    state.userId = kicker.id;
  } else {
    const near = nearestOutfield(state, ut, ball.x, ball.y);
    state.userId = near ? near.id : kicker && kicker.team === ut ? kicker.id : null;
  }
  state.events.push({ type: 'kickoff', team: kickingTeam });
}

/* ------------------------------------------------------------------ */
/* User control                                                        */
/* ------------------------------------------------------------------ */

/** Cancel any charged kick (shot or through ball) and clear the HUD power meter. */
function stopCharge(state, u = null) {
  if (u) { u.charging = 0; u.throughCharge = 0; }
  state.userCharge = 0;
  state.userChargeKind = 'shoot';
  state.userAiming = false;
  state.userAim = null;
}

function setUser(state, p) {
  if (!p || state.userId === p.id) return;
  const old = getUserPlayer(state);
  if (old) old.jockeying = false;
  stopCharge(state, old);
  state.userId = p.id;
}

function cycleUser(state) {
  const ball = state.ball;
  const list = state.players
    .filter((p) => p.team === state.userTeam && !p.isGK && !p.sentOff && p.state !== 'stunned')
    .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
  if (list.length === 0) return;
  const idx = list.findIndex((p) => p.id === state.userId);
  setUser(state, list[(idx + 1) % list.length]);
  state.userHold = null;
  // Keep the defender the player picked for a moment instead of snapping back to the nearest one.
  state.switchHold = 1.6;
}

/** Mouse aim: the pitch point under the pointer, when the mouse is the active pointing device. */
function mouseAim(input) {
  const m = input && input.aim;
  if (!m) return null;
  const x = Number(m.x), y = Number(m.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y };
}

/** Direction from the player to the mouse aim point, or null when there is no usable mouse aim. */
function aimDir(u, input, minLen = 12) {
  const aim = mouseAim(input);
  if (!aim) return null;
  const dx = aim.x - u.x, dy = aim.y - u.y;
  if (Math.hypot(dx, dy) < minLen) return null;
  return { x: dx, y: dy, ang: Math.atan2(dy, dx) };
}

function aimYFor(u, input) {
  const half = G.half;
  const aim = mouseAim(input);
  if (aim) {
    // Mouse shot: where the line from the player to the pointer crosses the goal line.
    const goalX = oppGoalX(u.team);
    const dx = goalX - u.x;
    const cx = aim.x - u.x;
    const limit = half + 60;
    const ty = Math.abs(cx) > 14 && dx * cx > 0 ? u.y + ((aim.y - u.y) * dx) / cx : aim.y;
    return P.cy + clamp(ty - P.cy, -limit, limit);
  }
  const ay = input ? input.ay || 0 : 0;
  return P.cy + clamp((u.y - P.cy) * 0.28 + ay * 70, -(half - 10), half - 10);
}

function userShoot(state, u, charge, input, opts = {}) {
  const team = state.userTeam;
  const dir = attackDir(team);
  const goalX = oppGoalX(team);
  const aimY = aimYFor(u, input);
  const power = 0.34 + 0.66 * clamp(charge, 0, 1);
  const speed = TUNE.shotSpeed * (0.74 + power * 0.51);
  const dist = Math.hypot(goalX - u.x, aimY - u.y);
  const loft = 10 + power * 24;
  const err = Math.hypot(u.vx, u.vy) > 100 ? 7 : 2;
  const ty = aimY + (Math.random() - 0.5) * 2 * err;
  const onTarget = Math.abs(ty - P.cy) < G.half - 2;
  const shotSpeed = speed * (dist > 520 ? 1.04 : 1);
  const spin = clamp((u.vy || 0) / 150, -1, 1) * 0.45;
  state.throwExempt = -1;
  if (opts.instant) {
    kickBall(state, u, { x: goalX + dir * 8, y: ty, speed: shotSpeed, kind: 'shot', onTarget, loft, spin });
    state.stats[team].shots++;
    if (onTarget) state.stats[team].onTarget++;
    return;
  }
  // Wind-up: the strike comes after a short backswing, so the shooter needs a split second of space.
  const windup = TUNE.windupMin + (TUNE.windupMax - TUNE.windupMin) * clamp(charge, 0, 1);
  windUpShot(state, u, { ty, speed: shotSpeed, loft, onTarget, windup, spin });
}

function userPass(state, u, input) {
  const aim = aimDir(u, input);
  let aimX, aimY;
  if (aim) {
    aimX = aim.x; aimY = aim.y;
  } else {
    const mag = Math.hypot(input.ax || 0, input.ay || 0);
    aimX = mag > 0.35 ? input.ax : Math.cos(u.dir);
    aimY = mag > 0.35 ? input.ay : Math.sin(u.dir);
  }
  const target = choosePassTarget(state, u, aimX, aimY);
  if (target) {
    passTo(state, u, target, 0, { lead: 0.58, noOffside: state.throwExempt === u.team });
    state.throwExempt = -1;
    setUser(state, target);
    state.userHold = { id: target.id, timer: 2.2 };
  } else {
    const l = Math.hypot(aimX, aimY) || 1;
    const tx = clamp(u.x + (aimX / l) * 300, P.x0 + 24, P.x1 - 24);
    const ty = clamp(u.y + (aimY / l) * 300, P.y0 + 24, P.y1 - 24);
    kickBall(state, u, { x: tx, y: ty, speed: 380, kind: 'pass' });
    state.throwExempt = -1;
  }
}

function userBurst(state, u, input) {
  if (u.burstCooldown > 0 || u.stamina < 0.22) return;
  u.burstCooldown = 1.9;
  u.stamina = Math.max(0.1, u.stamina - 0.05);
  let ang = u.dir;
  const aim = aimDir(u, input);
  if (aim) ang = aim.ang;
  else if (Math.hypot(input.ax || 0, input.ay || 0) > 0.2) ang = Math.atan2(input.ay, input.ax);
  const cur = Math.hypot(u.vx, u.vy);
  const want = Math.min(TUNE.burstSpeed, Math.max(cur + 45, TUNE.burstSpeed * 0.9));
  u.vx = Math.cos(ang) * want;
  u.vy = Math.sin(ang) * want;
  u.dir = ang;
  u.sprintRamp = Math.max(u.sprintRamp || 0, 0.75);
  u.sprinting = true;
  state.events.push({ type: 'burst', x: u.x, y: u.y });
}

/**
 * Manual through ball: hold to weight the pass, then release to play it into
 * space along the stick. There is no auto-correction: the ball goes where the
 * player aims. A team-mate is only credited as the receiver when he is close
 * to the point the player aimed at.
 */
function userThrough(state, u, charge, input) {
  const aim = aimDir(u, input, 8);
  const mag = Math.hypot(input.ax || 0, input.ay || 0);
  const ang = aim ? aim.ang : mag > 0.3 ? Math.atan2(input.ay, input.ax) : u.dir;
  const nx = Math.cos(ang), ny = Math.sin(ang);
  const power = clamp(charge, 0.05, 1);
  const dist = 130 + power * 330; // about 11 m to 40 m
  const tx = clamp(u.x + nx * dist, P.x0 + 18, P.x1 - 18);
  const ty = clamp(u.y + ny * dist, P.y0 + 18, P.y1 - 18);
  const speed = clamp(190 + power * 230, 200, TUNE.passSpeed);
  kickBall(state, u, { x: tx, y: ty, speed, kind: 'pass', spin: (ny >= 0 ? -1 : 1) * 0.22 * power });
  const ball = state.ball;
  state.stats[u.team].passes++;
  // A team-mate is only credited as the receiver when he is close (about 10 m) to the aim point.
  let target = null, bestD = 120;
  for (const t of state.players) {
    if (t.sentOff || t.team !== u.team || t === u || t.isGK) continue;
    const d = Math.hypot(t.x + t.vx * 0.25 - tx, t.y + t.vy * 0.25 - ty);
    if (d < bestD) { bestD = d; target = t; }
  }
  if (target) {
    ball.passTo = target;
    ball.passTeam = u.team;
    ball.passFrom = u.id;
    if (isOffsidePosition(state, u.team, target, u.x)) {
      ball.offside = { team: u.team, playerId: target.id };
    }
  }
  state.throwExempt = -1;
  state.userHold = null;
}

/** Ask a team-mate to make a run. The run lasts a limited time, then he halts. */
function userRun(state, u) {
  const owner = state.ball.owner;
  if (state.runCd > 0 || !owner || owner.team !== state.userTeam) return;
  state.runCd = 0.35;
  const dir = attackDir(state.userTeam);
  let best = null, bs = -Infinity;
  for (const p of state.players) {
    if (p.sentOff || p.team !== state.userTeam || p === u || p.isGK) continue;
    let s = p.group === 'FWD' ? 120 : p.group === 'MID' ? 70 : 20;
    s += ((p.x - P.cx) * dir) / 40; // prefer players already higher up the pitch
    s -= Math.hypot(p.x - state.ball.x, p.y - state.ball.y) / 14;
    if (p.manualRun && p.manualRun.timer > 0) s += 35; // pressing again re-triggers the same runner
    if (s > bs) { bs = s; best = p; }
  }
  if (!best) return;
  for (const p of state.players) if (p.manualRun && p !== best) p.manualRun = null; // one run at a time
  best.manualRun = { timer: TUNE.runTriggerTime };
  best.runHalt = 0;
  state.events.push({ type: 'run', team: state.userTeam, playerId: best.id, name: best.name, x: best.x, y: best.y });
}

function userSlide(state, u, input) {
  const ball = state.ball;
  let ang = u.dir;
  const dBall = Math.hypot(ball.x - u.x, ball.y - u.y);
  const aim = aimDir(u, input);
  if (dBall < 120) ang = Math.atan2(ball.y - u.y, ball.x - u.x);
  else if (aim) ang = aim.ang;
  else if (Math.hypot(input.ax || 0, input.ay || 0) > 0.2) ang = Math.atan2(input.ay, input.ax);
  startTackle(state, u, ang);
}

function resolveControl(state) {
  if (state.opts.autoUser) return;
  const ut = state.userTeam;
  const ball = state.ball;
  const owner = ball.owner;
  const outfield = state.players.filter((p) => p.team === ut && !p.isGK && !p.sentOff);
  const cur = getUserPlayer(state);

  if (owner && owner.team === ut && !owner.isGK && !owner.sentOff) {
    setUser(state, owner);
    state.userHold = null;
    return;
  }
  if (owner && owner.team === ut && owner.isGK) {
    // The AI keeper has the ball; the user keeps an outfield player.
    if (state.userHold) {
      const held = state.players.find((p) => p.id === state.userHold.id);
      if (held && active(held)) return;
      state.userHold = null;
    }
    if (cur && active(cur) && !cur.isGK) return;
    const near = nearestOutfield(state, ut, ball.x, ball.y);
    if (near) setUser(state, near);
    return;
  }
  if (state.userHold) {
    const held = state.players.find((p) => p.id === state.userHold.id);
    if (held && active(held) && (owner === null || owner === held)) return;
    state.userHold = null;
  }
  if (cur && active(cur) && cur.state === 'tackle') return;

  let best = null, bd = Infinity;
  for (const p of outfield) {
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bd) { bd = d; best = p; }
  }
  if (!best) return;
  if (!cur || cur.isGK || cur.sentOff) { setUser(state, best); return; }
  const cd = Math.hypot(cur.x - ball.x, cur.y - ball.y);
  // Switch less eagerly on defence, and keep the defender the player picked with Q for a moment.
  const hy = owner ? 60 : 44;
  if (best !== cur && bd + hy < cd && !(state.switchHold > 0)) setUser(state, best);
}

function handleUserActions(state, input, dt) {
  if (state.opts.autoUser) return;
  let u = getUserPlayer(state);
  if (!u || u.sentOff) return;
  const owner = state.ball.owner;

  if (input.switch && state.switchCd <= 0 && !(owner && owner.team === state.userTeam)) {
    cycleUser(state);
    state.switchCd = 0.4;
    u = getUserPlayer(state);
    if (!u) return;
  }
  // Team-mate run trigger: works on and off the ball while the team has possession.
  if (input.run && owner && owner.team === state.userTeam) userRun(state, u);

  if (owner === u) {
    const aim = { x: oppGoalX(state.userTeam), y: aimYFor(u, input) };
    state.userAim = aim;
    if (u.settleTimer > 0 || u.state === 'windup') {
      // The ball is not ready for a new kick: it is still settling after a first touch, or a shot is winding up.
      stopCharge(state, u);
      return;
    }
    // Through ball: hold to set the weight, release to play it into space along the stick.
    if (input.throughDown) {
      u.throughCharge = Math.min(1, (u.throughCharge || 0) + dt / 0.8);
      u.charging = 0;
    } else if (u.throughCharge > 0) {
      const c = u.throughCharge;
      stopCharge(state, u);
      userThrough(state, u, c, input);
      return;
    }
    if (input.pass) {
      // A pass cancels a charged shot or through ball instead of being dropped on the same frame.
      stopCharge(state, u);
      userPass(state, u, input);
      return;
    }
    if (input.shootDown) {
      u.throughCharge = 0;
      u.charging = Math.min(1, (u.charging || 0) + dt / 0.85);
    } else if (u.charging > 0) {
      const c = u.charging;
      stopCharge(state, u);
      userShoot(state, u, c, input);
      return;
    }
    if (input.tackle) userBurst(state, u, input);
  } else {
    stopCharge(state, u);
    if (input.tackle) userSlide(state, u, input);
  }
  if (u.throughCharge > 0) {
    state.userCharge = u.throughCharge;
    state.userChargeKind = 'through';
    state.userAiming = true;
  } else if (u.charging > 0) {
    state.userCharge = u.charging;
    state.userChargeKind = 'shoot';
    state.userAiming = true;
  } else {
    state.userCharge = 0;
    state.userChargeKind = 'shoot';
    state.userAiming = false;
  }
}

function userMove(state, u, input, dt) {
  const mag = Math.hypot(input.ax || 0, input.ay || 0);
  const holding = state.ball.owner === u;
  const base = TUNE.outSpeed * (holding ? TUNE.ballCarryMul : 1);
  let sprint = !!input.sprint;
  let speedMul = 1;
  if (u.charging > 0 || u.throughCharge > 0) { speedMul = 0.5; sprint = false; }
  // Jockey: facing the ball carrier without sprinting gives a balanced, slower stance.
  const carrier = state.ball.owner;
  const oppBall = !!(carrier && carrier.team !== state.userTeam && !carrier.sentOff);
  const nearBall = oppBall && Math.hypot(state.ball.x - u.x, state.ball.y - u.y) < 135;
  u.jockeying = !!(oppBall && nearBall && !sprint && !holding && !(u.charging > 0));
  if (u.jockeying) speedMul *= 0.82;
  if (mag > 0.05) {
    const ax = input.ax / mag, ay = input.ay / mag;
    if (u.jockeying) {
      const face = Math.atan2(state.ball.y - u.y, state.ball.x - u.x);
      applyMove(u, ax, ay, sprint, base, dt, { speedMul, face });
    } else {
      applyMove(u, ax, ay, sprint, base, dt, { speedMul });
    }
  } else {
    applyMove(u, 0, 0, false, base, dt, { speedMul: 1 });
  }
  if (u.charging > 0 && state.userAim) {
    const target = Math.atan2(state.userAim.y - u.y, oppGoalX(u.team) - attackDir(u.team) * 4 - u.x);
    u.dir = angleLerp(u.dir, target, Math.min(1, dt * 8));
  }
}

/* ------------------------------------------------------------------ */
/* Physics helpers                                                     */
/* ------------------------------------------------------------------ */

function separatePlayers(state) {
  const players = state.players.filter(active);
  const minD = PR * 2 + 1;
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i], b = players[j];
      let dx = b.x - a.x, dy = b.y - a.y;
      let d = Math.hypot(dx, dy);
      if (d >= minD) continue;
      if (d < 0.001) { dx = (i % 2 ? 1 : -1); dy = 0.5; d = Math.hypot(dx, dy); }
      const nx = dx / d, ny = dy / d;
      const push = (minD - d) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
    }
  }
}

/**
 * Shoulder-to-shoulder contact. A ball carrier who is moving rides a nudge from
 * a defender who is beside or behind him (an off-balance dribble) and keeps
 * the ball; the poorly placed defender loses stride and needs time to recover.
 */
function dribbleContacts(state) {
  const ball = state.ball;
  const owner = ball.owner;
  if (!owner || owner.isGK || owner.sentOff) return;
  const oSpeed = Math.hypot(owner.vx, owner.vy);
  if (oSpeed < 35) return;
  const ux = owner.vx / oSpeed, uy = owner.vy / oSpeed;
  for (const d of state.players) {
    if (!active(d) || d.team === owner.team || d.isGK) continue;
    const dx = d.x - owner.x, dy = d.y - owner.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist > PR * 2 + 3) continue;
    // Positive = defender is in front of the carrier (in his path); below 0.2 = beside or behind.
    const along = (dx * ux + dy * uy) / dist;
    if (along < 0.2 && d.recoverTimer <= 0.02 && d.contactCd <= 0) {
      d.recoverTimer = 0.45;
      d.contactCd = 1.1;
      d.vx *= 0.45; d.vy *= 0.45;
      owner.vx *= 0.94; owner.vy *= 0.94;
      state.events.push({ type: 'shoulder', team: owner.team, x: d.x, y: d.y, quiet: true });
    }
  }
}

/**
 * A sprint touch leaves the ball ahead of the carrier for a moment. An opponent
 * who is close to the ball in that window can poke it away: sprint dribbling
 * in traffic is a risk, while jogging keeps the ball safe.
 */
function challengeOpenTouch(state) {
  const ball = state.ball;
  const owner = ball.owner;
  if (!owner || owner.isGK || owner.sentOff || !(owner.openTouchTimer > 0)) return;
  const oSpeed = Math.hypot(owner.vx, owner.vy);
  const ux = oSpeed > 1 ? owner.vx / oSpeed : Math.cos(owner.dir);
  const uy = oSpeed > 1 ? owner.vy / oSpeed : Math.sin(owner.dir);
  for (const d of state.players) {
    if (!active(d) || d.team === owner.team || d.isGK) continue;
    if (d.contactCd > 0 || d.state !== 'idle') continue;
    if (Math.hypot(ball.x - d.x, ball.y - d.y) > PR + BR + 5) continue;
    // A defender in front of the ball is better placed to poke it than one beside or behind.
    const dx = d.x - owner.x, dy = d.y - owner.y;
    const ddist = Math.hypot(dx, dy) || 1;
    const along = (dx * ux + dy * uy) / ddist;
    d.contactCd = 0.8;
    if (Math.random() < (along > 0.3 ? TUNE.pokeChance : TUNE.pokeChanceSide)) {
      const ang = Math.atan2(ball.y - d.y, ball.x - d.x) + (Math.random() - 0.5) * 0.8;
      const sp = 120 + oSpeed * 0.5;
      ball.owner = null;
      ball.passTo = null; ball.passTeam = null; ball.passFrom = null;
      ball.shot = null; ball.offside = null; ball.spin = 0;
      ball.lastTouch = d; ball.lastTeam = d.team;
      ball.vx = Math.cos(ang) * sp; ball.vy = Math.sin(ang) * sp;
      ball.z = 0; ball.vz = 0;
      owner.kickLock = Math.max(owner.kickLock, 0.24);
      owner.openTouchTimer = 0;
      d.kickLock = Math.max(d.kickLock, 0.12);
      state.lastPass = null;
      state.userHold = null;
      state.events.push({ type: 'poke', x: ball.x, y: ball.y, team: d.team });
      return;
    }
  }
}

/** Run the shot wind-up to its end and take the kick. */
function finishWindup(state, p) {
  const shot = p.pendingShot;
  p.pendingShot = null;
  p.state = 'idle';
  p.stateTimer = 0;
  p.charging = 0;
  if (!shot || state.ball.owner !== p || state.phase !== 'play') return;
  kickBall(state, p, {
    x: shot.tx, y: shot.ty, speed: shot.speed, kind: 'shot', onTarget: shot.onTarget, loft: shot.loft, spin: shot.spin,
  });
  state.stats[p.team].shots++;
  if (shot.onTarget) state.stats[p.team].onTarget++;
  state.throwExempt = -1;
}

function clearBall(state) {
  const ball = state.ball;
  ball.owner = null; ball.passTo = null; ball.passTeam = null; ball.passFrom = null;
  ball.shot = null; ball.offside = null;
  ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.z = 0; ball.spin = 0;
  stopCharge(state);
  state.lastPass = null;
}

/* ------------------------------------------------------------------ */
/* Fouls, cards and sendings-off                                        */
/* ------------------------------------------------------------------ */

function sendOff(state, p, x, y, reason) {
  if (p.sentOff) return;
  p.sentOff = true;
  p.cards.red = 1;
  p.state = 'idle';
  p.stateTimer = 0;
  resetPlayerTransient(p);
  state.stats[p.team].reds++;
  const minute = matchMinute(state);
  state.events.push({ type: 'card', card: 'red', team: p.team, player: p.name, x, y, minute, reason });
  state.bookings.push({ team: p.team, player: p.name, card: 'red', minute, reason });
  if (state.userId === p.id) {
    const near = nearestOutfield(state, p.team, state.ball.x, state.ball.y);
    if (near) setUser(state, near);
  }
}

function bookPlayer(state, p, card, x, y, reason) {
  const minute = matchMinute(state);
  if (card === 'red') {
    sendOff(state, p, x, y, reason || 'serious foul play');
    return;
  }
  p.cards.yellow++;
  state.stats[p.team].yellows++;
  state.events.push({ type: 'card', card: 'yellow', team: p.team, player: p.name, x, y, minute });
  state.bookings.push({ team: p.team, player: p.name, card: 'yellow', minute });
  if (p.cards.yellow >= 2) sendOff(state, p, x, y, 'second yellow');
}

function commitFoul(state, offender, victim, fx, fy, info = {}) {
  if (state.phase !== 'play') return;
  fx = clamp(fx, P.x0 + 16, P.x1 - 16);
  fy = clamp(fy, P.y0 + 16, P.y1 - 16);
  state.stats[offender.team].fouls++;
  offender.fouls++;
  offender.state = 'idle'; offender.stateTimer = 0;
  offender.vx *= 0.2; offender.vy *= 0.2; offender.charging = 0; offender.pendingShot = null; offender.jockeying = false;
  if (victim && active(victim) && !victim.isGK) {
    victim.state = 'stunned'; victim.stateTimer = 0.55;
    victim.vx *= 0.3; victim.vy *= 0.3;
    victim.charging = 0; victim.throughCharge = 0; victim.pendingShot = null; victim.jockeying = false;
  }
  clearBall(state);
  state.ball.x = fx; state.ball.y = fy;

  const own = ownGoalX(offender.team);
  const dirIn = offender.team === 0 ? 1 : -1;
  const rel = (fx - own) * dirIn;
  const inBox = rel > 0 && rel < P.boxDepth && Math.abs(fy - P.cy) < P.boxHalf;

  // Denying an obvious goal-scoring opportunity outside the box.
  const atkDir = attackDir(victim.team);
  const goalX = oppGoalX(victim.team);
  const distGoal = Math.hypot(goalX - victim.x, P.cy - victim.y);
  const central = Math.abs(victim.y - P.cy) < 190;
  let closer = 0;
  for (const o of activeOf(state, offender.team)) {
    if ((goalX - o.x) * atkDir < (goalX - victim.x) * atkDir - 6) closer++;
  }
  const clearOnGoal = ((victim.x - P.cx) * atkDir > -50) && distGoal < 270 && central && closer < 2;

  let card = null;
  if (clearOnGoal && !inBox && info.fromBehind) card = 'red';
  else {
    const reckless = !!info.fromBehind || (info.ballD || 0) > 42;
    const pYellow = info.fromBehind ? 0.42 : 0.12;
    if (reckless && Math.random() < pYellow) card = 'yellow';
  }

  state.events.push({ type: 'foul', team: offender.team, victim: victim.name, x: fx, y: fy, inBox, minute: matchMinute(state) });
  if (card === 'red') bookPlayer(state, offender, 'red', fx, fy, clearOnGoal && !inBox ? 'denying a goal-scoring opportunity' : 'serious foul play');
  else if (card === 'yellow') bookPlayer(state, offender, 'yellow', fx, fy);

  if (inBox) {
    startPenalty(state, victim.team, penaltySpotX(victim.team));
  } else {
    startRestart(state, 'freekick', victim.team, fx, fy, { reason: 'foul' });
  }
}

function tackleChecks(state) {
  if (state.phase !== 'play') return;
  const ball = state.ball;
  for (const p of state.players) {
    if (!active(p) || p.state !== 'tackle' || p.tackleResolved) continue;
    const owner = ball.owner;

    // 1. Contact with the player in possession.
    if (owner && owner !== p && owner.team !== p.team && active(owner) && !(owner.isGK && owner.gkHold > 0)) {
      if (Math.hypot(owner.x - p.x, owner.y - p.y) < PR * 2 + 2) {
        p.tackleResolved = true;
        const dot = (p.x - owner.x) * Math.cos(owner.dir) + (p.y - owner.y) * Math.sin(owner.dir);
        const ballD = Math.hypot(ball.x - p.x, ball.y - p.y);
        const fromBehind = dot < -2;
        const reachable = ballD < PR + BR + 9;
        if (!fromBehind && reachable) {
          ball.owner = null;
          ball.passTo = null; ball.passTeam = null; ball.offside = null; ball.shot = null;
          owner.state = 'stunned'; owner.stateTimer = 0.45; owner.charging = 0;
          owner.pendingShot = null; owner.throughCharge = 0; owner.jockeying = false;
          owner.vx *= 0.25; owner.vy *= 0.25;
          ball.lastTouch = p; ball.lastTeam = p.team;
          ball.x = clamp(p.x + Math.cos(p.dir) * 18, P.x0 + BR, P.x1 - BR);
          ball.y = clamp(p.y + Math.sin(p.dir) * 18, P.y0 + BR, P.y1 - BR);
          ball.z = 0; ball.vz = 0;
          ball.vx = Math.cos(p.dir) * 185;
          ball.vy = Math.sin(p.dir) * 185;
          p.stateTimer = Math.min(p.stateTimer, 0.06);
          state.stats[p.team].tackles++;
          state.lastPass = null;
          state.throwExempt = -1;
          state.events.push({ type: 'tackle', x: (p.x + owner.x) / 2, y: (p.y + owner.y) / 2, team: p.team });
          if (!state.opts.autoUser) {
            if (p.team === state.userTeam) { setUser(state, p); state.userHold = null; }
            else if (owner.team === state.userTeam) state.userHold = null;
          }
        } else {
          commitFoul(state, p, owner, owner.x, owner.y, { fromBehind, ballD });
          return;
        }
      }
    }
    if (p.tackleResolved) continue;

    // 2. Sliding through an opponent without the ball.
    for (const o of state.players) {
      if (!active(o) || o === p || o.team === p.team) continue;
      if (Math.hypot(o.x - p.x, o.y - p.y) < PR * 2 + 1.5) {
        const ballD = Math.hypot(ball.x - p.x, ball.y - p.y);
        if (ballD > PR + BR + 14 || (o.isGK && o.gkHold > 0)) {
          p.tackleResolved = true;
          commitFoul(state, p, o, o.x, o.y, { fromBehind: false, ballD });
          return;
        }
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* Restarts and set pieces                                             */
/* ------------------------------------------------------------------ */

function resetAllForSetPiece(state, takerTeam) {
  const ball = state.ball;
  ball.owner = { team: takerTeam };
  for (const p of state.players) {
    if (!active(p)) continue;
    parkPlayer(p, p.x, p.y, p.team === 0 ? 0 : Math.PI);
    if (p.isGK) {
      const sp = formationSpot(p.team, [0.04, 0]);
      parkPlayer(p, sp.x, sp.y, p.team === 0 ? 0 : Math.PI);
    } else {
      const tgt = formationTarget(state, p);
      parkPlayer(p, tgt.x, tgt.y, p.team === 0 ? 0 : Math.PI);
    }
  }
  ball.owner = null;
}

function setupRestartPositions(state) {
  const r = state.restart;
  const ball = state.ball;
  const taker = state.players.find((p) => p.id === r.takerId && active(p));
  const dirA = attackDir(r.team);
  if (r.type === 'goalkick') {
    r.x = ownGoalX(r.team) + dirA * P.sixDepth;
    r.y = P.cy - 26;
  }
  ball.x = r.x; ball.y = r.y;
  resetAllForSetPiece(state, r.team);
  if (!taker) return;

  if (r.type === 'throw') {
    const top = r.y <= P.cy;
    const bx = clamp(r.x, P.x0 + 26, P.x1 - 26);
    const by = top ? P.y0 : P.y1;
    r.x = bx; r.y = by;
    ball.x = bx; ball.y = top ? P.y0 + 2 : P.y1 - 2;
    parkPlayer(taker, bx, top ? P.y0 + 18 : P.y1 - 18, top ? Math.PI / 2 : -Math.PI / 2);
    for (const p of state.players) {
      if (!active(p) || p === taker || p.isGK) continue;
      const dx = p.x - bx, dy = p.y - by;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 62) parkPlayer(p, bx + (dx / d) * 70, by + (dy / d) * 70, p.dir);
    }
    // Offer a short option inside the pitch.
    const mate = state.players
      .filter((p) => active(p) && p !== taker && p.team === r.team && !p.isGK)
      .sort((a, b) => Math.hypot(a.x - bx, a.y - by) - Math.hypot(b.x - bx, b.y - by))[0];
    if (mate) parkPlayer(mate, bx + dirA * 26, top ? by + 74 : by - 74, dirA > 0 ? 0 : Math.PI);
    return;
  }

  if (r.type === 'corner') {
    const left = r.x <= P.cx;
    const top = r.y <= P.cy;
    const gx = left ? P.x0 : P.x1;
    const gy = top ? P.y0 : P.y1;
    const bxIn = left ? 1 : -1, byIn = top ? 1 : -1;
    r.x = gx; r.y = gy;
    ball.x = gx + bxIn * 3; ball.y = gy + byIn * 3;
    parkPlayer(taker, gx + bxIn * 22, gy + byIn * 22, Math.atan2(-byIn, -bxIn));
    const goalX = oppGoalX(r.team);
    const adir = attackDir(r.team);
    const near = top ? -22 : 22;
    const far = top ? 34 : -34;
    for (const p of state.players) {
      if (!active(p) || p === taker || p.isGK) continue;
      if (p.team === r.team) {
        switch (p.role) {
          case 'LST': parkPlayer(p, goalX - adir * 44, P.cy + near, dirA > 0 ? 0 : Math.PI); break;
          case 'RST': parkPlayer(p, goalX - adir * 56, P.cy + far, dirA > 0 ? 0 : Math.PI); break;
          case 'LCM': parkPlayer(p, goalX - adir * 152, P.cy - 44, dirA > 0 ? 0 : Math.PI); break;
          case 'RCM': parkPlayer(p, goalX - adir * 152, P.cy + 44, dirA > 0 ? 0 : Math.PI); break;
          case 'LM': parkPlayer(p, goalX - adir * 92, P.cy + near * 2.5, dirA > 0 ? 0 : Math.PI); break;
          case 'RM': parkPlayer(p, goalX - adir * 92, P.cy + far * 2.5, dirA > 0 ? 0 : Math.PI); break;
          default: parkPlayer(p, goalX - adir * 340, p.y, dirA > 0 ? 0 : Math.PI); break;
        }
      } else {
        switch (p.role) {
          case 'LCB': parkPlayer(p, goalX - adir * 20, P.cy - 22, -dirA > 0 ? 0 : Math.PI); break;
          case 'RCB': parkPlayer(p, goalX - adir * 20, P.cy + 22, -dirA > 0 ? 0 : Math.PI); break;
          case 'LB': parkPlayer(p, goalX - adir * 32, P.cy + near, -dirA > 0 ? 0 : Math.PI); break;
          case 'RB': parkPlayer(p, goalX - adir * 32, P.cy + far, -dirA > 0 ? 0 : Math.PI); break;
          case 'LCM': parkPlayer(p, goalX - adir * 62, P.cy - 28, -dirA > 0 ? 0 : Math.PI); break;
          case 'RCM': parkPlayer(p, goalX - adir * 62, P.cy + 28, -dirA > 0 ? 0 : Math.PI); break;
          case 'LM': parkPlayer(p, goalX - adir * 150, P.cy - 72, -dirA > 0 ? 0 : Math.PI); break;
          case 'RM': parkPlayer(p, goalX - adir * 150, P.cy + 72, -dirA > 0 ? 0 : Math.PI); break;
          default: parkPlayer(p, goalX - adir * 280, P.cy + (p.role === 'LST' ? -42 : 42), -dirA > 0 ? 0 : Math.PI); break;
        }
      }
    }
    const gk = activeOf(state, 1 - r.team).find((p) => p.isGK);
    if (gk) parkPlayer(gk, goalX - adir * 4, P.cy, r.team === 0 ? Math.PI : 0);
    return;
  }

  if (r.type === 'goalkick') {
    const own = ownGoalX(r.team);
    const bx = own + dirA * P.sixDepth;
    const by = P.cy - 26;
    r.x = bx; r.y = by;
    ball.x = bx; ball.y = by;
    parkPlayer(taker, bx - dirA * 14, by, dirA > 0 ? 0 : Math.PI);
    for (const p of state.players) {
      if (!active(p) || p.team === r.team || p.isGK) continue;
      const rel = (p.x - own) * dirA;
      if (rel < P.boxDepth + 26) {
        parkPlayer(p, own + dirA * (P.boxDepth + 36 + (p.group === 'FWD' ? 40 : 10)), p.y, -dirA > 0 ? 0 : Math.PI);
      }
    }
    return;
  }

  if (r.type === 'freekick') {
    const fx = clamp(r.x, P.x0 + 20, P.x1 - 22);
    const fy = clamp(r.y, P.y0 + 20, P.y1 - 20);
    r.x = fx; r.y = fy;
    ball.x = fx; ball.y = fy;
    parkPlayer(taker, fx - dirA * 17, fy, dirA > 0 ? 0 : Math.PI);
    for (const p of state.players) {
      if (!active(p) || p === taker || p.isGK) continue;
      const dx = p.x - fx, dy = p.y - fy;
      const d = Math.hypot(dx, dy) || 1;
      const minD = p.team === r.team ? 48 : P.circle + 4;
      if (d < minD) parkPlayer(p, fx + (dx / d) * minD, fy + (dy / d) * minD, p.dir);
    }
    // Defensive wall for free kicks within shooting range.
    const defTeam = 1 - r.team;
    const goalX = ownGoalX(defTeam);
    const distGoal = Math.hypot(goalX - fx, P.cy - fy);
    if (distGoal < 520 && Math.abs(fy - P.cy) < 265) {
      const wx = goalX - fx, wy = P.cy - fy;
      const wl = Math.hypot(wx, wy) || 1;
      const ux = wx / wl, uy = wy / wl;
      // Defenders must retreat the full 9.15 m (105 px) from the ball.
      const dist = P.circle;
      const cxw = fx + ux * dist, cyw = fy + uy * dist;
      const px = -uy, py = ux;
      const wall = activeOf(state, defTeam)
        .filter((p) => !p.isGK && p.group !== 'FWD')
        .sort((a, b) => Math.hypot(a.x - fx, a.y - fy) - Math.hypot(b.x - fx, b.y - fy))
        .slice(0, distGoal < 330 && Math.abs(fy - P.cy) < 120 ? 3 : 2);
      for (let i = 0; i < wall.length; i++) {
        const off = (i - (wall.length - 1) / 2) * 17;
        parkPlayer(wall[i], cxw + px * off, cyw + py * off, Math.atan2(uy, ux));
      }
    }
    const gk = activeOf(state, defTeam).find((p) => p.isGK);
    if (gk) {
      const side = gk.team === 0 ? 1 : -1;
      parkPlayer(gk, goalX + side * 5 + (goalX - fx) * 0.02, P.cy, r.team === 0 ? Math.PI : 0);
    }
  }
}

/** Phase 1 of a corner: attackers and defenders fight for space in the box. */
function updateSetPieceJostle(state, dt) {
  const r = state.restart;
  if (!r || r.type !== 'corner') return;
  const taker = state.players.find((p) => p.id === r.takerId && active(p));
  const dirA = attackDir(r.team);
  const goalX = oppGoalX(r.team);
  for (const p of state.players) {
    if (!active(p) || p === taker || p.isGK) continue;
    // Only the players in and around the penalty area fight for position.
    if (Math.abs(p.x - goalX) > 340) continue;
    let opp = null, od = 200;
    for (const o of state.players) {
      if (!active(o) || o.team === p.team || o.isGK || o === taker) continue;
      const d = Math.hypot(o.x - p.x, o.y - p.y);
      if (d < od) { od = d; opp = o; }
    }
    const wob = Math.sin(state.time * 2.4 + p.id * 1.7) * 6;
    let tx = p.x, ty = p.y + wob;
    if (opp) {
      if (p.team === r.team) {
        // Attackers edge toward goal and across their marker.
        tx = p.x + dirA * 3;
        ty += clamp(opp.y - p.y, -14, 14) * 0.22;
      } else {
        // Defenders stay goal-side of their man and hold him off.
        tx = p.x + clamp(opp.x + dirA * 14 - p.x, -4, 4) * 0.5;
        ty += clamp(opp.y - p.y, -14, 14) * 0.26;
      }
    }
    const dx = tx - p.x, dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.4) applyMove(p, dx / d, dy / d, false, TUNE.outSpeed * 0.3, dt, { speedMul: 0.6 });
    else { p.vx *= Math.exp(-8 * dt); p.vy *= Math.exp(-8 * dt); }
  }
  for (const p of state.players) {
    if (!active(p) || p.isGK || p === taker) continue;
    if (Math.abs(p.x - goalX) > 380) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const sp = Math.hypot(p.vx, p.vy);
    p.anim += sp * dt * 0.058 + (sp < 22 ? dt * 1.2 : 0);
    clampToField(p);
  }
  separatePlayers(state);
  for (const p of state.players) if (active(p)) clampToField(p);
}

function startRestart(state, type, team, x, y, opts = {}) {
  if (state.phase === 'goal' || state.phase === 'half' || state.phase === 'full') return;
  clearBall(state);
  state.penalty = null;
  state.phase = 'restart';
  // Corners are timed by restart.stage / restart.timer (two phases), not by phaseTimer.
  state.phaseTimer = type === 'corner' ? 0 : type === 'throw' ? 1.0 : type === 'freekick' ? 1.25 : 1.45;
  state.userHold = null;
  state.switchCd = 0.2;
  state.throwExempt = type === 'throw' ? team : -1;
  if (type === 'corner') state.stats[team].corners++;

  let taker = null;
  const gk = activeOf(state, team).find((p) => p.isGK);
  if (type === 'goalkick') {
    taker = gk || null;
  } else {
    const list = activeOf(state, team).filter((p) => !p.isGK);
    let bestD = Infinity;
    for (const p of list) {
      let d = Math.hypot(p.x - x, p.y - y);
      if (type === 'freekick' && p.group === 'DEF') d += 40; // let a midfielder take it
      if (d < bestD) { bestD = d; taker = p; }
    }
    if (!taker) taker = gk || null;
  }
  state.restart = {
    type, team, x, y, takerId: taker ? taker.id : null, reason: opts.reason || null,
    // Corners use two phases: positioning/jostle first, then the delivery.
    stage: type === 'corner' ? 1 : undefined,
    timer: type === 'corner' ? 1.2 : undefined,
  };
  setupRestartPositions(state);
  state.events.push({
    type: 'restart', restart: type, team, x: state.ball.x, y: state.ball.y,
    reason: opts.reason || null, player: taker ? taker.name : '',
  });
}

function startPenalty(state, team, spotX) {
  if (state.phase === 'goal' || state.phase === 'half' || state.phase === 'full') return;
  clearBall(state);
  state.phase = 'penalty';
  state.restart = null;
  state.throwExempt = -1;
  state.userHold = null;
  const list = activeOf(state, team);
  let taker = list.find((p) => p.role === 'RST') || list.find((p) => p.group === 'FWD') || list.find((p) => !p.isGK);
  const ball = state.ball;
  ball.x = spotX; ball.y = P.cy;
  const userTakes = team === state.userTeam && !state.opts.autoUser;
  state.penalty = { team, takerId: taker ? taker.id : null, timer: userTakes ? 8 : 1.25, live: false };
  setupPenaltyPositions(state, spotX);
  if (userTakes && taker) {
    setUser(state, taker);
    state.userHold = null;
  }
  state.events.push({ type: 'penalty', team, x: spotX, y: P.cy, player: taker ? taker.name : '', minute: matchMinute(state) });
}

function setupPenaltyPositions(state, spotX) {
  const pen = state.penalty;
  const team = pen.team;
  const dir = attackDir(team);
  const goalX = oppGoalX(team);
  const ball = state.ball;
  for (const p of state.players) {
    if (!active(p)) continue;
    const sp = formationSpot(p.team, p.base);
    parkPlayer(p, sp.x, sp.y, p.team === 0 ? 0 : Math.PI);
  }
  const taker = state.players.find((p) => p.id === pen.takerId && active(p));
  if (taker) parkPlayer(taker, spotX - dir * 17, P.cy, dir > 0 ? 0 : Math.PI);
  const defGk = activeOf(state, 1 - team).find((p) => p.isGK);
  if (defGk) {
    parkPlayer(defGk, goalX - dir * 5, P.cy, team === 0 ? Math.PI : 0);
    defGk.x = goalX - dir * 3; // keeper stands on his line for the penalty
    defGk.y = P.cy;
  }
  const baseX = spotX - dir * 92;
  let idx = 0;
  for (const p of state.players) {
    if (!active(p) || p === taker || p === defGk || p.isGK) continue;
    const row = Math.floor(idx / 5), col = idx % 5;
    const spreadY = (col - 2) * 88 + (row === 1 ? 44 : -44);
    const xOff = 20 + row * 44 + (col % 2) * 20;
    parkPlayer(p, baseX - dir * xOff, P.cy + spreadY, dir > 0 ? 0 : Math.PI);
    idx++;
  }
  ball.x = spotX; ball.y = P.cy; ball.z = 0; ball.vx = 0; ball.vy = 0; ball.vz = 0;
  stopCharge(state);
  state.userAim = { x: goalX, y: P.cy };
}

export { startPenalty };

function releasePenalty(state) {
  state.penalty = null;
  state.phase = 'play';
  state.phaseTimer = 0;
  stopCharge(state);
}

function takeRestartAI(state, r, taker, profile, style) {
  const team = r.team;
  const dir = attackDir(team);
  const goalX = oppGoalX(team);
  const errBase = profile.passError;
  if (r.type === 'throw') {
    const top = r.y <= P.cy;
    const aimX = dir * 0.55, aimY = (top ? 1 : -1) * 0.85;
    const target = choosePassTarget(state, taker, aimX, aimY);
    if (target) {
      passTo(state, taker, target, errBase * 0.3, { noOffside: true, lead: 0.35 });
    } else {
      const tx = clamp(r.x + dir * 120, P.x0 + 30, P.x1 - 30);
      const ty = top ? r.y + 130 : r.y - 130;
      kickBall(state, taker, { x: tx, y: ty, speed: 330, kind: 'pass', loft: 100 });
    }
  } else if (r.type === 'corner') {
    const forwards = activeOf(state, team).filter((p) => p.group === 'FWD' || p.role === 'LCM' || p.role === 'RCM');
    const targets = forwards.length ? forwards : activeOf(state, team).filter((p) => !p.isGK && p !== taker);
    const target = targets[Math.floor(Math.random() * targets.length)] || taker;
    const cornerTop = r.y <= P.cy;
    const tx = clamp(goalX - dir * 64 + (Math.random() - 0.5) * 28, P.x0 + 30, P.x1 - 30);
    const ty = clamp(P.cy + (cornerTop ? 26 : -26) + (Math.random() - 0.5) * 40, P.y0 + 40, P.y1 - 40);
    const dx = tx - taker.x, dy = ty - taker.y;
    const d = Math.hypot(dx, dy) || 1;
    const flight = 1.15;
    // The cross curls toward the middle of the box.
    kickBall(state, taker, { x: tx + (Math.random() - 0.5) * errBase, y: ty + (Math.random() - 0.5) * errBase, speed: clamp(d / flight, 190, 560), kind: 'pass', loft: 0.5 * TUNE.gravity * flight, noOffside: true, spin: crossSpinFor(team, ty) });
    const ball = state.ball;
    ball.passTo = target; ball.passTeam = team; ball.passFrom = taker.id;
    state.stats[team].passes++;
  } else if (r.type === 'goalkick') {
    const pass = bestAIPass(state, taker, profile, style);
    const wantShort = pass && pass.laneOpen > 0.55 && pass.oppNear > 52 && !pass.isOff && Math.random() < 0.55;
    if (wantShort) {
      passTo(state, taker, pass.target, errBase * 0.55, { noOffside: true, lead: pass.d > 260 ? 0.5 : 0.35 });
      state.events.push({ type: 'gkthrow', team });
    } else {
      const fw = activeOf(state, team).filter((p) => p.group === 'FWD');
      const target = fw[Math.floor(Math.random() * fw.length)] || bestAIPass(state, taker, profile, style)?.target || activeOf(state, team).find((p) => !p.isGK);
      if (target) {
        passTo(state, taker, target, errBase * 0.9 + 10, { flight: 1.5, lead: 0.95, noOffside: true });
        state.events.push({ type: 'gkkick', team });
      } else {
        kickBall(state, taker, { x: goalX - dir * 360, y: P.cy, speed: 420, kind: 'clear', loft: 260 });
      }
    }
  } else if (r.type === 'freekick') {
    const dg = Math.hypot(goalX - taker.x, P.cy - taker.y);
    // An offside free kick is indirect: the taker cannot score directly.
    const canShoot = r.reason !== 'offside';
    if (canShoot && dg < 320 + style.direct * 70 && Math.abs(taker.y - P.cy) < 200 && Math.random() < 0.62) {
      // The taker keeps the ball while he winds up, so the strike comes when the wind-up ends.
      const ball = state.ball;
      ball.owner = taker; ball.lastTouch = taker; ball.lastTeam = team;
      aiShoot(state, taker, profile);
    } else {
      const pass = bestAIPass(state, taker, profile, style);
      if (pass) passTo(state, taker, pass.target, errBase * 0.7, { lead: 0.5 });
      else {
        const fw = activeOf(state, team).filter((p) => p.group === 'FWD' && p !== taker)[0];
        const tx = fw ? fw.x : goalX - dir * 150;
        const ty = fw ? fw.y : P.cy + (Math.random() - 0.5) * 120;
        kickBall(state, taker, { x: tx, y: ty, speed: 420, kind: 'pass', loft: 240 });
      }
    }
  }
}

function takeRestart(state) {
  const r = state.restart;
  state.restart = null;
  if (!r) { state.phase = 'play'; return; }
  const taker = state.players.find((p) => p.id === r.takerId && active(p));
  if (!taker) { state.phase = 'play'; return; }
  const isUserTake = !state.opts.autoUser && r.team === state.userTeam && r.type !== 'goalkick';
  state.userHold = null;
  stopCharge(state);

  if (isUserTake) {
    const ball = state.ball;
    ball.owner = taker;
    ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.z = 0;
    ball.lastTouch = taker; ball.lastTeam = state.userTeam;
    ball.passTo = null; ball.passTeam = null; ball.passFrom = null; ball.shot = null; ball.offside = null;
    setUser(state, taker);
    state.phase = 'play';
    state.events.push({ type: 'play' });
    return;
  }

  const profile = state.aiProfiles[r.team];
  const style = teamStyle(state, r.team);
  takeRestartAI(state, r, taker, profile, style);
  state.phase = 'play';
  state.events.push({ type: 'play' });
}

/* ------------------------------------------------------------------ */
/* Goalkeeper collection and loose-ball pickups                        */
/* ------------------------------------------------------------------ */

function gkCollect(state, gk, opts = {}) {
  const ball = state.ball;
  const smother = !!opts.smother;
  const speed = smother ? 180 : Math.hypot(ball.vx, ball.vy);
  const shot = ball.shot;
  const isOppShot = shot && shot.team !== gk.team;
  const isOppBall = ball.lastTeam !== null && ball.lastTeam !== gk.team;
  const profile = state.aiProfiles[gk.team];

  // A smother is claimed at the striker's feet and never counted as a save.
  if (!smother && isOppShot && shot.onTarget) {
    state.stats[gk.team].saves++;
    state.events.push({ type: 'save', team: gk.team, x: gk.x, y: gk.y, parry: speed > 430, quiet: false });
  } else if (!smother && isOppBall && speed > 280) {
    state.events.push({ type: 'save', team: gk.team, x: gk.x, y: gk.y, parry: speed > 430, quiet: true });
  }

  // High shots and powerful drives are harder to hold.
  const high = ball.z > 22;
  const catchProb = smother
    ? 1
    : clamp((speed < 380 ? 0.88 : 0.27 + 0.31 * profile.gk) - (high ? 0.1 : 0) - (speed > 600 ? 0.08 : 0) * (1 - profile.gk), 0.12, 0.94);
  // A smothered dribble is always claimed (catchProb is 1); only shots and crosses can be parried.
  const canCatch = Math.random() < catchProb;
  if (canCatch) {
    if (ball.passTo && ball.passTeam === gk.team && state.lastPass !== undefined) {
      state.stats[gk.team].passesCompleted++;
    }
    ball.owner = gk;
    ball.passTo = null; ball.passTeam = null; ball.passFrom = null; ball.shot = null; ball.offside = null;
    ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.z = 0; ball.spin = 0;
    ball.lastTouch = gk; ball.lastTeam = gk.team;
    gk.gkHold = 1.3 + Math.random() * 0.45;
    gk.dir = gk.team === 0 ? 0 : Math.PI;
    state.userHold = null;
    state.lastPass = null;
    state.throwExempt = -1;
  } else {
    const outDir = gk.team === 0 ? 1 : -1;
    ball.owner = null; ball.shot = null; ball.offside = null;
    ball.passTo = null; ball.passTeam = null; ball.passFrom = null; ball.spin = 0;
    ball.lastTouch = gk; ball.lastTeam = gk.team;
    gk.kickLock = 0.34;
    state.throwExempt = -1;
    const gkAdv = (gk.x - ownGoalX(gk.team)) * (gk.team === 0 ? 1 : -1);
    const tipOver = !smother && gkAdv < 60 && Math.random() < 0.34;
    if (tipOver) {
      // Tip the ball over the bar: a corner to the attacking side.
      const side = ball.y < P.cy ? -1 : 1;
      ball.x = gk.x - outDir * 2;
      ball.y = gk.y;
      ball.vx = -outDir * (210 + Math.random() * 70);
      ball.vy = side * (50 + Math.random() * 70);
      ball.z = G.height - 2;
      ball.vz = 150;
    } else {
      const sp = Math.max(180, speed * 0.46);
      const ang = (Math.random() - 0.5) * 1.15;
      ball.vx = Math.max(95, Math.cos(ang) * sp) * outDir;
      ball.vy = Math.sin(ang) * sp;
      ball.z = 0; ball.vz = 40;
      ball.x = gk.x + outDir * (PR + BR + 4);
      ball.y = clamp(ball.y, P.y0 + 24, P.y1 - 24);
    }
    state.userHold = null;
    state.lastPass = null;
  }
}

function whistleOffside(state, p) {
  state.stats[p.team].offsides++;
  const fx = clamp(p.x, P.x0 + 20, P.x1 - 20);
  const fy = clamp(p.y, P.y0 + 20, P.y1 - 20);
  state.events.push({ type: 'offside', team: p.team, player: p.name, x: fx, y: fy, minute: matchMinute(state) });
  startRestart(state, 'freekick', 1 - p.team, fx, fy, { reason: 'offside' });
}

function collectOutfield(state, p) {
  const ball = state.ball;
  const off = ball.offside;
  if (off) {
    if (off.team === p.team && off.playerId === p.id) {
      whistleOffside(state, p);
      return;
    }
    ball.offside = null;
  }
  // Contextual first touch: pace, angle and pressure decide how clean the touch is.
  // A player who is picking up his own heavy touch gets a clean second touch.
  const ownTouch = ball.lastTouch === p;
  const inSpeed = Math.hypot(ball.vx, ball.vy);
  const inDir = inSpeed > 1 ? Math.atan2(ball.vy, ball.vx) : p.dir;
  const cleanPass = !!(ball.passTo && ball.passTeam === p.team && ball.passTo === p);
  let oppD = 90;
  for (const o of state.players) {
    if (!active(o) || o.team === p.team || o.isGK) continue;
    oppD = Math.min(oppD, Math.hypot(o.x - p.x, o.y - p.y));
  }
  const pressure = clamp(1 - oppD / 100, 0, 1);
  const pace = clamp((inSpeed - 260) / 240, 0, 1);
  // A ball that arrives from behind or across the receiver is harder to control
  // than one he can see coming from in front.
  const facing = Math.cos(inDir - p.dir);
  const awkward = clamp((facing - 0.2) / 1.2, 0, 1);
  const heavy = ownTouch ? 0 : clamp(pace * TUNE.heavyPace + pressure * TUNE.heavyPressure + awkward * TUNE.heavyAwkward + (cleanPass ? 0 : TUNE.heavyScrappy), 0, 1);

  if (heavy > TUNE.heavyTouch && inSpeed > TUNE.heavyMinSpeed) {
    // Heavy first touch: the ball squirts away loose. The receiver must chase and
    // settle it, and an opponent close by can steal it first.
    const ang = inDir + (Math.random() - 0.5) * 0.6;
    const squirtSpeed = 55 + heavy * 115;
    const nudge = 5 + heavy * 8;
    ball.x = clamp(ball.x + Math.cos(ang) * nudge, P.x0 + BR, P.x1 - BR);
    ball.y = clamp(ball.y + Math.sin(ang) * nudge, P.y0 + BR, P.y1 - BR);
    ball.vx = Math.cos(ang) * squirtSpeed;
    ball.vy = Math.sin(ang) * squirtSpeed;
    ball.z = 0; ball.vz = 0; ball.spin = 0;
    ball.owner = null;
    ball.shot = null;
    // passTo, passTeam, passFrom and offside stay, so a clean pickup is still credited (or whistled).
    ball.lastTouch = p; ball.lastTeam = p.team;
    p.kickLock = Math.max(p.kickLock, 0.2 + heavy * 0.14);
    p.vx *= 0.8; p.vy *= 0.8;
    p.decideTimer = Math.max(p.decideTimer || 0, 0.35 + heavy * 0.3);
    p.manualRun = null;
    state.events.push({ type: 'touch', heavy: true, x: p.x, y: p.y });
    return;
  }

  // Clean control: passing stats and assist bookkeeping.
  if (ball.passTo) {
    const targetId = ball.passTo.id;
    if (ball.passTeam === p.team) {
      state.stats[p.team].passesCompleted++;
      state.lastPass = targetId === p.id && ball.passFrom !== p.id
        ? { fromId: ball.passFrom, toId: p.id, team: p.team, time: state.time }
        : null;
    } else {
      state.lastPass = null;
    }
  } else if (ball.lastTeam !== null && ball.lastTeam !== p.team) {
    state.lastPass = null;
  }
  ball.owner = p;
  ball.passTo = null; ball.passTeam = null; ball.passFrom = null;
  ball.shot = null; ball.offside = null;
  state.throwExempt = -1;
  ball.lastTouch = p; ball.lastTeam = p.team;
  ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.z = 0; ball.spin = 0;
  p.dribbleDist = 11;
  p.touchTimer = 0.06;
  p.touchSide = 0;
  p.openTouchTimer = 0;
  // First touch: the new carrier needs a moment to settle and look up before his next kick.
  p.settleTimer = Math.max(p.settleTimer || 0, TUNE.settleMin);
  p.decideTimer = Math.max(p.decideTimer || 0, p.settleTimer + 0.12 + Math.random() * 0.12);
  p.manualRun = null;
  p.runHalt = 0;
  if (!state.opts.autoUser && p.team === state.userTeam) {
    setUser(state, p);
    state.userHold = null;
  } else {
    state.userHold = null;
  }
}

function deflectBall(state, p) {
  const ball = state.ball;
  const prevTeam = ball.lastTeam;
  // A shot blocked by a defender does not count as a shot on target.
  if (ball.shot && ball.shot.onTarget && prevTeam !== p.team) {
    state.stats[prevTeam].onTarget = Math.max(0, state.stats[prevTeam].onTarget - 1);
  }
  ball.vx = -ball.vx * 0.3 + p.vx * 0.6 + (Math.random() - 0.5) * 55;
  ball.vy = -ball.vy * 0.3 + p.vy * 0.6 + (Math.random() - 0.5) * 55;
  ball.vz = Math.max(0, ball.vz || 0) * 0.4 + 16;
  ball.spin = (ball.spin || 0) * -0.25;
  if (prevTeam !== p.team) state.lastPass = null;
  state.throwExempt = -1;
  ball.lastTouch = p; ball.lastTeam = p.team;
  ball.passTo = null; ball.passTeam = null; ball.passFrom = null; ball.offside = null; ball.shot = null;
  p.kickLock = Math.max(p.kickLock, 0.28);
  if (state.phase === 'play') state.events.push({ type: 'deflect', x: p.x, y: p.y, quiet: true });
}

function tryPickups(state, prevX, prevY) {
  const ball = state.ball;
  let deflected = false;
  let bestGk = null, bestGkScore = Infinity;
  let best = null, bestScore = Infinity;
  for (const p of state.players) {
    if (!active(p) || p.kickLock > 0) continue;
    const reach = p.isGK ? 17 : 20;
    const zMax = p.isGK ? 44 : 20;
    if (ball.z > zMax) continue;
    if (p.isGK) {
      const own = ownGoalX(p.team);
      const dirIn = p.team === 0 ? 1 : -1;
      const adv = (ball.x - own) * dirIn;
      if (adv > P.boxDepth - 12 || adv < -34) continue;
    }
    const d = pointSegDist(p.x, p.y, prevX, prevY, ball.x, ball.y);
    if (d > reach) continue;
    const cur = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (p.isGK) {
      const score = cur - 4;
      if (score < bestGkScore) { bestGkScore = score; bestGk = p; }
      continue;
    }
    const speed = Math.hypot(ball.vx, ball.vy);
    const isReceiver = ball.passTo === p && ball.passTeam === p.team;
    const maxSpeed = isReceiver ? 540 : 400;
    if (speed > maxSpeed) {
      if (cur < reach - 2) {
        deflectBall(state, p);
        deflected = true;
        break;
      }
      continue;
    }
    const score = cur + Math.abs(ball.z) * 0.35;
    if (score < bestScore) { bestScore = score; best = p; }
  }
  if (deflected) return;
  if (bestGk) { gkCollect(state, bestGk); return; }
  if (best) collectOutfield(state, best);
}

/* ------------------------------------------------------------------ */
/* Goals and ball physics                                              */
/* ------------------------------------------------------------------ */

function scoreGoal(state, team) {
  if (state.phase !== 'play') return;
  const ball = state.ball;
  const lt = ball.lastTouch;
  const own = !lt || lt.team !== team;
  let assist = null;
  if (!own && state.lastPass && state.lastPass.team === team && state.time - state.lastPass.time < 9) {
    const passer = state.players.find((p) => p.id === state.lastPass.fromId);
    const scorer = lt;
    if (passer && scorer && passer.id !== scorer.id) assist = passer.name;
  }
  state.score[team]++;
  const minute = matchMinute(state);
  state.goals.push({ team, player: lt ? lt.name : 'Unknown', own, minute, assist });
  state.phase = 'goal';
  state.phaseTimer = 3.0;
  state.nextKickoffTeam = 1 - team;
  state.goalFx = { team, x: ball.x, y: ball.y, t: 0, scorerId: lt && !own ? lt.id : null };
  ball.owner = null; ball.passTo = null; ball.passTeam = null; ball.passFrom = null;
  ball.shot = null; ball.offside = null; ball.spin = 0;
  state.restart = null; state.penalty = null;
  stopCharge(state);
  state.lastPass = null;
  for (const p of state.players) {
    if (p.state === 'windup') { p.state = 'idle'; p.stateTimer = 0; }
    resetPlayerTransient(p);
  }
  state.events.push({
    type: 'goal', team, scorer: lt ? lt.name : 'Unknown', own, assist,
    minute, x: ball.x, y: ball.y,
  });
}

function applyNetPhysics(state, dt) {
  const ball = state.ball;
  const inGoalPhase = state.phase === 'goal';
  if (!inGoalPhase && (ball.x >= P.x0 && ball.x <= P.x1)) return;
  const left = inGoalPhase ? (state.goalFx ? state.goalFx.team === 1 : ball.x < P.cx) : ball.x < P.cx;
  if (!inGoalPhase && Math.abs(ball.y - P.cy) >= G.half) return;
  const top = P.cy - G.half + 3, bot = P.cy + G.half - 3;
  if (ball.y < top) { ball.y = top; if (ball.vy < 0) ball.vy *= -0.25; }
  if (ball.y > bot) { ball.y = bot; if (ball.vy > 0) ball.vy *= -0.25; }
  ball.vx *= Math.exp(-5.5 * dt);
  ball.vy *= Math.exp(-4 * dt);
  ball.z = Math.max(0, ball.z - 60 * dt);
  ball.vz = 0;
  if (left) {
    const back = P.x0 - G.depth + BR;
    if (ball.x < back) { ball.x = back; ball.vx = Math.abs(ball.vx) * 0.2; }
    if (inGoalPhase && ball.x > P.x0 - BR) { ball.x = P.x0 - BR; ball.vx = -Math.abs(ball.vx) * 0.1; }
  } else {
    const back = P.x1 + G.depth - BR;
    if (ball.x > back) { ball.x = back; ball.vx = -Math.abs(ball.vx) * 0.2; }
    if (inGoalPhase && ball.x < P.x1 + BR) { ball.x = P.x1 + BR; ball.vx = Math.abs(ball.vx) * 0.1; }
  }
}

function updateBallLoose(state, dt) {
  const ball = state.ball;
  const prevX = ball.x, prevY = ball.y;

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  const airborne = ball.z > 0.01 || ball.vz !== 0;
  let spin = ball.spin || 0;
  if (airborne) {
    ball.z += ball.vz * dt;
    ball.vz -= TUNE.gravity * dt;
    ball.vx *= Math.exp(-0.22 * dt);
    ball.vy *= Math.exp(-0.22 * dt);
    // Side spin bends the flight (Magnus effect). The heavier the spin, the tighter the curl.
    const sp0 = Math.hypot(ball.vx, ball.vy);
    if (sp0 > 30 && Math.abs(spin) > 0.01) {
      const ux = ball.vx / sp0, uy = ball.vy / sp0;
      ball.vx += -uy * spin * TUNE.magnus * dt;
      ball.vy += ux * spin * TUNE.magnus * dt;
    }
    spin *= Math.exp(-TUNE.spinDecay * dt);
    if (ball.z <= 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 80) {
        ball.vz = -ball.vz * 0.48;
        ball.vx *= 0.85; ball.vy *= 0.85;
        if (state.phase === 'play' && Math.abs(ball.vz) > 48) {
          state.events.push({ type: 'bounce', x: ball.x, y: ball.y, power: clamp(Math.abs(ball.vz) / 220, 0.15, 1) });
        }
      } else {
        ball.vz = 0;
      }
    }
  } else {
    // A rolling ball is heavy: friction slows it steadily, and side spin curves it slightly.
    const sp = Math.hypot(ball.vx, ball.vy);
    if (Math.abs(spin) > 0.01 && sp > 30) {
      const ux = ball.vx / sp, uy = ball.vy / sp;
      const bend = spin * 22 * dt;
      ball.vx += -uy * bend;
      ball.vy += ux * bend;
      spin *= Math.exp(-2.2 * dt);
    } else if (spin !== 0) {
      spin *= Math.exp(-2.2 * dt);
    }
    if (sp > 1) {
      const ns = Math.max(0, sp * Math.exp(-0.32 * dt) - 24 * dt);
      const f = ns / sp;
      ball.vx *= f; ball.vy *= f;
    }
  }
  ball.spin = spin;

  // Posts (only below the crossbar).
  if (ball.z < G.height + 2) {
    for (const post of POSTS) {
      if (pointSegDist(post.x, post.y, prevX, prevY, ball.x, ball.y) < G.postR + BR) {
        let nx = ball.x - post.x, ny = ball.y - post.y;
        const nl = Math.hypot(nx, ny);
        if (nl < 0.001) { nx = -Math.sign(ball.vx) || 1; ny = 0; } else { nx /= nl; ny /= nl; }
        ball.x = post.x + nx * (G.postR + BR + 0.6);
        ball.y = post.y + ny * (G.postR + BR + 0.6);
        const vn = ball.vx * nx + ball.vy * ny;
        if (vn < 0) { ball.vx -= 1.8 * vn * nx; ball.vy -= 1.8 * vn * ny; }
        ball.vx *= 0.86; ball.vy *= 0.86;
        if (Math.hypot(ball.vx, ball.vy) > 170) state.events.push({ type: 'post', x: post.x, y: post.y });
        break;
      }
    }
    // Crossbar.
    if (Math.abs(ball.y - P.cy) < G.half) {
      for (const gx of [P.x0, P.x1]) {
        const toward = gx === P.x0 ? ball.vx < 0 : ball.vx > 0;
        const nearLine = Math.abs(ball.x - gx) < BR + 3;
        if (toward && nearLine && ball.z > G.height - 6 && ball.z < G.height + 8 && (prevX - gx) * (ball.x - gx) > 0) {
          ball.x = gx - Math.sign(ball.vx) * (BR + 2);
          ball.vx = -ball.vx * 0.55;
          ball.vz = Math.abs(ball.vz) * 0.4 + 40;
          state.events.push({ type: 'bar', x: gx, y: ball.y });
          break;
        }
      }
    }
  }

  if (state.phase === 'play') {
    // Goal line: whole ball over the line.
    if (ball.x + BR < P.x0 || ball.x - BR > P.x1) {
      const left = ball.x + BR < P.x0;
      const mouth = Math.abs(ball.y - P.cy) < G.half - 0.5;
      const underBar = ball.z < G.height;
      if (mouth && underBar) {
        scoreGoal(state, left ? 1 : 0);
      } else {
        const defTeam = left ? 0 : 1;
        if (ball.lastTeam === defTeam) {
          startRestart(state, 'corner', 1 - defTeam, left ? P.x0 : P.x1, ball.y < P.cy ? P.y0 : P.y1, { reason: 'corner' });
        } else {
          startRestart(state, 'goalkick', defTeam, left ? P.x0 : P.x1, ball.y < P.cy ? P.y0 : P.y1, { reason: 'goalkick' });
        }
        return;
      }
    } else if (ball.y + BR < P.y0 || ball.y - BR > P.y1) {
      const top = ball.y + BR < P.y0;
      const last = ball.lastTeam === null || ball.lastTeam === undefined ? state.kickoffTeam : ball.lastTeam;
      startRestart(state, 'throw', 1 - last, clamp(ball.x, P.x0 + 30, P.x1 - 30), top ? P.y0 : P.y1, { reason: 'throw' });
      return;
    }
  }

  applyNetPhysics(state, dt);
  if (state.phase === 'play') tryPickups(state, prevX, prevY);
}

function updateBall(state, dt) {
  const ball = state.ball;
  if (ball.owner) {
    const o = ball.owner;
    if (o.isGK && o.gkHold > 0) {
      ball.x = o.x + Math.cos(o.dir) * 14;
      ball.y = o.y + Math.sin(o.dir) * 14 - 2;
      ball.z = 14; ball.vz = 0; ball.vx = 0; ball.vy = 0;
      return;
    }
    // Touch-based dribbling: the ball is pushed ahead in separate touches. Jogging
    // keeps it close to the feet; sprinting pushes it further ahead.
    const speed = Math.hypot(o.vx, o.vy);
    o.touchTimer = (o.touchTimer || 0) - dt;
    if (speed > 24) {
      if (o.touchTimer <= 0 && o.state !== 'windup') {
        const sp = clamp(speed / (TUNE.outSpeed * 1.12), 0, 1.35);
        o.dribbleDist = 9 + sp * (o.sprinting ? 21 : 12);
        o.touchTimer = clamp(0.44 - sp * 0.2, 0.2, 0.46) * (o.settleTimer > 0 ? 1.5 : 1);
        o.touchSide = (Math.random() - 0.5) * 0.5;
        // A sprint touch pushes the ball out of easy control: a close opponent can poke it away.
        if (o.sprinting || speed > TUNE.outSpeed * 1.05) o.openTouchTimer = 0.24;
      }
    } else {
      // Slowing down: small settling touch close to the feet.
      o.dribbleDist = (o.dribbleDist || 12) + (11 - (o.dribbleDist || 12)) * Math.min(1, dt * 6);
      if (speed < 8) o.touchSide = 0;
    }
    const moveAng = speed > 18 ? Math.atan2(o.vy, o.vx) : o.dir;
    const dist = clamp(o.dribbleDist || 12, 9, 38);
    o.dribbleDist = dist;
    const offAng = moveAng + (o.touchSide || 0) * 0.35;
    const tx = clamp(o.x + Math.cos(offAng) * dist, P.x0 + BR, P.x1 - BR);
    const ty = clamp(o.y + Math.sin(offAng) * dist, P.y0 + BR, P.y1 - BR);
    const k = Math.min(1, dt * (o.state === 'windup' ? 6 : 11 + speed * 0.04));
    const nx = ball.x + (tx - ball.x) * k;
    const ny = ball.y + (ty - ball.y) * k;
    ball.vx = (nx - ball.x) / dt;
    ball.vy = (ny - ball.y) / dt;
    ball.x = nx; ball.y = ny; ball.z = 0; ball.vz = 0; ball.spin = 0;
    // Keeper smothers a dribbler in the box.
    if (!o.isGK && state.phase === 'play') {
      for (const gk of state.players) {
        if (!active(gk) || !gk.isGK || gk.team === o.team) continue;
        const own = ownGoalX(gk.team), dirIn = gk.team === 0 ? 1 : -1;
        const adv = (ball.x - own) * dirIn;
        if (adv < 4 || adv > P.boxDepth - 30) continue;
        if (Math.hypot(gk.x - ball.x, gk.y - ball.y) < 22) {
          // The keeper smothers the ball at the dribbler's feet and cancels any shot wind-up.
          if (o.state === 'windup') { o.state = 'idle'; o.stateTimer = 0; }
          o.pendingShot = null; o.charging = 0; o.throughCharge = 0; o.openTouchTimer = 0;
          gkCollect(state, gk, { smother: true });
          break;
        }
      }
    }
    return;
  }
  updateBallLoose(state, dt);
}

/* ------------------------------------------------------------------ */
/* Phases                                                              */
/* ------------------------------------------------------------------ */

function isDanger(state) {
  const ball = state.ball;
  if (ball.owner) {
    const owner = ball.owner;
    if (owner.team === 0) return ball.x > P.x1 - 290;
    return ball.x < P.x0 + 290;
  }
  const sp = Math.hypot(ball.vx, ball.vy);
  if (sp < 300) return false;
  if (ball.vx > 0 && ball.x > P.x1 - 370) return true;
  if (ball.vx < 0 && ball.x < P.x0 + 370) return true;
  return false;
}

function endHalf(state) {
  if (state.half === 1) {
    state.phase = 'half';
    state.events.push({ type: 'halftime' });
  } else {
    state.phase = 'full';
    state.result = {
      score: [...state.score],
      goals: state.goals.map((g) => ({ ...g })),
      bookings: state.bookings.map((b) => ({ ...b })),
      stats: state.stats.map((s) => ({ ...s })),
      winner: state.score[0] > state.score[1] ? 0 : state.score[1] > state.score[0] ? 1 : -1,
    };
    state.events.push({ type: 'fulltime' });
  }
}

export function startSecondHalf(state) {
  if (state.phase !== 'half') return;
  state.half = 2;
  state.secondsLeft = state.halfLength;
  state.overtime = 0;
  for (const p of state.players) p.stamina = Math.min(1, p.stamina + 0.5);
  resetKickoff(state, 1);
}

function stepPenalty(state, inp, dt) {
  const pen = state.penalty;
  if (!pen) { state.phase = 'play'; return; }
  const taker = state.players.find((p) => p.id === pen.takerId && active(p));
  const defGk = activeOf(state, 1 - pen.team).find((p) => p.isGK);
  // Players wait outside the area while the kick is prepared.
  for (const p of state.players) {
    if (!active(p) || p === defGk) continue;
    p.vx = 0; p.vy = 0;
    if (p !== taker) { p.charging = 0; }
  }
  if (defGk) {
    const own = ownGoalX(defGk.team);
    const dirIn = defGk.team === 0 ? 1 : -1;
    // Keeper waits on his line and shifts his weight side to side; players are frozen here.
    defGk.x = own + dirIn * 3;
    defGk.y = P.cy + Math.sin(state.time * 4.5) * 4;
    defGk.vx = 0; defGk.vy = 0;
    defGk.diving = defGk.diving * Math.exp(-8 * dt);
    defGk.dir = pen.team === 0 ? Math.PI : 0;
  }
  if (!taker) { releasePenalty(state); return; }
  const u = state.opts.autoUser ? null : getUserPlayer(state);
  const userTaking = u && u.id === taker.id;
  pen.timer -= dt;
  if (userTaking) {
    const aim = { x: oppGoalX(pen.team), y: aimYFor(taker, inp) };
    state.userAim = aim;
    if (inp && inp.shootDown) {
      taker.charging = Math.min(1, (taker.charging || 0) + dt / 0.85);
    } else if (taker.charging > 0) {
      const c = taker.charging;
      stopCharge(state, taker);
      userShoot(state, taker, c, inp, { instant: true });
      releasePenalty(state);
      return;
    }
    state.userCharge = taker.charging > 0 ? taker.charging : 0;
    state.userAiming = taker.charging > 0;
    if (pen.timer <= 0) {
      taker.charging = 0;
      userShoot(state, taker, 0.45, inp, { instant: true });
      releasePenalty(state);
    }
  } else if (pen.timer <= 0) {
    aiPenalty(state, taker, state.aiProfiles[pen.team]);
    releasePenalty(state);
  }
}

export function stepMatch(state, input, dt) {
  state.time += dt;

  if (state.phase === 'kickoff') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      state.phase = 'play';
      state.events.push({ type: 'play' });
    }
    return;
  }

  if (state.phase === 'goal') {
    state.phaseTimer -= dt;
    if (state.goalFx) state.goalFx.t += dt;
    updateBall(state, dt);
    if (state.phaseTimer <= 0) {
      state.goalFx = null;
      resetKickoff(state, state.nextKickoffTeam);
    }
    return;
  }

  if (state.phase === 'restart') {
    const r = state.restart;
    if (r && r.type === 'corner') {
      // Two-phase corner: first the players jostle for space in the box, then
      // the delivery comes. A human taker gets the ball at the start of phase 2.
      r.timer -= dt;
      updateSetPieceJostle(state, dt);
      if (r.timer <= 0) {
        if (r.stage === 1) {
          r.stage = 2;
          const userTakes = !state.opts.autoUser && r.team === state.userTeam;
          r.timer = userTakes ? 0 : 0.55 + Math.random() * 0.35;
          if (userTakes) takeRestart(state);
        } else {
          takeRestart(state);
        }
      }
      return;
    }
    state.phaseTimer -= dt;
    // Let the taker and keeper settle visually.
    if (state.phaseTimer <= 0) takeRestart(state);
    return;
  }

  if (state.phase === 'penalty') {
    stepPenalty(state, input || {}, dt);
    return;
  }

  if (state.phase !== 'play') return;

  const inp = input || {};

  state.secondsLeft -= dt;
  const possTeam = state.ball.owner ? state.ball.owner.team : state.ball.lastTeam;
  if (possTeam === 0 || possTeam === 1) state.stats[possTeam].possession += dt;

  resolveControl(state);
  handleUserActions(state, inp, dt);

  state.switchCd = Math.max(0, state.switchCd - dt);
  state.switchHold = Math.max(0, (state.switchHold || 0) - dt);
  state.runCd = Math.max(0, state.runCd - dt);
  if (state.userHold) {
    state.userHold.timer -= dt;
    if (state.userHold.timer <= 0) state.userHold = null;
  }
  for (const p of state.players) {
    p.kickLock = Math.max(0, p.kickLock - dt);
    p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
    p.shootCd = Math.max(0, p.shootCd - dt);
    p.burstCooldown = Math.max(0, p.burstCooldown - dt);
    p.recoverTimer = Math.max(0, p.recoverTimer - dt);
    p.contactCd = Math.max(0, (p.contactCd || 0) - dt);
    p.openTouchTimer = Math.max(0, (p.openTouchTimer || 0) - dt);
    p.settleTimer = Math.max(0, p.settleTimer - dt);
    p.runHalt = Math.max(0, p.runHalt - dt);
    if (p.manualRun) {
      p.manualRun.timer -= dt;
      // A manual run is limited: when the time is up the player halts his sprint.
      if (p.manualRun.timer <= 0) { p.manualRun = null; p.runHalt = 0.6; }
      else if (state.ball.owner === p) p.manualRun = null;
    }
  }

  // Pressers: nearest active outfield player to the ball for each team. In a
  // human match the user team has no AI presser: the user presses, jockeys and tackles.
  for (const team of [0, 1]) {
    if (!state.opts.autoUser && team === state.userTeam) {
      state.presser[team] = state.userId;
      continue;
    }
    const pr = nearestOutfield(state, team, state.ball.x, state.ball.y);
    state.presser[team] = pr ? pr.id : null;
  }
  updateMarks(state);

  const user = state.opts.autoUser ? null : getUserPlayer(state);

  for (const p of state.players) {
    if (!active(p)) continue;
    if (p.state === 'windup') {
      // Shot wind-up: the shooter is planted and cannot move; a tackle or a
      // loose ball cancels the shot before the kick.
      p.stateTimer -= dt;
      p.vx *= Math.exp(-9 * dt);
      p.vy *= Math.exp(-9 * dt);
      if (state.ball.owner !== p) {
        p.state = 'idle'; p.stateTimer = 0; p.pendingShot = null; p.charging = 0;
      } else if (p.stateTimer <= 0) {
        finishWindup(state, p);
      }
      continue;
    }
    if (p.state === 'stunned') {
      p.stateTimer -= dt;
      p.vx *= Math.exp(-7 * dt);
      p.vy *= Math.exp(-7 * dt);
      if (p.stateTimer <= 0) {
        p.state = 'idle';
        p.recoverTimer = Math.max(p.recoverTimer, 0.35);
      }
      continue;
    }
    if (p.state === 'tackle') {
      p.stateTimer -= dt;
      p.vx *= Math.exp(-2.4 * dt);
      p.vy *= Math.exp(-2.4 * dt);
      if (p.stateTimer <= 0) {
        p.state = 'idle';
        p.vx *= 0.35; p.vy *= 0.35;
        p.tackleResolved = false;
        // Getting back up takes a moment: a defender who slides in cannot instantly recover.
        p.recoverTimer = Math.max(p.recoverTimer, 0.85);
      }
      continue;
    }
    if (user && p === user) {
      userMove(state, user, inp, dt);
      continue;
    }
    updateAI(state, p, dt);
  }

  for (const p of state.players) {
    if (!active(p)) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const sp = Math.hypot(p.vx, p.vy);
    p.anim += sp * dt * 0.058 + (sp < 26 ? dt * 1.4 : 0);
    clampToField(p);
  }
  separatePlayers(state);
  for (const p of state.players) if (active(p)) clampToField(p);
  dribbleContacts(state);
  challengeOpenTouch(state);

  tackleChecks(state);
  if (state.phase === 'play') updateBall(state, dt);

  if (state.phase === 'play' && state.secondsLeft <= 0) {
    if (isDanger(state) && state.overtime < 2.2) state.overtime += dt;
    else endHalf(state);
  } else if (state.secondsLeft > 0) {
    state.overtime = 0;
  }
}
