/* Golden Goal — fictional career mode: league, fixtures, squads, transfers and seasons.
   No DOM and no timers, so it can run in the browser and in the Node smoke tests. */
import { TEAMS, TEAM_BY_ID, ROLES, ROLE_GROUP, NUMBERS, DIFFICULTY, HALF_OPTIONS } from './config.js';

export const LEAGUE_NAME = 'Golden Goal League';
export const SAVE_KEY = 'gg-career-v1';
export const CAREER_VERSION = 1;

export const ROLE_LABEL = {
  GK: 'Goalkeeper', LB: 'Left back', LCB: 'Centre back', RCB: 'Centre back', RB: 'Right back',
  LM: 'Left midfield', LCM: 'Central midfield', RCM: 'Central midfield', RM: 'Right midfield',
  LST: 'Striker', RST: 'Striker',
};
export const POS_LABEL = { GK: 'Goalkeeper', DEF: 'Defender', MID: 'Midfielder', FWD: 'Forward' };
export const POS_ORDER = ['GK', 'DEF', 'MID', 'FWD'];
export const TEAM_NOTES = {
  harbour: 'Patient build-up, crisp passing',
  camden: 'Presses high, hits on the break',
  vale: 'Hard-running underdogs',
  kingsport: 'Fast breaks, lethal finisher',
  rivermouth: 'Cool heads, clever angles',
  northgate: 'Organised and stubborn',
  estrella: 'Technical flair, quick triangles',
  olympia: 'Direct, physical and dangerous',
  stonebridge: 'Compact block, sharp on the counter',
  larkfield: 'Busy midfield, quick combinations',
  westmoor: 'Patient possession, high line',
  redcliffe: 'Direct wing play, strong at set pieces',
};

const FIRST = [
  'Theo', 'Marcus', 'Luca', 'Jonas', 'Kieran', 'Amadou', 'Riku', 'Sergio', 'Dylan', 'Felix',
  'Rafael', 'Tariq', 'Oskar', 'Mateo', 'Nathan', 'Idris', 'Hugo', 'Samir', 'Callum', 'Andres',
  'Milan', 'Joel', 'Ravi', 'Elias', 'Bruno', 'Kofi', 'Leon', 'Dario', 'Finn', 'Yuki', 'Pavel',
  'Rashid', 'Tomas', 'Wesley', 'Aaron', 'Diego', 'Sven', 'Ibrahim', 'Rory', 'Nikita', 'Owen',
  'Ezra', 'Malik', 'Hector', 'Jonah', 'Viktor', 'Ali', 'Jude', 'Nico', 'Emre', 'Karim',
];
const LAST = [
  'Ashworth', 'Bakker', 'Carvalho', 'Delgado', 'Eriksen', 'Fontaine', 'Gallagher', 'Haddad',
  'Iversen', 'Jarvis', 'Kovalenko', 'Lombardi', 'Mensah', 'Nakamura', 'Okafor', 'Pereira',
  'Quinn', 'Rahman', 'Sandoval', 'Tanaka', 'Ueda', 'Varga', 'Whitmore', 'Xavier', 'Yilmaz',
  'Zielinski', 'Adeyemi', 'Brennan', 'Costa', 'Drummond', 'Esposito', 'Ferreira', 'Grimaldi',
  'Holm', 'Ibarra', 'Jovanovic', 'Keller', 'Lund', 'Molina', 'Novak', 'Ortega', 'Pires',
  'Ramos', 'Sorensen', 'Toure', 'Urquhart', 'Vazquez', 'Whelan', 'Yates', 'Zubiri',
];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const round1 = (v) => Math.round(v * 10) / 10;
const round2 = (v) => Math.round(v * 100) / 100;

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rand(career) {
  career.rngState = (Math.imul(career.rngState >>> 0, 1664525) + 1013904223) >>> 0;
  return career.rngState / 4294967296;
}
function randInt(career, lo, hi) {
  return lo + Math.floor(rand(career) * (hi - lo + 1));
}

/* ------------------------------------------------------------------ */
/* Formatting helpers                                                  */
/* ------------------------------------------------------------------ */

export const seasonLabel = (season) => {
  const start = 2025 + season;
  return `${start}/${String((start + 1) % 100).padStart(2, '0')}`;
};
export const formatMoney = (m) => `£${Number(m || 0).toFixed(1)}m`;
export const formatWage = (k) => `£${Math.round(k || 0)}k/w`;
export const formatValue = (m) => {
  if (m >= 10) return `£${Math.round(m)}m`;
  return `£${Number(m).toFixed(1)}m`;
};
export const teamName = (id) => (TEAM_BY_ID[id] ? TEAM_BY_ID[id].name : 'Unknown');
export const teamShort = (id) => (TEAM_BY_ID[id] ? TEAM_BY_ID[id].short : '—');
const GROUND_NAMES = {
  harbour: 'Harbour Park', camden: 'Camden Lane', vale: 'Vale Meadow', kingsport: 'Kingsport Arena',
  rivermouth: 'Riverside Stadium', northgate: 'Northgate Park', estrella: 'Estadio Estrella',
  olympia: 'Olympia Stadium', stonebridge: 'Stonebridge Park', larkfield: 'Larkfield Stadium',
  westmoor: 'Westmoor Lane', redcliffe: 'Redcliffe Park',
};
export const stadiumName = (id) => GROUND_NAMES[id] || `${teamName(id)} Stadium`;

/* ------------------------------------------------------------------ */
/* Players                                                             */
/* ------------------------------------------------------------------ */

function valueFor(rating, potential, age) {
  let v = Math.pow(Math.max(50, rating) - 45, 2) * 0.011 + 0.4;
  v += Math.max(0, potential - rating) * 0.08;
  if (age <= 23) v *= 1.25;
  else if (age <= 29) v *= 1.0;
  else if (age <= 32) v *= 0.65;
  else v *= 0.35;
  return round1(Math.max(0.4, v));
}
function wageFor(rating) {
  return Math.round(Math.pow(Math.max(45, rating) - 40, 2) / 55);
}

function makePlayer(career, team, { name, age, rating, potential, slot, pos, starter, number }) {
  const overall = clamp(Math.round(rating), 52, 94);
  const pot = clamp(Math.round(potential), overall, 96);
  const id = `p${career.nextPlayerId++}`;
  return {
    id, name, teamId: team.id, slot: slot || null, pos: slot ? ROLE_GROUP[slot] : pos,
    starter: !!starter, number,
    age, rating: overall, potential: pot,
    value: valueFor(overall, pot, age), wage: wageFor(overall),
    form: 3, morale: 72,
    stats: { apps: 0, goals: 0, assists: 0, cleanSheets: 0, yellows: 0, reds: 0 },
  };
}

function uniqueName(rng, clubSeed, used) {
  for (let tries = 0; tries < 40; tries++) {
    const name = `${FIRST[Math.floor(rng() * FIRST.length)]} ${LAST[Math.floor(rng() * LAST.length)]}`;
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
  }
  const fallback = `${FIRST[hashStr(clubSeed) % FIRST.length]} ${LAST[(hashStr(clubSeed + String(tries)) + tries) % LAST.length]}`;
  used.add(fallback);
  return fallback;
}

function buildInitialPlayers(career) {
  const players = [];
  TEAMS.forEach((team) => {
    const baseRng = mulberry32(hashStr(`${team.id}|squad|${career.seedKey}`));
    const used = new Set();
    const base = team.rating * 20;
    ROLES.forEach((role, i) => {
      const name = team.roster[i] || `Player ${i + 1}`;
      used.add(name);
      const age = 19 + Math.floor(baseRng() * 16);
      const roleBonus = role === 'GK' ? -1 : ROLE_GROUP[role] === 'FWD' ? 2 : ROLE_GROUP[role] === 'MID' ? 1 : 0;
      const youngPenalty = age <= 20 ? -2 : 0;
      const rating = base + roleBonus + youngPenalty + Math.floor(baseRng() * 9) - 4;
      const potential = age <= 21 ? rating + 6 + Math.floor(baseRng() * 7) : age <= 24 ? rating + 3 + Math.floor(baseRng() * 6) : rating + Math.floor(baseRng() * 5);
      players.push(makePlayer(career, team, {
        name, age, rating, potential, slot: role, starter: true, number: NUMBERS[role],
      }));
    });
    const benchPos = ['GK', 'DEF', 'MID', 'MID', 'FWD'];
    const benchNums = [12, 14, 15, 16, 17];
    benchPos.forEach((pos, i) => {
      const name = uniqueName(baseRng, `${team.id}|${i}`, used);
      const age = 17 + Math.floor(baseRng() * 17);
      const rating = base - 4 + Math.floor(baseRng() * 8) - 3 - (pos === 'GK' ? 1 : 0);
      const potential = age <= 21 ? rating + 7 + Math.floor(baseRng() * 8) : age <= 25 ? rating + 3 + Math.floor(baseRng() * 6) : rating + Math.floor(baseRng() * 4);
      players.push(makePlayer(career, team, {
        name, age, rating, potential, slot: null, pos, starter: false, number: benchNums[i],
      }));
    });
  });
  return players;
}

function makeYouthPlayer(career, team, slot, usedNames) {
  const pos = ROLE_GROUP[slot];
  const age = 17 + randInt(career, 0, 4);
  const base = team.rating * 20 - 7 + randInt(career, -3, 3);
  const ratingsUsed = new Set(career.players.filter((p) => p.teamId === team.id).map((p) => p.number));
  let number = 18;
  while (ratingsUsed.has(number)) number++;
  const pool = new Set(usedNames || career.players.filter((p) => p.teamId === team.id).map((p) => p.name));
  let name = '';
  for (let tries = 0; tries < 50; tries++) {
    const candidate = `${FIRST[randInt(career, 0, FIRST.length - 1)]} ${LAST[randInt(career, 0, LAST.length - 1)]}`;
    if (!pool.has(candidate)) { name = candidate; break; }
  }
  if (!name) name = `Academy ${number}`;
  return makePlayer(career, team, {
    name, age, rating: base, potential: base + 8 + randInt(career, 0, 8), slot, starter: true, number,
  });
}

/** Make sure a club has all 11 starter slots filled (promote a bench player or add academy youth). */
function ensureStarters(career, teamId, fillSlot = null) {
  const team = TEAM_BY_ID[teamId];
  if (!team) return;
  const rolesToCheck = fillSlot ? [fillSlot] : ROLES;
  for (const role of rolesToCheck) {
    const has = career.players.some((p) => p.teamId === teamId && p.starter && p.slot === role);
    if (has) continue;
    const group = ROLE_GROUP[role];
    const bench = career.players
      .filter((p) => p.teamId === teamId && !p.starter && p.pos === group)
      .sort((a, b) => b.rating - a.rating);
    if (bench.length) {
      bench[0].starter = true;
      bench[0].slot = role;
      bench[0].pos = group;
    } else {
      const youth = makeYouthPlayer(career, team, role);
      career.players.push(youth);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Fixtures & table                                                    */
/* ------------------------------------------------------------------ */

function makeFixtures(seed) {
  const ids = TEAMS.map((t) => t.id);
  const rng = mulberry32(seed);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  const n = ids.length;
  const arr = ids.slice();
  const rounds = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs = [];
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i], b = arr[n - 1 - i];
      pairs.push((r + i) % 2 === 0 ? [a, b] : [b, a]);
    }
    rounds.push(pairs);
    arr.splice(1, 0, arr.pop());
  }
  const all = [...rounds, ...rounds.map((pairs) => pairs.map(([h, a]) => [a, h]))];
  return all.flatMap((pairs, r) => pairs.map(([homeId, awayId], i) => ({
    id: `w${r + 1}-${i}`, week: r + 1, homeId, awayId, played: false, homeGoals: 0, awayGoals: 0,
  })));
}

export function computeTable(career) {
  const rows = new Map();
  for (const t of TEAMS) {
    rows.set(t.id, { teamId: t.id, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, gd: 0, pts: 0, form: [] });
  }
  const playedFixtures = career.fixtures
    .filter((f) => f.played)
    .sort((a, b) => a.week - b.week);
  for (const f of playedFixtures) {
    const h = rows.get(f.homeId), a = rows.get(f.awayId);
    if (!h || !a) continue;
    h.played++; a.played++;
    h.gf += f.homeGoals; h.ga += f.awayGoals;
    a.gf += f.awayGoals; a.ga += f.homeGoals;
    if (f.homeGoals > f.awayGoals) {
      h.won++; h.pts += 3; a.lost++;
      h.form.push('W'); a.form.push('L');
    } else if (f.homeGoals < f.awayGoals) {
      a.won++; a.pts += 3; h.lost++;
      h.form.push('L'); a.form.push('W');
    } else {
      h.drawn++; a.drawn++; h.pts++; a.pts++;
      h.form.push('D'); a.form.push('D');
    }
  }
  const list = [...rows.values()].map((r) => ({ ...r, gd: r.gf - r.ga, form: r.form.slice(-5) }));
  list.sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || teamName(a.teamId).localeCompare(teamName(b.teamId)));
  return list.map((r, i) => ({ ...r, position: i + 1 }));
}

export function getUserFixture(career) {
  return career.fixtures.find((f) => !f.played && (f.homeId === career.clubId || f.awayId === career.clubId)) || null;
}
export function isUserHome(career, fixture) {
  return fixture.homeId === career.clubId;
}
export function fixtureOpponent(career, fixture) {
  return fixture.homeId === career.clubId ? fixture.awayId : fixture.homeId;
}
export function getUserPosition(career) {
  const row = computeTable(career).find((r) => r.teamId === career.clubId);
  return row ? row.position : 12;
}
export function getWeekFixtures(career, week) {
  return career.fixtures.filter((f) => f.week === week);
}
export function getTeamFixtures(career, teamId = career.clubId) {
  return career.fixtures.filter((f) => f.homeId === teamId || f.awayId === teamId);
}

/* ------------------------------------------------------------------ */
/* Squad access                                                        */
/* ------------------------------------------------------------------ */

export function getSquad(career, teamId) {
  return career.players.filter((p) => p.teamId === teamId);
}
export function getStarters(career, teamId) {
  const squad = getSquad(career, teamId);
  return ROLES.map((role) => squad.find((p) => p.starter && p.slot === role)).filter(Boolean);
}
export function getBench(career, teamId) {
  return getSquad(career, teamId)
    .filter((p) => !p.starter)
    .sort((a, b) => POS_ORDER.indexOf(a.pos) - POS_ORDER.indexOf(b.pos) || b.rating - a.rating);
}
export function getPlayer(career, playerId) {
  return career.players.find((p) => p.id === playerId) || null;
}
export function squadRating(career, teamId) {
  const starters = getStarters(career, teamId);
  if (!starters.length) return (TEAM_BY_ID[teamId]?.rating || 3.5) * 20;
  return starters.reduce((sum, p) => sum + p.rating, 0) / starters.length;
}
export function wageBill(career, teamId = career.clubId) {
  return getSquad(career, teamId).reduce((sum, p) => sum + p.wage, 0);
}
export function clubRank(teamId) {
  const sorted = [...TEAMS].sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name));
  return sorted.findIndex((t) => t.id === teamId) + 1;
}

/** Copy each club's starting XI names into the match engine config so the 3D match uses them. */
export function syncEngineRosters(career) {
  for (const team of TEAMS) {
    const starters = getStarters(career, team.id);
    if (starters.length === 11) team.roster = starters.map((p) => p.name);
  }
}

/* ------------------------------------------------------------------ */
/* News & objectives                                                   */
/* ------------------------------------------------------------------ */

function pushNews(career, kind, text) {
  career.news.unshift({ id: career.nextNewsId++, kind, week: career.week, season: career.season, text });
  if (career.news.length > 40) career.news.length = 40;
}

export function startingBudget(rating) {
  return rating >= 4.5 ? 32 : rating >= 4 ? 22 : 14;
}

export function makeObjective(teamId) {
  const rank = clubRank(teamId);
  if (rank <= 2) return { id: 'title', label: 'Win the league', targetPos: 1, blurb: 'The board expects the title.' };
  if (rank <= 5) return { id: 'top4', label: 'Finish in the top 4', targetPos: 4, blurb: 'Qualify for the continental places.' };
  if (rank <= 9) return { id: 'top6', label: 'Finish in the top half', targetPos: 6, blurb: 'Stay in the upper half of the table.' };
  return { id: 'top8', label: 'Finish in the top 8', targetPos: 8, blurb: 'Keep clear of the bottom four.' };
}

/* ------------------------------------------------------------------ */
/* Creation, save & load                                               */
/* ------------------------------------------------------------------ */

export function createCareer({ clubId = 'harbour', manager = 'Alex Morgan', difficulty = 'normal', halfId = 'normal', seed = null } = {}) {
  const team = TEAM_BY_ID[clubId] || TEAMS[0];
  const diff = DIFFICULTY[difficulty] ? difficulty : 'normal';
  const half = HALF_OPTIONS.find((h) => h.id === halfId) || HALF_OPTIONS[1];
  const name = String(manager || '').trim().slice(0, 28) || 'Alex Morgan';
  const seedKey = seed != null ? String(seed) : `${team.id}|${Date.now()}`;
  const career = {
    version: CAREER_VERSION,
    manager: name,
    clubId: team.id,
    difficulty: diff,
    halfId: half.id,
    season: 1,
    createdAt: Date.now(),
    seedKey,
    rngState: hashStr(seedKey) || 123456789,
    nextPlayerId: 1,
    nextNewsId: 1,
    budget: startingBudget(team.rating),
    confidence: clamp(62 + (13 - clubRank(team.id)) * 2, 56, 86),
    objective: makeObjective(team.id),
    week: 1,
    totalWeeks: 22,
    seasonOver: false,
    reviewPending: false,
    review: null,
    fixtures: [],
    players: [],
    news: [],
    history: [],
  };
  career.players = buildInitialPlayers(career);
  career.fixtures = makeFixtures(hashStr(`${team.id}|fixtures|${seedKey}`));
  pushNews(career, 'board', `${team.name} appoint ${name} as manager. Objective: ${career.objective.label.toLowerCase()}.`);
  pushNews(career, 'season', `${seasonLabel(1)} ${LEAGUE_NAME} fixtures are out. Matchday 1 is next.`);
  syncEngineRosters(career);
  return career;
}

export function saveCareer(career) {
  if (typeof localStorage === 'undefined') return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(career)); } catch (err) { /* storage full or blocked */ }
}

export function loadCareer() {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const career = JSON.parse(raw);
    if (!career || career.version !== CAREER_VERSION) return null;
    if (!TEAM_BY_ID[career.clubId] || !Array.isArray(career.fixtures) || !Array.isArray(career.players)) return null;
    if (!Array.isArray(career.news)) career.news = [];
    if (!Array.isArray(career.history)) career.history = [];
    syncEngineRosters(career);
    return career;
  } catch (err) {
    return null;
  }
}

export function deleteCareerSave() {
  if (typeof localStorage === 'undefined') return;
  try { localStorage.removeItem(SAVE_KEY); } catch (err) { /* ignore */ }
}

export function hasCareerSave() {
  if (typeof localStorage === 'undefined') return false;
  try { return !!localStorage.getItem(SAVE_KEY); } catch (err) { return false; }
}

/* ------------------------------------------------------------------ */
/* Simulation                                                          */
/* ------------------------------------------------------------------ */

function poisson(career, lambda) {
  const L = Math.exp(-lambda);
  let k = 0, p = 1;
  do { k++; p *= rand(career); } while (p > L);
  return k - 1;
}

function pickWeighted(career, items, weights) {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return items[Math.floor(rand(career) * items.length)];
  let r = rand(career) * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

const attackWeight = (p) => (p.pos === 'FWD' ? 5 : p.pos === 'MID' ? 3 : p.pos === 'DEF' ? 1 : 0.05);
const assistWeight = (p) => (p.pos === 'MID' ? 4 : p.pos === 'FWD' ? 3 : p.pos === 'DEF' ? 1.2 : 0.1);

function simulateScorers(career, teamId, goals) {
  const starters = getStarters(career, teamId).filter((p) => p.pos !== 'GK');
  if (!starters.length) return;
  const weights = starters.map(attackWeight);
  for (let g = 0; g < goals; g++) {
    const scorer = pickWeighted(career, starters, weights);
    scorer.stats.goals++;
    if (rand(career) < 0.62) {
      const others = starters.filter((p) => p !== scorer);
      if (others.length) {
        const assist = pickWeighted(career, others, others.map(assistWeight));
        assist.stats.assists++;
      }
    }
    if (rand(career) < 0.16) scorer.stats.yellows++;
  }
  if (goals > 0 && rand(career) < 0.05) starters[Math.floor(rand(career) * starters.length)].stats.reds++;
}

function simulateFixture(career, fixture) {
  const hs = squadRating(career, fixture.homeId);
  const as = squadRating(career, fixture.awayId);
  const diff = (hs - as) / 10;
  const lh = clamp(1.32 + diff * 0.42 + 0.22, 0.25, 4.2);
  const la = clamp(1.1 - diff * 0.42, 0.2, 3.8);
  const hg = clamp(poisson(career, lh), 0, 7);
  const ag = clamp(poisson(career, la), 0, 7);
  fixture.played = true;
  fixture.homeGoals = hg;
  fixture.awayGoals = ag;

  for (const teamId of [fixture.homeId, fixture.awayId]) {
    for (const p of getStarters(career, teamId)) p.stats.apps++;
  }
  simulateScorers(career, fixture.homeId, hg);
  simulateScorers(career, fixture.awayId, ag);
  const homeGk = getStarters(career, fixture.homeId).find((p) => p.slot === 'GK');
  const awayGk = getStarters(career, fixture.awayId).find((p) => p.slot === 'GK');
  if (homeGk && ag === 0) homeGk.stats.cleanSheets++;
  if (awayGk && hg === 0) awayGk.stats.cleanSheets++;
}

function simulateOtherFixtures(career, week) {
  for (const f of career.fixtures) {
    if (f.week !== week || f.played) continue;
    if (f.homeId === career.clubId || f.awayId === career.clubId) continue;
    simulateFixture(career, f);
  }
}

function findStarterByName(career, teamId, name) {
  return getStarters(career, teamId).find((p) => p.name === name) || null;
}

function recordUserMatchStats(career, fixture, summary) {
  const idFor = (teamIdx) => (teamIdx === 0 ? fixture.homeId : fixture.awayId);
  for (const teamId of [fixture.homeId, fixture.awayId]) {
    for (const p of getStarters(career, teamId)) p.stats.apps++;
  }
  for (const g of summary.goals || []) {
    const teamId = idFor(g.team);
    if (!teamId) continue;
    let scorer = null;
    if (!g.own) {
      scorer = findStarterByName(career, teamId, g.player || g.scorer);
      if (scorer) scorer.stats.goals++;
    }
    if (g.assist) {
      const assister = findStarterByName(career, teamId, g.assist);
      if (assister && assister !== scorer) assister.stats.assists++;
    }
  }
  for (const b of summary.bookings || []) {
    const teamId = idFor(b.team);
    const p = teamId ? findStarterByName(career, teamId, b.player) : null;
    if (!p) continue;
    if (b.card === 'red') p.stats.reds++;
    else p.stats.yellows++;
  }
  const homeGk = getStarters(career, fixture.homeId).find((p) => p.slot === 'GK');
  const awayGk = getStarters(career, fixture.awayId).find((p) => p.slot === 'GK');
  if (homeGk && fixture.awayGoals === 0) homeGk.stats.cleanSheets++;
  if (awayGk && fixture.homeGoals === 0) awayGk.stats.cleanSheets++;
}

function finishSeason(career) {
  if (career.seasonOver) return;
  const table = computeTable(career);
  const userRow = table.find((r) => r.teamId === career.clubId);
  const championId = table[0].teamId;
  const userPos = userRow ? userRow.position : 12;
  const prizeTable = [6.0, 4.5, 3.5, 2.8, 2.2, 1.8, 1.5, 1.3, 1.1, 0.9, 0.7, 0.5];
  const prize = prizeTable[userPos - 1] || 0.5;
  const objectiveMet = userPos <= career.objective.targetPos;
  career.budget = round1(career.budget + prize);
  if (objectiveMet) career.confidence = clamp(career.confidence + 8, 5, 99);
  else career.confidence = clamp(career.confidence - 8, 5, 99);
  career.seasonOver = true;
  career.reviewPending = true;
  career.review = {
    season: career.season,
    championId,
    userPosition: userPos,
    userPoints: userRow ? userRow.pts : 0,
    objectiveMet,
    prize,
    tableTop: table.slice(0, 4).map((r) => ({ teamId: r.teamId, position: r.position, pts: r.pts })),
  };
  career.history.push({
    season: career.season,
    clubId: career.clubId,
    position: userPos,
    points: userRow ? userRow.pts : 0,
    championId,
    objectiveMet,
  });
  pushNews(career, 'season', `${seasonLabel(career.season)} is over. ${teamName(championId)} are champions; ${teamName(career.clubId)} finish ${userPos}${ordinal(userPos)} and earn ${formatMoney(prize)} in prize money.`);
  if (objectiveMet) pushNews(career, 'board', `The board is pleased: "${career.objective.label}" was achieved.`);
  else pushNews(career, 'board', `The board expected to ${career.objective.label.toLowerCase()}. Confidence has dropped.`);
}

function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return s[(v - 20) % 10] || s[v] || s[0];
}

function afterUserWeek(career, fixture) {
  const userHome = fixture.homeId === career.clubId;
  const ug = userHome ? fixture.homeGoals : fixture.awayGoals;
  const og = userHome ? fixture.awayGoals : fixture.homeGoals;
  const outcome = ug > og ? 'W' : ug === og ? 'D' : 'L';
  const res = ug > og ? 'win' : ug === og ? 'draw' : 'loss';

  career.budget = round1(career.budget + (ug > og ? 0.45 : ug === og ? 0.25 : 0.15) + (userHome ? 0.25 : 0));
  career.confidence = clamp(career.confidence + (outcome === 'W' ? 5 : outcome === 'D' ? 1 : -6), 5, 99);
  for (const p of getStarters(career, career.clubId)) {
    p.form = clamp(round2(p.form + (outcome === 'W' ? 0.18 : outcome === 'D' ? 0.04 : -0.14)), 1, 5);
  }

  const homeName = teamName(fixture.homeId), awayName = teamName(fixture.awayId);
  pushNews(career, 'result', `Matchday ${fixture.week}: ${homeName} ${fixture.homeGoals}–${fixture.awayGoals} ${awayName}.`);
  if (outcome === 'W') pushNews(career, 'board', `Board confidence rises after the ${res} against ${teamName(fixture.homeId === career.clubId ? fixture.awayId : fixture.homeId)}.`);

  career.week = Math.min(career.totalWeeks + 1, fixture.week + 1);
  if (career.fixtures.every((f) => f.played)) finishSeason(career);
}

/** Simulate the user's next league match and all other matches in that week. */
export function simulateUserMatch(career) {
  const fixture = getUserFixture(career);
  if (!fixture) return null;
  simulateFixture(career, fixture);
  simulateOtherFixtures(career, fixture.week);
  afterUserWeek(career, fixture);
  saveCareer(career);
  return fixture;
}

/**
 * Record a played 3D match. Team index 0 is the fixture home team and 1 is the away team.
 * summary = { score: [homeGoals, awayGoals], goals: [{ team, player, assist, own }], bookings: [{ team, player, card }] }
 */
export function applyUserMatchResult(career, fixtureId, summary) {
  const fixture = career.fixtures.find((f) => f.id === fixtureId);
  if (!fixture) throw new Error('Fixture not found.');
  if (fixture.played) return fixture;
  fixture.played = true;
  fixture.homeGoals = clamp(Math.round(summary.score[0]), 0, 30);
  fixture.awayGoals = clamp(Math.round(summary.score[1]), 0, 30);
  recordUserMatchStats(career, fixture, summary);
  simulateOtherFixtures(career, fixture.week);
  afterUserWeek(career, fixture);
  saveCareer(career);
  return fixture;
}

/* ------------------------------------------------------------------ */
/* Transfers & squad management                                        */
/* ------------------------------------------------------------------ */

export function sellValue(player) {
  return round1(player.value * 0.85);
}

export function listMarket(career, filters = {}) {
  const { pos = 'ALL', query = '', sort = 'rating', maxFee = null } = filters;
  const q = String(query || '').trim().toLowerCase();
  let list = career.players.filter((p) => p.teamId && p.teamId !== career.clubId);
  if (pos !== 'ALL') list = list.filter((p) => p.pos === pos);
  if (maxFee != null) list = list.filter((p) => p.value <= maxFee);
  if (q) list = list.filter((p) => p.name.toLowerCase().includes(q) || teamName(p.teamId).toLowerCase().includes(q));
  const sorters = {
    rating: (a, b) => b.rating - a.rating || b.potential - a.potential || a.value - b.value,
    valueAsc: (a, b) => a.value - b.value || b.rating - a.rating,
    valueDesc: (a, b) => b.value - a.value || b.rating - a.rating,
    age: (a, b) => a.age - b.age || b.rating - a.rating,
    potential: (a, b) => b.potential - a.potential || b.rating - a.rating,
  };
  list = [...list].sort(sorters[sort] || sorters.rating);
  return list.map((p) => ({ ...p, clubName: teamName(p.teamId), fee: round1(p.value) }));
}

export function buyPlayer(career, playerId) {
  const player = getPlayer(career, playerId);
  if (!player) throw new Error('Player not found.');
  if (player.teamId === career.clubId) throw new Error('This player is already in your squad.');
  if (getSquad(career, career.clubId).length >= 22) throw new Error('Your squad is full (22 players). Sell a player first.');
  const fee = round1(player.value);
  if (fee > career.budget + 1e-9) throw new Error(`Not enough budget. You need ${formatValue(fee)}.`);
  const sellerId = player.teamId;
  career.budget = round1(career.budget - fee);
  const wasStarter = player.starter;
  const wasSlot = player.slot;
  player.teamId = career.clubId;
  player.starter = false;
  player.slot = null;
  if (player.pos !== 'GK' && player.pos !== 'DEF' && player.pos !== 'MID' && player.pos !== 'FWD') {
    player.pos = ROLE_GROUP[wasSlot] || 'MID';
  }
  player.form = 3;
  player.morale = 80;
  if (wasStarter && wasSlot) ensureStarters(career, sellerId, wasSlot);
  pushNews(career, 'transfer', `${teamName(career.clubId)} sign ${player.name} (${player.rating} OVR) from ${teamName(sellerId)} for ${formatValue(fee)}.`);
  syncEngineRosters(career);
  saveCareer(career);
  return { player, fee };
}

export function sellPlayer(career, playerId) {
  const player = getPlayer(career, playerId);
  if (!player) throw new Error('Player not found.');
  if (player.teamId !== career.clubId) throw new Error('You can only sell players from your own squad.');
  if (getSquad(career, career.clubId).length <= 12) throw new Error('Your squad needs at least 12 players.');
  const fee = sellValue(player);
  const wasStarter = player.starter;
  const wasSlot = player.slot;
  career.players = career.players.filter((p) => p.id !== player.id);
  if (wasStarter && wasSlot) ensureStarters(career, career.clubId, wasSlot);
  career.budget = round1(career.budget + fee);
  pushNews(career, 'transfer', `${teamName(career.clubId)} sell ${player.name} for ${formatValue(fee)}.`);
  syncEngineRosters(career);
  saveCareer(career);
  return { player, fee };
}

/** Put a bench player into the starting XI by role slot. */
export function swapWithStarter(career, benchId, starterId) {
  const bench = getPlayer(career, benchId);
  const starter = getPlayer(career, starterId);
  if (!bench || !starter) throw new Error('Player not found.');
  if (bench.teamId !== career.clubId || starter.teamId !== career.clubId) throw new Error('Both players must be in your squad.');
  if (bench.starter || !starter.starter) throw new Error('Choose one starter and one substitute.');
  const slot = starter.slot;
  if (slot === 'GK' && bench.pos !== 'GK') throw new Error('Only a goalkeeper can replace your goalkeeper.');
  if (slot !== 'GK' && bench.pos === 'GK') throw new Error('A goalkeeper cannot take an outfield role.');
  const group = ROLE_GROUP[slot];
  starter.starter = false;
  starter.slot = null;
  starter.pos = group;
  bench.starter = true;
  bench.slot = slot;
  bench.pos = group;
  pushNews(career, 'lineup', `${bench.name} comes into the starting XI for ${starter.name}.`);
  syncEngineRosters(career);
  saveCareer(career);
  return { bench, starter };
}

/* ------------------------------------------------------------------ */
/* Season rollover                                                     */
/* ------------------------------------------------------------------ */

export function startNextSeason(career) {
  if (!career.seasonOver) throw new Error('The current season is not finished.');
  career.season += 1;
  career.week = 1;
  career.seasonOver = false;
  career.reviewPending = false;
  career.review = null;
  for (const p of career.players) {
    p.age += 1;
    const delta = p.age <= 24 ? randInt(career, 0, 2) : p.age >= 33 ? -randInt(career, 1, 3) : p.age >= 31 ? -randInt(career, 0, 2) : randInt(career, 0, 1);
    p.rating = clamp(p.rating + delta, 48, 95);
    if (p.age <= 25) p.potential = clamp(Math.max(p.potential, p.rating) + randInt(career, 0, 3), p.rating, 96);
    else p.potential = Math.max(p.rating, p.potential - (p.age > 30 ? 2 : 0));
    p.value = valueFor(p.rating, p.potential, p.age);
    p.wage = wageFor(p.rating);
    p.form = 3;
    p.morale = 72;
    p.stats = { apps: 0, goals: 0, assists: 0, cleanSheets: 0, yellows: 0, reds: 0 };
  }
  career.objective = makeObjective(career.clubId);
  career.fixtures = makeFixtures(hashStr(`${career.clubId}|fixtures|${career.seedKey}|s${career.season}`));
  pushNews(career, 'season', `${seasonLabel(career.season)} starts. New objective: ${career.objective.label.toLowerCase()}.`);
  syncEngineRosters(career);
  saveCareer(career);
  return career;
}

/** Small helpers shared by the UI and the tests. */
export function careerSummary(career) {
  const fixture = getUserFixture(career);
  const table = computeTable(career);
  const row = table.find((r) => r.teamId === career.clubId);
  const oppId = fixture ? fixtureOpponent(career, fixture) : null;
  const oppRow = oppId ? table.find((r) => r.teamId === oppId) : null;
  return {
    position: row ? row.position : null,
    played: row ? row.played : 0,
    points: row ? row.pts : 0,
    form: row ? row.form : [],
    nextFixture: fixture,
    opponentId: oppId,
    opponentPosition: oppRow ? oppRow.position : null,
    squadSize: getSquad(career, career.clubId).length,
  };
}

export { DIFFICULTY, HALF_OPTIONS, TEAMS, TEAM_BY_ID, ROLES, ROLE_GROUP };
