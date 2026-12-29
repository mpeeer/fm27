import {
  FORMATIONS,
  FORMATION_IDS,
  FORMATION_MAP,
  INTENSITY_WEIGHT,
  TRAINING_DAYS,
  groupForPosition,
  totalRoundsFor,
} from './data';
import { addDaysIso, clamp, formatDateLong, formatDateShort } from './format';
import {
  autoPickLineup,
  computeProfile,
  profileForTeam,
  reportToResult,
  resolvePenalties,
  simulateFixtureBetween,
  type ProfileInput,
  type TeamProfile,
} from './match';
import {
  NATIONS,
  nationsForLeague,
  nationTeamId,
  parseNationTeamId,
  type NationBrand,
} from './nations';
import {
  hashString,
  makeName,
  makePlayer,
  makeRng,
  pickOne,
  playerOverall,
  randInt,
  type RNG,
} from './player';
import type {
  AttrKey,
  Career,
  Fixture,
  FormationId,
  InboxMessage,
  IntlFixture,
  IntlResult,
  IntlStage,
  IntlTrainingDay,
  IntlTrainingFocus,
  IntlTrainingReport,
  InternationalState,
  LeagueId,
  MatchReport,
  Mentality,
  PassingStyle,
  Player,
  PositionCode,
  Tactics,
  TrainingGain,
  TrainingIntensity,
  WorldCupStage,
  WorldCupState,
} from './types';

/**
 * International management: national-team pools, 23-player squads, dedicated training
 * camps, friendlies and the World Cup — all run inside the normal managerial career.
 * This module never imports career.ts, so career.ts can call the hooks below safely.
 */

export const INTL_SQUAD_CAP = 23;
export const INTL_SQUAD_MIN = 11;
export const SQUAD_CAP_MESSAGE =
  'World Cup squads are capped at 23 players in FM27 (not 26). Remove a player before adding another.';

export interface IntlMutation {
  ok: boolean;
  career: Career;
  message: string;
  tone: 'success' | 'info' | 'error';
}

export interface IntlGroupRow {
  teamId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
}

export interface IntlTrainingFocusInfo {
  id: IntlTrainingFocus;
  label: string;
  description: string;
  attrs: AttrKey[];
  /** Base cohesion added by one normal-intensity session. */
  cohesion: number;
}

/** Dedicated international sessions, separate from the club training programme. */
export const INTL_TRAINING_FOCUSES: IntlTrainingFocusInfo[] = [
  {
    id: 'Set Pieces',
    label: 'Set Pieces',
    description: 'Attacking set-piece routines, deliveries and aerial timing.',
    attrs: ['shooting', 'passing'],
    cohesion: 1,
  },
  {
    id: 'Pressing',
    label: 'Pressing',
    description: 'Coordinated pressing triggers and winning the ball back higher.',
    attrs: ['defending', 'physical'],
    cohesion: 2,
  },
  {
    id: 'Build-up',
    label: 'Build-up',
    description: 'Playing out from the back and progressing through the thirds.',
    attrs: ['passing', 'dribbling'],
    cohesion: 2,
  },
  {
    id: 'Finishing',
    label: 'Finishing',
    description: 'Movement in the box and clinical finishing.',
    attrs: ['shooting', 'pace'],
    cohesion: 1,
  },
  {
    id: 'Cohesion',
    label: 'Cohesion',
    description: 'Shape, relationships and understanding. Builds togetherness. No attribute work.',
    attrs: [],
    cohesion: 6,
  },
  {
    id: 'Recovery',
    label: 'Recovery',
    description: 'Restore legs and lift morale. No attribute work.',
    attrs: [],
    cohesion: 1,
  },
];

export const INTL_FOCUS_MAP: Record<IntlTrainingFocus, IntlTrainingFocusInfo> = Object.fromEntries(
  INTL_TRAINING_FOCUSES.map((focus) => [focus.id, focus]),
) as Record<IntlTrainingFocus, IntlTrainingFocusInfo>;

export const WORLD_CUP_STAGES: WorldCupStage[] = ['group', 'r16', 'qf', 'sf', 'final'];

const GROUP_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
type KnockoutStage = 'r16' | 'qf' | 'sf' | 'final';
const KNOCKOUT_STAGES: KnockoutStage[] = ['r16', 'qf', 'sf', 'final'];
const POOL_PREFIX = 'nat-';
const DEFAULT_COHESION = 70;

type PositionGroup = 'GK' | 'DEF' | 'MID' | 'ATT';
const POSITION_GROUPS_ORDER: PositionGroup[] = ['GK', 'DEF', 'MID', 'ATT'];
/** Every national pool carries enough cover for a 23-player squad in each position group. */
const POOL_GROUP_QUOTA: Record<PositionGroup, number> = { GK: 3, DEF: 9, MID: 9, ATT: 8 };
const POOL_GROUP_TEMPLATE: Record<PositionGroup, PositionCode[]> = {
  GK: ['GK', 'GK', 'GK'],
  DEF: ['RB', 'CB', 'CB', 'LB', 'RB', 'CB', 'LB', 'CB', 'CB'],
  MID: ['DM', 'CM', 'CM', 'AM', 'DM', 'CM', 'AM', 'CM', 'DM'],
  ATT: ['ST', 'RW', 'LW', 'ST', 'RW', 'LW', 'ST', 'ST'],
};

function groupRank(pos: PositionCode): number {
  return POSITION_GROUPS_ORDER.indexOf(groupForPosition(pos));
}

function average(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function shuffleList<T>(list: T[], rng: RNG): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function currentDateIso(career: Career): string {
  return addDaysIso(career.seasonStart, career.round * 7);
}

function pushIntlMessage(career: Career, title: string, body: string): InboxMessage {
  const message: InboxMessage = {
    id: `msg-intl-${career.season}-${career.round}-${career.inbox.length + 1}-${Math.random().toString(36).slice(2, 7)}`,
    type: 'international',
    title,
    body,
    dateLabel: formatDateLong(currentDateIso(career)),
    read: false,
    round: career.round,
  };
  career.inbox.unshift(message);
  return message;
}

function markUpdated(career: Career): void {
  career.updatedAt = Date.now();
}

// ---------- National pools ----------

function poolKey(nationId: string, n: number): string {
  return `${POOL_PREFIX}${nationId}-${n}`;
}

function isPoolPlayer(player: Player): boolean {
  return player.id.startsWith(POOL_PREFIX);
}

/** Baseline quality for generated pool players, taken from the nation's best real players. */
function nationBaseStrength(sortedOvrs: number[]): number {
  if (sortedOvrs.length === 0) return 64;
  const top = sortedOvrs.slice(0, Math.min(8, sortedOvrs.length));
  const depthBonus = Math.min(3, Math.floor(sortedOvrs.length / 10));
  return clamp(Math.round(average(top, 62) - 2 + depthBonus), 55, 86);
}

function ensureNationPool(career: Career, nation: NationBrand): void {
  const leagueId = career.leagueId;
  const existing = Object.values(career.players).filter((p) => p.leagueId === leagueId && p.nationality === nation.name);
  const realOvrs = existing
    .filter((p) => !isPoolPlayer(p))
    .map(playerOverall)
    .sort((a, b) => b - a);
  const counts: Record<PositionGroup, number> = { GK: 0, DEF: 0, MID: 0, ATT: 0 };
  const fillerCounts: Record<PositionGroup, number> = { GK: 0, DEF: 0, MID: 0, ATT: 0 };
  const prefix = `${POOL_PREFIX}${nation.id}-`;
  for (const p of existing) {
    const group = groupForPosition(p.position);
    counts[group] += 1;
    if (p.id.startsWith(prefix)) fillerCounts[group] += 1;
  }
  const needs = POSITION_GROUPS_ORDER.map((group) => Math.max(0, POOL_GROUP_QUOTA[group] - counts[group]));
  if (needs.every((n) => n === 0)) return;

  const base = nationBaseStrength(realOvrs);
  const usedNames = new Set(Object.values(career.players).map((p) => p.name));
  const gender = leagueId === 'women' ? 'women' : 'men';
  let n = 1;
  POSITION_GROUPS_ORDER.forEach((group, groupIndex) => {
    const need = needs[groupIndex];
    for (let i = 0; i < need; i += 1) {
      let id = poolKey(nation.id, n);
      while (career.players[id]) {
        n += 1;
        id = poolKey(nation.id, n);
      }
      // Each filler gets its own seed, so a pool is identical whenever it is rebuilt.
      const rng = makeRng(hashString(`intl-filler-${leagueId}-${nation.id}-${n}`) >>> 0);
      const depthIndex = fillerCounts[group] + i;
      const position = POOL_GROUP_TEMPLATE[group][depthIndex % POOL_GROUP_TEMPLATE[group].length];
      const targetOverall = clamp(Math.round(base - 3 - Math.floor(depthIndex / 2) * 2 + randInt(rng, -2, 2)), 52, 86);
      const age = randInt(rng, 21, 32);
      const player = makePlayer({
        id,
        name: makeName(rng, gender, usedNames),
        number: ((n - 1) % 30) + 1,
        position,
        targetOverall,
        age,
        teamId: null,
        leagueId,
        rng,
        nationality: nation.name,
        contractYears: 2,
        wageOverride: 0,
      });
      player.morale = 78;
      player.form = 6.4;
      career.players[id] = player;
      n += 1;
    }
  });
}

/** Adds any missing pool fillers for all 32 nations. Idempotent and safe on old saves. */
function ensurePools(career: Career): void {
  for (const nation of nationsForLeague(career.leagueId)) ensureNationPool(career, nation);
}

/** Every player eligible for a nation: real league players plus generated pool fillers. */
export function nationalPool(career: Career, nationId: string): Player[] {
  const nation = NATIONS[nationId];
  if (!nation) return [];
  return Object.values(career.players).filter(
    (p) => p.leagueId === career.leagueId && p.nationality === nation.name,
  );
}

/** Projected national-team rating: average of the best 23 players available. */
export function nationStrength(career: Career, nationId: string): number {
  const ovrs = nationalPool(career, nationId)
    .map(playerOverall)
    .sort((a, b) => b - a)
    .slice(0, INTL_SQUAD_CAP);
  return Math.round(average(ovrs, 60));
}

function pickBestSquad(pool: Player[]): string[] {
  const quotas: Record<PositionGroup, number> = { GK: 3, DEF: 8, MID: 7, ATT: 5 };
  const groups: Record<PositionGroup, Player[]> = { GK: [], DEF: [], MID: [], ATT: [] };
  for (const p of pool) groups[groupForPosition(p.position)].push(p);
  for (const g of POSITION_GROUPS_ORDER) {
    groups[g].sort((a, b) => playerOverall(b) - playerOverall(a) || a.id.localeCompare(b.id));
  }
  const chosen: Player[] = [];
  const chosenIds = new Set<string>();
  for (const g of POSITION_GROUPS_ORDER) {
    for (const p of groups[g].slice(0, quotas[g])) {
      chosen.push(p);
      chosenIds.add(p.id);
    }
  }
  const rest = pool
    .filter((p) => !chosenIds.has(p.id))
    .sort((a, b) => playerOverall(b) - playerOverall(a) || a.id.localeCompare(b.id));
  for (const p of rest) {
    if (chosen.length >= INTL_SQUAD_CAP) break;
    chosen.push(p);
    chosenIds.add(p.id);
  }
  return chosen
    .sort((a, b) => groupRank(a.position) - groupRank(b.position) || playerOverall(b) - playerOverall(a))
    .slice(0, INTL_SQUAD_CAP)
    .map((p) => p.id);
}

// ---------- Squad & lineup helpers ----------

function eligibleIdSet(career: Career, nationId: string): Set<string> {
  return new Set(nationalPool(career, nationId).map((p) => p.id));
}

/** The named squad, filtered to players who are still eligible and exist. */
function sanitizeSquad(career: Career): string[] {
  const intl = career.international;
  if (!intl?.nationId) return [];
  const eligible = eligibleIdSet(career, intl.nationId);
  const seen = new Set<string>();
  const list: string[] = [];
  for (const id of intl.squad) {
    if (eligible.has(id) && !seen.has(id)) {
      seen.add(id);
      list.push(id);
    }
  }
  return list.slice(0, INTL_SQUAD_CAP);
}

export function intlSquadPlayers(career: Career): Player[] {
  return sanitizeSquad(career)
    .map((id) => career.players[id])
    .filter((p): p is Player => Boolean(p));
}

/** Named squad with the count the UI shows (already cleaned of ineligible players). */
export function intlSquadIds(career: Career): string[] {
  return sanitizeSquad(career);
}

function validLineup(squadPlayers: Player[], formationId: FormationId, lineup: Record<string, string>): Record<string, string> {
  const formation = FORMATION_MAP[formationId] ?? FORMATIONS[0];
  const ids = new Set(squadPlayers.map((p) => p.id));
  const used = new Set<string>();
  const result: Record<string, string> = {};
  for (const slot of formation.slots) {
    const pid = lineup[slot.id];
    if (pid && ids.has(pid) && !used.has(pid)) {
      result[slot.id] = pid;
      used.add(pid);
    }
  }
  if (Object.keys(result).length < formation.slots.length) return autoPickLineup(squadPlayers, formationId);
  return result;
}

function defaultIntlTactics(squadPlayers: Player[]): Tactics {
  const formationId: FormationId = '4-3-3';
  return {
    formationId,
    lineup: autoPickLineup(squadPlayers, formationId),
    mentality: 'Balanced',
    pressing: 55,
    tempo: 55,
    width: 50,
    passing: 'Mixed',
  };
}

export function defaultIntlTrainingDays(): IntlTrainingDay[] {
  const plan: { focus: IntlTrainingFocus; intensity: TrainingIntensity }[] = [
    { focus: 'Cohesion', intensity: 'Normal' },
    { focus: 'Pressing', intensity: 'Normal' },
    { focus: 'Build-up', intensity: 'Normal' },
    { focus: 'Finishing', intensity: 'Normal' },
    { focus: 'Set Pieces', intensity: 'Normal' },
    { focus: 'Pressing', intensity: 'Light' },
    { focus: 'Recovery', intensity: 'Rest' },
  ];
  return TRAINING_DAYS.map((day, index) => ({ day, ...plan[index] }));
}

function emptyInternationalState(): InternationalState {
  return {
    nationId: null,
    squad: [],
    tactics: {
      formationId: '4-3-3',
      lineup: {},
      mentality: 'Balanced',
      pressing: 55,
      tempo: 55,
      width: 50,
      passing: 'Mixed',
    },
    training: { days: defaultIntlTrainingDays(), cohesion: DEFAULT_COHESION, lastReport: null },
    friendlies: [],
    worldCup: null,
    history: [],
  };
}

function normalizeInternational(career: Career): InternationalState {
  const base = emptyInternationalState();
  const raw = (career as Partial<Career>).international as Partial<InternationalState> | undefined;
  if (!raw || typeof raw !== 'object') {
    career.international = base;
    return base;
  }
  const rawTactics = (raw.tactics ?? {}) as Partial<Tactics>;
  const tactics: Tactics = { ...base.tactics, ...rawTactics };
  if (!FORMATION_MAP[tactics.formationId]) tactics.formationId = '4-3-3';
  if (!tactics.lineup || typeof tactics.lineup !== 'object') tactics.lineup = {};

  const rawTraining = (raw.training ?? {}) as Partial<InternationalState['training']>;
  const savedDays = Array.isArray(rawTraining.days) ? rawTraining.days : [];
  const days: IntlTrainingDay[] = TRAINING_DAYS.map((day, index) => {
    const saved = savedDays[index];
    const fallback = base.training.days[index];
    if (!saved) return fallback;
    return {
      day,
      focus: INTL_FOCUS_MAP[saved.focus as IntlTrainingFocus] ? saved.focus : fallback.focus,
      intensity: ['Rest', 'Light', 'Normal', 'Intense'].includes(saved.intensity) ? saved.intensity : fallback.intensity,
    };
  });

  const rawNation = raw.nationId;
  const nationId = rawNation && parseNationTeamId(nationTeamId(rawNation)) ? rawNation : null;
  const rawWc = raw.worldCup as WorldCupState | null | undefined;
  const worldCup = rawWc && Array.isArray(rawWc.fixtures) && rawWc.groups && typeof rawWc.groups === 'object' ? rawWc : null;

  const normalized: InternationalState = {
    nationId,
    squad: Array.isArray(raw.squad) ? raw.squad.filter((id): id is string => typeof id === 'string') : [],
    tactics,
    training: {
      days,
      cohesion: clamp(typeof rawTraining.cohesion === 'number' && Number.isFinite(rawTraining.cohesion) ? rawTraining.cohesion : DEFAULT_COHESION, 30, 100),
      lastReport: rawTraining.lastReport ?? null,
    },
    friendlies: Array.isArray(raw.friendlies) ? raw.friendlies : [],
    worldCup,
    history: Array.isArray(raw.history) ? raw.history : [],
  };
  career.international = normalized;
  return normalized;
}

// ---------- Calendar helpers ----------

export function isWorldCupSummer(career: Career): boolean {
  return (career.seasonYear + 1) % 4 === 0;
}

/** The year of the World Cup staged at the end of the current season. */
export function worldCupYear(career: Career): number {
  return career.seasonYear + 1;
}

/** The next World Cup year: the current season's summer if it is a World Cup year, otherwise the next one. */
export function nextWorldCupYear(career: Career): number {
  const year = career.seasonYear + 1;
  return year + ((4 - (year % 4)) % 4);
}

export function worldCupStageLabel(stage: WorldCupStage): string {
  switch (stage) {
    case 'group':
      return 'Group stage';
    case 'r16':
      return 'Round of 16';
    case 'qf':
      return 'Quarter-finals';
    case 'sf':
      return 'Semi-finals';
    case 'final':
      return 'Final';
    case 'done':
      return 'Complete';
  }
}

export function intlStageLabel(fixture: IntlFixture): string {
  switch (fixture.stage) {
    case 'friendly':
      return 'International friendly';
    case 'group':
      return `Group ${fixture.group ?? '?'} · Matchday ${fixture.matchday}`;
    case 'r16':
      return 'Round of 16';
    case 'qf':
      return 'Quarter-final';
    case 'sf':
      return 'Semi-final';
    case 'final':
      return 'Final';
  }
  return 'World Cup';
}

export function intlTeamName(teamId: string): string {
  const nationId = parseNationTeamId(teamId);
  return nationId ? NATIONS[nationId]?.name ?? teamId : teamId;
}

export function cohesionLabel(value: number): string {
  if (value >= 90) return 'United';
  if (value >= 80) return 'Cohesive';
  if (value >= 68) return 'Building';
  if (value >= 55) return 'Unsettled';
  return 'Fragmented';
}

function friendlyRounds(leagueId: LeagueId): number[] {
  return leagueId === 'women' ? [6, 13, 20] : [9, 19, 29];
}

function generateFriendlies(career: Career, nationId: string, fromRound: number): IntlFixture[] {
  const userTeamId = nationTeamId(nationId);
  const rounds = friendlyRounds(career.leagueId);
  const rng = makeRng(hashString(`intl-friendlies-${career.leagueId}-${career.season}-${nationId}`) >>> 0);
  const others = nationsForLeague(career.leagueId)
    .filter((n) => n.id !== nationId)
    .map((n) => nationTeamId(n.id));
  const opponents = shuffleList(others, rng).slice(0, rounds.length);
  const out: IntlFixture[] = [];
  rounds.forEach((dueRound, index) => {
    if (dueRound <= fromRound) return;
    const opp = opponents[index];
    if (!opp) return;
    const userHome = index % 2 === 0;
    out.push({
      id: `intl-friendly-${career.season}-${nationId}-${index + 1}`,
      competition: 'friendly',
      stage: 'friendly',
      matchday: dueRound,
      homeTeamId: userHome ? userTeamId : opp,
      awayTeamId: userHome ? opp : userTeamId,
      date: addDaysIso(career.seasonStart, dueRound * 7),
    });
  });
  return out;
}

function wcBaseOffset(career: Career): number {
  return totalRoundsFor(career.leagueId) * 7 + 28;
}

function wcGroupDate(career: Career, matchday: number): string {
  return addDaysIso(career.seasonStart, wcBaseOffset(career) + (matchday - 1) * 4);
}

function wcKnockoutDate(career: Career, stage: KnockoutStage): string {
  const offset = stage === 'r16' ? 14 : stage === 'qf' ? 18 : stage === 'sf' ? 22 : 26;
  return addDaysIso(career.seasonStart, wcBaseOffset(career) + offset);
}

// ---------- World Cup engine ----------

function toEngineFixture(career: Career, fixture: IntlFixture): Fixture {
  return {
    id: fixture.id,
    leagueId: career.leagueId,
    round: 0,
    homeTeamId: fixture.homeTeamId,
    awayTeamId: fixture.awayTeamId,
  };
}

function simulatePlainIntlFixture(career: Career, fixture: IntlFixture): void {
  const home = intlProfileForTeam(career, fixture.homeTeamId);
  const away = intlProfileForTeam(career, fixture.awayTeamId);
  const result: IntlResult = {
    ...simulateFixtureBetween(career.players, toEngineFixture(career, fixture), home, away),
    fixtureId: fixture.id,
    round: 0,
  };
  fixture.result = result;
}

function simulateKnockoutFixture(career: Career, fixture: IntlFixture): void {
  const home = intlProfileForTeam(career, fixture.homeTeamId);
  const away = intlProfileForTeam(career, fixture.awayTeamId);
  const result: IntlResult = {
    ...simulateFixtureBetween(career.players, toEngineFixture(career, fixture), home, away),
    fixtureId: fixture.id,
    round: 0,
  };
  if (result.homeGoals === result.awayGoals) {
    const pens = resolvePenalties(home.overall, away.overall);
    result.homePens = pens.home;
    result.awayPens = pens.away;
    result.winnerTeamId = pens.home > pens.away ? fixture.homeTeamId : fixture.awayTeamId;
  } else {
    result.winnerTeamId = result.homeGoals > result.awayGoals ? fixture.homeTeamId : fixture.awayTeamId;
  }
  fixture.result = result;
}

function groupTableRows(wc: WorldCupState, group: string): IntlGroupRow[] {
  const teams = wc.groups[group] ?? [];
  const rows = new Map<string, IntlGroupRow>();
  for (const teamId of teams) {
    rows.set(teamId, { teamId, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, gd: 0, points: 0 });
  }
  for (const fixture of wc.fixtures) {
    if (fixture.stage !== 'group' || fixture.group !== group || !fixture.result) continue;
    const home = rows.get(fixture.homeTeamId);
    const away = rows.get(fixture.awayTeamId);
    if (!home || !away) continue;
    const hg = fixture.result.homeGoals;
    const ag = fixture.result.awayGoals;
    home.played += 1;
    away.played += 1;
    home.gf += hg;
    home.ga += ag;
    away.gf += ag;
    away.ga += hg;
    if (hg > ag) {
      home.won += 1;
      away.lost += 1;
      home.points += 3;
    } else if (hg < ag) {
      away.won += 1;
      home.lost += 1;
      away.points += 3;
    } else {
      home.drawn += 1;
      away.drawn += 1;
      home.points += 1;
      away.points += 1;
    }
  }
  for (const row of rows.values()) row.gd = row.gf - row.ga;
  return Array.from(rows.values()).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.gd !== a.gd) return b.gd - a.gd;
    if (b.gf !== a.gf) return b.gf - a.gf;
    if (b.won !== a.won) return b.won - a.won;
    return (
      hashString(`wc-rank-${wc.year}-${a.teamId}`) - hashString(`wc-rank-${wc.year}-${b.teamId}`) ||
      a.teamId.localeCompare(b.teamId)
    );
  });
}

/** Standings for one World Cup group, including live group-stage results. */
export function worldCupGroupTable(career: Career, group: string): IntlGroupRow[] {
  const wc = career.international?.worldCup;
  if (!wc) return [];
  return groupTableRows(wc, group);
}

function nextKnockoutStage(stage: WorldCupStage): KnockoutStage {
  if (stage === 'r16') return 'qf';
  if (stage === 'qf') return 'sf';
  return 'final';
}

/** Creates the next knockout round from group tables or the previous round's winners. */
function buildKnockoutRound(career: Career, wc: WorldCupState, stage: KnockoutStage): void {
  const year = wc.year;
  const pairs: [string, string][] = [];
  if (stage === 'r16') {
    const tables: Record<string, string[]> = {};
    for (const letter of Object.keys(wc.groups).sort()) {
      tables[letter] = groupTableRows(wc, letter).map((row) => row.teamId);
    }
    // Winners and runners-up meet across groups: 1A v 2B, 1C v 2D and so on.
    const plan: [string, number, string, number][] = [
      ['A', 0, 'B', 1],
      ['C', 0, 'D', 1],
      ['E', 0, 'F', 1],
      ['G', 0, 'H', 1],
      ['B', 0, 'A', 1],
      ['D', 0, 'C', 1],
      ['F', 0, 'E', 1],
      ['H', 0, 'G', 1],
    ];
    for (const [groupA, indexA, groupB, indexB] of plan) {
      const home = tables[groupA]?.[indexA];
      const away = tables[groupB]?.[indexB];
      if (home && away) pairs.push([home, away]);
    }
  } else {
    const previous: IntlStage = stage === 'qf' ? 'r16' : stage === 'sf' ? 'qf' : 'sf';
    const previousFixtures = wc.fixtures
      .filter((f) => f.stage === previous)
      .sort((a, b) => a.id.localeCompare(b.id));
    for (let i = 0; i + 1 < previousFixtures.length; i += 2) {
      const home = previousFixtures[i].result?.winnerTeamId;
      const away = previousFixtures[i + 1].result?.winnerTeamId;
      if (home && away) pairs.push([home, away]);
    }
  }
  const date = wcKnockoutDate(career, stage);
  const order = KNOCKOUT_STAGES.indexOf(stage) + 1;
  pairs.forEach(([homeTeamId, awayTeamId], index) => {
    wc.fixtures.push({
      id: `wc-${year}-${stage}-${index + 1}`,
      competition: 'world-cup',
      stage,
      matchday: order,
      homeTeamId,
      awayTeamId,
      date,
    });
  });
  wc.stage = stage;
}

function userFinishFor(wc: WorldCupState, userTeam: string | null): string | undefined {
  if (!userTeam) return undefined;
  if (wc.championTeamId === userTeam) return 'Champions';
  const stages: IntlStage[] = ['final', 'sf', 'qf', 'r16', 'group'];
  for (const stage of stages) {
    const played = wc.fixtures.some(
      (f) => f.stage === stage && (f.homeTeamId === userTeam || f.awayTeamId === userTeam),
    );
    if (!played) continue;
    if (stage === 'final') return 'Runners-up';
    if (stage === 'sf') return 'Semi-finals';
    if (stage === 'qf') return 'Quarter-finals';
    if (stage === 'r16') return 'Round of 16';
    return 'Group stage';
  }
  return 'Group stage';
}

function completeWorldCup(career: Career, wc: WorldCupState): void {
  const final = wc.fixtures.find((f) => f.stage === 'final');
  const champion =
    final?.result?.winnerTeamId ?? final?.homeTeamId ?? Object.values(wc.groups)[0]?.[0] ?? '';
  wc.championTeamId = champion;
  const userTeam = career.international.nationId ? nationTeamId(career.international.nationId) : null;
  wc.userFinish = userFinishFor(wc, userTeam);
  wc.stage = 'done';
  const championName = intlTeamName(champion);
  if (!career.international.history.some((h) => h.year === wc.year)) {
    career.international.history.unshift({ year: wc.year, finish: wc.userFinish ?? 'Did not manage', champion: championName });
  }
  const finalResult = final?.result;
  let finalLine = '';
  if (final && finalResult) {
    const pens =
      finalResult.homePens !== undefined ? ` (${finalResult.homePens}–${finalResult.awayPens} on penalties)` : '';
    finalLine = `\n\nFinal: ${intlTeamName(final.homeTeamId)} ${finalResult.homeGoals}–${finalResult.awayGoals} ${intlTeamName(final.awayTeamId)}${pens}.`;
  }
  const userLine = wc.userFinish && userTeam ? `\n\nYour ${intlTeamName(userTeam)} finished: ${wc.userFinish}.` : '';
  pushIntlMessage(
    career,
    `World Cup ${wc.year}: ${championName} are champions`,
    `${championName} have won World Cup ${wc.year}.${finalLine}${userLine}\n\nThe tournament is complete. Start the next season from the Season page when you are ready.`,
  );
}

/**
 * Moves a World Cup forward as far as it can go without the user's next match:
 * simulates pending AI fixtures round by round, creates the next knockout round and
 * finishes the tournament when the final is decided.
 */
function resolvePendingRound(career: Career, wc: WorldCupState): void {
  const nationId = career.international.nationId;
  const userTeam = nationId ? nationTeamId(nationId) : null;
  let guard = 0;
  while (wc.stage !== 'done' && guard < 40) {
    guard += 1;
    if (wc.stage === 'group') {
      const pending = wc.fixtures.filter((f) => f.stage === 'group' && !f.result);
      if (pending.length > 0) {
        const matchday = Math.min(...pending.map((f) => f.matchday));
        const roundPending = pending.filter((f) => f.matchday === matchday);
        const userPending = userTeam
          ? roundPending.some((f) => f.homeTeamId === userTeam || f.awayTeamId === userTeam)
          : false;
        if (userPending) return;
        for (const fixture of roundPending) simulatePlainIntlFixture(career, fixture);
        continue;
      }
      buildKnockoutRound(career, wc, 'r16');
      continue;
    }
    const pending = wc.fixtures.filter((f) => f.stage === wc.stage && !f.result);
    if (pending.length > 0) {
      const userPending = userTeam
        ? pending.some((f) => f.homeTeamId === userTeam || f.awayTeamId === userTeam)
        : false;
      if (userPending) return;
      for (const fixture of pending) simulateKnockoutFixture(career, fixture);
      continue;
    }
    if (wc.stage === 'final') {
      completeWorldCup(career, wc);
      return;
    }
    buildKnockoutRound(career, wc, nextKnockoutStage(wc.stage));
  }
}

/** Completes a World Cup regardless of the user's fixtures (step-down or season rollover). */
function forceFinishWorldCup(career: Career, wc: WorldCupState): void {
  let guard = 0;
  while (wc.stage !== 'done' && guard < 25) {
    guard += 1;
    const pending = wc.fixtures.filter((f) => !f.result);
    if (pending.length > 0) {
      for (const fixture of pending) {
        if (fixture.stage === 'group') simulatePlainIntlFixture(career, fixture);
        else simulateKnockoutFixture(career, fixture);
      }
      continue;
    }
    if (wc.stage === 'group') {
      buildKnockoutRound(career, wc, 'r16');
      continue;
    }
    if (wc.stage === 'final') {
      completeWorldCup(career, wc);
      break;
    }
    buildKnockoutRound(career, wc, nextKnockoutStage(wc.stage));
  }
}

function startWorldCup(career: Career): WorldCupState {
  const year = career.seasonYear + 1;
  const nationIds = nationsForLeague(career.leagueId).map((nation) => nation.id);
  const rng = makeRng(hashString(`wc-draw-${career.leagueId}-${year}-${career.season}`) >>> 0);
  // Seed four pots of eight by national strength, then draw one team from each pot per group.
  const seeded = nationIds
    .slice()
    .sort((a, b) => nationStrength(career, b) - nationStrength(career, a) || a.localeCompare(b));
  const pots = [
    shuffleList(seeded.slice(0, 8), rng),
    shuffleList(seeded.slice(8, 16), rng),
    shuffleList(seeded.slice(16, 24), rng),
    shuffleList(seeded.slice(24, 32), rng),
  ];
  const groups: Record<string, string[]> = {};
  GROUP_LETTERS.forEach((letter, index) => {
    const members: string[] = [];
    for (const pot of pots) {
      const team = pot[index];
      if (team && !members.includes(team)) members.push(team);
    }
    groups[letter] = members.map((id) => nationTeamId(id));
  });

  const fixtures: IntlFixture[] = [];
  for (const letter of GROUP_LETTERS) {
    const [t0, t1, t2, t3] = groups[letter] ?? [];
    if (!t0 || !t1 || !t2 || !t3) continue;
    const schedule: [number, string, string][] = [
      [1, t0, t1],
      [1, t2, t3],
      [2, t0, t2],
      [2, t3, t1],
      [3, t3, t0],
      [3, t1, t2],
    ];
    schedule.forEach(([matchday, home, away], index) => {
      fixtures.push({
        id: `wc-${year}-g${matchday}-${letter}-${(index % 2) + 1}`,
        competition: 'world-cup',
        stage: 'group',
        group: letter,
        matchday,
        homeTeamId: home,
        awayTeamId: away,
        date: wcGroupDate(career, matchday),
      });
    });
  }

  const wc: WorldCupState = { year, groups, fixtures, stage: 'group' };
  career.international.worldCup = wc;

  const nationId = career.international.nationId;
  if (nationId) {
    const userTeam = nationTeamId(nationId);
    const letter = GROUP_LETTERS.find((l) => groups[l].includes(userTeam)) ?? '';
    const lines = (groups[letter] ?? [])
      .map((t) => `${t === userTeam ? '•' : '·'} ${intlTeamName(t)}${t === userTeam ? ' (You)' : ''}`)
      .join('\n');
    pushIntlMessage(
      career,
      `World Cup ${year}: groups drawn`,
      `World Cup ${year} is staged at the end of the season, and ${NATIONS[nationId]?.name ?? 'your nation'} are in Group ${letter}.\n\nGroup ${letter}:\n${lines}\n\nThe top two in each group reach the Round of 16, and knockout draws are settled by a penalty shoot-out. Play your three group matches from the International hub once the league season is complete.`,
    );
  } else {
    pushIntlMessage(
      career,
      `World Cup ${year}: groups drawn`,
      `The draw for World Cup ${year} has been made. You are not managing a national team, so the tournament runs alongside your club career and is simulated in full.\n\nTake charge of a nation from the International hub if you want to lead one at a future World Cup.`,
    );
  }
  resolvePendingRound(career, wc);
  return wc;
}

/** True while the user still has a World Cup to play; the next season is blocked until it is done. */
export function worldCupPending(career: Career): boolean {
  const wc = career.international?.worldCup;
  return Boolean(wc && wc.stage !== 'done');
}

// ---------- Profiles ----------

function aiIntlTactic(seed: number): ProfileInput {
  const mentality: Mentality = seed % 5 === 0 ? 'Attacking' : seed % 5 === 2 ? 'Defensive' : 'Balanced';
  const passing: PassingStyle = seed % 3 === 0 ? 'Direct' : seed % 3 === 1 ? 'Mixed' : 'Short';
  return {
    mentality,
    pressing: 46 + (seed % 5) * 3,
    tempo: 46 + ((seed >>> 3) % 5) * 3,
    width: 44 + ((seed >>> 5) % 5) * 3,
    passing,
    familiarity: 78,
  };
}

export function intlProfileForTeam(career: Career, teamId: string): TeamProfile {
  const nationId = parseNationTeamId(teamId);
  if (!nationId) return profileForTeam(career, teamId);
  const intl = career.international;
  const pool = nationalPool(career, nationId);
  let squadPlayers: Player[];
  let formationId: FormationId = '4-3-3';
  let lineup: Record<string, string>;
  let tactic: ProfileInput;

  if (intl?.nationId === nationId) {
    const named = intlSquadPlayers(career);
    squadPlayers = named.length >= INTL_SQUAD_MIN ? named : pool;
    formationId = FORMATION_MAP[intl.tactics.formationId] ? intl.tactics.formationId : '4-3-3';
    lineup = validLineup(squadPlayers, formationId, intl.tactics.lineup);
    tactic = {
      mentality: intl.tactics.mentality,
      pressing: intl.tactics.pressing,
      tempo: intl.tactics.tempo,
      width: intl.tactics.width,
      passing: intl.tactics.passing,
      familiarity: clamp(Math.round(intl.training.cohesion), 30, 100),
    };
  } else {
    const ids = pickBestSquad(pool);
    squadPlayers = ids.map((id) => career.players[id]).filter((p): p is Player => Boolean(p));
    const seed = hashString(`intl-ai-${nationId}`) >>> 0;
    formationId = FORMATION_IDS[seed % FORMATION_IDS.length];
    lineup = autoPickLineup(squadPlayers, formationId);
    tactic = aiIntlTactic(seed);
  }

  const computed = computeProfile(squadPlayers, formationId, lineup, tactic);
  return {
    teamId,
    playerIds: computed.playerIds,
    formationId,
    tactic,
    att: computed.att,
    mid: computed.mid,
    def: computed.def,
    overall: computed.overall,
  };
}

// ---------- Training camps ----------

export interface IntlTrainingPreview {
  intensityLabel: 'Light' | 'Balanced' | 'High' | 'Very high';
  avg: number;
  cohesionDelta: number;
  cohesionAfter: number;
  focuses: Map<IntlTrainingFocus, number>;
  sessionCount: number;
}

function cohesionDelta(days: IntlTrainingDay[]): number {
  let delta = 0;
  for (const day of days) {
    const info = INTL_FOCUS_MAP[day.focus];
    if (!info) continue;
    if (day.intensity === 'Rest') {
      if (day.focus === 'Recovery') delta += 0.5;
      continue;
    }
    const weight = INTENSITY_WEIGHT[day.intensity];
    if (day.focus === 'Recovery') delta += 1;
    else if (day.focus === 'Cohesion') delta += info.cohesion * weight * 0.9;
    else delta += info.cohesion * weight * 0.55 - 0.5;
  }
  return Math.round(clamp(delta, -5, 5) * 10) / 10;
}

export function intlTrainingPreview(career: Career): IntlTrainingPreview {
  const days = career.international?.training.days ?? defaultIntlTrainingDays();
  const active = days.filter((d) => d.intensity !== 'Rest');
  const avg = active.length
    ? active.reduce((sum, d) => sum + INTENSITY_WEIGHT[d.intensity], 0) / active.length
    : 0.2;
  const intensityLabel: IntlTrainingPreview['intensityLabel'] =
    avg >= 1.3 ? 'Very high' : avg >= 1.05 ? 'High' : avg >= 0.8 ? 'Balanced' : 'Light';
  const focuses = new Map<IntlTrainingFocus, number>();
  for (const day of active) {
    if (day.focus === 'Recovery') continue;
    focuses.set(day.focus, (focuses.get(day.focus) ?? 0) + 1);
  }
  const delta = cohesionDelta(days);
  const now = career.international?.training.cohesion ?? DEFAULT_COHESION;
  return {
    intensityLabel,
    avg,
    cohesionDelta: delta,
    cohesionAfter: clamp(Math.round(now + delta), 30, 100),
    focuses,
    sessionCount: active.length,
  };
}

function countCompletedIntlFixtures(career: Career): number {
  const intl = career.international;
  let count = 0;
  for (const fixture of intl.friendlies) if (fixture.result) count += 1;
  if (intl.worldCup) for (const fixture of intl.worldCup.fixtures) if (fixture.result) count += 1;
  return count;
}

/** Runs the dedicated international camp when a national-team match finishes. */
function runIntlCamp(career: Career): IntlTrainingReport {
  const intl = career.international;
  const days = intl.training.days;
  const active = days.filter((d) => d.intensity !== 'Rest');
  const avg = active.length
    ? active.reduce((sum, d) => sum + INTENSITY_WEIGHT[d.intensity], 0) / active.length
    : 0.2;
  const delta = cohesionDelta(days);
  const oldCohesion = intl.training.cohesion;
  const newCohesion = clamp(Math.round(oldCohesion + delta), 30, 100);
  intl.training.cohesion = newCohesion;
  const week = countCompletedIntlFixtures(career);
  const improved: TrainingGain[] = [];
  const notes: string[] = [];
  const squad = intlSquadPlayers(career);
  const rng = Math.random;

  if (active.length === 0) {
    for (const p of squad) {
      p.fitness = 100;
      p.morale = clamp(p.morale + 3, 20, 99);
    }
    const report: IntlTrainingReport = {
      week,
      improved,
      notes: [
        'Full recovery camp: the squad is fresh and morale has lifted.',
        `Cohesion holds at ${newCohesion}% (${cohesionLabel(newCohesion)}).`,
      ],
    };
    intl.training.lastReport = report;
    return report;
  }

  const focusCounts = new Map<IntlTrainingFocus, number>();
  for (const day of active) focusCounts.set(day.focus, (focusCounts.get(day.focus) ?? 0) + 1);
  const trainable = active
    .map((d) => d.focus)
    .filter((focus) => focus !== 'Recovery' && (INTL_FOCUS_MAP[focus]?.attrs.length ?? 0) > 0);

  for (const p of squad) {
    if (trainable.length > 0) {
      const rolls = avg < 0.75 ? 1 : 2;
      for (let i = 0; i < rolls; i += 1) {
        const focusId = pickOne(rng, trainable);
        const info = INTL_FOCUS_MAP[focusId];
        const attr = pickOne(rng, info.attrs);
        const gap = p.potential - playerOverall(p);
        const ageFactor = p.age <= 20 ? 1.22 : p.age <= 24 ? 1.08 : p.age <= 28 ? 0.8 : p.age <= 31 ? 0.45 : 0.2;
        const intensityFactor = clamp(avg, 0.4, 1.4);
        const focusFactor = 1 + ((focusCounts.get(focusId) ?? 0) / Math.max(1, focusCounts.size)) * 0.4;
        const chance = 0.085 * ageFactor * intensityFactor * focusFactor * (gap > 0 ? 1.35 : 0.45);
        if (rng() < chance && p.attrs[attr] < 97) {
          p.attrs[attr] += 1;
          improved.push({ playerId: p.id, name: p.name, attr, amount: 1 });
        }
      }
    }
    if (focusCounts.has('Cohesion')) p.morale = clamp(p.morale + 1, 20, 99);
    if (focusCounts.has('Recovery')) p.morale = clamp(p.morale + 2, 20, 99);
    if (avg >= 1.25 && !focusCounts.has('Recovery')) p.morale = clamp(p.morale - 1, 20, 99);
    if (avg <= 0.8) p.morale = clamp(p.morale + 1, 20, 99);
    p.fitness = 100;
  }

  if (newCohesion > oldCohesion) {
    notes.push(`Cohesion rose from ${oldCohesion}% to ${newCohesion}% — ${cohesionLabel(newCohesion)}.`);
  } else if (newCohesion < oldCohesion) {
    notes.push(`Cohesion slipped from ${oldCohesion}% to ${newCohesion}% — ${cohesionLabel(newCohesion)}.`);
  } else {
    notes.push(`Cohesion holds at ${newCohesion}% (${cohesionLabel(newCohesion)}).`);
  }
  if (focusCounts.has('Cohesion')) notes.push('Togetherness sessions strengthened understanding across the squad.');
  if (focusCounts.has('Recovery')) notes.push('Recovery work helped the squad refresh.');
  if (avg >= 1.25 && !focusCounts.has('Recovery')) {
    notes.push('High-intensity camp: heavy legs were offset by the quality of the work on the pitch.');
  }
  if (trainable.length === 0) notes.push('No attribute sessions were booked. Add Pressing, Build-up, Finishing or Set Pieces to develop players.');
  else if (improved.length > 0) notes.push(`${improved.length} attribute ${improved.length === 1 ? 'gain' : 'gains'} recorded across the named squad.`);
  else notes.push('No attribute gains this camp. Sessions develop players fastest below their potential.');

  const report: IntlTrainingReport = { week, improved, notes };
  intl.training.lastReport = report;
  return report;
}

// ---------- Fixture lookups ----------

export function findIntlFixture(career: Career, fixtureId: string): IntlFixture | null {
  const intl = career.international;
  if (!intl) return null;
  const friendly = intl.friendlies.find((f) => f.id === fixtureId);
  if (friendly) return friendly;
  return intl.worldCup?.fixtures.find((f) => f.id === fixtureId) ?? null;
}

export function isIntlFixturePlayable(career: Career, fixture: IntlFixture): boolean {
  const intl = career.international;
  if (!intl?.nationId || fixture.result) return false;
  const userTeam = nationTeamId(intl.nationId);
  if (fixture.homeTeamId !== userTeam && fixture.awayTeamId !== userTeam) return false;
  if (fixture.competition === 'friendly') return career.round >= fixture.matchday;
  const wc = intl.worldCup;
  if (!wc || wc.stage === 'done' || fixture.competition !== 'world-cup') return false;
  if (fixture.stage === 'group') {
    if (wc.stage !== 'group') return false;
    const pending = wc.fixtures.filter((f) => f.stage === 'group' && !f.result);
    if (pending.length === 0) return false;
    const matchday = Math.min(...pending.map((f) => f.matchday));
    return fixture.matchday === matchday;
  }
  return fixture.stage === wc.stage;
}

/** Fixtures the user can play right now: due friendlies and the current World Cup tie. */
export function getPlayableIntlFixtures(career: Career): IntlFixture[] {
  const intl = career.international;
  if (!intl?.nationId) return [];
  const all: IntlFixture[] = [...intl.friendlies, ...(intl.worldCup?.fixtures ?? [])];
  return all
    .filter((f) => isIntlFixturePlayable(career, f))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

export function getNextIntlFixture(career: Career): IntlFixture | null {
  return getPlayableIntlFixtures(career)[0] ?? null;
}

/** Explains when a pending fixture can be played, for the UI. */
export function intlFixtureLockReason(career: Career, fixture: IntlFixture): string | null {
  if (fixture.result) return null;
  if (isIntlFixturePlayable(career, fixture)) return null;
  if (fixture.competition === 'friendly') {
    const wait = Math.max(1, fixture.matchday - career.round);
    return `Available after ${wait} more league ${wait === 1 ? 'matchday' : 'matchdays'} (round ${fixture.matchday}).`;
  }
  return 'Not available yet.';
}

// ---------- Job, squad, tactics & training actions ----------

function applyNationalJob(career: Career, nationId: string): void {
  const intl = career.international;
  const isNewNation = intl.nationId !== nationId;
  intl.nationId = nationId;
  const pool = nationalPool(career, nationId);
  intl.squad = pickBestSquad(pool);
  const squadPlayers = intlSquadPlayers(career);
  intl.tactics = defaultIntlTactics(squadPlayers);
  intl.friendlies = generateFriendlies(career, nationId, career.round);
  if (isNewNation) intl.training.cohesion = DEFAULT_COHESION;
}

export function createInternationalState(career: Career, nationId: string | null): InternationalState {
  career.international = emptyInternationalState();
  ensurePools(career);
  if (nationId && nationsForLeague(career.leagueId).some((n) => n.id === nationId)) {
    applyNationalJob(career, nationId);
  }
  return career.international;
}

export function migrateInternational(career: Career): void {
  const intl = normalizeInternational(career);
  ensurePools(career);
  if (intl.nationId) {
    const eligible = eligibleIdSet(career, intl.nationId);
    let squad = intl.squad.filter((id) => eligible.has(id)).slice(0, INTL_SQUAD_CAP);
    if (squad.length === 0) squad = pickBestSquad(nationalPool(career, intl.nationId));
    intl.squad = squad;
    const squadPlayers = intlSquadPlayers(career);
    intl.tactics.lineup = validLineup(squadPlayers, intl.tactics.formationId, intl.tactics.lineup);
    const seasonTag = `-${career.season}-`;
    const hasCurrentFriendlies = intl.friendlies.some((f) => f.id.includes(seasonTag));
    if (!hasCurrentFriendlies && !career.seasonComplete) {
      intl.friendlies = intl.friendlies.concat(generateFriendlies(career, intl.nationId, career.round));
    }
  } else {
    intl.squad = [];
    intl.friendlies = [];
  }
  // A finished season on an older save in a World Cup summer still gets its tournament.
  if (career.seasonComplete && isWorldCupSummer(career) && !intl.worldCup) {
    startWorldCup(career);
  }
}

export function takeNationalJob(career: Career, nationId: string): IntlMutation {
  const nation = NATIONS[nationId];
  if (!nation || !nationsForLeague(career.leagueId).some((n) => n.id === nationId)) {
    return { ok: false, career, message: 'That national team is not available in this career.', tone: 'error' };
  }
  const current = career.international?.nationId ?? null;
  if (current === nationId) {
    return { ok: false, career, message: `You already manage ${nation.name}.`, tone: 'info' };
  }
  if (current) {
    return {
      ok: false,
      career,
      message: `You are managing ${NATIONS[current]?.name ?? 'another nation'}. Step down from that role before taking charge of ${nation.name}.`,
      tone: 'error',
    };
  }
  const c = structuredClone(career);
  normalizeInternational(c);
  ensurePools(c);
  applyNationalJob(c, nationId);
  const wc = c.international.worldCup;
  const nextWc = nextWorldCupYear(c);
  const followingWc = wc && wc.year >= nextWc ? wc.year + 4 : nextWc;
  const worldCupNote =
    isWorldCupSummer(c) && c.seasonComplete && wc && wc.stage !== 'done'
      ? `World Cup ${wc.year} is under way: play your fixtures from the World Cup screen.`
      : isWorldCupSummer(c) && c.seasonComplete && wc
        ? `World Cup ${wc.year} is complete. The next World Cup is in ${followingWc}.`
        : `The next World Cup is at the end of the ${nextWc - 1}/${String(nextWc).slice(2)} season.`;
  pushIntlMessage(
    c,
    `You are in charge of ${nation.name}`,
    `The federation has appointed you as ${nation.name} manager alongside your club role.\n\nYou have named a ${c.international.squad.length}-player squad, capped at ${INTL_SQUAD_CAP} for FM27 World Cups (not 26). Shape the tactics and plan the dedicated training camp on the International screens, and play your friendlies when they come around.\n\n${worldCupNote}`,
  );
  markUpdated(c);
  return {
    ok: true,
    career: c,
    message: `You are now managing ${nation.name}. Pick your 23-player squad, set the tactics and plan the camp.`,
    tone: 'success',
  };
}

export function leaveNationalJob(career: Career): IntlMutation {
  const intl = career.international;
  if (!intl?.nationId) {
    return { ok: false, career, message: 'You are not managing a national team.', tone: 'info' };
  }
  const name = NATIONS[intl.nationId]?.name ?? 'the national team';
  const c = structuredClone(career);
  normalizeInternational(c);
  const ci = c.international;
  let extra = '';
  if (ci.worldCup && ci.worldCup.stage !== 'done') {
    forceFinishWorldCup(c, ci.worldCup);
    extra = ' The World Cup carried on without you and has been completed.';
  }
  ci.nationId = null;
  ci.squad = [];
  ci.friendlies = [];
  pushIntlMessage(c, `You have stepped down as ${name} manager`, `You have left the ${name} role to focus on your club.${extra} You can take charge of another national team from the International hub at any time.`);
  markUpdated(c);
  return { ok: true, career: c, message: `You have stepped down as ${name} manager.${extra}`, tone: 'info' };
}

export function addIntlSquadPlayer(career: Career, playerId: string): IntlMutation {
  const intl = career.international;
  const nationId = intl?.nationId;
  if (!intl || !nationId) {
    return { ok: false, career, message: 'Take charge of a national team first.', tone: 'error' };
  }
  const player = nationalPool(career, nationId).find((p) => p.id === playerId);
  if (!player) {
    return { ok: false, career, message: 'That player is not eligible for this national team.', tone: 'error' };
  }
  const current = sanitizeSquad(career);
  if (current.includes(playerId)) {
    return { ok: false, career, message: `${player.name} is already in your named squad.`, tone: 'info' };
  }
  if (current.length >= INTL_SQUAD_CAP) {
    return { ok: false, career, message: SQUAD_CAP_MESSAGE, tone: 'error' };
  }
  const c = structuredClone(career);
  const ci = c.international;
  ci.squad = [...current, playerId];
  ci.tactics.lineup = validLineup(intlSquadPlayers(c), ci.tactics.formationId, ci.tactics.lineup);
  markUpdated(c);
  return {
    ok: true,
    career: c,
    message: `${player.name} added to the named squad (${ci.squad.length}/${INTL_SQUAD_CAP}).`,
    tone: 'success',
  };
}

export function removeIntlSquadPlayer(career: Career, playerId: string): IntlMutation {
  const intl = career.international;
  const nationId = intl?.nationId;
  if (!intl || !nationId) {
    return { ok: false, career, message: 'Take charge of a national team first.', tone: 'error' };
  }
  const current = sanitizeSquad(career);
  if (!current.includes(playerId)) {
    return { ok: false, career, message: 'That player is not in your named squad.', tone: 'info' };
  }
  if (current.length <= INTL_SQUAD_MIN) {
    return { ok: false, career, message: `You must name at least ${INTL_SQUAD_MIN} players to field a team.`, tone: 'error' };
  }
  const c = structuredClone(career);
  const ci = c.international;
  ci.squad = current.filter((id) => id !== playerId);
  ci.tactics.lineup = validLineup(intlSquadPlayers(c), ci.tactics.formationId, ci.tactics.lineup);
  markUpdated(c);
  return {
    ok: true,
    career: c,
    message: `${career.players[playerId]?.name ?? 'Player'} removed from the named squad (${ci.squad.length}/${INTL_SQUAD_CAP}).`,
    tone: 'success',
  };
}

export function autoPickIntlSquad(career: Career): IntlMutation {
  const intl = career.international;
  const nationId = intl?.nationId;
  if (!intl || !nationId) {
    return { ok: false, career, message: 'Take charge of a national team first.', tone: 'error' };
  }
  const c = structuredClone(career);
  const ci = c.international;
  ci.squad = pickBestSquad(nationalPool(c, nationId));
  ci.tactics.lineup = autoPickLineup(intlSquadPlayers(c), ci.tactics.formationId);
  markUpdated(c);
  return {
    ok: true,
    career: c,
    message: `Auto-picked the best available ${ci.squad.length} players for your ${INTL_SQUAD_CAP}-player squad.`,
    tone: 'success',
  };
}

function withIntl(career: Career): Career {
  const c = structuredClone(career);
  if (!c.international) normalizeInternational(c);
  return c;
}

export function setIntlFormation(career: Career, formationId: FormationId): Career {
  const c = withIntl(career);
  const intl = c.international;
  const formation = FORMATION_MAP[formationId] ?? FORMATIONS[0];
  intl.tactics.formationId = formation.id;
  intl.tactics.lineup = autoPickLineup(intlSquadPlayers(c), formation.id);
  markUpdated(c);
  return c;
}

export function autoPickIntlLineup(career: Career): Career {
  const c = withIntl(career);
  c.international.tactics.lineup = autoPickLineup(intlSquadPlayers(c), c.international.tactics.formationId);
  markUpdated(c);
  return c;
}

export function swapIntlSlots(career: Career, slotA: string, slotB: string): Career {
  const c = withIntl(career);
  const lineup = c.international.tactics.lineup;
  const first = lineup[slotA];
  const second = lineup[slotB];
  if (second) lineup[slotA] = second;
  else delete lineup[slotA];
  if (first) lineup[slotB] = first;
  else delete lineup[slotB];
  markUpdated(c);
  return c;
}

export function assignIntlPlayerToSlot(career: Career, slotId: string, playerId: string): Career {
  const c = withIntl(career);
  const intl = c.international;
  const squad = intlSquadPlayers(c);
  if (!squad.some((p) => p.id === playerId)) return career;
  const lineup = intl.tactics.lineup;
  const previous = lineup[slotId];
  for (const [key, value] of Object.entries(lineup)) {
    if (value !== playerId) continue;
    if (previous && key !== slotId) lineup[key] = previous;
    else delete lineup[key];
    break;
  }
  lineup[slotId] = playerId;
  markUpdated(c);
  return c;
}

export function updateIntlInstructions(
  career: Career,
  patch: Partial<Pick<Tactics, 'mentality' | 'pressing' | 'tempo' | 'width' | 'passing'>>,
): Career {
  const c = withIntl(career);
  const tactics = c.international.tactics;
  if (patch.mentality) tactics.mentality = patch.mentality;
  if (patch.passing) tactics.passing = patch.passing;
  if (typeof patch.pressing === 'number') tactics.pressing = clamp(Math.round(patch.pressing), 20, 80);
  if (typeof patch.tempo === 'number') tactics.tempo = clamp(Math.round(patch.tempo), 20, 80);
  if (typeof patch.width === 'number') tactics.width = clamp(Math.round(patch.width), 20, 80);
  markUpdated(c);
  return c;
}

export function updateIntlTrainingDay(
  career: Career,
  index: number,
  patch: Partial<Pick<IntlTrainingDay, 'focus' | 'intensity'>>,
): Career {
  const c = withIntl(career);
  const days = c.international.training.days;
  if (index < 0 || index >= days.length) return career;
  const current = days[index];
  const next: IntlTrainingDay = { ...current, day: current.day };
  if (patch.focus && INTL_FOCUS_MAP[patch.focus]) next.focus = patch.focus;
  if (patch.intensity && ['Rest', 'Light', 'Normal', 'Intense'].includes(patch.intensity)) next.intensity = patch.intensity;
  days[index] = next;
  markUpdated(c);
  return c;
}

// ---------- Completing matches ----------

export function completeIntlFixture(
  career: Career,
  fixtureId: string,
  report: MatchReport,
  pens?: { home: number; away: number; winnerTeamId: string },
): IntlMutation {
  const intl = career.international;
  if (!intl?.nationId) {
    return { ok: false, career, message: 'You are not managing a national team.', tone: 'error' };
  }
  const existing = findIntlFixture(career, fixtureId);
  if (!existing) {
    return { ok: false, career, message: 'That international fixture could not be found.', tone: 'error' };
  }
  if (existing.result) {
    return { ok: false, career, message: 'That international fixture has already been played.', tone: 'info' };
  }
  if (!isIntlFixturePlayable(career, existing)) {
    return { ok: false, career, message: 'That fixture is not ready to play yet.', tone: 'error' };
  }

  const c = structuredClone(career);
  const ci = c.international;
  const fixture = findIntlFixture(c, fixtureId);
  if (!fixture || !ci.nationId) {
    return { ok: false, career, message: 'That international fixture could not be found.', tone: 'error' };
  }
  const userTeam = nationTeamId(ci.nationId);
  const result: IntlResult = { ...reportToResult(report), fixtureId: fixture.id, round: 0 };
  const stage = fixture.stage;
  if (stage !== 'friendly' && stage !== 'group') {
    if (result.homeGoals === result.awayGoals) {
      if (pens) {
        result.homePens = pens.home;
        result.awayPens = pens.away;
        result.winnerTeamId = pens.winnerTeamId;
      } else {
        const homeProfile = intlProfileForTeam(c, fixture.homeTeamId);
        const awayProfile = intlProfileForTeam(c, fixture.awayTeamId);
        const shootout = resolvePenalties(homeProfile.overall, awayProfile.overall);
        result.homePens = shootout.home;
        result.awayPens = shootout.away;
        result.winnerTeamId = shootout.home > shootout.away ? fixture.homeTeamId : fixture.awayTeamId;
      }
    } else {
      result.winnerTeamId = result.homeGoals > result.awayGoals ? fixture.homeTeamId : fixture.awayTeamId;
    }
  }
  fixture.result = result;

  // The dedicated international camp runs around every completed national-team match.
  const camp = runIntlCamp(c);

  const homeName = intlTeamName(fixture.homeTeamId);
  const awayName = intlTeamName(fixture.awayTeamId);
  const pensText = result.homePens !== undefined ? ` (${result.homePens}–${result.awayPens} on penalties)` : '';
  const label = intlStageLabel(fixture);
  const competition = fixture.competition === 'friendly' ? 'International friendly' : `World Cup ${ci.worldCup?.year ?? ''}`;
  const messageKicker = label === competition ? competition : `${competition} · ${label}`;

  let extra = '';
  let toast = `${homeName} ${result.homeGoals}–${result.awayGoals} ${awayName}${pensText}.`;
  if (fixture.competition === 'friendly') {
    extra = ' The training camp has run and the report is on the International training screen.';
  } else if (ci.worldCup) {
    resolvePendingRound(c, ci.worldCup);
    const wc = ci.worldCup;
    if (wc.stage === 'done' && wc.championTeamId === userTeam) {
      extra = ` ${intlTeamName(userTeam)} are world champions!`;
      toast = `${intlTeamName(userTeam)} win the World Cup ${wc.year}!${pensText ? ` ${homeName} ${result.homeGoals}–${result.awayGoals} ${awayName}${pensText}.` : ''}`;
    } else if (wc.stage === 'done') {
      extra = ' The tournament has been completed.';
      toast += ' The World Cup is complete.';
    } else {
      const next = getNextIntlFixture(c);
      if (next && next.competition === 'world-cup') {
        const opponent = next.homeTeamId === userTeam ? next.awayTeamId : next.homeTeamId;
        extra = ` Next up: ${intlStageLabel(next)} against ${intlTeamName(opponent)}.`;
        toast += extra;
      }
    }
  }

  const topRating = report.ratings.slice().sort((a, b) => b.rating - a.rating)[0];
  const topPlayer = topRating ? c.players[topRating.playerId] : null;
  const campCount = camp.improved.length;
  pushIntlMessage(
    c,
    `${label}: ${homeName} ${result.homeGoals}–${result.awayGoals} ${awayName}`,
    `${messageKicker}\n\n${homeName} ${result.homeGoals}–${result.awayGoals} ${awayName}${pensText}.${topPlayer && topRating ? `\n\nPlayer of the match: ${topPlayer.name} (${topRating.rating.toFixed(1)}).` : ''}\n\nCamp: cohesion ${ci.training.cohesion}% (${cohesionLabel(ci.training.cohesion)}), ${campCount} attribute ${campCount === 1 ? 'gain' : 'gains'}.${extra}`,
  );
  markUpdated(c);
  return { ok: true, career: c, message: toast, tone: 'success' };
}

// ---------- Career hooks ----------

/** Called after career.round increments while the league season is still running. */
export function onMatchdayAdvancedInternational(career: Career): void {
  const intl = career.international;
  if (!intl?.nationId) return;
  const userTeam = nationTeamId(intl.nationId);
  for (const fixture of intl.friendlies) {
    if (fixture.result || fixture.matchday !== career.round) continue;
    if (fixture.homeTeamId !== userTeam && fixture.awayTeamId !== userTeam) continue;
    const opponent = fixture.homeTeamId === userTeam ? fixture.awayTeamId : fixture.homeTeamId;
    const venue = fixture.homeTeamId === userTeam ? 'at home' : 'away';
    pushIntlMessage(
      career,
      `International friendly due: ${intlTeamName(userTeam)} vs ${intlTeamName(opponent)}`,
      `Your ${intlTeamName(userTeam)} side are due to play ${intlTeamName(opponent)} ${venue} on ${formatDateShort(fixture.date)} in an international friendly.\n\nOpen the International hub to play the match and run your dedicated training camp. If you leave it unplayed, the fixture is simulated when the league season ends.`,
    );
  }
}

/** Called from completeSeason: closes out friendlies and stages the World Cup in World Cup summers. */
export function onSeasonCompleteInternational(career: Career): void {
  if (!career.international) normalizeInternational(career);
  ensurePools(career);
  const intl = career.international;
  const userTeam = intl.nationId ? nationTeamId(intl.nationId) : null;
  if (userTeam) {
    for (const fixture of intl.friendlies) {
      if (!fixture.result && (fixture.homeTeamId === userTeam || fixture.awayTeamId === userTeam)) {
        simulatePlainIntlFixture(career, fixture);
      }
    }
  }
  if (isWorldCupSummer(career) && !intl.worldCup) {
    startWorldCup(career);
  }
}

/** Called when a new season starts: clears the old tournament, refreshes friendlies and the camp report. */
export function onNextSeasonInternational(career: Career): void {
  if (!career.international) normalizeInternational(career);
  ensurePools(career);
  const intl = career.international;
  if (intl.worldCup) {
    if (intl.worldCup.stage !== 'done') forceFinishWorldCup(career, intl.worldCup);
    intl.worldCup = null;
  }
  const nationId = intl.nationId;
  intl.training.lastReport = null;
  if (nationId) {
    const eligible = eligibleIdSet(career, nationId);
    const squad = intl.squad.filter((id) => eligible.has(id)).slice(0, INTL_SQUAD_CAP);
    const inSquad = new Set(squad);
    const extras = nationalPool(career, nationId)
      .filter((p) => !inSquad.has(p.id))
      .sort((a, b) => playerOverall(b) - playerOverall(a) || a.id.localeCompare(b.id));
    // Only replace call-ups who are no longer available (retired or out of the player list),
    // and only up to the 11 players needed for a match XI. A deliberately smaller squad stays small.
    for (const p of extras) {
      if (squad.length >= INTL_SQUAD_MIN) break;
      squad.push(p.id);
    }
    intl.squad = squad;
    intl.tactics.lineup = validLineup(intlSquadPlayers(career), intl.tactics.formationId, intl.tactics.lineup);
    intl.training.cohesion = clamp(Math.round(intl.training.cohesion * 0.94), 45, 100);
    intl.friendlies = generateFriendlies(career, nationId, 0);
  } else {
    intl.squad = [];
    intl.friendlies = [];
  }
}

// Re-export the nation helpers the International screens need, so pages import from one place.
export { NATIONS, nationsForLeague, nationTeamId, parseNationTeamId, type NationBrand };
