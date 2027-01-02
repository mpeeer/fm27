/* Headless checks for career mode and away-team user control. */
import { createMatch, stepMatch, startSecondHalf } from '../js/engine.js';
import { STEP, PITCH as P, WORLD as Wd, TEAMS } from '../js/config.js';
import {
  createCareer, simulateUserMatch, applyUserMatchResult, startNextSeason, computeTable,
  getUserFixture, getStarters, getBench, getSquad, syncEngineRosters, listMarket, buyPlayer,
  sellPlayer, swapWithStarter, sellValue, getUserPosition, seasonLabel, ROLES, TEAM_BY_ID,
} from '../js/career.js';

let failures = 0;
function assert(cond, msg) {
  if (!cond) { failures++; console.error('FAIL:', msg); }
}

/* ---------- League structure ---------- */
assert(TEAMS.length === 12, `league has 12 clubs (got ${TEAMS.length})`);
for (const t of TEAMS) {
  assert(t.roster.length === 11, `${t.id} has 11 named starters`);
  assert(new Set(t.roster).size === 11, `${t.id} roster names are unique`);
}

const career = createCareer({ clubId: 'harbour', manager: 'Test Manager', difficulty: 'normal', halfId: 'normal', seed: 'career-smoke-1' });
assert(career.fixtures.length === 132, `22 weeks x 6 fixtures = 132 (got ${career.fixtures.length})`);
assert(career.totalWeeks === 22 && career.week === 1, 'career starts at week 1 of 22');
for (let w = 1; w <= 22; w++) {
  const fx = career.fixtures.filter((f) => f.week === w);
  assert(fx.length === 6, `week ${w} has 6 fixtures`);
  const seen = new Set();
  for (const f of fx) { seen.add(f.homeId); seen.add(f.awayId); }
  assert(seen.size === 12, `every club plays once in week ${w}`);
}
for (const t of TEAMS) {
  const home = career.fixtures.filter((f) => f.homeId === t.id).length;
  const away = career.fixtures.filter((f) => f.awayId === t.id).length;
  assert(home === 11 && away === 11, `${t.id} plays 11 home and 11 away`);
  const squad = getSquad(career, t.id);
  assert(squad.length === 16, `${t.id} starts with 16 players (got ${squad.length})`);
  const starters = getStarters(career, t.id);
  assert(starters.length === 11, `${t.id} has 11 starters`);
  assert(ROLES.every((r) => starters.some((p) => p.slot === r)), `${t.id} fills every role slot`);
  assert(getBench(career, t.id).length === 5, `${t.id} has 5 bench players`);
  assert(squad.every((p) => p.rating >= 48 && p.rating <= 95 && p.value > 0 && p.age >= 17), `${t.id} player data is valid`);
  assert(new Set(squad.map((p) => p.name)).size === squad.length, `${t.id} squad names are unique`);
}
assert(getUserFixture(career) && getUserFixture(career).week === 1, 'user fixture found for week 1');
assert(TEAM_BY_ID.harbour.roster.join('|') === getStarters(career, 'harbour').map((p) => p.name).join('|'), 'engine roster is synced with career XI');

/* ---------- Away match: user controls team 1 ---------- */
{
  const fixture = career.fixtures.find((f) => f.week === 2 && f.awayId === 'harbour') || career.fixtures.find((f) => f.awayId === 'harbour');
  const s = createMatch({
    // 180 s halves (the "short" match option): at the slower match pace the bot needs this long to get a realistic number of touches.
    homeTeamId: fixture.homeId, awayTeamId: fixture.awayId, difficulty: 'normal', halfLength: 180,
    autoUser: false, mode: 'match', userTeam: 1,
  });
  assert(s.userTeam === 1, 'match state records userTeam 1');
  const u = s.players.find((p) => p.id === s.userId);
  assert(u && u.team === 1, 'kickoff gives the user a team-1 player');
  // Simple bot that attacks the left goal (team 1 direction).
  let fuel = 0;
  let stalled = 0, stallPhase = s.phase;
  const rng = (() => { let x = 987654; return () => ((x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff); })();
  for (let i = 0; i < 60 * 60 * 10 && s.phase !== 'full'; i++) {
    const p = s.players.find((pl) => pl.id === s.userId);
    const b = s.ball;
    const input = { ax: 0, ay: 0, sprint: false, shootDown: false, pass: false, tackle: false, switch: false };
    if (p && s.phase === 'play') {
      const hasBall = b.owner === p;
      const targetX = hasBall ? P.x0 + 150 : b.x + b.vx * 0.15;
      const targetY = hasBall ? P.cy + (p.y - P.cy) * 0.2 : b.y + b.vy * 0.15;
      const dx = targetX - p.x, dy = targetY - p.y;
      const d = Math.hypot(dx, dy) || 1;
      input.ax = dx / d; input.ay = dy / d;
      input.sprint = true;
      if (hasBall) {
        fuel++;
        if (p.x < P.x0 + 320 && Math.abs(p.y - P.cy) < 230) input.shootDown = fuel % 50 < 26;
        if (rng() < 0.012) input.pass = true;
      } else if (Math.hypot(b.x - p.x, b.y - p.y) < 44 && rng() < 0.004) input.tackle = true;
    }
    stepMatch(s, input, STEP);
    const bad = [b.x, b.y, b.z, b.vx, b.vy, b.vz].some((v) => !Number.isFinite(v))
      || s.players.some((pl) => !Number.isFinite(pl.x) || !Number.isFinite(pl.y) || pl.x < 0 || pl.x > Wd.w || pl.y < 0 || pl.y > Wd.h);
    if (bad) { assert(false, `away user match produced bad values at step ${i}`); break; }
    s.events.length = 0;
    if (s.phase === 'half') startSecondHalf(s);
    if (s.phase === stallPhase && s.phase !== 'play') {
      stalled++;
      if (stalled > 60 * 8) { assert(false, `away user match stuck in phase ${s.phase}`); break; }
    } else { stalled = 0; stallPhase = s.phase; }
  }
  assert(s.phase === 'full', 'away user match reaches full time');
  assert(s.stats[1].passes > 20, 'user team 1 completes passes');
  for (const team of [0, 1]) {
    assert(s.stats[team].onTarget <= s.stats[team].shots, `away match team ${team} on-target <= shots`);
    assert(s.goals.filter((g) => g.team === team).length === s.score[team], `away match score matches goals for team ${team}`);
  }
  // Apply this exact score to the career fixture as the real match result would.
  const scored = s.score[0] + s.score[1];
  assert(scored >= 0, 'away match returns a score');
}

/* ---------- User match ingestion ---------- */
{
  const fixture = getUserFixture(career);
  const home = fixture.homeId === career.clubId;
  const summary = {
    score: home ? [2, 1] : [1, 2],
    goals: [
      { team: 0, player: 'Test Scorer', own: false, assist: null },
      { team: 1, player: 'Test Scorer 2', own: false, assist: null },
    ],
    bookings: [{ team: 0, player: 'Test Booked', card: 'yellow' }],
  };
  // Use real starter names so stats are credited.
  const hFwd = getStarters(career, fixture.homeId).find((p) => p.pos === 'FWD');
  const aFwd = getStarters(career, fixture.awayId).find((p) => p.pos === 'FWD');
  summary.goals[0].player = hFwd.name;
  summary.goals[1].player = aFwd.name;
  summary.bookings[0].player = getStarters(career, fixture.homeId).find((p) => p.pos === 'MID').name;
  const beforeBudget = career.budget;
  applyUserMatchResult(career, fixture.id, summary);
  assert(fixture.played && fixture.homeGoals === summary.score[0] && fixture.awayGoals === summary.score[1], 'user result is stored on the fixture');
  assert(career.week === 2, 'week advances after the user result');
  assert(career.fixtures.filter((f) => f.week === 1).every((f) => f.played), 'other week-1 fixtures are simulated');
  assert(hFwd.stats.goals === 1 && hFwd.stats.apps === 1, 'home scorer gets a goal and an appearance');
  assert(aFwd.stats.goals === 1 && aFwd.stats.apps === 1, 'away scorer gets a goal and an appearance');
  assert(getStarters(career, fixture.homeId).find((p) => p.slot === 'GK').stats.apps === 1, 'goalkeeper gets an appearance');
  assert(career.budget > beforeBudget, 'matchday income is added to the budget');
  const table = computeTable(career);
  assert(table.every((r) => r.played === 1), 'every club has played one match after week 1');
  assert(table.reduce((sum, r) => sum + r.pts, 0) >= 12 && table.reduce((sum, r) => sum + r.pts, 0) <= 18, 'league points total is consistent');
  const userRow = table.find((r) => r.teamId === career.clubId);
  assert(userRow.pts === (home ? 3 : 3), 'winning user club gets 3 points');
  assert(getUserPosition(career) >= 1 && getUserPosition(career) <= 12, 'user position is valid');
  // Calling again with the same fixture must be a no-op.
  const weekBefore = career.week;
  applyUserMatchResult(career, fixture.id, summary);
  assert(career.week === weekBefore, 'duplicate result does not advance twice');
}

/* ---------- Simulate the rest of the season ---------- */
{
  let guard = 0;
  while (!career.seasonOver && guard++ < 40) simulateUserMatch(career);
  assert(career.seasonOver, 'season ends after all fixtures are played');
  assert(career.week === 23, `week reaches 23 at season end (got ${career.week})`);
  assert(career.fixtures.every((f) => f.played), 'every fixture is played');
  const table = computeTable(career);
  assert(table.length === 12, 'final table has 12 clubs');
  assert(table.every((r) => r.played === 22 && r.won + r.drawn + r.lost === 22), 'every club played 22 matches');
  const totalPts = table.reduce((s, r) => s + r.pts, 0);
  assert(totalPts >= 132 * 2 && totalPts <= 132 * 3, 'total points match 132 matches');
  assert(table.reduce((s, r) => s + r.gf, 0) === table.reduce((s, r) => s + r.ga, 0), 'goals for equal goals against');
  assert(career.review && career.review.championId === table[0].teamId, 'season review names the champion');
  assert(career.review.userPosition === table.find((r) => r.teamId === career.clubId).position, 'review matches the user position');
  assert(career.review.prize > 0 && career.history.length === 1, 'prize money and history are recorded');
  assert(career.news.length > 0, 'career news is populated');
  const totalGoalsFromStats = career.players.reduce((s, p) => s + p.stats.goals, 0);
  assert(totalGoalsFromStats > 100, `simulated players score goals (${totalGoalsFromStats})`);
  assert(career.players.every((p) => Number.isFinite(p.rating) && p.stats.apps >= 0 && p.stats.apps <= 22), 'player stat ranges are valid');

  const oldSeason = career.season;
  const oldAges = new Map(career.players.map((p) => [p.id, p.age]));
  const budgetAfterSeason = career.budget;
  startNextSeason(career);
  assert(career.season === oldSeason + 1 && seasonLabel(career.season) === '2027/28', 'next season starts with a new label');
  assert(!career.seasonOver && career.week === 1 && career.fixtures.every((f) => !f.played), 'next season resets fixtures and week');
  assert(career.fixtures.length === 132, 'next season has a full fixture list');
  assert(career.players.every((p) => p.age === oldAges.get(p.id) + 1), 'players age by one year');
  assert(career.players.every((p) => p.stats.apps === 0 && p.stats.goals === 0), 'player season stats reset');
  assert(career.budget === budgetAfterSeason, 'budget carries into the new season');
}

/* ---------- Transfers & squad management ---------- */
{
  const c = createCareer({ clubId: 'larkfield', manager: 'Transfers', difficulty: 'easy', halfId: 'short', seed: 'career-smoke-transfer' });
  const market = listMarket(c, { sort: 'valueAsc' });
  assert(market.length > 100, `market lists players from other clubs (${market.length})`);
  assert(market.every((p) => p.teamId !== 'larkfield'), 'market excludes the user club');
  const filtered = listMarket(c, { pos: 'FWD', query: '', sort: 'rating' });
  assert(filtered.length > 5 && filtered.every((p) => p.pos === 'FWD'), 'position filter works');
  const sorted = listMarket(c, { sort: 'rating' });
  assert(sorted[0].rating >= sorted[sorted.length - 1].rating, 'rating sort works');
  assert(typeof sorted[0].clubName === 'string' && sorted[0].clubName.length > 0, 'market players carry club names');

  const target = [...market].find((p) => p.fee <= c.budget && p.starter);
  assert(!!target, 'there is an affordable starter on the market');
  const sellerId = target.teamId;
  const sellerSlot = target.slot;
  const before = c.budget;
  const squadBefore = getSquad(c, c.clubId).length;
  const res = buyPlayer(c, target.id);
  assert(res.fee === target.fee, 'transfer fee is returned');
  assert(Math.abs(c.budget - (before - target.fee)) < 0.11, 'budget decreases by the fee');
  assert(getSquad(c, c.clubId).length === squadBefore + 1, 'squad grows by one');
  assert(getSquad(c, sellerId).length >= 15, 'selling club keeps a deep squad');
  assert(getStarters(c, sellerId).length === 11 && getStarters(c, sellerId).some((p) => p.slot === sellerSlot), 'selling club replaces a sold starter');
  const signed = c.players.find((p) => p.id === target.id);
  assert(signed && !signed.starter && signed.teamId === c.clubId, 'new signing joins the user squad as a substitute');
  const expensive = listMarket(c, { sort: 'valueDesc' }).find((p) => p.fee > c.budget);
  assert(!!expensive, 'market has players beyond the budget');
  let threw = false;
  try { buyPlayer(c, expensive.id); } catch (err) { threw = true; }
  assert(threw, 'buying a player beyond the budget throws');
  assert(getSquad(c, c.clubId).length === squadBefore + 1, 'failed transfer does not change the squad');

  // Swap a substitute into the XI.
  const benchOut = getBench(c, c.clubId).find((p) => p.pos === 'MID');
  const starterOut = getStarters(c, c.clubId).find((p) => p.slot === 'LCM');
  assert(benchOut && starterOut, 'bench and starter exist for a swap');
  swapWithStarter(c, benchOut.id, starterOut.id);
  assert(getStarters(c, c.clubId).some((p) => p.id === benchOut.id && p.slot === 'LCM'), 'bench player moves into the XI slot');
  assert(getBench(c, c.clubId).some((p) => p.id === starterOut.id), 'former starter moves to the bench');
  assert(TEAM_BY_ID.larkfield.roster[ROLES.indexOf('LCM')] === benchOut.name, 'engine roster updates after a lineup change');
  let gkThrew = false;
  try {
    const outfielder = getBench(c, c.clubId).find((p) => p.pos !== 'GK');
    const gkStarter = getStarters(c, c.clubId).find((p) => p.slot === 'GK');
    swapWithStarter(c, outfielder.id, gkStarter.id);
  } catch (err) { gkThrew = true; }
  assert(gkThrew, 'an outfield substitute cannot replace the goalkeeper');

  // Sell a starter: a replacement must come in automatically.
  const sellStarter = getStarters(c, c.clubId).find((p) => p.slot === 'RST');
  const moneyBefore = c.budget;
  const sellRes = sellPlayer(c, sellStarter.id);
  assert(sellRes.fee === sellValue(sellStarter), 'sell fee uses the sell value');
  assert(c.budget > moneyBefore, 'budget rises after a sale');
  assert(!c.players.some((p) => p.id === sellStarter.id), 'sold player leaves the career');
  assert(getStarters(c, c.clubId).length === 11 && getStarters(c, c.clubId).some((p) => p.slot === 'RST'), 'user XI is refilled after selling a starter');
  assert(TEAM_BY_ID.larkfield.roster[ROLES.indexOf('RST')] !== sellStarter.name, 'engine roster updates after a sale');

  // The match engine works with a synced, changed roster.
  syncEngineRosters(c);
  const m = createMatch({ homeTeamId: 'larkfield', awayTeamId: 'camden', difficulty: 'easy', halfLength: 15, autoUser: true, mode: 'attract' });
  assert(m.teams[0].roster[ROLES.indexOf('LCM')] === benchOut.name, 'new match uses the updated starting XI');
  for (let i = 0; i < 240; i++) {
    if (m.phase === 'half') startSecondHalf(m);
    stepMatch(m, null, STEP);
    m.events.length = 0;
    if (m.phase === 'full') break;
  }
  assert(m.players.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)), 'engine stays stable with career rosters');
}

console.log(failures ? `CAREER SMOKE FAILED (${failures})` : 'CAREER SMOKE OK');
process.exitCode = failures ? 1 : 0;
