/* Headless checks for career mode, the real league data and away-team user control. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMatch, stepMatch, startSecondHalf } from '../js/engine.js';
import { STEP, PITCH as P, WORLD as Wd, TEAMS } from '../js/config.js';
import { REAL_SQUADS, SQUAD_SLOT_ORDER } from '../js/squads.js';
import { PLAYER_FACES } from '../js/credits.js';
import {
  createCareer, simulateUserMatch, applyUserMatchResult, startNextSeason, computeTable,
  getUserFixture, getStarters, getBench, getSquad, syncEngineRosters, listMarket, buyPlayer,
  sellPlayer, swapWithStarter, sellValue, getUserPosition, seasonLabel, leagueName, teamNote,
  squadRating, ROLES, TEAM_BY_ID, TEAMS as CAREER_TEAMS, leagueTeams,
} from '../js/career.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let failures = 0;
function assert(cond, msg) {
  if (!cond) { failures++; console.error('FAIL:', msg); }
}

/* ---------- Real league structure ---------- */
const men = leagueTeams('men');
const women = leagueTeams('women');
assert(TEAMS.length === 34, `34 real clubs across two leagues (got ${TEAMS.length})`);
assert(CAREER_TEAMS.length === 34, 'career re-exports every club');
assert(men.length === 20, `Premier League has 20 clubs (got ${men.length})`);
assert(women.length === 14, `Women's Super League has 14 clubs (got ${women.length})`);
assert(men.every((t) => t.league === 'men') && women.every((t) => t.league === 'women'), 'clubs carry their league id');
assert(TEAM_BY_ID.arsenal && TEAM_BY_ID['man-city'] && TEAM_BY_ID['w-arsenal'] && TEAM_BY_ID['w-london-city'], 'real club ids exist');

for (const t of TEAMS) {
  assert(t.roster.length === 11, `${t.id} has 11 named starters`);
  assert(new Set(t.roster).size === 11, `${t.id} roster names are unique`);
  assert(typeof t.crest === 'string' && t.crest.startsWith('crests/'), `${t.id} has a crest file path`);
  assert(fs.existsSync(path.join(ROOT, 'public', t.crest)), `${t.id} crest file exists in public/`);
  assert(t.stadium && t.founded > 1800 && t.name && t.short && t.nickname && t.city, `${t.id} has real club facts`);
  assert(Math.abs(t.rating - Math.round((t.strength / 20) * 100) / 100) < 1e-9, `${t.id} rating matches strength`);
  assert(['solid', 'stripes', 'hoops', 'halves', 'sash'].includes(t.pattern), `${t.id} kit pattern is valid`);
  assert(t.ground && t.ground.name === t.stadium && t.ground.est === `EST. ${t.founded}`, `${t.id} ground uses the real stadium`);
  assert(Object.keys(t.style).length === 5, `${t.id} has a tactical style`);
  assert(teamNote(t.id).length > 3, `${t.id} has a scouting note`);
}
for (const lg of ['men', 'women']) {
  assert(leagueTeams(lg).every((t) => fs.existsSync(path.join(ROOT, 'public', lg === 'men' ? 'logos/premier-league.svg' : 'logos/womens-super-league.webp'))), `${lg} league logo exists`);
}

/* ---------- Real squads and photos ---------- */
let squadTotal = 0;
let faceTotal = 0;
for (const [teamId, seeds] of Object.entries(REAL_SQUADS)) {
  assert(TEAM_BY_ID[teamId], `squad ${teamId} belongs to a real club`);
  assert(seeds.length === 20 && SQUAD_SLOT_ORDER.length === 20, `${teamId} squad has 20 players`);
  assert(new Set(seeds.map((p) => p.name)).size === 20, `${teamId} squad names are unique`);
  for (const p of seeds) {
    squadTotal++;
    assert(p.name && Number.isInteger(p.number) && p.age >= 15 && p.age <= 45, `${teamId} ${p.name} has valid data`);
    assert(typeof p.nationality === 'string' && p.nationality.length > 1, `${teamId} ${p.name} has a nationality`);
    if (p.face) {
      faceTotal++;
      assert(fs.existsSync(path.join(ROOT, 'public', 'faces', `${p.face}.webp`)), `${teamId} ${p.name} photo exists`);
      assert(PLAYER_FACES[p.name] && PLAYER_FACES[p.name].file === `${p.face}.webp`, `${p.name} photo has a credit entry`);
    }
  }
}
assert(squadTotal === 680, `34 clubs x 20 players = 680 (got ${squadTotal})`);
assert(faceTotal === 638, `638 players have free photos (got ${faceTotal})`);
for (const [name, info] of Object.entries(PLAYER_FACES)) {
  assert(info.file && info.artist && info.license && /^https:\/\//.test(info.creditUrl), `${name} credit is complete`);
  assert(fs.existsSync(path.join(ROOT, 'public', 'faces', info.file)), `${name} credit file exists`);
}

/* ---------- Premier League career ---------- */
const career = createCareer({ clubId: 'arsenal', manager: 'Test Manager', difficulty: 'normal', halfId: 'normal', seed: 'career-smoke-1' });
assert(career.leagueId === 'men' && leagueName(career) === 'Premier League', 'men career uses the Premier League');
assert(career.fixtures.length === 380, `38 weeks x 10 fixtures = 380 (got ${career.fixtures.length})`);
assert(career.totalWeeks === 38 && career.week === 1, 'career starts at week 1 of 38');
assert(career.players.length === 400, `20 clubs x 20 players = 400 (got ${career.players.length})`);
for (let w = 1; w <= 38; w++) {
  const fx = career.fixtures.filter((f) => f.week === w);
  assert(fx.length === 10, `week ${w} has 10 fixtures`);
  const seen = new Set();
  for (const f of fx) { seen.add(f.homeId); seen.add(f.awayId); }
  assert(seen.size === 20, `every club plays once in week ${w}`);
}
for (const t of men) {
  const home = career.fixtures.filter((f) => f.homeId === t.id).length;
  const away = career.fixtures.filter((f) => f.awayId === t.id).length;
  assert(home === 19 && away === 19, `${t.id} plays 19 home and 19 away`);
  const squad = getSquad(career, t.id);
  assert(squad.length === 20, `${t.id} starts with 20 players (got ${squad.length})`);
  const starters = getStarters(career, t.id);
  assert(starters.length === 11, `${t.id} has 11 starters`);
  assert(ROLES.every((r) => starters.some((p) => p.slot === r)), `${t.id} fills every role slot`);
  assert(getBench(career, t.id).length === 9, `${t.id} has 9 bench players`);
  assert(squad.every((p) => p.rating >= 48 && p.rating <= 95 && p.value > 0 && p.age >= 15), `${t.id} player data is valid`);
  assert(squad.every((p) => typeof p.nationality === 'string' && p.nationality.length > 1), `${t.id} players keep their nationality`);
  assert(squad.every((p) => p.face === null || typeof p.face === 'string'), `${t.id} players carry a face slug`);
  assert(Math.abs(squadRating(career, t.id) - t.strength) <= 2, `${t.id} starting XI rating is close to club strength (${squadRating(career, t.id).toFixed(1)} vs ${t.strength})`);
  assert(new Set(squad.map((p) => p.name)).size === squad.length, `${t.id} squad names are unique`);
}
assert(getUserFixture(career) && getUserFixture(career).week === 1, 'user fixture found for week 1');
assert(TEAM_BY_ID.arsenal.roster.join('|') === getStarters(career, 'arsenal').map((p) => p.name).join('|'), 'engine roster is synced with career XI');

/* ---------- Away match: user controls team 1 ---------- */
{
  const fixture = career.fixtures.find((f) => f.week === 2 && f.awayId === 'arsenal') || career.fixtures.find((f) => f.awayId === 'arsenal');
  assert(fixture && fixture.awayId === 'arsenal', 'an away fixture exists for the user club');
  const s = createMatch({
    // 180 s halves (the "short" match option): at the slower match pace the bot needs this long to get a realistic number of touches.
    homeTeamId: fixture.homeId, awayTeamId: fixture.awayId, difficulty: 'normal', halfLength: 180,
    autoUser: false, mode: 'match', userTeam: 1,
  });
  assert(s.userTeam === 1, 'match state records userTeam 1');
  const u = s.players.find((p) => p.id === s.userId);
  assert(u && u.team === 1, 'kickoff gives the user a team-1 player');
  assert(s.teams[0].name === TEAM_BY_ID[fixture.homeId].name && s.teams[1].name === 'Arsenal', 'match uses the real club names');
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
  assert(table.length === 20, 'Premier League table has 20 clubs');
  assert(table.every((r) => r.played === 1), 'every club has played one match after week 1');
  const pts = table.reduce((sum, r) => sum + r.pts, 0);
  assert(pts >= 20 && pts <= 30, `league points total for 10 matches is 20-30 (got ${pts})`);
  const userRow = table.find((r) => r.teamId === career.clubId);
  assert(userRow.pts === 3, 'winning user club gets 3 points');
  assert(getUserPosition(career) >= 1 && getUserPosition(career) <= 20, 'user position is valid');
  // Calling again with the same fixture must be a no-op.
  const weekBefore = career.week;
  applyUserMatchResult(career, fixture.id, summary);
  assert(career.week === weekBefore, 'duplicate result does not advance twice');
}

/* ---------- Simulate the rest of the Premier League season ---------- */
{
  let guard = 0;
  while (!career.seasonOver && guard++ < 80) simulateUserMatch(career);
  assert(career.seasonOver, 'season ends after all fixtures are played');
  assert(career.week === 39, `week reaches 39 at season end (got ${career.week})`);
  assert(career.fixtures.every((f) => f.played), 'every fixture is played');
  const table = computeTable(career);
  assert(table.length === 20, 'final table has 20 clubs');
  assert(table.every((r) => r.played === 38 && r.won + r.drawn + r.lost === 38), 'every club played 38 matches');
  const totalPts = table.reduce((s, r) => s + r.pts, 0);
  assert(totalPts >= 380 * 2 && totalPts <= 380 * 3, 'total points match 380 matches');
  assert(table.reduce((s, r) => s + r.gf, 0) === table.reduce((s, r) => s + r.ga, 0), 'goals for equal goals against');
  assert(career.review && career.review.championId === table[0].teamId, 'season review names the champion');
  assert(career.review.userPosition === table.find((r) => r.teamId === career.clubId).position, 'review matches the user position');
  assert(career.review.prize > 0 && career.history.length === 1, 'prize money and history are recorded');
  assert(career.history[0].leagueId === 'men', 'season history records the league');
  assert(career.news.length > 0, 'career news is populated');
  const totalGoalsFromStats = career.players.reduce((s, p) => s + p.stats.goals, 0);
  assert(totalGoalsFromStats > 300, `simulated players score goals (${totalGoalsFromStats})`);
  assert(career.players.every((p) => Number.isFinite(p.rating) && p.stats.apps >= 0 && p.stats.apps <= 38), 'player stat ranges are valid');

  const oldSeason = career.season;
  const oldAges = new Map(career.players.map((p) => [p.id, p.age]));
  const budgetAfterSeason = career.budget;
  startNextSeason(career);
  assert(career.season === oldSeason + 1 && seasonLabel(career.season) === '2027/28', 'next season starts with a new label');
  assert(!career.seasonOver && career.week === 1 && career.fixtures.every((f) => !f.played), 'next season resets fixtures and week');
  assert(career.fixtures.length === 380, 'next season has a full fixture list');
  assert(career.players.every((p) => p.age === oldAges.get(p.id) + 1), 'players age by one year');
  assert(career.players.every((p) => p.stats.apps === 0 && p.stats.goals === 0), 'player season stats reset');
  assert(career.budget === budgetAfterSeason, 'budget carries into the new season');
}

/* ---------- Women's Super League career: 14 clubs, 26 matchdays ---------- */
{
  const wc = createCareer({ clubId: 'w-arsenal', manager: 'Test Manager', difficulty: 'normal', halfId: 'short', seed: 'career-smoke-women' });
  assert(wc.leagueId === 'women' && leagueName(wc) === "Women's Super League", "women's career uses the Women's Super League");
  assert(wc.totalWeeks === 26 && wc.week === 1, 'WSL career starts at week 1 of 26');
  assert(wc.fixtures.length === 182, `26 weeks x 7 fixtures = 182 (got ${wc.fixtures.length})`);
  assert(wc.players.length === 280, `14 clubs x 20 players = 280 (got ${wc.players.length})`);
  assert(wc.players.every((p) => p.teamId.startsWith('w-')), 'WSL career only includes WSL clubs');
  for (let w = 1; w <= 26; w++) {
    const fx = wc.fixtures.filter((f) => f.week === w);
    assert(fx.length === 7, `WSL week ${w} has 7 fixtures`);
    const seen = new Set();
    for (const f of fx) { seen.add(f.homeId); seen.add(f.awayId); }
    assert(seen.size === 14, `every WSL club plays once in week ${w}`);
  }
  for (const t of women) {
    const home = wc.fixtures.filter((f) => f.homeId === t.id).length;
    const away = wc.fixtures.filter((f) => f.awayId === t.id).length;
    assert(home === 13 && away === 13, `${t.id} plays 13 home and 13 away`);
    assert(getSquad(wc, t.id).length === 20 && getBench(wc, t.id).length === 9, `${t.id} WSL squad has 20 players`);
  }
  const market = listMarket(wc, { sort: 'rating' });
  assert(market.length > 200 && market.every((p) => p.teamId.startsWith('w-') && p.teamId !== 'w-arsenal'), 'WSL market lists only other WSL clubs');
  assert(market.some((p) => p.face), 'WSL market players carry face slugs');

  let guard = 0;
  while (!wc.seasonOver && guard++ < 60) simulateUserMatch(wc);
  assert(wc.seasonOver && wc.week === 27, 'WSL season ends after 26 matchdays');
  const table = computeTable(wc);
  assert(table.length === 14 && table.every((r) => r.played === 26), 'WSL final table has 14 clubs on 26 matches');
  const totalPts = table.reduce((s, r) => s + r.pts, 0);
  assert(totalPts >= 182 * 2 && totalPts <= 182 * 3, 'WSL points match 182 matches');
  assert(wc.players.every((p) => p.stats.apps <= 26), 'WSL player appearances stay within 26 matches');
  assert(wc.review && wc.history.length === 1 && wc.history[0].leagueId === 'women', 'WSL season review and history are recorded');
  startNextSeason(wc);
  assert(wc.fixtures.length === 182 && wc.leagueId === 'women' && wc.season === 2, 'WSL next season keeps the league and fixture size');
}

/* ---------- Transfers & squad management ---------- */
{
  const c = createCareer({ clubId: 'coventry', manager: 'Transfers', difficulty: 'easy', halfId: 'short', seed: 'career-smoke-transfer' });
  const market = listMarket(c, { sort: 'valueAsc' });
  assert(market.length > 100, `market lists players from other clubs (${market.length})`);
  assert(market.every((p) => p.teamId !== 'coventry' && TEAM_BY_ID[p.teamId] && TEAM_BY_ID[p.teamId].league === 'men'), 'market excludes the user club and stays in the league');
  const filtered = listMarket(c, { pos: 'FWD', query: '', sort: 'rating' });
  assert(filtered.length > 5 && filtered.every((p) => p.pos === 'FWD'), 'position filter works');
  const sorted = listMarket(c, { sort: 'rating' });
  assert(sorted[0].rating >= sorted[sorted.length - 1].rating, 'rating sort works');
  assert(typeof sorted[0].clubName === 'string' && sorted[0].clubName.length > 0, 'market players carry club names');
  const named = listMarket(c, { query: 'Saka', pos: 'ALL', sort: 'rating' });
  assert(named.length >= 1 && named.some((p) => p.name === 'Bukayo Saka'), 'name search finds a real player');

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
  assert(getSquad(c, sellerId).length === 19, 'selling club keeps 19 players');
  assert(getStarters(c, sellerId).length === 11 && getStarters(c, sellerId).some((p) => p.slot === sellerSlot), 'selling club replaces a sold starter');
  const signed = c.players.find((p) => p.id === target.id);
  assert(signed && !signed.starter && signed.teamId === c.clubId && signed.face === target.face, 'new signing joins the user squad as a substitute and keeps the face');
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
  assert(TEAM_BY_ID.coventry.roster[ROLES.indexOf('LCM')] === benchOut.name, 'engine roster updates after a lineup change');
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
  assert(TEAM_BY_ID.coventry.roster[ROLES.indexOf('RST')] !== sellStarter.name, 'engine roster updates after a sale');

  // The match engine works with a synced, changed roster and real club names.
  syncEngineRosters(c);
  const m = createMatch({ homeTeamId: 'coventry', awayTeamId: 'sunderland', difficulty: 'easy', halfLength: 15, autoUser: true, mode: 'attract' });
  assert(m.teams[0].roster[ROLES.indexOf('LCM')] === benchOut.name, 'new match uses the updated starting XI');
  assert(m.teams[0].name === 'Coventry City' && m.teams[1].name === 'Sunderland', 'engine uses the real club names');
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
