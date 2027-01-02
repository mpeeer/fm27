/* Headless smoke test: runs full matches and rule checks without a browser. */
import { createMatch, stepMatch, startSecondHalf, startPenalty } from '../js/engine.js';
import { passTo, penaltySpotX, applyMove, startTackle } from '../js/actions.js';
import { STEP, PITCH as P, GOAL as G, WORLD as Wd, TUNE } from '../js/config.js';

let failures = 0;
function assert(cond, msg) {
  if (!cond) { failures++; console.error('FAIL:', msg); }
}

const BALL_SPEED_MAX = 1400;

function checkStep(state, label, where) {
  const b = state.ball;
  if (![b.x, b.y, b.z, b.vx, b.vy, b.vz].every(Number.isFinite)
    || b.x < -40 || b.x > Wd.w + 40 || b.y < -40 || b.y > Wd.h + 40
    || b.z < -0.1 || b.z > 260 || Math.hypot(b.vx, b.vy) > BALL_SPEED_MAX) {
    assert(false, `${label}: bad ball at ${where}: x=${b.x.toFixed(1)} y=${b.y.toFixed(1)} z=${b.z.toFixed(1)} v=${Math.hypot(b.vx, b.vy).toFixed(0)}`);
    b.vx = 0; b.vy = 0; b.vz = 0; b.z = 0;
    b.x = Math.min(Math.max(b.x, P.x0), P.x1); b.y = Math.min(Math.max(b.y, P.y0), P.y1);
  }
}

function checkPlayers(state, label, where) {
  let bad = 0;
  for (const p of state.players) {
    if (![p.x, p.y, p.vx, p.vy, p.stamina].every(Number.isFinite)) bad++;
    if (p.x < 0 || p.x > Wd.w || p.y < 0 || p.y > Wd.h || p.stamina < 0.05 || p.stamina > 1.01) bad++;
    if (Math.hypot(p.vx, p.vy) > 700) bad++;
  }
  assert(bad === 0, `${label}: bad player values at ${where} (${bad})`);
}

function checkMatchStats(s, label) {
  const gks = new Set(s.players.filter((p) => p.isGK).map((p) => p.name));
  const gkGoals = s.goals.filter((g) => gks.has(g.player) && !g.own);
  assert(gkGoals.length === 0, `${label}: goalkeeper credited with a non-own goal`);
  for (const team of [0, 1]) {
    const st = s.stats[team];
    const opp = s.stats[1 - team];
    assert(st.onTarget <= st.shots, `${label}: team ${team} onTarget ${st.onTarget} > shots ${st.shots}`);
    assert(opp.saves <= st.onTarget, `${label}: team ${1 - team} saves ${opp.saves} > team ${team} onTarget ${st.onTarget}`);
    assert(st.passesCompleted <= st.passes, `${label}: team ${team} completed passes exceed attempts`);
    assert(st.passes >= 0 && st.tackles >= 0 && st.possession >= 0, `${label}: negative stat for team ${team}`);
    const teamBookings = s.bookings.filter((b) => b.team === team);
    assert(teamBookings.filter((b) => b.card === 'yellow').length === st.yellows, `${label}: team ${team} yellow bookings mismatch`);
    assert(teamBookings.filter((b) => b.card === 'red').length === st.reds, `${label}: team ${team} red bookings mismatch`);
    assert(s.players.filter((p) => p.team === team && p.sentOff).length === st.reds, `${label}: team ${team} sent-off players mismatch`);
  }
  assert(s.goals.filter((g) => g.team === 0).length === s.score[0] && s.goals.filter((g) => g.team === 1).length === s.score[1], `${label}: score does not match goal list`);
}

function runAiMatch(home, away, difficulty, halfLength) {
  const s = createMatch({ homeTeamId: home, awayTeamId: away, difficulty, halfLength, autoUser: true });
  const types = {};
  let steps = 0;
  let stalled = 0, stallPhase = s.phase;
  while (s.phase !== 'full' && steps < 60 * 60 * 16) {
    stepMatch(s, null, STEP);
    checkStep(s, `${home}-${away}`, `step ${steps}`);
    for (const e of s.events) {
      const key = e.type + (e.restart ? ':' + e.restart : '');
      types[key] = (types[key] || 0) + 1;
    }
    s.events.length = 0;
    steps++;
    if (steps % 300 === 0) checkPlayers(s, `${home}-${away}`, `step ${steps}`);
    if (s.phase === 'half') startSecondHalf(s);
    if (s.phase === stallPhase && s.phase !== 'play') {
      stalled++;
      if (stalled > 60 * 8) { assert(false, `${home}-${away}: stuck in phase ${s.phase}`); break; }
    } else { stalled = 0; stallPhase = s.phase; }
  }
  assert(s.phase === 'full', `${home}-${away}: match did not reach full time`);
  checkPlayers(s, `${home}-${away}`, 'end');
  checkMatchStats(s, `${home}-${away}`);
  return { s, types, steps };
}

let totalGoals = 0, totalShots = 0, totalSaves = 0, totalPasses = 0, totalCompleted = 0;
let totalFouls = 0, totalCorners = 0, totalOffsides = 0, totalCards = 0, totalThrows = 0;
const pairs = [
  ['arsenal', 'chelsea', 'normal'],
  ['man-city', 'liverpool', 'hard'],
  ['coventry', 'sunderland', 'easy'],
  ['chelsea', 'arsenal', 'normal'],
];
for (const [h, a, d] of pairs) {
  const { s, types, steps } = runAiMatch(h, a, d, 270);
  const st = s.stats;
  totalGoals += s.score[0] + s.score[1];
  totalShots += st[0].shots + st[1].shots;
  totalSaves += st[0].saves + st[1].saves;
  totalPasses += st[0].passes + st[1].passes;
  totalCompleted += st[0].passesCompleted + st[1].passesCompleted;
  totalFouls += st[0].fouls + st[1].fouls;
  totalCorners += st[0].corners + st[1].corners;
  totalOffsides += st[0].offsides + st[1].offsides;
  totalCards += st[0].yellows + st[1].yellows + st[0].reds + st[1].reds;
  totalThrows += types['restart:throw'] || 0;
  console.log(`${h} ${s.score[0]}-${s.score[1]} ${a} [${d}] | shots ${st[0].shots}/${st[1].shots} onT ${st[0].onTarget}/${st[1].onTarget} saves ${st[0].saves}/${st[1].saves} pass ${st[0].passes}/${st[1].passes} cmp ${st[0].passesCompleted}/${st[1].passesCompleted} fouls ${st[0].fouls}/${st[1].fouls} corners ${st[0].corners}/${st[1].corners} offsides ${st[0].offsides}/${st[1].offsides} cards ${st[0].yellows}+${st[0].reds}/${st[1].yellows}+${st[1].reds} | throw-ins ${types['restart:throw'] || 0} | steps ${steps}`);
}
console.log(`TOTALS: goals ${totalGoals}, shots ${totalShots}, saves ${totalSaves}, passes ${totalPasses} (completed ${totalCompleted}), fouls ${totalFouls}, corners ${totalCorners}, offsides ${totalOffsides}, cards ${totalCards}, throw-ins ${totalThrows}`);
assert(totalGoals >= 2, 'AI matches should produce goals');
assert(totalShots > totalGoals, 'AI matches should produce shots');
assert(totalPasses > 200, 'AI matches should produce many passes');
assert(totalCompleted > totalPasses * 0.55, 'most passes should find a team-mate');
assert(totalThrows >= 5, 'AI matches should produce throw-ins');
assert(totalFouls >= 1, 'AI matches should produce fouls');
assert(G.depth > 0 && P.x1 > P.x0, 'pitch config looks sane');

// User-controlled match driven by a simple bot.
{
  const s = createMatch({ homeTeamId: 'arsenal', awayTeamId: 'chelsea', difficulty: 'normal', halfLength: 90, autoUser: false });
  const types = {};
  let fuel = 0, stalled = 0, stallPhase = s.phase;
  const rng = (() => { let x = 1234567; return () => ((x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff); })();
  for (let i = 0; i < 60 * 60 * 12 && s.phase !== 'full'; i++) {
    const u = s.players.find((p) => p.id === s.userId);
    const b = s.ball;
    const input = { ax: 0, ay: 0, sprint: false, shootDown: false, pass: false, tackle: false, switch: false };
    if (u && s.phase === 'play') {
      const hasBall = b.owner === u;
      const targetX = hasBall ? P.x1 - 150 : b.x + b.vx * 0.15;
      const targetY = hasBall ? P.cy + (u.y - P.cy) * 0.2 : b.y + b.vy * 0.15;
      const dx = targetX - u.x, dy = targetY - u.y;
      const d = Math.hypot(dx, dy) || 1;
      input.ax = dx / d; input.ay = dy / d;
      input.sprint = true;
      if (hasBall) {
        fuel++;
        if (u.x > P.x1 - 320 && Math.abs(u.y - P.cy) < 230) input.shootDown = fuel % 50 < 26;
        if (rng() < 0.012) input.pass = true;
      } else if (Math.hypot(b.x - u.x, b.y - u.y) < 44 && rng() < 0.004) input.tackle = true;
    }
    stepMatch(s, input, STEP);
    checkStep(s, 'user-match', `step ${i}`);
    for (const e of s.events) {
      const key = e.type + (e.restart ? ':' + e.restart : '');
      types[key] = (types[key] || 0) + 1;
    }
    s.events.length = 0;
    if (i % 300 === 0) checkPlayers(s, 'user-match', `step ${i}`);
    if (s.phase === 'half') startSecondHalf(s);
    if (s.phase === stallPhase && s.phase !== 'play') {
      stalled++;
      if (stalled > 60 * 8) { assert(false, `user-match: stuck in phase ${s.phase}`); break; }
    } else { stalled = 0; stallPhase = s.phase; }
  }
  assert(s.phase === 'full', 'user match reaches full time');
  checkPlayers(s, 'user-match', 'end');
  checkMatchStats(s, 'user-match');
  console.log(`USER MATCH arsenal ${s.score[0]}-${s.score[1]} chelsea | shots ${s.stats[0].shots}/${s.stats[1].shots} fouls ${s.stats[0].fouls}/${s.stats[1].fouls} restarts ${JSON.stringify(Object.fromEntries(Object.entries(types).filter(([k]) => k.startsWith('restart'))))} | phase ${s.phase}`);
}

/* ---------- Rule checks on controlled scenarios ---------- */

function freshPlay(autoUser = true) {
  const s = createMatch({ homeTeamId: 'arsenal', awayTeamId: 'chelsea', difficulty: 'normal', halfLength: 60, autoUser });
  s.phase = 'play';
  s.phaseTimer = 0;
  s.secondsLeft = 60;
  s.overtime = 0;
  s.restart = null;
  s.penalty = null;
  s.events.length = 0;
  const b = s.ball;
  b.owner = null; b.passTo = null; b.passTeam = null; b.passFrom = null;
  b.shot = null; b.offside = null; b.z = 0; b.vz = 0; b.vx = 0; b.vy = 0;
  for (const p of s.players) { p.vx = 0; p.vy = 0; p.kickLock = 5; p.stateTimer = 0; }
  return s;
}

// Throw-in.
{
  const s = freshPlay();
  const b = s.ball;
  b.x = P.cx; b.y = P.y0 + 2; b.vx = 0; b.vy = -320; b.lastTeam = 0;
  for (let i = 0; i < 12 && s.phase === 'play'; i++) stepMatch(s, null, STEP);
  assert(s.phase === 'restart' && s.restart && s.restart.type === 'throw' && s.restart.team === 1, 'throw-in awarded to the other team');
  for (let i = 0; i < 120 && s.phase === 'restart'; i++) stepMatch(s, null, STEP);
  assert(s.phase === 'play', 'throw-in is taken and play resumes');
}

// Corner and goal kick.
{
  const s = freshPlay();
  const b = s.ball;
  b.x = P.x1 - 4; b.y = P.y0 + 34; b.vx = 520; b.vy = 0; b.lastTeam = 1;
  for (let i = 0; i < 12 && s.phase === 'play'; i++) stepMatch(s, null, STEP);
  assert(s.phase === 'restart' && s.restart && s.restart.type === 'corner' && s.restart.team === 0, 'corner awarded when a defender puts the ball behind');
  assert(s.stats[0].corners === 1, 'corner is counted');
  assert(s.restart.stage === 1, 'corner starts with a positioning phase');
  let sawStage2 = false, anyMoved = false;
  const spots = new Map(s.players.map((p) => [p.id, { x: p.x, y: p.y }]));
  for (let i = 0; i < 160 && s.phase === 'restart'; i++) {
    stepMatch(s, null, STEP);
    if (s.restart && s.restart.stage === 2) sawStage2 = true;
    if (i === 30) {
      for (const p of s.players) {
        const q = spots.get(p.id);
        if (q && Math.hypot(p.x - q.x, p.y - q.y) > 2) anyMoved = true;
      }
    }
  }
  assert(sawStage2, 'corner passes through a second (delivery) phase');
  assert(anyMoved, 'players jostle for position during the corner setup');
  assert(s.phase === 'play', 'corner is taken and play resumes');
}
{
  const s = freshPlay();
  const b = s.ball;
  b.x = P.x1 - 4; b.y = P.y0 + 34; b.vx = 520; b.vy = 0; b.lastTeam = 0;
  for (let i = 0; i < 12 && s.phase === 'play'; i++) stepMatch(s, null, STEP);
  assert(s.phase === 'restart' && s.restart && s.restart.type === 'goalkick' && s.restart.team === 1, 'goal kick awarded when an attacker puts the ball behind');
  for (let i = 0; i < 140 && s.phase === 'restart'; i++) stepMatch(s, null, STEP);
  assert(s.phase === 'play', 'goal kick is taken and play resumes');
}

// Goal.
{
  const s = freshPlay();
  const gk = s.players.find((p) => p.team === 1 && p.isGK);
  gk.x = P.x1 - 6; gk.y = P.cy + 34;
  for (const p of s.players) {
    if (p !== gk) { p.x = P.cx; p.y = p.team === 0 ? P.y0 + 60 : P.y1 - 60; }
  }
  const b = s.ball;
  b.x = P.x1 - 58; b.y = P.cy - 18; b.vx = 430; b.vy = 0; b.lastTeam = 0;
  let scored = false;
  for (let i = 0; i < 40 && !scored; i++) {
    stepMatch(s, null, STEP);
    scored = s.phase === 'goal';
  }
  assert(scored && s.score[0] === 1, 'a shot over the line inside the posts is a goal');
  assert(s.events.some((e) => e.type === 'goal' && e.team === 0), 'goal event is emitted');
  for (let i = 0; i < 240 && s.phase !== 'kickoff'; i++) stepMatch(s, null, STEP);
  assert(s.phase === 'kickoff', 'play restarts with a kick-off after a goal');
}

// Offside.
{
  const s = freshPlay();
  const passer = s.players.find((p) => p.team === 0 && p.role === 'LCM');
  const striker = s.players.find((p) => p.team === 0 && p.role === 'LST');
  let idx = 0;
  for (const p of s.players) {
    if (p === passer || p === striker) continue;
    if (p.isGK && p.team === 1) { p.x = P.x1 - 6; p.y = P.cy; continue; }
    if (p.team === 1) { p.x = 900 - (idx % 4) * 14; p.y = P.y0 + 90 + (idx % 9) * 72; }
    else { p.x = 260 + (idx % 5) * 30; p.y = P.y0 + 80 + (idx % 8) * 80; }
    idx++;
    p.kickLock = 5;
  }
  passer.x = 960; passer.y = P.cy; passer.dir = 0; passer.kickLock = 0;
  striker.x = 1035; striker.y = P.cy + 10; striker.dir = 0; striker.kickLock = 0;
  s.ball.x = passer.x + 12; s.ball.y = passer.y;
  passTo(s, passer, striker, 0, { lead: 0.2 });
  let offside = false;
  for (let i = 0; i < 90 && !offside; i++) {
    stepMatch(s, null, STEP);
    offside = s.phase === 'restart' && s.restart && s.restart.reason === 'offside';
  }
  assert(offside, 'passing to a striker beyond the last defender is given offside');
  assert(s.stats[0].offsides === 1, 'offside is counted for the attacking team');
  assert(s.restart && s.restart.team === 1 && s.restart.type === 'freekick', 'offside gives a free kick to the defending team');
}

// Penalty: AI taker, and user taker with a charged shot.
{
  const s = freshPlay(true);
  startPenalty(s, 0, penaltySpotX(0));
  assert(s.phase === 'penalty' && s.penalty && s.penalty.team === 0, 'penalty phase starts');
  const defGk = s.players.find((p) => p.team === 1 && p.isGK && !p.sentOff);
  assert(defGk && Math.abs(defGk.x - (P.x1 - 3)) < 0.1, 'penalty keeper waits on his goal line');
  const shotsBefore = s.stats[0].shots;
  let taken = false;
  for (let i = 0; i < 120 && s.phase === 'penalty'; i++) stepMatch(s, null, STEP);
  taken = s.stats[0].shots === shotsBefore + 1 && s.phase === 'play';
  assert(taken, 'AI penalty taker shoots and play resumes');
  for (let i = 0; i < 60; i++) { stepMatch(s, null, STEP); checkStep(s, 'ai-penalty', `step ${i}`); }
}
{
  const s = freshPlay(false);
  startPenalty(s, 0, penaltySpotX(0));
  assert(s.phase === 'penalty' && s.userId === s.penalty.takerId, 'user controls the penalty taker');
  const shotsBefore = s.stats[0].shots;
  const hold = { ax: 0, ay: -1, sprint: false, shootDown: true, pass: false, tackle: false, switch: false };
  for (let i = 0; i < 24 && s.phase === 'penalty'; i++) stepMatch(s, hold, STEP);
  assert(s.phase === 'penalty' && s.userCharge > 0.3, 'charging a penalty builds shot power');
  stepMatch(s, { ...hold, shootDown: false }, STEP);
  assert(s.phase === 'play' && s.stats[0].shots === shotsBefore + 1, 'releasing shoot takes the user penalty');
  for (let i = 0; i < 60; i++) { stepMatch(s, null, STEP); checkStep(s, 'user-penalty', `step ${i}`); }
  checkMatchStats(s, 'penalty-check');
}
// AI penalty conversion: real penalties are converted most of the time.
{
  const trials = 20;
  let goals = 0, onTarget = 0;
  for (let t = 0; t < trials; t++) {
    const s = createMatch({ homeTeamId: 'arsenal', awayTeamId: 'chelsea', difficulty: 'normal', halfLength: 60, autoUser: true });
    startPenalty(s, 0, penaltySpotX(0));
    for (let k = 0; k < 150 && s.phase === 'penalty'; k++) stepMatch(s, null, STEP);
    onTarget += s.stats[0].onTarget;
    for (let k = 0; k < 45; k++) {
      stepMatch(s, null, STEP);
      if (s.score[0] > 0) { goals++; break; }
      if (s.phase !== 'play') break;
    }
    checkMatchStats(s, `penalty-trial-${t}`);
  }
  assert(onTarget >= 15, `AI penalties mostly hit the target (${onTarget}/${trials})`);
  assert(goals >= 9 && goals <= 19, `AI penalties convert at a realistic rate (${goals}/${trials})`);
  console.log(`AI penalty conversion: ${goals}/${trials} scored, ${onTarget} on target`);
}

/* ---------- FC 27-style feel checks ---------- */

function blankInput(over = {}) {
  return {
    ax: 0, ay: 0, sprint: false, shootDown: false, throughDown: false,
    pass: false, tackle: false, switch: false, run: false, ...over,
  };
}

// Momentum: a sprint builds up over time and a hard turn at speed costs acceleration.
{
  const s = freshPlay(true);
  const p = s.players.find((x) => x.team === 0 && x.role === 'LCM');
  p.x = 300; p.y = 486; p.dir = 0; p.vx = 0; p.vy = 0; p.stamina = 1; p.sprintRamp = 0; p.recoverTimer = 0;
  const top = TUNE.outSpeed * TUNE.sprintMul;
  for (let i = 0; i < 10; i++) applyMove(p, 1, 0, true, TUNE.outSpeed, STEP);
  const early = Math.hypot(p.vx, p.vy);
  for (let i = 0; i < 90; i++) applyMove(p, 1, 0, true, TUNE.outSpeed, STEP);
  const late = Math.hypot(p.vx, p.vy);
  assert(early < top * 0.82, `sprint builds up instead of snapping to top speed (early ${early.toFixed(1)} / top ${top.toFixed(1)})`);
  assert(late > top * 0.9, `a held sprint reaches full speed (late ${late.toFixed(1)} / top ${top.toFixed(1)})`);
  const before = Math.hypot(p.vx, p.vy);
  applyMove(p, -1, 0, false, TUNE.outSpeed, STEP);
  assert(Math.hypot(p.vx, p.vy) < before * 0.985, 'a sharp turn at speed costs momentum');
}

// Wind-up shooting: releasing shoot starts a backswing; the kick comes after it.
{
  const s = freshPlay(false);
  const u = s.players.find((x) => x.id === s.userId);
  for (const p of s.players) { p.kickLock = 10; }
  for (const p of s.players) if (p.team === 1) { p.x = P.x0 + 120 + (p.id % 6) * 8; p.y = P.y0 + 80 + (p.id % 7) * 30; }
  u.x = 600; u.y = 486; u.dir = 0; u.vx = 0; u.vy = 0; u.kickLock = 0; u.settleTimer = 0; u.stamina = 1;
  const b = s.ball;
  b.owner = u; b.x = u.x + 12; b.y = u.y; b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0; b.spin = 0;
  const shotsBefore = s.stats[0].shots;
  const hold = blankInput({ shootDown: true });
  for (let i = 0; i < 22; i++) stepMatch(s, hold, STEP);
  stepMatch(s, blankInput(), STEP);
  assert(s.stats[0].shots === shotsBefore && u.state === 'windup', 'releasing a shot starts a wind-up before the kick');
  for (let i = 0; i < 40 && s.stats[0].shots === shotsBefore; i++) stepMatch(s, blankInput(), STEP);
  assert(s.stats[0].shots === shotsBefore + 1, 'the shot is struck when the wind-up finishes');
  checkStep(s, 'windup', 'end');
}

// Contextual first touch: a pass received under pressure is a heavy touch. The
// ball squirts away loose, so clean control comes later than with a clean pass.
{
  function receive(markerDist) {
    const s = freshPlay(true);
    for (const p of s.players) { p.kickLock = 10; p.x = P.x0 + 60 + (p.id % 6) * 26; p.y = P.y0 + 60 + (p.id % 9) * 22; }
    const passer = s.players.find((p) => p.team === 0 && p.role === 'RCM');
    const receiver = s.players.find((p) => p.team === 0 && p.role === 'LST');
    const marker = s.players.find((p) => p.team === 1 && p.role === 'RCB');
    passer.x = 500; passer.y = 486; passer.dir = 0; passer.kickLock = 0; passer.stamina = 1;
    receiver.x = 640; receiver.y = 486; receiver.dir = Math.PI; receiver.kickLock = 0; receiver.stamina = 1; receiver.vx = 0; receiver.vy = 0;
    marker.x = 640 + markerDist; marker.y = 486;
    s.ball.x = passer.x + 12; s.ball.y = 486; s.ball.z = 0; s.ball.vx = 0; s.ball.vy = 0;
    passTo(s, passer, receiver, 0, { lead: 0 });
    let heavyAt = null, ownedAt = null, looseAfterHeavy = false;
    for (let i = 0; i < 260 && ownedAt === null; i++) {
      stepMatch(s, null, STEP);
      if (heavyAt === null && s.events.some((e) => e.type === 'touch' && e.heavy)) heavyAt = i;
      if (heavyAt !== null && i > heavyAt && s.ball.owner !== receiver) looseAfterHeavy = true;
      if (s.ball.owner === receiver) ownedAt = i;
    }
    return { s, receiver, heavyAt, ownedAt, looseAfterHeavy };
  }
  const clean = receive(170);
  assert(clean.s.ball.owner === clean.receiver && clean.heavyAt === null, 'the receiver collects a clean pass without a heavy touch');
  const heavy = receive(8);
  assert(heavy.heavyAt !== null, 'a pass received under pressure is a heavy touch');
  assert(heavy.looseAfterHeavy, 'a heavy touch leaves the ball loose instead of sticking to the receiver');
  assert(heavy.ownedAt !== null && heavy.ownedAt > clean.ownedAt + 8, `a heavy touch delays clean control (${heavy.ownedAt} vs ${clean.ownedAt} frames)`);
  assert(clean.s.stats[0].passesCompleted === 1 && heavy.s.stats[0].passesCompleted === 1, 'a completed pass is counted once the ball is controlled');
}

// Sprint touches leave the ball open: a close opponent can poke it away.
{
  const s = freshPlay(true);
  for (const p of s.players) { p.kickLock = 10; p.x = P.x0 + 60 + (p.id % 6) * 20; p.y = P.y0 + 60 + (p.id % 9) * 20; }
  const carrier = s.players.find((p) => p.team === 0 && p.role === 'LST');
  const def = s.players.find((p) => p.team === 1 && p.role === 'RCB');
  let pokes = 0, lastToucher = null;
  for (let t = 0; t < 20 && pokes === 0; t++) {
    carrier.x = 600; carrier.y = 486; carrier.dir = 0; carrier.vx = 100; carrier.vy = 0; carrier.kickLock = 0; carrier.decideTimer = 5; carrier.stamina = 1; carrier.state = 'idle';
    carrier.sprintRamp = 1; carrier.sprinting = true; carrier.settleTimer = 0; carrier.charging = 0; carrier.throughCharge = 0; carrier.recoverTimer = 0; carrier.openTouchTimer = 0.24; carrier.touchTimer = 0.3;
    def.x = 622; def.y = 486; def.vx = 0; def.vy = 0; def.kickLock = 10; def.state = 'idle'; def.recoverTimer = 0; def.contactCd = 0; def.tackleCooldown = 5; def.decideTimer = 5;
    const b = s.ball; b.owner = carrier; b.x = 627; b.y = 486; b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0; b.spin = 0; b.passTo = null; b.passTeam = null; b.offside = null; b.shot = null;
    stepMatch(s, null, STEP);
    if (s.ball.owner !== carrier) { pokes++; lastToucher = s.ball.lastTouch; }
  }
  assert(pokes >= 1, 'sprint touches leave the ball open to a poke from a close opponent');
  assert(lastToucher === def, 'the poking defender gets the last touch');
}

// Shoulder contact: an off-balance dribble keeps the ball and the momentum; the
// defender who is beside the carrier is knocked off stride.
{
  const s = freshPlay(true);
  for (const p of s.players) { p.kickLock = 10; p.x = P.x0 + 80 + (p.id % 5) * 24; p.y = P.y0 + 70 + (p.id % 7) * 24; }
  const carrier = s.players.find((p) => p.team === 0 && p.role === 'LST');
  const def = s.players.find((p) => p.team === 1 && p.role === 'RCB');
  carrier.x = 600; carrier.y = 486; carrier.dir = 0; carrier.vx = 100; carrier.vy = 0; carrier.kickLock = 0; carrier.decideTimer = 5; carrier.stamina = 1; carrier.recoverTimer = 0; carrier.openTouchTimer = 0; carrier.state = 'idle'; carrier.sprintRamp = 1;
  def.x = 600; def.y = 510; def.vx = 0; def.vy = 0; def.kickLock = 10; def.state = 'idle'; def.recoverTimer = 0; def.contactCd = 0; def.decideTimer = 5;
  const b = s.ball; b.owner = carrier; b.x = carrier.x + 14; b.y = 486; b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0; b.spin = 0;
  stepMatch(s, null, STEP);
  assert(s.ball.owner === carrier, 'the carrier keeps the ball through shoulder contact from the side');
  assert(def.recoverTimer > 0.2 && def.contactCd > 0.5, 'the badly placed defender is knocked off stride');
  assert(Math.hypot(carrier.vx, carrier.vy) > 80, 'the carrier keeps his forward momentum');
}

// AI free kicks in range: the taker owns the ball through the wind-up and the strike
// comes when the wind-up ends (before, the loose ball cancelled the wind-up at once).
{
  let windupShots = 0;
  for (let t = 0; t < 14 && windupShots === 0; t++) {
    const s = freshPlay(true);
    for (const p of s.players) { p.kickLock = 10; p.x = P.x0 + 120 + (p.id % 5) * 10; p.y = P.y0 + 110 + (p.id % 6) * 30; }
    const carrier = s.players.find((p) => p.team === 0 && p.role === 'RST');
    const def = s.players.find((p) => p.team === 1 && p.role === 'RCB');
    carrier.x = 1000; carrier.y = 486; carrier.dir = 0; carrier.vx = 0; carrier.vy = 0; carrier.kickLock = 0; carrier.state = 'idle'; carrier.decideTimer = 5; carrier.settleTimer = 0; carrier.stamina = 1;
    def.x = 985; def.y = 486; def.vx = 0; def.vy = 0; def.state = 'idle'; def.tackleCooldown = 0; def.recoverTimer = 0; def.contactCd = 0; def.decideTimer = 5;
    const b = s.ball; b.owner = carrier; b.x = carrier.x + 12; b.y = 486; b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0; b.spin = 0; b.passTo = null; b.offside = null;
    assert(startTackle(s, def, 0) === true, 'the defender can slide in from behind');
    stepMatch(s, null, STEP);
    assert(s.phase === 'restart' && s.restart && s.restart.type === 'freekick' && s.restart.team === 0, 'a slide from behind gives a free kick');
    s.events.length = 0;
    let windupFrames = 0;
    for (let i = 0; i < 300 && !s.events.some((e) => e.type === 'shot'); i++) {
      stepMatch(s, null, STEP);
      if (s.players.some((p) => p.state === 'windup')) windupFrames++;
    }
    if (s.events.some((e) => e.type === 'shot' && e.team === 0) && windupFrames >= 8) windupShots++;
  }
  assert(windupShots >= 1, 'an AI free kick in range is struck after its wind-up');
}

// A foul during the wind-up cancels the shot.
{
  const s = freshPlay(false);
  for (const p of s.players) p.kickLock = 10;
  const u = s.players.find((x) => x.id === s.userId);
  const defender = s.players.find((p) => p.team === 1 && p.role === 'RCB');
  for (const p of s.players) {
    if (p.team === 1 && p !== defender) { p.x = P.x0 + 130 + (p.id % 5) * 10; p.y = P.y0 + 90 + (p.id % 6) * 24; }
    if (p.team === 0 && p !== u) { p.x = P.x0 + 150 + (p.id % 5) * 12; p.y = P.y1 - 130 - (p.id % 4) * 14; }
  }
  u.x = 600; u.y = 486; u.dir = 0; u.vx = 0; u.vy = 0; u.kickLock = 0; u.settleTimer = 0; u.stamina = 1; u.state = 'idle';
  defender.x = 577; defender.y = 486; defender.vx = 0; defender.vy = 0; defender.kickLock = 0; defender.state = 'idle'; defender.tackleCooldown = 0; defender.recoverTimer = 0; defender.contactCd = 0; defender.decideTimer = 5;
  const b = s.ball; b.owner = u; b.x = u.x + 12; b.y = u.y; b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0; b.spin = 0;
  for (let i = 0; i < 18; i++) stepMatch(s, blankInput({ shootDown: true }), STEP);
  stepMatch(s, blankInput(), STEP);
  assert(u.state === 'windup', 'the user shot is winding up');
  const shotsBefore = s.stats[s.userTeam].shots;
  assert(startTackle(s, defender, 0) === true, 'a defender slides in during the wind-up');
  for (let i = 0; i < 60; i++) stepMatch(s, blankInput(), STEP);
  assert(u.pendingShot === null, 'the foul cancels the shot wind-up');
  assert(s.stats[s.userTeam].shots === shotsBefore, 'no shot is counted when the wind-up is cancelled');
}

// Jockey and manual switching: moving toward the carrier without sprint puts the
// defender in a jockey stance; Q switches to another defender, the old defender
// leaves the stance, and the pick holds for a moment before auto-switch returns.
{
  const s = createMatch({ homeTeamId: 'arsenal', awayTeamId: 'chelsea', difficulty: 'normal', halfLength: 60, autoUser: false });
  s.phase = 'play'; s.secondsLeft = 60; s.restart = null; s.penalty = null; s.events.length = 0;
  for (const p of s.players) { p.kickLock = 10; p.x = P.x0 + 80 + (p.id % 5) * 20; p.y = P.y0 + 80 + (p.id % 7) * 24; p.vx = 0; p.vy = 0; p.state = 'idle'; }
  const carrier = s.players.find((p) => p.team === 1 && p.role === 'LST');
  const near = s.players.find((p) => p.team === 0 && p.role === 'LCB');
  const other = s.players.find((p) => p.team === 0 && p.role === 'RCM');
  carrier.x = 600; carrier.y = 486; carrier.dir = Math.PI; carrier.vx = 0; carrier.vy = 0; carrier.kickLock = 0; carrier.decideTimer = 5; carrier.settleTimer = 0; carrier.stamina = 0.1;
  near.x = 556; near.y = 486; other.x = 760; other.y = 486;
  const b = s.ball; b.owner = carrier; b.x = carrier.x - 14; b.y = 486; b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0; b.spin = 0; b.passTo = null; b.offside = null; b.lastTouch = carrier; b.lastTeam = 1;
  s.userId = null; s.switchCd = 0; s.switchHold = 0; s.userHold = null;
  for (let i = 0; i < 6; i++) stepMatch(s, blankInput({ ay: 0.3 }), STEP);
  assert(s.userId === near.id && near.jockeying === true, 'moving toward the carrier without sprint puts the defender in a jockey stance');
  stepMatch(s, blankInput({ switch: true }), STEP);
  assert(s.userId !== near.id && s.userId !== null, 'Q switches to another defender');
  assert(near.jockeying === false, 'the previous defender leaves the jockey stance after the switch');
  const picked = s.userId;
  for (let i = 0; i < 40; i++) stepMatch(s, blankInput(), STEP);
  assert(s.userId === picked, 'the picked defender stays under control while the switch hold lasts');
  let autoSwitched = false;
  for (let i = 0; i < 300 && !autoSwitched; i++) {
    stepMatch(s, blankInput(), STEP);
    if (s.userId !== picked) autoSwitched = true;
  }
  assert(autoSwitched, 'after the hold, the auto-switch returns to a nearer defender');
}

// A sent-off user player is replaced by a team-mate, not an opponent (userTeam 1).
{
  const s = createMatch({ homeTeamId: 'arsenal', awayTeamId: 'chelsea', difficulty: 'normal', halfLength: 60, autoUser: false, userTeam: 1 });
  s.phase = 'play'; s.secondsLeft = 60; s.restart = null; s.penalty = null; s.events.length = 0;
  for (const p of s.players) { p.kickLock = 10; p.x = P.x0 + 80 + (p.id % 5) * 12; p.y = P.y0 + 100 + (p.id % 6) * 30; p.vx = 0; p.vy = 0; p.state = 'idle'; }
  const victim = s.players.find((p) => p.team === 0 && p.role === 'LST');
  const offender = s.players.find((p) => p.team === 1 && p.role === 'RCB');
  victim.x = 1080; victim.y = 486; victim.dir = 0; victim.vx = 0; victim.vy = 0; victim.kickLock = 0; victim.decideTimer = 5; victim.settleTimer = 0; victim.stamina = 1;
  offender.x = 1055; offender.y = 486; offender.vx = 0; offender.vy = 0; offender.kickLock = 10; offender.state = 'idle'; offender.tackleCooldown = 0; offender.recoverTimer = 0; offender.contactCd = 0; offender.decideTimer = 5;
  const b = s.ball; b.owner = victim; b.x = victim.x + 12; b.y = 486; b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0; b.spin = 0; b.passTo = null; b.offside = null;
  s.userId = offender.id;
  assert(startTackle(s, offender, 0) === true, 'the last defender can slide in from behind');
  stepMatch(s, blankInput(), STEP);
  assert(offender.sentOff === true, 'a foul from behind stops a clear goal chance: red card');
  const now = s.players.find((p) => p.id === s.userId);
  assert(now && now.team === 1 && !now.sentOff, 'the user keeps a team-mate after the sending-off');
}

// After a pickup the user needs a short settle before the next pass.
{
  const s = freshPlay(false);
  for (const p of s.players) { p.kickLock = 10; p.x = P.x0 + 70 + (p.id % 6) * 22; p.y = P.y0 + 70 + (p.id % 8) * 22; }
  const u = s.players.find((x) => x.id === s.userId);
  const mate = s.players.find((p) => p.team === 0 && p.role === 'LCM');
  mate.x = 560; mate.y = 486; mate.dir = 0; mate.kickLock = 0;
  u.x = 660; u.y = 486; u.dir = Math.PI; u.vx = 0; u.vy = 0; u.kickLock = 0; u.settleTimer = 0; u.stamina = 1;
  s.ball.x = 572; s.ball.y = 486; s.ball.z = 0; s.ball.vx = 0; s.ball.vy = 0;
  passTo(s, mate, u, 0, { lead: 0 });
  for (let i = 0; i < 200 && s.ball.owner !== u; i++) stepMatch(s, blankInput(), STEP);
  assert(s.ball.owner === u && u.settleTimer > 0, 'the user picks up the pass with a short settle');
  const passesBefore = s.stats[0].passes;
  stepMatch(s, blankInput({ pass: true }), STEP);
  assert(s.ball.owner === u && s.stats[0].passes === passesBefore, 'the user cannot pass before the ball is settled');
  for (let i = 0; i < 12; i++) stepMatch(s, blankInput(), STEP);
  stepMatch(s, blankInput({ pass: true }), STEP);
  assert(s.ball.owner !== u && s.stats[0].passes === passesBefore + 1, 'once settled, the pass goes through');
}

// Manual team-mate run: sprints into the channel, halts after a limited time, and can be re-triggered.
{
  const s = freshPlay(false);
  const u = s.players.find((x) => x.id === s.userId);
  for (const p of s.players) {
    p.kickLock = 10;
    if (p.team === 1) { p.x = 1090 + (p.id % 4) * 14; p.y = 200 + (p.id % 8) * 40; }
    else if (p !== u) { p.x = 420 + (p.id % 5) * 60; p.y = 240 + (p.id % 7) * 70; }
  }
  u.x = 520; u.y = 486; u.dir = 0; u.vx = 0; u.vy = 0; u.kickLock = 0; u.settleTimer = 0; u.stamina = 1;
  const b = s.ball;
  b.owner = u; b.x = u.x + 12; b.y = u.y; b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0; b.spin = 0;
  stepMatch(s, blankInput({ run: true }), STEP);
  const runner = s.players.find((p) => p.team === 0 && p.manualRun);
  assert(!!(runner && runner !== u && !runner.isGK), 'RUN triggers a team-mate run');
  if (runner) {
    const x0 = runner.x, y0 = runner.y;
    let maxProg = 0, sprinted = false;
    for (let i = 0; i < 60 * 5; i++) {
      stepMatch(s, blankInput(), STEP);
      if (runner.sprinting) sprinted = true;
      maxProg = Math.max(maxProg, runner.x - x0);
      if (!runner.manualRun || s.ball.owner !== u) break;
    }
    assert(sprinted, 'the triggered runner sprints');
    assert(runner.manualRun === null, 'a manual run stops after a limited time');
    assert(runner.runHalt > 0, 'the runner halts his sprint when the manual run ends');
    assert(maxProg > 40, `the manual runner covers ground (${maxProg.toFixed(0)}px)`);
    assert(Math.abs(runner.y - y0) > 18, 'the manual run moves into a channel instead of a straight line');
    stepMatch(s, blankInput({ run: true }), STEP);
    assert(s.players.some((p) => p.team === 0 && p.manualRun), 'pressing RUN again starts another run');
  }
}

// Passive team-mates: AI team-mates do not chase a loose ball or press for the user.
{
  const s = freshPlay(false);
  for (const p of s.players) p.kickLock = 10;
  const u = s.players.find((x) => x.id === s.userId);
  const mate = s.players.find((x) => x.team === 0 && x.role === 'LCB');
  let idx = 0;
  for (const p of s.players) {
    if (p === u || p === mate) continue;
    if (p.team === 0) { p.x = 120 + (idx % 4) * 22; p.y = 140 + (idx % 5) * 26; }
    else { p.x = 1090 + (idx % 4) * 16; p.y = 190 + (idx % 6) * 30; }
    idx++;
  }
  u.x = 680; u.y = 486; u.vx = 0; u.vy = 0; u.settleTimer = 0; u.kickLock = 0;
  mate.x = 600; mate.y = 486; mate.vx = 0; mate.vy = 0; mate.state = 'idle'; mate.kickLock = 0; mate.decideTimer = 0;
  const b = s.ball;
  b.owner = null; b.passTo = null; b.passTeam = null; b.passFrom = null; b.lastTouch = null; b.lastTeam = null;
  b.x = 630; b.y = 486; b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0; b.spin = 0;
  let chased = false;
  for (let i = 0; i < 60; i++) {
    stepMatch(s, blankInput(), STEP);
    if (mate.state === 'tackle') chased = true;
  }
  assert(s.presser[0] === u.id, 'the user is his team\'s only presser');
  assert(s.ball.owner === null && !chased, 'AI team-mates do not chase or tackle for the user on their own');
  assert(mate.x < 600 - 8, 'the AI team-mate holds his defensive shape instead of hunting the ball');
}

// Jockey: moving toward the ball carrier without sprint faces the ball; sprinting turns it off.
{
  const s = freshPlay(false);
  for (const p of s.players) p.kickLock = 10;
  const u = s.players.find((x) => x.id === s.userId);
  const carrier = s.players.find((p) => p.team === 1 && p.role === 'RCM');
  for (const p of s.players) {
    if (p === u || p === carrier) continue;
    p.x = 100 + (p.id % 5) * 20; p.y = 120 + (p.id % 7) * 20;
  }
  carrier.x = 700; carrier.y = 486; carrier.vx = 0; carrier.vy = 0; carrier.dir = Math.PI; carrier.decideTimer = 5; carrier.stamina = 1; carrier.kickLock = 0;
  u.x = 650; u.y = 486; u.vx = 0; u.vy = 0; u.dir = 0; u.stamina = 1; u.kickLock = 0; u.recoverTimer = 0;
  const b = s.ball;
  b.owner = carrier; b.x = carrier.x - 14; b.y = 486; b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0; b.spin = 0;
  for (let i = 0; i < 10; i++) stepMatch(s, blankInput({ ax: 1, ay: 0 }), STEP);
  assert(u.jockeying === true, 'moving toward the ball carrier without sprint sets a jockey stance');
  const fa = Math.atan2(s.ball.y - u.y, s.ball.x - u.x);
  const faceDot = Math.cos(fa - u.dir);
  assert(faceDot > 0.9, `the jockeying defender faces the ball (dot ${faceDot.toFixed(2)})`);
  for (let i = 0; i < 6; i++) stepMatch(s, blankInput({ ax: 1, ay: 0, sprint: true }), STEP);
  assert(u.jockeying === false, 'sprinting turns the jockey stance off');
}

// Positioning over recovery: a slide tackle leaves the defender recovering and slower to accelerate.
{
  const s = freshPlay(true);
  const p = s.players.find((x) => x.team === 0 && x.role === 'LB');
  p.x = 400; p.y = 400; p.vx = 0; p.vy = 0; p.state = 'idle'; p.tackleCooldown = 0; p.recoverTimer = 0;
  assert(startTackle(s, p, 0) === true, 'slide tackle starts');
  for (let i = 0; i < 30 && p.state === 'tackle'; i++) stepMatch(s, null, STEP);
  assert(p.state === 'idle' && p.recoverTimer > 0.5, `a slide tackle leaves the defender recovering (${p.recoverTimer.toFixed(2)}s)`);
  const a = { vx: 0, vy: 0, dir: 0, stamina: 1, sprintRamp: 0, recoverTimer: 0.85 };
  const c = { vx: 0, vy: 0, dir: 0, stamina: 1, sprintRamp: 0, recoverTimer: 0 };
  for (let i = 0; i < 20; i++) {
    applyMove(a, 1, 0, true, TUNE.outSpeed, STEP);
    applyMove(c, 1, 0, true, TUNE.outSpeed, STEP);
  }
  assert(Math.hypot(a.vx, a.vy) < Math.hypot(c.vx, c.vy) - 4, 'a recovering defender cannot accelerate like a fresh one');
}

// Ball weight: side spin curls a ball in flight.
{
  const s = freshPlay(true);
  for (const p of s.players) { p.kickLock = 10; p.x = 200 + (p.id % 4) * 30; p.y = 150 + (p.id % 6) * 30; }
  const b = s.ball;
  b.owner = null; b.x = 600; b.y = 486; b.z = 20; b.vx = 300; b.vy = 0; b.vz = 200; b.spin = 1; b.lastTeam = 0;
  for (let i = 0; i < 45; i++) stepMatch(s, null, STEP);
  assert(s.ball.y > 486 + 4, `side spin curls the ball (dy ${(s.ball.y - 486).toFixed(1)})`);
  checkStep(s, 'spin', 'end');
}

// Manual through ball: hold to weight it, release to send it exactly where the stick points.
{
  function through(holdFrames) {
    const s = freshPlay(false);
    const u = s.players.find((x) => x.id === s.userId);
    for (const p of s.players) {
      p.kickLock = 10;
      if (p.team === 1) { p.x = 1050 + (p.id % 4) * 12; p.y = 180 + (p.id % 7) * 30; }
      else if (p !== u) { p.x = 320 + (p.id % 5) * 30; p.y = 200 + (p.id % 6) * 35; }
    }
    u.x = 520; u.y = 486; u.dir = 0; u.vx = 0; u.vy = 0; u.kickLock = 0; u.settleTimer = 0; u.stamina = 1;
    const b = s.ball;
    b.owner = u; b.x = u.x + 12; b.y = u.y; b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0; b.spin = 0;
    const ax = 0.8, ay = -0.6;
    for (let i = 0; i < holdFrames; i++) stepMatch(s, blankInput({ ax, ay, throughDown: true }), STEP);
    const charging = s.userCharge > 0 && s.userChargeKind === 'through';
    stepMatch(s, blankInput({ ax, ay }), STEP);
    return { s, charging };
  }
  const tap = through(4);
  const long = through(50);
  assert(tap.charging && long.charging, 'holding the through-ball key fills a weighted pass meter');
  const bs = tap.s.ball, bl = long.s.ball;
  const sSp = Math.hypot(bs.vx, bs.vy), lSp = Math.hypot(bl.vx, bl.vy);
  assert(lSp > sSp + 40, `a longer hold weights the through ball harder (${sSp.toFixed(0)} vs ${lSp.toFixed(0)} px/s)`);
  const dirDot = (b2, sp) => (b2.vx / sp) * 0.8 + (b2.vy / sp) * -0.6;
  assert(dirDot(bs, sSp) > 0.999 && dirDot(bl, lSp) > 0.999, 'the through ball travels exactly where the stick points (no auto-correction)');
}

// User corner: the taker gets the ball only after the positioning phase.
{
  const s = freshPlay(false);
  for (const p of s.players) p.kickLock = 0;
  const b = s.ball;
  b.x = P.x1 - 4; b.y = P.y0 + 34; b.vx = 520; b.vy = 0; b.lastTeam = 1; b.owner = null;
  for (let i = 0; i < 12 && s.phase === 'play'; i++) stepMatch(s, null, STEP);
  assert(s.phase === 'restart' && s.restart && s.restart.type === 'corner' && s.restart.team === 0, 'user team is awarded the corner');
  let frames = 0;
  while (s.phase === 'restart' && frames < 140) { stepMatch(s, blankInput(), STEP); frames++; }
  assert(s.phase === 'play', 'the user corner reaches the delivery phase');
  assert(frames >= 60, `the user gets the corner only after the positioning phase (${frames} frames)`);
  assert(s.ball.owner && s.ball.owner.id === s.userId, 'the user controls the corner taker in the delivery phase');
}

console.log(failures ? `SMOKE FAILED (${failures})` : 'SMOKE OK');
process.exitCode = failures ? 1 : 0;
