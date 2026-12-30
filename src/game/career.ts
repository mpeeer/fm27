import {
  ALL_CLUBS,
  CLUB_MAP,
  FORMATIONS,
  FORMATION_MAP,
  INTENSITY_WEIGHT,
  LEAGUES,
  LEAGUE_IDS,
  MAX_SQUAD,
  SCOUT_REGIONS,
  SCOUTS,
  TRAINING_DAYS,
  TRAINING_FOCUSES,
  clubsForLeague,
  groupForPosition,
  teamCountFor,
  totalRoundsFor,
} from './data';
import {
  addDaysIso,
  clamp,
  formatDateLong,
  moneyShort,
  ordinal,
  roundTo,
} from './format';
import {
  autoPickLineup,
  profileForTeam,
  reportToResult,
  simulateAiFixture,
  teamPlayers,
  userProfile,
  userTeamRating,
} from './match';
import {
  createInternationalState,
  migrateInternational,
  onMatchdayAdvancedInternational,
  onNextSeasonInternational,
  onSeasonCompleteInternational,
} from './international';
import { NATIONS, parseNationTeamId, nationTeamId } from './nations';
import {
  ATTR_KEYS,
  calcOverall,
  generateProspect,
  generateSquad,
  hashString,
  makeName,
  makePlayer,
  makeRng,
  marketValue,
  pickOne,
  playerOverall,
  playerWage,
  randInt,
  teamName,
  teamShortName,
  wageDemand,
  type RNG,
} from './player';
import type {
  Career,
  EngineResult,
  Facilities,
  FacilityKey,
  Fixture,
  FormationId,
  InboxMessage,
  LastTrainingReport,
  LeagueId,
  MatchReport,
  MediaState,
  MessageType,
  NegotiationOffer,
  Player,
  PositionCode,
  SeasonHistory,
  StandingRow,
  Tactics,
  TrainingDay,
  TrainingFocus,
} from './types';

export const SAVE_KEY = 'football27-career-v1';
export const CAREER_VERSION = 2;

function emptyMedia(): MediaState {
  return {
    lastRound: null,
    lastChoiceId: null,
    lastResult: null,
    lastChatRound: null,
    lastChatPlayerId: null,
    lastChatChoiceId: null,
    lastChatResult: null,
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function teamIdFor(clubId: string, leagueId: LeagueId): string {
  return `${clubId}__${leagueId}`;
}

export function leagueOfTeam(teamId: string): LeagueId {
  return (teamId.split('__')[1] as LeagueId) || 'men';
}

export function clubIdOfTeam(teamId: string): string {
  return teamId.split('__')[0];
}

export function teamStrengthFor(clubId: string): number {
  return CLUB_MAP[clubId]?.strength ?? 70;
}

export function userPlayers(career: Career): Player[] {
  return Object.values(career.players).filter((p) => p.teamId === career.userTeamId);
}

export function userLeagues(): Record<LeagueId, string[]> {
  return {
    men: clubsForLeague('men').map((c) => teamIdFor(c.id, 'men')),
    women: clubsForLeague('women').map((c) => teamIdFor(c.id, 'women')),
  };
}

export function currentDateIso(career: Career): string {
  return addDaysIso(career.seasonStart, career.round * 7);
}

export function roundDateIso(career: Career, round: number): string {
  return addDaysIso(career.seasonStart, round * 7);
}

export function leagueTeamIds(leagueId: LeagueId): string[] {
  return clubsForLeague(leagueId).map((c) => teamIdFor(c.id, leagueId));
}

function shuffle<T>(list: T[], rng: RNG): T[] {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function circleRoundRobin(teamIds: string[], rng: RNG): [string, string][][] {
  const teams = shuffle(teamIds, rng);
  const n = teams.length;
  const rounds: [string, string][][] = [];
  for (let r = 0; r < n - 1; r += 1) {
    const pairs: [string, string][] = [];
    for (let i = 0; i < n / 2; i += 1) {
      const a = teams[i];
      const b = teams[n - 1 - i];
      if ((r + i) % 2 === 0) pairs.push([a, b]);
      else pairs.push([b, a]);
    }
    rounds.push(pairs);
    const last = teams.pop();
    if (last) teams.splice(1, 0, last);
  }
  return rounds;
}

export function buildFixtures(rng: RNG): Record<LeagueId, Fixture[][]> {
  const out = {} as Record<LeagueId, Fixture[][]>;
  for (const leagueId of LEAGUE_IDS) {
    const ids = leagueTeamIds(leagueId);
    const firstLeg = circleRoundRobin(ids, rng);
    const allRounds: Fixture[][] = [];
    firstLeg.forEach((pairs, round) => {
      allRounds.push(
        pairs.map(([home, away], index) => ({
          id: `${leagueId}-r${round}-m${index}`,
          leagueId,
          round,
          homeTeamId: home,
          awayTeamId: away,
        })),
      );
    });
    firstLeg.forEach((pairs, offset) => {
      const round = firstLeg.length + offset;
      allRounds.push(
        pairs.map(([home, away], index) => ({
          id: `${leagueId}-r${round}-m${index}`,
          leagueId,
          round,
          homeTeamId: away,
          awayTeamId: home,
        })),
      );
    });
    out[leagueId] = allRounds;
  }
  return out;
}

function addMessage(career: Career, type: MessageType, title: string, body: string): InboxMessage {
  const message: InboxMessage = {
    id: `msg-${career.season}-${career.round}-${career.inbox.length + 1}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    title,
    body,
    dateLabel: formatDateLong(currentDateIso(career)),
    read: false,
    round: career.round,
  };
  career.inbox.unshift(message);
  return message;
}

function recomputeBoardTarget(career: Career, teamId: string): { targetPosition: number; targetPoints: number } {
  const leagueId = leagueOfTeam(teamId);
  const ids = leagueTeamIds(leagueId);
  const teamCount = ids.length;
  const totalRounds = totalRoundsFor(leagueId);
  const ranked = ids
    .map((id) => ({ id, power: profileForTeam(career, id).overall }))
    .sort((a, b) => b.power - a.power || a.id.localeCompare(b.id));
  const rank = Math.max(1, ranked.findIndex((r) => r.id === teamId) + 1);
  // Bottom clubs are asked to stay clear of the bottom three places rather than to finish last.
  const targetPosition = Math.min(rank, Math.max(1, teamCount - 3));
  // Expected points per game falls in a straight line from title pace to survival pace.
  const ppg = 2.05 - ((targetPosition - 1) / Math.max(1, teamCount - 1)) * 1.2;
  const targetPoints = Math.max(10, Math.round(totalRounds * ppg));
  return { targetPosition, targetPoints };
}

function makeInitialFreeAgents(
  career: Career,
  usedNames: Set<string>,
  rng: RNG,
): Record<string, Player> {
  const userSquad = userPlayers(career);
  const avg = userSquad.length ? Math.round(userSquad.reduce((s, p) => s + playerOverall(p), 0) / userSquad.length) : 68;
  const positions: PositionCode[] = ['ST', 'RW', 'CM', 'CB'];
  const out: Record<string, Player> = {};
  positions.forEach((position, i) => {
    const player = makePlayer({
      id: `agent-init-${i + 1}`,
      name: makeName(rng, career.leagueId === 'women' ? 'women' : 'men', usedNames),
      number: 24 + i,
      position,
      targetOverall: clamp(avg - 2 + randInt(rng, -1, 2), 60, 74),
      age: randInt(rng, 24, 29),
      teamId: null,
      leagueId: career.leagueId,
      rng,
      contractYears: randInt(rng, 2, 3),
    });
    out[player.id] = player;
  });
  return out;
}

export function createCareer(input: {
  clubId: string;
  leagueId: LeagueId;
  managerName: string;
  nationId?: string | null;
}): Career {
  const club = CLUB_MAP[input.clubId] ?? ALL_CLUBS[0];
  const leagueId = input.leagueId;
  const managerName = input.managerName.trim() || 'Jamie Hale';
  const seed = (Date.now() ^ hashString(`${club.id}-${leagueId}-${managerName}`) ^ Math.floor(Math.random() * 1e9)) >>> 0;
  const rng = makeRng(seed);
  const usedNames = new Set<string>();
  const players: Record<string, Player> = {};
  for (const lg of LEAGUE_IDS) {
    for (const c of clubsForLeague(lg)) {
      const strength = teamStrengthFor(c.id);
      const squad = generateSquad(c.id, lg, strength, rng, usedNames, `${lg}-${c.id}`);
      for (const p of squad) players[p.id] = p;
    }
  }
  const userTeamId = teamIdFor(club.id, leagueId);
  const formation = FORMATIONS[0];
  const userSquad = Object.values(players).filter((p) => p.teamId === userTeamId);
  const startingWages = userSquad.reduce((sum, p) => sum + p.wage, 0);
  const ratingSort = userSquad.slice().sort((a, b) => playerOverall(b) - playerOverall(a));
  const captain = ratingSort[0]?.id ?? null;

  const trainingDays: TrainingDay[] = TRAINING_DAYS.map((day, i) => {
    const schedule: { focus: TrainingFocus; intensity: TrainingDay['intensity'] }[] = [
      { focus: 'Technical', intensity: 'Normal' },
      { focus: 'Tactical', intensity: 'Normal' },
      { focus: 'Attacking', intensity: 'Normal' },
      { focus: 'Defending', intensity: 'Normal' },
      { focus: 'Tactical', intensity: 'Light' },
      { focus: 'Recovery', intensity: 'Rest' },
      { focus: 'Physical', intensity: 'Light' },
    ];
    return { day, ...schedule[i] };
  });

  const base: Career = {
    version: CAREER_VERSION,
    manager: { name: managerName },
    clubId: club.id,
    leagueId,
    userTeamId,
    season: 1,
    seasonYear: 2027,
    seasonStart: '2027-08-07',
    round: 0,
    players,
    fixtures: buildFixtures(rng),
    results: [],
    tactics: {
      formationId: formation.id,
      lineup: autoPickLineup(userSquad, formation.id),
      mentality: 'Balanced',
      pressing: 55,
      tempo: 55,
      width: 50,
      passing: 'Mixed',
    },
    shortlist: [],
    freeAgents: [],
    training: { days: trainingDays, tacticalFamiliarity: 72, lastReport: null },
    scouts: SCOUTS.map((s) => ({ ...s })),
    assignments: {},
    finances: {
      balance: 3_000_000 + club.prestige * 2_500_000,
      transferBudget: 5_000_000 + club.prestige * 3_500_000 + teamStrengthFor(club.id) * 50_000,
      wageBudget: roundTo(startingWages * 1.18, 10_000),
      seasonIncome: 0,
      seasonExpenses: 0,
      lastGate: 0,
      sponsorPerRound: 260_000 + club.prestige * 70_000,
    },
    facilities: {
      training: 2 + (club.prestige >= 4 ? 1 : 0),
      youth: 2 + (club.prestige >= 5 ? 1 : 0),
      stadium: 3,
      scouting: 2 + (club.prestige >= 4 ? 1 : 0),
    },
    board: { confidence: 68, targetPosition: 5, targetPoints: 20 },
    inbox: [],
    history: [],
    lastMatchReport: null,
    captainId: captain,
    transferHistory: [],
    negotiations: {},
    media: emptyMedia(),
    seasonComplete: false,
    // Filled in below by createInternationalState once the player pools exist.
    international: {
      nationId: null,
      squad: [],
      tactics: { formationId: formation.id, lineup: {}, mentality: 'Balanced', pressing: 55, tempo: 55, width: 50, passing: 'Mixed' },
      training: { days: [], cohesion: 70, lastReport: null },
      friendlies: [],
      worldCup: null,
      history: [],
    },
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  const freeAgents = makeInitialFreeAgents(base, usedNames, rng);
  for (const [id, p] of Object.entries(freeAgents)) {
    base.players[id] = p;
    base.freeAgents.push(id);
  }
  const target = recomputeBoardTarget(base, userTeamId);
  base.board = { confidence: 68, targetPosition: target.targetPosition, targetPoints: target.targetPoints };

  // National team pools (real players plus generated squad fillers) and an optional national job.
  const requestedNation = input.nationId && parseNationTeamId(nationTeamId(input.nationId)) ? input.nationId : null;
  base.international = createInternationalState(base, requestedNation);

  const firstFixture = base.fixtures[leagueId][0].find((f) => f.homeTeamId === userTeamId || f.awayTeamId === userTeamId);
  const opponentId = firstFixture ? (firstFixture.homeTeamId === userTeamId ? firstFixture.awayTeamId : firstFixture.homeTeamId) : '';
  const venue = firstFixture?.homeTeamId === userTeamId ? club.stadium : opponentId ? `${CLUB_MAP[clubIdOfTeam(opponentId)].stadium}` : 'an away ground';

  addMessage(
    base,
    'welcome',
    `Welcome to ${teamName(userTeamId)}`,
    `${managerName}, the board is delighted to hand you the keys at ${club.stadium}.\n\nYou are in charge of everything: the XI, the tactics board, transfers, training, scouting and the club's long-term plan. Your first league fixture is against ${opponentId ? teamName(opponentId) : 'your rivals'} at ${venue}.\n\nStart on the Club overview to meet your next opponent, then head to Squad and Tactics to shape your team. Every action saves automatically on this device.`,
  );
  addMessage(
    base,
    'board',
    'Your season targets',
    `The board has set two clear targets for the ${base.seasonYear}/${String(base.seasonYear + 1).slice(2)} season:\n\n• League finish: ${ordinal(base.board.targetPosition)} place or higher.\n• Points: at least ${base.board.targetPoints} from ${totalRoundsFor(leagueId)} matchdays.\n\nWe back you in the market with a ${moneyShort(base.finances.transferBudget)} transfer budget and a ${moneyShort(base.finances.wageBudget)} weekly wage budget. Keep the wage bill under control and give the supporters a team to believe in.`,
  );
  addMessage(
    base,
    'club',
    'Your club pack is ready',
    `Football 27 uses real Premier League and Women's Super League clubs and real player names. Squads are based on the 2026/27 line-ups and carried into the game's fictional 2027/28 season; ratings, wages and development are the game's own estimates.\n\nClub crests and league logos are official marks of their owners, used for identification only. The game also checks its live data feed for newer squads and crests while you play. Football 27 is independent and not affiliated with any league, club or player.\n\nThe Licensing screen in the Club menu holds the full register, the data notes and the open-source notices for the software that powers the game.`,
  );
  if (base.international.nationId) {
    const nationName = NATIONS[base.international.nationId]?.name ?? 'your nation';
    addMessage(
      base,
      'international',
      `You are in charge of ${nationName}`,
      `The federation has appointed you as ${nationName} manager alongside your club role.\n\nYour named squad is capped at 23 players, the World Cup limit in FM27 (not 26). Pick the squad and shape the tactics on the International screen, set up dedicated international training sessions, and play the season's friendlies when they come around.\n\nThe next World Cup is at the end of the ${base.seasonYear}/${String(base.seasonYear + 1).slice(2)} season. All 32 national teams qualify, so your job now is to arrive ready.`,
    );
  } else {
    addMessage(
      base,
      'international',
      'International management is open',
      `The International hub is now part of your career. You can take charge of one of 32 national teams at any time and manage them alongside your club.\n\nNational managers name a 23-player squad, run dedicated international training sessions and compete in the World Cup at the end of every fourth season — the first is at the end of the ${base.seasonYear}/${String(base.seasonYear + 1).slice(2)} campaign.\n\nOpen the International tab to choose a nation.`,
    );
  }
  base.updatedAt = Date.now();
  return base;
}

export function saveCareer(career: Career): boolean {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(career));
    return true;
  } catch {
    return false;
  }
}

export function loadCareer(): Career | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Career>;
    if (!parsed || parsed.version !== CAREER_VERSION || !parsed.players || !parsed.fixtures || !parsed.userTeamId) return null;
    if (!parsed.tactics || !parsed.finances || !parsed.facilities) return null;
    const career = parsed as Career;
    // Saves made before international management existed gain the new state without a version bump.
    migrateInternational(career);
    // Saves made before negotiations and media duties gain those sections too.
    if (!career.negotiations) career.negotiations = {};
    if (!career.media) career.media = emptyMedia();
    career.media.lastChatRound ??= null;
    career.media.lastChatPlayerId ??= null;
    career.media.lastChatChoiceId ??= null;
    career.media.lastChatResult ??= null;
    return career;
  } catch {
    return null;
  }
}

export function clearSavedCareer(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore storage errors in restricted browsers.
  }
}

export function getClub(career: Career) {
  return CLUB_MAP[career.clubId] ?? ALL_CLUBS[0];
}

export function getStandings(career: Career, leagueId: LeagueId): StandingRow[] {
  const rows = new Map<string, StandingRow>();
  for (const id of leagueTeamIds(leagueId)) {
    rows.set(id, {
      teamId: id,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      points: 0,
      form: [],
    });
  }
  for (const result of career.results) {
    if (result.leagueId !== leagueId) continue;
    const home = rows.get(result.homeTeamId);
    const away = rows.get(result.awayTeamId);
    if (!home || !away) continue;
    home.played += 1;
    away.played += 1;
    home.gf += result.homeGoals;
    home.ga += result.awayGoals;
    away.gf += result.awayGoals;
    away.ga += result.homeGoals;
    if (result.homeGoals > result.awayGoals) {
      home.won += 1;
      home.points += 3;
      away.lost += 1;
      home.form.push('W');
      away.form.push('L');
    } else if (result.homeGoals < result.awayGoals) {
      away.won += 1;
      away.points += 3;
      home.lost += 1;
      home.form.push('L');
      away.form.push('W');
    } else {
      home.drawn += 1;
      away.drawn += 1;
      home.points += 1;
      away.points += 1;
      home.form.push('D');
      away.form.push('D');
    }
    home.gd = home.gf - home.ga;
    away.gd = away.gf - away.ga;
    home.form = home.form.slice(-5);
    away.form = away.form.slice(-5);
  }
  return Array.from(rows.values()).sort(
    (a, b) =>
      b.points - a.points ||
      b.gd - a.gd ||
      b.gf - a.gf ||
      teamName(a.teamId).localeCompare(teamName(b.teamId)),
  );
}

export function getUserPosition(career: Career): number {
  const table = getStandings(career, career.leagueId);
  return Math.max(1, table.findIndex((row) => row.teamId === career.userTeamId) + 1);
}

export function getResultForFixture(career: Career, fixtureId: string) {
  return career.results.find((r) => r.fixtureId === fixtureId) ?? null;
}

export function getUserFixture(career: Career, round = career.round): Fixture | null {
  if (round < 0 || round >= totalRoundsFor(career.leagueId)) return null;
  return career.fixtures[career.leagueId][round]?.find(
    (f) => f.homeTeamId === career.userTeamId || f.awayTeamId === career.userTeamId,
  ) ?? null;
}

export function getUserFixtures(career: Career): Fixture[] {
  const all = career.fixtures[career.leagueId].flat();
  return all.filter((f) => f.homeTeamId === career.userTeamId || f.awayTeamId === career.userTeamId);
}

export function opponentForFixture(fixture: Fixture, userTeamId: string): string {
  return fixture.homeTeamId === userTeamId ? fixture.awayTeamId : fixture.homeTeamId;
}

export function getUserResults(career: Career) {
  return career.results
    .filter((r) => r.homeTeamId === career.userTeamId || r.awayTeamId === career.userTeamId)
    .slice()
    .sort((a, b) => b.round - a.round);
}

export function getTopScorers(career: Career, leagueId: LeagueId, limit = 5) {
  const tally = new Map<string, { playerId: string; goals: number; teamId: string }>();
  for (const result of career.results) {
    if (result.leagueId !== leagueId) continue;
    for (const s of result.scorers) {
      const entry = tally.get(s.playerId);
      if (entry) entry.goals += 1;
      else tally.set(s.playerId, { playerId: s.playerId, goals: 1, teamId: s.teamId });
    }
  }
  return Array.from(tally.values())
    .sort((a, b) => b.goals - a.goals || (career.players[a.playerId]?.name ?? '').localeCompare(career.players[b.playerId]?.name ?? ''))
    .slice(0, limit)
    .map((e) => ({
      ...e,
      name: career.players[e.playerId]?.name ?? 'Unknown player',
      position: career.players[e.playerId]?.position ?? 'ST',
    }));
}

export function getTopAssists(career: Career, leagueId: LeagueId, limit = 5) {
  const tally = new Map<string, { playerId: string; assists: number; teamId: string }>();
  for (const result of career.results) {
    if (result.leagueId !== leagueId) continue;
    for (const a of result.assists) {
      const entry = tally.get(a.playerId);
      if (entry) entry.assists += 1;
      else tally.set(a.playerId, { playerId: a.playerId, assists: 1, teamId: a.teamId });
    }
  }
  return Array.from(tally.values())
    .sort((a, b) => b.assists - a.assists || (career.players[a.playerId]?.name ?? '').localeCompare(career.players[b.playerId]?.name ?? ''))
    .slice(0, limit)
    .map((e) => ({ ...e, name: career.players[e.playerId]?.name ?? 'Unknown player' }));
}

export function wageSpend(career: Career): number {
  return userPlayers(career).reduce((sum, p) => sum + p.wage, 0);
}

export function wageRoom(career: Career): number {
  return career.finances.wageBudget - wageSpend(career);
}

export function getAskingPrice(player: Player): number {
  const ovr = playerOverall(player);
  const factor = 1.08 + (ovr >= 78 ? 0.1 : 0) + (player.potential - ovr >= 8 ? 0.04 : 0);
  return Math.max(50000, roundTo(marketValue(player) * factor, 50000));
}

export function getSaleOffer(player: Player): number {
  return Math.max(25000, roundTo(marketValue(player) * 0.9, 50000));
}

export function getScoutDuration(career: Career, baseDuration: number): number {
  const level = career.facilities.scouting;
  const discount = level >= 5 ? 2 : level >= 4 ? 1 : 0;
  return Math.max(1, baseDuration - discount);
}

export const FACILITY_INFO: Record<FacilityKey, { label: string; short: string; effect: string }> = {
  training: {
    label: 'Training ground',
    short: 'Training',
    effect: 'Each level raises the player development multiplier by 0.1, from ×0.9 at level 1 to ×1.3 at level 5.',
  },
  youth: {
    label: 'Youth academy',
    short: 'Academy',
    effect: 'Each level improves the starting quality and potential of new academy graduates.',
  },
  stadium: {
    label: 'Stadium',
    short: 'Stadium',
    effect: 'Each level adds 6% to matchday capacity and gate receipts.',
  },
  scouting: {
    label: 'Scouting network',
    short: 'Scouting',
    effect: 'Level 4 shortens scouting trips by one matchday. Level 5 shortens them by two.',
  },
};

export function facilityUpgradeCost(level: number): number {
  return 1_600_000 * level;
}

export function effectiveCapacity(club = ALL_CLUBS[0], facilities?: Facilities): number {
  const level = facilities?.stadium ?? 3;
  return Math.round(club.capacity * (1 + (level - 3) * 0.06));
}

export function isLineupValid(career: Career): boolean {
  const formation = FORMATION_MAP[career.tactics.formationId] ?? FORMATIONS[0];
  const squadIds = new Set(userPlayers(career).map((p) => p.id));
  const seen = new Set<string>();
  for (const slot of formation.slots) {
    const id = career.tactics.lineup[slot.id];
    if (!id || !squadIds.has(id) || seen.has(id)) return false;
    seen.add(id);
  }
  return seen.size === formation.slots.length;
}

function revalidateLineup(career: Career): void {
  if (!isLineupValid(career)) {
    career.tactics.lineup = autoPickLineup(userPlayers(career), career.tactics.formationId);
  }
}

// ---------- Tactics ----------

export function setFormation(career: Career, formationId: FormationId): Career {
  const c = structuredClone(career);
  c.tactics.formationId = formationId;
  c.tactics.lineup = autoPickLineup(userPlayers(c), formationId);
  c.updatedAt = Date.now();
  return c;
}

export function autoPickUserLineup(career: Career): Career {
  const c = structuredClone(career);
  c.tactics.lineup = autoPickLineup(userPlayers(c), c.tactics.formationId);
  c.updatedAt = Date.now();
  return c;
}

export function swapLineupSlots(career: Career, slotA: string, slotB: string): Career {
  if (slotA === slotB) return career;
  const c = structuredClone(career);
  const a = c.tactics.lineup[slotA];
  const b = c.tactics.lineup[slotB];
  if (!a || !b) return career;
  c.tactics.lineup[slotA] = b;
  c.tactics.lineup[slotB] = a;
  c.updatedAt = Date.now();
  return c;
}

export function assignPlayerToSlot(career: Career, slotId: string, playerId: string): Career {
  const squadIds = new Set(userPlayers(career).map((p) => p.id));
  if (!squadIds.has(playerId)) return career;
  const formation = FORMATION_MAP[career.tactics.formationId] ?? FORMATIONS[0];
  if (!formation.slots.some((s) => s.id === slotId)) return career;
  const existingSlot = formation.slots.find((s) => career.tactics.lineup[s.id] === playerId)?.id;
  if (existingSlot && existingSlot !== slotId) {
    return swapLineupSlots(career, existingSlot, slotId);
  }
  const c = structuredClone(career);
  c.tactics.lineup[slotId] = playerId;
  c.updatedAt = Date.now();
  return c;
}

export function updateInstructions(
  career: Career,
  patch: Partial<Pick<Tactics, 'mentality' | 'pressing' | 'tempo' | 'width' | 'passing'>>,
): Career {
  const c = structuredClone(career);
  c.tactics = { ...c.tactics, ...patch };
  c.updatedAt = Date.now();
  return c;
}

export function recomputeUserProfile(career: Career) {
  return userProfile(career);
}

// ---------- Transfers & contracts ----------

export function signPlayer(
  career: Career,
  playerId: string,
  fee: number,
  years: number,
  source: 'market' | 'freeAgent',
  terms?: { wage?: number; bonus?: number; installments?: number },
): EngineResult {
  const player = career.players[playerId];
  if (!player) return { ok: false, message: 'That player no longer exists.' };
  if (player.teamId === career.userTeamId) return { ok: false, message: 'That player is already in your squad.' };
  const squad = userPlayers(career);
  if (squad.length >= MAX_SQUAD) return { ok: false, message: `Your squad is full (${MAX_SQUAD} players). Sell or release someone first.` };
  const demand = wageDemand(player);
  const offerWage = terms?.wage ?? demand;
  const bonus = Math.max(0, Math.round(terms?.bonus ?? 0));
  const installments = source === 'market' ? clamp(Math.round(terms?.installments ?? 0), 0, 3) : 0;
  const room = wageRoom(career);
  if (offerWage > room) {
    return { ok: false, message: `Your wage budget cannot cover ${player.name}'s ${moneyShort(offerWage)}/wk request. You have ${moneyShort(room)}/wk free.` };
  }
  let asking = 0;
  let sellerName = 'Free agent';
  if (source === 'market') {
    if (!player.teamId) return { ok: false, message: 'That player is a free agent. Use the free agent tab.' };
    if (player.leagueId !== career.leagueId) return { ok: false, message: 'That player is not in your league.' };
    const sellerSquad = teamPlayers(career, player.teamId).length;
    if (sellerSquad <= 16) return { ok: false, message: `${teamName(player.teamId)} will not sell. Their squad is already short.` };
    asking = getAskingPrice(player);
    sellerName = teamName(player.teamId);
    if (fee + bonus < asking) return { ok: false, message: `${sellerName} want at least ${moneyShort(asking)} for ${player.name}.` };
    if (fee + bonus > career.finances.transferBudget) {
      return { ok: false, message: `Your transfer budget is ${moneyShort(career.finances.transferBudget)}. You cannot pay ${moneyShort(fee + bonus)}.` };
    }
  } else if (!career.freeAgents.includes(playerId)) {
    return { ok: false, message: 'That player is not available as a free agent.' };
  } else if (bonus > career.finances.transferBudget) {
    return { ok: false, message: `Your transfer budget is ${moneyShort(career.finances.transferBudget)}. You cannot pay a ${moneyShort(bonus)} signing bonus.` };
  }

  const c = structuredClone(career);
  const p = c.players[playerId];
  const contractYears = clamp(Math.round(years), 1, 5);
  const oldTeamId = p.teamId;
  c.finances.transferBudget -= fee + bonus;
  c.freeAgents = c.freeAgents.filter((id) => id !== playerId);
  p.teamId = c.userTeamId;
  p.leagueId = c.leagueId;
  const usedNumbers = new Set(userPlayers(c).filter((x) => x.id !== p.id).map((x) => x.number));
  if (usedNumbers.has(p.number)) {
    let available = 2;
    while (usedNumbers.has(available)) available += 1;
    p.number = available;
  }
  p.contractYears = contractYears;
  p.wage = offerWage;
  p.morale = Math.max(82, p.morale);
  p.fitness = 100;
  c.shortlist = c.shortlist.filter((id) => id !== playerId);
  delete c.negotiations[playerId];
  c.transferHistory.unshift({
    playerId,
    playerName: p.name,
    type: 'in',
    fee,
    round: c.round,
    bonus,
    installments,
    wage: offerWage,
    otherClubName: source === 'market' && oldTeamId ? teamName(oldTeamId) : 'Free agent',
  });
  addMessage(
    c,
    'transfer',
    `Deal done: ${p.name} signs`,
    `${p.name} has joined ${teamName(c.userTeamId)} from ${sellerName} on a ${contractYears}-year contract.\n\n${source === 'market' ? `Fee: ${moneyShort(fee)}${installments > 0 ? ` agreed over ${installments + 1} years` : ''}${bonus > 0 ? ` plus a ${moneyShort(bonus)} bonus` : ''}. The fee and bonus come out of this season's transfer budget.` : bonus > 0 ? `Signing bonus: ${moneyShort(bonus)} paid from this season's transfer budget.` : 'Free transfer.'} Wages: ${moneyShort(p.wage)}/wk.\n\nThe ${p.age}-year-old is available for selection straight away.`,
  );
  c.updatedAt = Date.now();
  return { ok: true, career: c };
}

// ---------- Live transfer negotiation ----------

export interface NegotiationEvaluation {
  isMarket: boolean;
  asking: number;
  demand: number;
  fee: number;
  bonus: number;
  installments: number;
  wage: number;
  years: number;
  wageRatio: number;
  feeValue: number;
  bonusCredit: number;
  accepted: boolean;
  overBudget: boolean;
  overWage: boolean;
  /** Transfer budget left after paying the fee and bonus now. Negative means short. */
  budgetAfter: number;
}

/** Single source of truth for what the other side values in an offer and what it costs the buyer. */
export function evaluateNegotiationOffer(
  career: Career,
  player: Player,
  offer: NegotiationOffer,
  source: 'market' | 'freeAgent',
): NegotiationEvaluation {
  const isMarket = source === 'market';
  const asking = isMarket ? getAskingPrice(player) : 0;
  const demand = wageDemand(player);
  const fee = isMarket ? Math.max(0, Math.round(offer.fee)) : 0;
  const bonus = Math.max(0, Math.round(offer.bonus));
  const installments = isMarket ? clamp(Math.round(offer.installments), 0, 3) : 0;
  const wage = Math.max(0, Math.round(offer.wage));
  const years = clamp(Math.round(offer.years), 1, 5);
  const wageRatio = wage / Math.max(1, demand);
  // What the other side values: cash now counts in full, installments discount the fee, and a bonus
  // counts for less than cash. The agent focuses on the weekly wage and counts a bonus as 10 weeks.
  const feeValue = isMarket ? fee * (1 - 0.06 * installments) + bonus * 0.75 : 0;
  const bonusCredit = bonus / Math.max(1, demand * 10);
  const accepted = isMarket ? feeValue >= asking && wageRatio >= 0.95 : wageRatio + bonusCredit >= 0.95;
  const overBudget = fee + bonus > career.finances.transferBudget;
  const overWage = wage > wageRoom(career);
  return {
    isMarket,
    asking,
    demand,
    fee,
    bonus,
    installments,
    wage,
    years,
    wageRatio,
    feeValue,
    bonusCredit,
    accepted,
    overBudget,
    overWage,
    budgetAfter: career.finances.transferBudget - fee - bonus,
  };
}

export function beginNegotiation(career: Career, playerId: string): EngineResult {
  const player = career.players[playerId];
  if (!player) return { ok: false, message: 'That player no longer exists.' };
  if (player.teamId === career.userTeamId) return { ok: false, message: 'That player is already in your squad.' };
  const isMarket = player.teamId !== null;
  if (isMarket) {
    if (player.leagueId !== career.leagueId) return { ok: false, message: 'That player is not in your league.' };
    if (teamPlayers(career, player.teamId as string).length <= 16) {
      return { ok: false, message: `${teamName(player.teamId as string)} will not sell. Their squad is already short.` };
    }
  } else if (!career.freeAgents.includes(playerId)) {
    return { ok: false, message: 'That player is not available as a free agent.' };
  }
  const existing = career.negotiations[playerId];
  if (existing && existing.status === 'open') return { ok: true, career };
  if (userPlayers(career).length >= MAX_SQUAD) {
    return { ok: false, message: `Your squad is full (${MAX_SQUAD} players). Sell or release someone first.` };
  }
  const asking = isMarket ? getAskingPrice(player) : 0;
  const demand = wageDemand(player);
  const c = structuredClone(career);
  c.negotiations[playerId] = {
    playerId,
    round: 0,
    tension: existing ? 52 : 28,
    status: 'open',
    fee: asking > 0 ? Math.max(50000, roundTo(asking * 0.9, 50000)) : 0,
    bonus: 0,
    installments: asking > 0 ? 1 : 0,
    wage: Math.max(500, roundTo(demand * 0.92, 500)),
    years: 3,
    lastMessage: existing
      ? 'Talks reopened. Both sides are back at the table.'
      : 'Talks opened. Set your fee, bonuses and wage, then make an offer.',
    updatedRound: c.round,
  };
  c.updatedAt = Date.now();
  return { ok: true, career: c };
}

export function submitNegotiationOffer(
  career: Career,
  playerId: string,
  offer: NegotiationOffer,
  source: 'market' | 'freeAgent',
): EngineResult {
  const player = career.players[playerId];
  if (!player) return { ok: false, message: 'That player no longer exists.' };
  if (player.teamId === career.userTeamId) return { ok: false, message: 'That player is already in your squad.' };
  const neg = career.negotiations[playerId];
  if (!neg) return { ok: false, message: 'Open talks before you make an offer.' };
  if (neg.status === 'collapsed') return { ok: false, message: 'Talks have broken down. Reopen talks to make a fresh start.' };
  const isMarket = source === 'market';
  const asking = isMarket ? getAskingPrice(player) : 0;
  const demand = wageDemand(player);
  const evaluation = evaluateNegotiationOffer(career, player, offer, source);
  const { fee, bonus, installments, wage, years, wageRatio, feeValue, bonusCredit, accepted } = evaluation;
  if (userPlayers(career).length >= MAX_SQUAD) {
    return { ok: false, message: `Your squad is full (${MAX_SQUAD} players). Sell or release someone first.` };
  }
  if (isMarket) {
    if (!player.teamId || player.leagueId !== career.leagueId) return { ok: false, message: 'That player is not in your league.' };
    if (teamPlayers(career, player.teamId).length <= 16) {
      return { ok: false, message: `${teamName(player.teamId)} will not sell. Their squad is already short.` };
    }
  } else if (player.teamId || !career.freeAgents.includes(playerId)) {
    return { ok: false, message: 'That player is not available as a free agent.' };
  }
  if (wage <= 0) return { ok: false, message: 'Offer the player a weekly wage.' };
  if (evaluation.overBudget) {
    return {
      ok: false,
      message: `Your transfer budget is ${moneyShort(career.finances.transferBudget)}. You cannot pay ${moneyShort(fee + bonus)} in fee and bonuses.`,
    };
  }
  if (evaluation.overWage) {
    return {
      ok: false,
      message: `Your wage room is ${moneyShort(wageRoom(career))}/wk. You cannot offer ${moneyShort(wage)}/wk.`,
    };
  }
  if (accepted) {
    return signPlayer(career, playerId, fee, years, source, { wage, bonus, installments });
  }

  const sellerName = isMarket && player.teamId ? teamName(player.teamId) : `${player.name}'s agent`;
  const wageShort = Math.max(0, 1 - wageRatio);
  const valueShort = isMarket ? Math.max(0, 1 - feeValue / Math.max(1, asking)) : Math.max(0, 0.95 - (wageRatio + bonusCredit));
  let pressure: number;
  let msg: string;
  if (isMarket) {
    if (valueShort > 0.02 && wageShort > 0.05) {
      pressure = 22 + valueShort * 35 + wageShort * 30;
      msg = `${sellerName} and the agent are not close. The club value the package below their asking price, and the agent wants more than ${moneyShort(wage)}/wk.`;
    } else if (valueShort > 0.05) {
      pressure = 16 + valueShort * 55;
      msg = `Offer rejected. ${sellerName} value the package below their ${moneyShort(asking)} asking price${installments > 0 ? ' because the fee is spread over installments' : ''}. Raise the fee or add a bonus.`;
    } else if (wageShort > 0.05) {
      pressure = 10 + wageShort * 80;
      msg = `${sellerName} accept the fee, but ${player.name}'s agent wants closer to ${moneyShort(demand)}/wk.`;
    } else {
      pressure = 7;
      msg = `So close. ${sellerName} want a little more on the fee or bonus to shake hands.`;
    }
  } else {
    pressure = 18 + valueShort * 80;
    msg = `${player.name}'s agent wants closer to ${moneyShort(demand)}/wk. Raise the wage or add a signing bonus.`;
  }

  const c = structuredClone(career);
  const n = c.negotiations[playerId];
  n.round += 1;
  n.tension = clamp(Math.round(n.tension + pressure), 0, 100);
  n.fee = fee;
  n.bonus = bonus;
  n.installments = installments;
  n.wage = wage;
  n.years = years;
  n.updatedRound = c.round;
  if (n.tension >= 100) {
    n.status = 'collapsed';
    n.lastMessage = `${sellerName} have walked away from the table. You can reopen talks later with a fresh offer.`;
  } else {
    n.lastMessage = msg;
  }
  c.updatedAt = Date.now();
  return { ok: true, career: c };
}

// ---------- Media and morale ----------

export interface PressOption {
  id: string;
  label: string;
  quote: string;
  morale: number;
  board: number;
}

export const PRESS_OPTIONS: PressOption[] = [
  { id: 'back', label: 'Back the group', quote: 'These players have my full trust.', morale: 3, board: -1 },
  { id: 'focus', label: 'Stay focused', quote: 'We take it one match at a time.', morale: 1, board: 1 },
  { id: 'stakes', label: 'Raise the stakes', quote: 'The fans deserve a big performance.', morale: -1, board: 3 },
];

export interface PressEffect {
  /** Smallest and largest morale change any player in the squad will get, after the 20..99 limits. */
  moraleMin: number;
  moraleMax: number;
  /** Board confidence change after the 15..98 limits. */
  board: number;
}

function signed(n: number): string {
  return n > 0 ? `+${n}` : `${n}`;
}

/** Exact changes the squad and board will see, so previews and results match the applied values. */
export function pressEffects(career: Career, option: PressOption): PressEffect {
  const deltas = userPlayers(career).map(
    (p) => clamp(Math.round(p.morale + option.morale), 20, 99) - Math.round(p.morale),
  );
  const moraleMin = deltas.length ? Math.min(...deltas) : option.morale;
  const moraleMax = deltas.length ? Math.max(...deltas) : option.morale;
  const board = clamp(Math.round(career.board.confidence + option.board), 15, 98) - Math.round(career.board.confidence);
  return { moraleMin, moraleMax, board };
}

export function moraleEffectText(min: number, max: number): string {
  if (min === max) return min === 0 ? '0' : signed(min);
  return `${signed(min)} to ${signed(max)}`;
}

export function answerPress(career: Career, choiceId: string): EngineResult {
  if (career.seasonComplete) return { ok: false, message: 'The season is complete. There is no press conference today.' };
  if (career.media.lastRound === career.round) {
    return { ok: false, message: 'You have already spoken to the media before this match.' };
  }
  const option = PRESS_OPTIONS.find((o) => o.id === choiceId);
  if (!option) return { ok: false, message: 'Choose an answer for the media.' };
  const eff = pressEffects(career, option);
  const c = structuredClone(career);
  for (const p of userPlayers(c)) {
    p.morale = clamp(Math.round(p.morale + option.morale), 20, 99);
  }
  c.board.confidence = clamp(Math.round(c.board.confidence + option.board), 15, 98);
  const moraleValue = eff.moraleMin === eff.moraleMax ? eff.moraleMin : null;
  const moraleText =
    moraleValue === 0
      ? 'Squad morale no change'
      : moraleValue !== null
        ? `Squad morale ${signed(moraleValue)}`
        : `Squad morale ${moraleEffectText(eff.moraleMin, eff.moraleMax)}`;
  const boardText = `board confidence ${eff.board === 0 ? 'no change' : signed(eff.board)}`;
  c.media = {
    ...c.media,
    lastRound: c.round,
    lastChoiceId: option.id,
    lastResult: `${option.label}: “${option.quote}” — ${moraleText}, ${boardText}.`,
  };
  addMessage(
    c,
    'club',
    'Pre-match press conference',
    `You told the media: “${option.quote}”\n\n${moraleText}. ${boardText.charAt(0).toUpperCase()}${boardText.slice(1)}.`,
  );
  c.updatedAt = Date.now();
  return { ok: true, career: c };
}

export interface ChatOption {
  id: string;
  label: string;
  line: string;
  morale: number;
}

export const CHAT_OPTIONS: ChatOption[] = [
  { id: 'back', label: 'Back the player', line: 'Keep this up — you are setting the standard for the group.', morale: 3 },
  { id: 'target', label: 'Set a clear target', line: 'Give me one big moment in the next match.', morale: 2 },
  { id: 'calm', label: 'Keep the player calm', line: 'Stay patient. Your chance will come.', morale: 1 },
];

/** Exact morale change for one player from a chat option, after the 20..99 limits. */
export function chatMoraleEffect(career: Career, playerId: string, option: ChatOption): number {
  const p = career.players[playerId];
  if (!p) return 0;
  return clamp(Math.round(p.morale + option.morale), 20, 99) - Math.round(p.morale);
}

export function answerPlayerChat(career: Career, playerId: string, choiceId: string): EngineResult {
  if (career.seasonComplete) return { ok: false, message: 'The season is complete. There is no player chat today.' };
  if (career.media.lastChatRound === career.round) {
    return { ok: false, message: 'You have already had a player chat before this match.' };
  }
  const player = career.players[playerId];
  if (!player || player.teamId !== career.userTeamId) return { ok: false, message: 'Pick a player from your squad.' };
  const option = CHAT_OPTIONS.find((o) => o.id === choiceId);
  if (!option) return { ok: false, message: 'Choose a message for the player.' };
  const delta = chatMoraleEffect(career, playerId, option);
  const c = structuredClone(career);
  const p = c.players[playerId];
  p.morale = clamp(Math.round(p.morale + option.morale), 20, 99);
  const effect = delta === 0 ? 'no change' : signed(delta);
  c.media = {
    ...c.media,
    lastChatRound: c.round,
    lastChatPlayerId: playerId,
    lastChatChoiceId: option.id,
    lastChatResult: `${player.name}: “${option.line}” — Morale ${effect}.`,
  };
  addMessage(c, 'club', 'Player chat', `You spoke with ${player.name}.\n\n“${option.line}”\n\nMorale ${effect}.`);
  c.updatedAt = Date.now();
  return { ok: true, career: c };
}

export function sellPlayer(career: Career, playerId: string): EngineResult {
  const player = career.players[playerId];
  if (!player || player.teamId !== career.userTeamId) return { ok: false, message: 'That player is not in your squad.' };
  const squad = userPlayers(career);
  if (squad.length <= 15) return { ok: false, message: 'You must keep at least 15 players in the senior squad.' };
  if (player.position === 'GK' && squad.filter((p) => p.position === 'GK').length <= 1) {
    return { ok: false, message: 'You must keep at least one senior goalkeeper.' };
  }
  const buyers = leagueTeamIds(career.leagueId)
    .filter((id) => id !== career.userTeamId)
    .map((id) => ({ id, count: teamPlayers(career, id).length }))
    .filter((b) => b.count < 23)
    .sort((a, b) => a.count - b.count || teamName(a.id).localeCompare(teamName(b.id)));
  if (buyers.length === 0) return { ok: false, message: 'No club in the league can take another player right now.' };
  const buyerId = buyers[0].id;
  const fee = getSaleOffer(player);
  const c = structuredClone(career);
  const p = c.players[playerId];
  p.teamId = buyerId;
  p.contractYears = 3;
  p.wage = playerWage(p);
  p.morale = 76;
  p.fitness = 100;
  c.finances.transferBudget += fee;
  c.shortlist = c.shortlist.filter((id) => id !== playerId);
  c.transferHistory.unshift({
    playerId,
    playerName: p.name,
    type: 'out',
    fee,
    round: c.round,
    otherClubName: teamName(buyerId),
  });
  if (c.captainId === playerId) {
    c.captainId = null;
    const rest = userPlayers(c).slice().sort((a, b) => playerOverall(b) - playerOverall(a));
    c.captainId = rest[0]?.id ?? null;
  }
  revalidateLineup(c);
  addMessage(
    c,
    'transfer',
    `${p.name} leaves for ${teamName(buyerId)}`,
    `${teamName(buyerId)} have signed ${p.name} for ${moneyShort(fee)}. The fee has been added to your transfer budget.\n\nThe squad and your starting XI have been updated.`,
  );
  c.updatedAt = Date.now();
  return { ok: true, career: c };
}

export function renewContract(career: Career, playerId: string): EngineResult {
  const player = career.players[playerId];
  if (!player || player.teamId !== career.userTeamId) return { ok: false, message: 'That player is not in your squad.' };
  if (player.contractYears > 2) {
    return { ok: false, message: `${player.name} still has ${player.contractYears} years on their deal. You can renew when two years or fewer remain.` };
  }
  const increase = Math.max(500, roundTo(player.wage * 0.12, 500));
  const room = wageRoom(career);
  if (increase > room) {
    return { ok: false, message: `A new deal needs ${moneyShort(increase)}/wk more. You only have ${moneyShort(room)}/wk of wage room.` };
  }
  const c = structuredClone(career);
  const p = c.players[playerId];
  p.contractYears += 3;
  p.wage += increase;
  p.morale = clamp(p.morale + 8, 20, 99);
  c.transferHistory.unshift({
    playerId,
    playerName: p.name,
    type: 'renewal',
    fee: 0,
    round: c.round,
  });
  addMessage(
    c,
    'club',
    `New contract: ${p.name}`,
    `${p.name} has signed a new three-year extension at ${moneyShort(p.wage)}/wk. The deal keeps the ${p.position} at the club until ${c.seasonYear + p.contractYears}.`,
  );
  c.updatedAt = Date.now();
  return { ok: true, career: c };
}

export function toggleShortlist(career: Career, playerId: string): Career {
  const c = structuredClone(career);
  if (c.shortlist.includes(playerId)) c.shortlist = c.shortlist.filter((id) => id !== playerId);
  else c.shortlist.push(playerId);
  c.updatedAt = Date.now();
  return c;
}

export function setCaptain(career: Career, playerId: string): Career {
  if (career.players[playerId]?.teamId !== career.userTeamId) return career;
  const c = structuredClone(career);
  c.captainId = playerId;
  c.updatedAt = Date.now();
  return c;
}

export function markMessageRead(career: Career, messageId: string): Career {
  if (!career.inbox.some((m) => m.id === messageId && !m.read)) return career;
  const c = structuredClone(career);
  const msg = c.inbox.find((m) => m.id === messageId);
  if (msg) msg.read = true;
  return c;
}

export function markAllRead(career: Career): Career {
  if (!career.inbox.some((m) => !m.read)) return career;
  const c = structuredClone(career);
  for (const m of c.inbox) m.read = true;
  return c;
}

// ---------- Training ----------

function trainSquad(career: Career): LastTrainingReport {
  const days = career.training.days;
  const activeDays = days.filter((d) => d.intensity !== 'Rest');
  const avgIntensity = activeDays.length
    ? activeDays.reduce((sum, d) => sum + INTENSITY_WEIGHT[d.intensity], 0) / activeDays.length
    : 0.2;
  const focusCounts = new Map<TrainingFocus, number>();
  const focusList: TrainingFocus[] = [];
  for (const day of activeDays) {
    focusCounts.set(day.focus, (focusCounts.get(day.focus) ?? 0) + 1);
    focusList.push(day.focus);
  }
  const tacticalDays = activeDays.filter((d) => d.focus === 'Tactical').length;
  const familiarityDelta = tacticalDays > 0 ? tacticalDays * 2.1 + (avgIntensity >= 1.2 ? 0.5 : 0) : -1.8;
  const oldFam = career.training.tacticalFamiliarity;
  const newFam = clamp(Math.round(oldFam + familiarityDelta), 35, 100);
  career.training.tacticalFamiliarity = newFam;

  const rng = Math.random;
  const improved: LastTrainingReport['improved'] = [];
  const squad = userPlayers(career).sort((a, b) => a.id.localeCompare(b.id));

  if (focusList.length === 0) {
    for (const p of squad) {
      p.fitness = 100;
      p.morale = clamp(p.morale + 4, 20, 99);
    }
    return {
      week: career.round + 1,
      improved,
      notes: ['Full recovery week. The squad is fresh and morale has lifted.'],
    };
  }

  for (const p of squad) {
    const rolls = avgIntensity < 0.75 ? 1 : 2;
    for (let i = 0; i < rolls; i += 1) {
      const focus = pickOne(rng, focusList);
      if (focus === 'Recovery') {
        p.morale = clamp(p.morale + 1.5, 20, 99);
        continue;
      }
      const focusInfo = TRAINING_FOCUSES.find((f) => f.id === focus);
      if (!focusInfo || focusInfo.attrs.length === 0) continue;
      const attr = pickOne(rng, focusInfo.attrs);
      const ovr = playerOverall(p);
      const gap = p.potential - ovr;
      const ageFactor = p.age <= 20 ? 1.22 : p.age <= 24 ? 1.08 : p.age <= 28 ? 0.78 : p.age <= 31 ? 0.42 : 0.16;
      const intensityFactor = clamp(avgIntensity, 0.4, 1.4);
      const facilityFactor = 0.8 + career.facilities.training * 0.1;
      const focusFactor = 1 + ((focusCounts.get(focus) ?? 0) / 7) * 0.45;
      const chance = 0.06 * ageFactor * intensityFactor * facilityFactor * focusFactor * (gap > 0 ? 1.35 : 0.35);
      if (rng() < chance && p.attrs[attr] < 97) {
        p.attrs[attr] += 1;
        improved.push({ playerId: p.id, name: p.name, attr, amount: 1 });
      }
    }
    if (avgIntensity >= 1.25 && !focusCounts.has('Recovery')) p.morale = clamp(p.morale - 1, 20, 99);
    else if (avgIntensity <= 0.8) p.morale = clamp(p.morale + 1.5, 20, 99);
    if (focusCounts.has('Recovery')) p.morale = clamp(p.morale + 1, 20, 99);
    p.fitness = 100;
  }

  const notes: string[] = [];
  if (newFam !== oldFam) {
    notes.push(`Tactical familiarity ${newFam > oldFam ? 'rose' : 'dipped'} from ${oldFam} to ${newFam}.`);
  } else {
    notes.push(`Tactical familiarity holds at ${newFam}. Schedule a Tactical session to build it.`);
  }
  if (avgIntensity >= 1.25 && !focusCounts.has('Recovery')) notes.push('High-intensity week: the squad worked hard, with a small morale cost.');
  if (avgIntensity <= 0.8) notes.push('Light week: players recovered well and morale improved.');
  if (focusCounts.has('Recovery')) notes.push('Recovery sessions helped the squad refresh.');
  return { week: career.round + 1, improved, notes };
}

export function updateTrainingDay(
  career: Career,
  index: number,
  patch: Partial<Pick<TrainingDay, 'focus' | 'intensity'>>,
): Career {
  if (index < 0 || index >= career.training.days.length) return career;
  const c = structuredClone(career);
  c.training.days[index] = { ...c.training.days[index], ...patch };
  c.updatedAt = Date.now();
  return c;
}

export function applyTrainingWeek(career: Career): Career {
  const c = structuredClone(career);
  c.training.lastReport = trainSquad(c);
  c.updatedAt = Date.now();
  return c;
}

// ---------- Scouting ----------

export function hasActiveAssignment(career: Career, scoutId: string): boolean {
  return Boolean(career.assignments[scoutId]);
}

export function assignScout(career: Career, scoutId: string, regionId: string): EngineResult {
  const scout = career.scouts.find((s) => s.id === scoutId);
  const region = SCOUT_REGIONS.find((r) => r.id === regionId);
  if (!scout) return { ok: false, message: 'That scout is not on your staff.' };
  if (!region) return { ok: false, message: 'Choose a scouting region first.' };
  if (career.assignments[scoutId]) return { ok: false, message: `${scout.name} is already on a trip.` };
  if (career.seasonComplete) return { ok: false, message: 'Scouting trips pause between seasons. Wait for the new campaign.' };
  if (career.finances.balance < region.cost) {
    return { ok: false, message: `A trip to ${region.name} costs ${moneyShort(region.cost)}. Your club balance is ${moneyShort(career.finances.balance)}.` };
  }
  const c = structuredClone(career);
  const duration = getScoutDuration(c, region.duration);
  c.assignments[scoutId] = {
    scoutId,
    regionId,
    progress: 0,
    duration,
    startedRound: c.round,
  };
  c.finances.balance -= region.cost;
  c.finances.seasonExpenses += region.cost;
  c.updatedAt = Date.now();
  return { ok: true, career: c };
}

export function recallScout(career: Career, scoutId: string): Career {
  if (!career.assignments[scoutId]) return career;
  const c = structuredClone(career);
  delete c.assignments[scoutId];
  c.updatedAt = Date.now();
  return c;
}

function nextFreeNumber(career: Career): number {
  const used = new Set(Object.values(career.players).filter((p) => p.teamId === null).map((p) => p.number));
  for (let n = 23; n <= 45; n += 1) {
    if (!used.has(n)) return n;
  }
  return 46 + used.size;
}

function completeScouting(career: Career, scoutId: string, regionId: string): void {
  const scout = career.scouts.find((s) => s.id === scoutId);
  const region = SCOUT_REGIONS.find((r) => r.id === regionId);
  if (!scout || !region) return;
  const rng = Math.random;
  const usedNames = new Set(Object.values(career.players).map((p) => p.name));
  const squad = userPlayers(career);
  const counts: Record<'GK' | 'DEF' | 'MID' | 'ATT', number> = { GK: 0, DEF: 0, MID: 0, ATT: 0 };
  for (const p of squad) counts[groupForPosition(p.position)] += 1;
  const ideal: Record<'GK' | 'DEF' | 'MID' | 'ATT', number> = { GK: 2, DEF: 7, MID: 6, ATT: 5 };
  const groups = (['GK', 'DEF', 'MID', 'ATT'] as const)
    .slice()
    .sort((a, b) => counts[a] - ideal[a] - (counts[b] - ideal[b]) || ideal[a] - ideal[b]);
  const posOptions: Record<'GK' | 'DEF' | 'MID' | 'ATT', PositionCode[]> = {
    GK: ['GK'],
    DEF: ['CB', 'CB', 'RB', 'LB'],
    MID: ['CM', 'CM', 'AM', 'DM'],
    ATT: ['ST', 'ST', 'RW', 'LW'],
  };
  const avgOvr = squad.length ? squad.reduce((s, p) => s + playerOverall(p), 0) / squad.length : 68;
  const scouted: Player[] = [];
  groups.slice(0, 3).forEach((group, i) => {
    const position = pickOne(rng, posOptions[group]);
    const age = randInt(rng, 18, 22);
    const baseOverall = clamp(Math.round(avgOvr - 7 + scout.rating + rng() * 3), 57, 74);
    const potential = clamp(baseOverall + 7 + Math.round(scout.rating * 1.5 + rng() * 5), baseOverall + 5, 95);
    const rating = clamp(Math.round(scout.rating + (rng() * 1.4 - 0.4)), 2, 5);
    const prospect = generateProspect({
      id: `scout-${career.season}-${career.round}-${scoutId}-${i}-${Math.floor(rng() * 9000 + 1000)}`,
      position,
      age,
      baseOverall,
      potential,
      leagueId: career.leagueId,
      region,
      usedNames,
      rng,
      number: nextFreeNumber(career),
      scoutRating: rating,
    });
    career.players[prospect.id] = prospect;
    career.freeAgents.push(prospect.id);
    if (!career.shortlist.includes(prospect.id)) career.shortlist.push(prospect.id);
    scouted.push(prospect);
  });
  const lines = scouted
    .map((p) => {
      const ovr = playerOverall(p);
      return `• ${p.name} — ${p.age}, ${p.position}, ${p.nationality}. Current ${ovr}, potential ${p.potential}. Scout rating ${'★'.repeat(p.scoutRating ?? 3)}\n  ${p.scoutNote ?? ''}`;
    })
    .join('\n');
  addMessage(
    career,
    'scout',
    `Scout report: ${region.name}`,
    `${scout.name} has filed a report from ${region.name}.\n\n${lines}\n\nAll three are unattached and ready to sign. They have been added to your shortlist and to the free agent list in the Transfer room.`,
  );
}

function progressScouting(career: Career): void {
  for (const [scoutId, assignment] of Object.entries(career.assignments)) {
    if (!assignment) continue;
    assignment.progress += 1;
    if (assignment.progress >= assignment.duration) {
      completeScouting(career, scoutId, assignment.regionId);
      delete career.assignments[scoutId];
    }
  }
}

// ---------- Season & matchday ----------

function completeSeason(career: Career): void {
  const table = getStandings(career, career.leagueId);
  const champion = table[0];
  const userRow = table.find((r) => r.teamId === career.userTeamId) ?? table[table.length - 1];
  const userPos = table.findIndex((r) => r.teamId === career.userTeamId) + 1;
  const points = userRow?.points ?? 0;
  const topScorer = getTopScorers(career, career.leagueId, 1)[0];
  const target = career.board.targetPosition;
  let boardDelta: number;
  let verdict: string;
  if (userPos <= target) {
    boardDelta = 10;
    verdict = 'Target met. The board is delighted with the progress.';
  } else if (userPos === target + 1) {
    boardDelta = 2;
    verdict = 'Just short of the target, but the board saw enough to stay positive.';
  } else {
    boardDelta = -Math.min(18, 8 + (userPos - target - 1) * 3);
    verdict = 'The board expected a stronger finish and has recorded its disappointment.';
  }
  career.board.confidence = clamp(Math.round(career.board.confidence + boardDelta), 15, 98);
  const teamCount = teamCountFor(career.leagueId);
  // Prize money runs from 16M for the title to 1M for last place, whatever the league size.
  const prize = roundTo(1_000_000 + ((teamCount - userPos) / Math.max(1, teamCount - 1)) * 15_000_000, 250_000);
  career.finances.balance += prize;
  career.finances.transferBudget += prize;
  career.finances.seasonIncome += prize;
  career.seasonComplete = true;

  const record: SeasonHistory = {
    season: career.season,
    year: career.seasonYear,
    leagueId: career.leagueId,
    championTeamId: champion?.teamId ?? career.userTeamId,
    userPosition: userPos,
    userPoints: points,
    topScorerName: topScorer?.name ?? 'No scorer',
    topScorerGoals: topScorer?.goals ?? 0,
    transferBudget: career.finances.transferBudget,
  };
  career.history.unshift(record);

  addMessage(
    career,
    'board',
    `Season review: ${ordinal(userPos)} place`,
    `${teamName(career.userTeamId)} finished ${ordinal(userPos)} in the ${LEAGUES[career.leagueId].name} with ${points} points.\n\nChampions: ${champion ? teamName(champion.teamId) : 'not decided'}.\nTop scorer: ${topScorer ? `${topScorer.name} (${topScorer.goals})` : 'no goals recorded'}.\n\n${verdict}\n\nPrize money of ${moneyShort(prize)} has been added to the club balance and transfer budget. Board confidence is now ${career.board.confidence}%.\n\nOpen the Season page to review the table, then start the next campaign when you are ready.`,
  );
  // Close out the season's international friendlies and run the World Cup if this is a World Cup summer.
  onSeasonCompleteInternational(career);
}

export function finishMatchday(input: Career, reportInput: MatchReport): Career {
  const c = structuredClone(input);
  if (c.seasonComplete) return input;
  if (c.results.some((r) => r.fixtureId === reportInput.fixtureId)) return input;
  const report = structuredClone(reportInput);
  const userSide = report.userSide;
  const userGoals = userSide === 'home' ? report.homeGoals : report.awayGoals;
  const oppGoals = userSide === 'home' ? report.awayGoals : report.homeGoals;
  const oppTeamId = userSide === 'home' ? report.awayTeamId : report.homeTeamId;
  const outcome = userGoals > oppGoals ? 'W' : userGoals === oppGoals ? 'D' : 'L';
  const round = c.round;
  const club = getClub(c);

  const cap = effectiveCapacity(club, c.facilities);
  const fill = clamp(0.84 + (c.board.confidence - 65) * 0.0022 + (round >= 6 ? 0.02 : 0), 0.72, 0.99);
  const attendance = userSide === 'home' ? Math.round(cap * fill) : undefined;
  report.attendance = attendance;
  c.lastMatchReport = report;

  c.results.push(reportToResult(report));
  for (const leagueId of LEAGUE_IDS) {
    const roundFixtures = c.fixtures[leagueId][round] ?? [];
    for (const fixture of roundFixtures) {
      if (fixture.id === report.fixtureId) continue;
      c.results.push(simulateAiFixture(c, fixture));
    }
  }

  const ratingsById = new Map(report.ratings.map((r) => [r.playerId, r]));
  for (const p of userPlayers(c)) {
    const rt = ratingsById.get(p.id);
    if (rt) {
      p.form = clamp(round1(0.62 * p.form + 0.38 * rt.rating), 4, 9.6);
      let moraleDelta = outcome === 'W' ? 3 : outcome === 'D' ? 0 : -3;
      if (rt.rating >= 8) moraleDelta += 2;
      else if (rt.rating < 6.2) moraleDelta -= 1;
      p.morale = clamp(Math.round(p.morale + moraleDelta), 20, 99);
    } else {
      p.form = clamp(round1(6.4 + (p.form - 6.4) * 0.86), 4, 9.5);
      p.morale = clamp(Math.round(p.morale + (outcome === 'W' ? 1 : outcome === 'D' ? 0 : -1)), 20, 99);
    }
    p.fitness = 100;
  }

  const table = getStandings(c, c.leagueId);
  const oppRank = table.findIndex((row) => row.teamId === oppTeamId) + 1;
  let boardDelta = outcome === 'W' ? 4.2 : outcome === 'D' ? 0.6 : -4;
  if (outcome === 'W' && oppRank > 0 && oppRank <= 3) boardDelta += 1.2;
  if (outcome === 'L' && oppRank >= 6) boardDelta -= 1.2;
  if (outcome === 'D' && oppRank > 0 && oppRank <= 3) boardDelta += 0.8;
  c.board.confidence = clamp(Math.round(c.board.confidence + boardDelta), 15, 98);

  c.training.lastReport = trainSquad(c);
  progressScouting(c);

  const wages = wageSpend(c);
  const sponsor = c.finances.sponsorPerRound;
  const gate = attendance ? roundTo(attendance * (26 + club.prestige * 4), 1000) : 0;
  c.finances.lastGate = gate;
  c.finances.seasonIncome += sponsor + gate;
  c.finances.seasonExpenses += wages;
  c.finances.balance += sponsor + gate - wages;

  const homeName = teamName(report.homeTeamId);
  const awayName = teamName(report.awayTeamId);
  const motm = report.ratings[0] ? c.players[report.ratings[0].playerId] : null;
  const userStats = report.stats[userSide];
  const headline = outcome === 'W' ? 'Victory' : outcome === 'D' ? 'Draw' : 'Defeat';
  const userTeamName = teamShortName(c.userTeamId);
  const oppTeamName = teamShortName(oppTeamId);
  const scoreLine = userSide === 'home' ? `${userTeamName} ${userGoals}–${oppGoals} ${oppTeamName}` : `${oppTeamName} ${oppGoals}–${userGoals} ${userTeamName}`;
  addMessage(
    c,
    'match',
    `${headline}: ${scoreLine}`,
    `${homeName} ${report.homeGoals}–${report.awayGoals} ${awayName}${attendance ? ` at ${club.stadium} (attendance ${attendance.toLocaleString('en-GB')})` : ''}.\n\n${motm ? `${motm.name} led your ratings with ${report.ratings[0].rating.toFixed(1)}.` : ''} You had ${Math.round(userStats.possession)}% possession, ${userStats.shots} shots (${userStats.onTarget} on target) and ${userStats.xG.toFixed(2)} expected goals.\n\n${attendance ? `Gate receipts: ${moneyShort(gate)}.` : 'No gate receipts for an away fixture.'} Board confidence is now ${c.board.confidence}%.`,
  );

  const leagueResults = c.results.filter((r) => r.leagueId === c.leagueId && r.round === round);
  const elsewhere = leagueResults
    .filter((r) => r.fixtureId !== report.fixtureId)
    .map((r) => `${teamShortName(r.homeTeamId)} ${r.homeGoals}–${r.awayGoals} ${teamShortName(r.awayTeamId)}`)
    .join('\n');
  const otherLeagueId: LeagueId = c.leagueId === 'men' ? 'women' : 'men';
  const otherLeagueResults = c.results.filter((r) => r.leagueId === otherLeagueId && r.round === round);
  const otherTop = otherLeagueResults
    .slice(0, 2)
    .map((r) => `${teamShortName(r.homeTeamId)} ${r.homeGoals}–${r.awayGoals} ${teamShortName(r.awayTeamId)}`)
    .join('\n');
  const otherLeagueDone = round >= (c.fixtures[otherLeagueId]?.length ?? 0);
  addMessage(
    c,
    'match',
    `Matchday ${round + 1} round-up`,
    `Elsewhere in the ${LEAGUES[c.leagueId].shortName}:\n${elsewhere || 'No other fixtures.'}\n\nIn the ${LEAGUES[otherLeagueId].shortName}:\n${otherTop || (otherLeagueDone ? 'The season is complete. Final table on the Season page.' : 'No other fixtures.')}`,
  );

  c.round = round + 1;
  if (c.round >= totalRoundsFor(c.leagueId)) {
    // The two divisions have different sizes (20 and 14 clubs). Finish the other
    // division's remaining fixtures so its table is complete when the season ends.
    const played = new Set(c.results.map((r) => r.fixtureId));
    for (const leagueId of LEAGUE_IDS) {
      if (leagueId === c.leagueId) continue;
      for (let r = c.round; r < c.fixtures[leagueId].length; r += 1) {
        for (const fixture of c.fixtures[leagueId][r] ?? []) {
          if (played.has(fixture.id)) continue;
          played.add(fixture.id);
          c.results.push(simulateAiFixture(c, fixture));
        }
      }
    }
    completeSeason(c);
  } else {
    onMatchdayAdvancedInternational(c);
  }
  c.updatedAt = Date.now();
  return c;
}

export function startNextSeason(input: Career): Career {
  if (!input.seasonComplete) return input;
  // Any pending World Cup is settled automatically in onNextSeasonInternational below.
  const c = structuredClone(input);
  c.negotiations = {};
  c.media = emptyMedia();
  const rng = makeRng((Date.now() ^ hashString(`${c.manager.name}-${c.season}-next`)) >>> 0);
  const usedNames = new Set(Object.values(c.players).map((p) => p.name));

  for (const p of Object.values(c.players)) {
    p.age += 1;
    if (p.age <= 23) {
      for (let roll = 0; roll < 2; roll += 1) {
        if (rng() < 0.4) {
          const key = pickOne(rng, ATTR_KEYS);
          if (p.attrs[key] < 97) p.attrs[key] += 1;
        }
      }
    } else if (p.age >= 31) {
      if (rng() < 0.65) p.attrs.pace = Math.max(30, p.attrs.pace - 1);
      if (p.age >= 33 && rng() < 0.6) p.attrs.physical = Math.max(30, p.attrs.physical - 1);
    }
    const nowOvr = playerOverall(p);
    p.potential = clamp(Math.max(nowOvr, p.potential - (p.age >= 31 ? 1 : 0)), 35, 96);
  }

  const leavers: Player[] = [];
  for (const p of Object.values(c.players)) {
    if (p.teamId === c.userTeamId) {
      p.contractYears -= 1;
      if (p.contractYears <= 0) leavers.push(p);
    } else if (p.teamId) {
      p.contractYears -= 1;
      if (p.contractYears <= 0) p.contractYears = randInt(rng, 1, 3);
    } else {
      p.contractYears = Math.max(1, p.contractYears - 1);
    }
  }
  for (const p of leavers) {
    delete c.players[p.id];
    c.shortlist = c.shortlist.filter((id) => id !== p.id);
  }
  const expiredAgents = new Set<string>();
  for (const id of c.freeAgents) {
    const p = c.players[id];
    if (!p || p.age > 31) expiredAgents.add(id);
  }
  for (const id of expiredAgents) {
    c.freeAgents = c.freeAgents.filter((x) => x !== id);
  }

  // Refill AI squads so every club can field a full matchday squad.
  for (const leagueId of LEAGUE_IDS) {
    const clubOrder = shuffle(clubsForLeague(leagueId).map((x) => x.id), rng);
    for (const clubId of clubOrder) {
      const tid = teamIdFor(clubId, leagueId);
      if (tid === c.userTeamId) continue;
      let squad = teamPlayers(c, tid);
      let guard = 0;
      while (squad.length < 18 && guard < 10) {
        guard += 1;
        const usedNumbers = new Set(squad.map((p) => p.number));
        const position = pickOne(rng, ['GK', 'CB', 'RB', 'LB', 'DM', 'CM', 'AM', 'RW', 'LW', 'ST'] as PositionCode[]);
        let number = 30;
        while (usedNumbers.has(number)) number += 1;
        const target = clamp(Math.round(teamStrengthFor(clubId) - 5 + rng() * 4), 52, 86);
        const age = randInt(rng, 18, 22);
        const np = makePlayer({
          id: `refill-${leagueId}-${clubId}-${c.season}-${guard}-${Math.floor(rng() * 9999)}`,
          name: makeName(rng, leagueId === 'women' ? 'women' : 'men', usedNames),
          number,
          position,
          targetOverall: target,
          age,
          teamId: tid,
          leagueId,
          rng,
          contractYears: randInt(rng, 1, 3),
        });
        c.players[np.id] = np;
        squad = teamPlayers(c, tid);
      }
    }
  }

  // Academy intake for the user's club.
  const userSquadNow = userPlayers(c);
  const targetSize = Math.max(18, Math.min(20, userSquadNow.length + Math.max(2, leavers.length)));
  const gradsToAdd = Math.max(0, targetSize - userSquadNow.length);
  const grads: Player[] = [];
  const avgOvr = userSquadNow.length
    ? userSquadNow.reduce((s, p) => s + playerOverall(p), 0) / userSquadNow.length
    : teamStrengthFor(c.clubId);
  for (let i = 0; i < gradsToAdd; i += 1) {
    const counts: Record<'GK' | 'DEF' | 'MID' | 'ATT', number> = { GK: 0, DEF: 0, MID: 0, ATT: 0 };
    for (const p of userPlayers(c)) counts[groupForPosition(p.position)] += 1;
    const ideal: Record<'GK' | 'DEF' | 'MID' | 'ATT', number> = { GK: 2, DEF: 7, MID: 6, ATT: 5 };
    const group = (['GK', 'DEF', 'MID', 'ATT'] as const)
      .slice()
      .sort((a, b) => counts[a] - ideal[a] - (counts[b] - ideal[b]))[0];
    const posOptions: Record<'GK' | 'DEF' | 'MID' | 'ATT', PositionCode[]> = {
      GK: ['GK'],
      DEF: ['CB', 'RB', 'LB'],
      MID: ['CM', 'AM', 'DM'],
      ATT: ['ST', 'RW', 'LW'],
    };
    const position = pickOne(rng, posOptions[group]);
    const usedNumbers = new Set(userPlayers(c).map((p) => p.number));
    let number = 28;
    while (usedNumbers.has(number)) number += 1;
    const baseOverall = clamp(Math.round(avgOvr - 8 + c.facilities.youth + rng() * 2), 52, 76);
    const potential = clamp(baseOverall + 6 + c.facilities.youth * 2 + randInt(rng, 0, 4), baseOverall + 4, 94);
    const grad = makePlayer({
      id: `academy-${c.season}-${i + 1}-${Math.floor(rng() * 9999)}`,
      name: makeName(rng, c.leagueId === 'women' ? 'women' : 'men', usedNames),
      number,
      position,
      targetOverall: baseOverall,
      age: randInt(rng, 18, 19),
      teamId: c.userTeamId,
      leagueId: c.leagueId,
      rng,
      contractYears: 3,
      potentialBoost: Math.max(0, potential - baseOverall - 10),
      isAcademy: true,
    });
    grad.potential = clamp(Math.max(grad.potential, potential), playerOverall(grad), 95);
    grad.wage = roundTo(Math.pow(Math.max(0, playerOverall(grad) - 50), 2) * 14, 500);
    c.players[grad.id] = grad;
    grads.push(grad);
  }

  c.season += 1;
  c.seasonYear += 1;
  c.seasonStart = addDaysIso(c.seasonStart, 364);
  c.round = 0;
  c.results = [];
  c.lastMatchReport = null;
  c.seasonComplete = false;
  c.fixtures = buildFixtures(rng);
  c.finances.seasonIncome = 0;
  c.finances.seasonExpenses = 0;
  c.finances.lastGate = 0;
  c.finances.sponsorPerRound = roundTo(c.finances.sponsorPerRound * 1.05, 1000);
  c.finances.wageBudget = Math.max(c.finances.wageBudget, roundTo(wageSpend(c) * 1.16, 5_000));
  c.training.tacticalFamiliarity = clamp(c.training.tacticalFamiliarity - 10, 45, 100);
  c.training.lastReport = null;
  onNextSeasonInternational(c);

  if (!c.captainId || !c.players[c.captainId] || c.players[c.captainId].teamId !== c.userTeamId) {
    const sorted = userPlayers(c).sort((a, b) => playerOverall(b) - playerOverall(a));
    c.captainId = sorted[0]?.id ?? null;
  }
  revalidateLineup(c);
  const target = recomputeBoardTarget(c, c.userTeamId);
  c.board.targetPosition = target.targetPosition;
  c.board.targetPoints = target.targetPoints;

  if (leavers.length > 0) {
    addMessage(
      c,
      'club',
      `${leavers.length} contract ${leavers.length === 1 ? 'expiry' : 'expiries'} confirmed`,
      `The following players left when their contracts expired:\n\n${leavers.map((p) => `• ${p.name} (${p.age}, ${p.position})`).join('\n')}\n\nThe recruitment team and the academy have refreshed the squad.`,
    );
  }
  if (grads.length > 0) {
    addMessage(
      c,
      'club',
      'Academy graduates promoted',
      `${grads.length} academy ${grads.length === 1 ? 'player has' : 'players have'} stepped up to the first-team squad:\n\n${grads.map((p) => `• ${p.name} (${p.age}, ${p.position}) — ${playerOverall(p)} current, ${p.potential} potential`).join('\n')}\n\nGive them minutes in training and watch their development in the Squad screen.`,
    );
  }
  addMessage(
    c,
    'welcome',
    `Season ${c.seasonYear}/${String(c.seasonYear + 1).slice(2)}: a new campaign`,
    `Pre-season is over and the new ${LEAGUES[c.leagueId].name} season begins on ${formatDateLong(c.seasonStart)}.\n\nThe board's refreshed target is a ${ordinal(c.board.targetPosition)}-place finish and ${c.board.targetPoints} points. Transfer budget: ${moneyShort(c.finances.transferBudget)}. Wage budget: ${moneyShort(c.finances.wageBudget)}/wk.\n\nUse the Transfer room, Training ground and Scouting network to prepare before the opening fixture.`,
  );
  c.updatedAt = Date.now();
  return c;
}

// ---------- Clubs & facilities ----------

export function upgradeFacility(career: Career, key: FacilityKey): EngineResult {
  const level = career.facilities[key];
  if (level >= 5) return { ok: false, message: `${FACILITY_INFO[key].label} is already at the maximum level.` };
  const cost = facilityUpgradeCost(level);
  if (career.finances.balance < cost) {
    return { ok: false, message: `${FACILITY_INFO[key].label} upgrade costs ${moneyShort(cost)}. Your club balance is ${moneyShort(career.finances.balance)}.` };
  }
  const c = structuredClone(career);
  c.facilities[key] = level + 1;
  c.finances.balance -= cost;
  c.finances.seasonExpenses += cost;
  addMessage(
    c,
    'club',
    `${FACILITY_INFO[key].label} upgraded to level ${level + 1}`,
    `The board has approved a ${moneyShort(cost)} upgrade to the ${FACILITY_INFO[key].label.toLowerCase()}.\n\n${FACILITY_INFO[key].effect} The new level is active immediately.`,
  );
  c.updatedAt = Date.now();
  return { ok: true, career: c };
}

export function trainingPreview(career: Career) {
  const active = career.training.days.filter((d) => d.intensity !== 'Rest');
  const avg = active.length ? active.reduce((s, d) => s + INTENSITY_WEIGHT[d.intensity], 0) / active.length : 0.2;
  const focuses = new Map<TrainingFocus, number>();
  for (const d of active) focuses.set(d.focus, (focuses.get(d.focus) ?? 0) + 1);
  const tacticalDays = active.filter((d) => d.focus === 'Tactical').length;
  const famDelta = tacticalDays > 0 ? round1(tacticalDays * 2.1 + (avg >= 1.2 ? 0.5 : 0)) : -1.8;
  const intensityLabel = avg >= 1.25 ? 'Very high' : avg >= 0.95 ? 'High' : avg >= 0.65 ? 'Balanced' : 'Light';
  return { avg, focuses, tacticalDays, famDelta, intensityLabel };
}

export function getAiSquadCount(career: Career, teamId: string): number {
  return teamPlayers(career, teamId).length;
}

export { teamPlayers, teamName, teamShortName, userTeamRating, calcOverall };
