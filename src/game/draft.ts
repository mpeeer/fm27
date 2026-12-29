import {
  CLUB_MAP,
  FORMATIONS,
  FORMATION_IDS,
  FORMATION_MAP,
  NATIONALITIES,
  clubsForLeague,
  groupForPosition,
} from './data';
import { computeProfile, resolvePenalties, simulateFixtureBetween, type ProfileInput, type TeamProfile } from './match';
import {
  generateSquad,
  hashString,
  makeName,
  makePlayer,
  makeRng,
  pickOne,
  playerOverall,
  randInt,
  roleFit,
  type RNG,
} from './player';
import type {
  FormationId,
  LeagueId,
  MatchContribution,
  MatchReport,
  Mentality,
  PassingStyle,
  Player,
  PositionCode,
  Tactics,
} from './types';

// ---------------------------------------------------------------------------
// Shuffle Draft: offline single-player draft and tournament against AI managers.
// Everything here is pure data + logic. The page layer (DraftPage.tsx) only
// calls these functions and stores the returned state in localStorage.
// ---------------------------------------------------------------------------

export const DRAFT_SAVE_KEY = 'football27-shuffle-draft-v1';
export const DRAFT_VERSION = 1;
export const DRAFT_SET_SIZE = 20;
export const DRAFT_MAX_REDRAFTS = 5;
export const DRAFT_MAX_REDRAFT_CHANGES = 20;
export const DRAFT_SQUAD_SIZES = [14, 16, 18, 20] as const;
export type DraftSquadSize = (typeof DRAFT_SQUAD_SIZES)[number];

export type DraftGroup = 'GK' | 'DEF' | 'MID' | 'ATT';
export type DraftFormat = 'knockout' | 'groups_knockout' | 'league';
export type DraftPresetId = 'worlds-best' | 'wonderkids' | 'veterans' | 'leaders' | 'physical' | 'custom';
export type DraftQuality = 'mixed' | 'higher' | 'highest';
export type DraftPhase = 'draft' | 'redraft' | 'tactics' | 'tournament' | 'complete';

export interface DraftFilters {
  nationality: string;
  maxAge: number;
  minOverall: number;
  club: string;
}

export interface DraftConfig {
  managerName: string;
  gender: LeagueId;
  format: DraftFormat;
  participants: number;
  squadSize: DraftSquadSize;
  /** Number of re-draft windows during the tournament (0 = off, up to 5). */
  redrafts: number;
  preset: DraftPresetId;
  quality: DraftQuality;
  filters: DraftFilters;
}

export interface DraftManager {
  id: string;
  name: string;
  shortName: string;
  isUser: boolean;
  colors: { primary: string; secondary: string };
  squad: string[];
  formationId: FormationId;
  lineup: Record<string, string>;
  mentality: Mentality;
  pressing: number;
  tempo: number;
  width: number;
  passing: PassingStyle;
}

export interface DraftResult {
  homeGoals: number;
  awayGoals: number;
  homePens?: number;
  awayPens?: number;
  winnerTeamId?: string;
  scorers?: MatchContribution[];
  assists?: MatchContribution[];
}

export interface DraftFixture {
  id: string;
  stage: 'league' | 'group' | 'knockout';
  round: number;
  /** Knockout matches only: position in the bracket round (used to build the next round). */
  slot?: number;
  group?: string;
  homeTeamId: string;
  awayTeamId: string;
  result?: DraftResult;
}

export interface DraftTournament {
  format: DraftFormat;
  /** Group letter -> manager ids (groups + knockout only). */
  groups: Record<string, string[]>;
  fixtures: DraftFixture[];
  currentRound: number;
  totalRounds: number;
  /** Knockout only: bracket size (next power of two at or above the number of managers). */
  bracketSize?: number;
  /** Knockout only: first-round byes, keyed "round-slot" -> manager id. */
  koByes: Record<string, string>;
  /** Knockout only: shuffled seeding order. */
  seeds: string[];
}

export interface DraftPickRecord {
  round: number;
  managerId: string;
  playerId: string;
}

export interface DraftRedraftState {
  number: number;
  stage: 'return' | 'pick';
  /** Players the user chose to return; they leave the tournament. */
  selected: string[];
  picksLeft: number;
  /** Remaining players in the fresh 20-player set offered to the user. */
  offered: string[];
}

export interface DraftState {
  version: number;
  config: DraftConfig;
  phase: DraftPhase;
  managers: DraftManager[];
  players: Record<string, Player>;
  /** One set of 20 player ids per manager. Drafted players are removed from their set. */
  sets: string[][];
  round: number;
  picks: DraftPickRecord[];
  lastRound: { round: number; picks: { managerId: string; playerId: string }[] } | null;
  bookmarks: string[];
  redraftsUsed: number;
  redraft: DraftRedraftState | null;
  tournament: DraftTournament | null;
  championId: string | null;
  userFinish?: string;
  seed: number;
  nextPlayerSeq: number;
  createdAt: number;
  updatedAt: number;
}

export interface DraftStandingRow {
  teamId: string;
  name: string;
  isUser: boolean;
  colors: { primary: string; secondary: string };
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
  form: ('W' | 'D' | 'L')[];
}

// ---------------------------------------------------------------------------
// Static choices and copy for the setup screen
// ---------------------------------------------------------------------------

export const DRAFT_FORMATS: { id: DraftFormat; label: string; short: string; blurb: string }[] = [
  { id: 'knockout', label: 'Knockout cup', short: 'Knockout', blurb: '2–32 managers. One defeat and you are out; byes fill the bracket.' },
  { id: 'groups_knockout', label: 'Groups + knockout', short: 'Groups + KO', blurb: '8, 16 or 32 managers. Groups of four, top two go through to the knockout.' },
  { id: 'league', label: 'League', short: 'League', blurb: '2–20 managers. A single round robin; most points lifts the trophy.' },
];

export const DRAFT_PRESETS: { id: DraftPresetId; label: string; blurb: string }[] = [
  { id: 'worlds-best', label: "World's Best", blurb: 'The elite goalscorers, creators and keepers.' },
  { id: 'wonderkids', label: 'Wonderkids', blurb: 'Young risers aged 22 and under.' },
  { id: 'veterans', label: 'Veterans', blurb: 'Experienced heads aged 31 and over.' },
  { id: 'leaders', label: 'Leaders', blurb: 'Captains, engines and big personalities.' },
  { id: 'physical', label: 'Physical', blurb: 'Pace and power across the pitch.' },
  { id: 'custom', label: 'Custom pool', blurb: 'Build your own pool with filters.' },
];

export const DRAFT_QUALITIES: { id: DraftQuality; label: string; blurb: string }[] = [
  { id: 'mixed', label: 'Mixed', blurb: 'Stars and weak spots: strengths to lean on and gaps to exploit.' },
  { id: 'higher', label: 'Higher', blurb: 'A stronger pool with fewer weak links.' },
  { id: 'highest', label: 'Highest', blurb: 'Elite quality throughout, from the first pick to the last.' },
];

const GROUP_ORDER: Record<DraftGroup, number> = { GK: 0, DEF: 1, MID: 2, ATT: 3 };
const GROUP_LABEL: Record<DraftGroup, string> = { GK: 'goalkeepers', DEF: 'defenders', MID: 'midfielders', ATT: 'forwards' };
const SET_GROUP_QUOTA: Record<DraftGroup, number> = { GK: 2, DEF: 7, MID: 6, ATT: 5 };
const GROUP_POSITIONS: Record<DraftGroup, PositionCode[]> = {
  GK: ['GK'],
  DEF: ['CB', 'CB', 'RB', 'LB', 'CB', 'RB', 'LB'],
  MID: ['CM', 'CM', 'DM', 'AM', 'CM', 'DM', 'AM'],
  ATT: ['ST', 'ST', 'RW', 'LW', 'ST', 'RW', 'LW'],
};
const DRAFT_GROUPS: DraftGroup[] = ['GK', 'DEF', 'MID', 'ATT'];
const DRAFT_FAMILIARITY = 85;
const USER_COLOR = { primary: '#0f766e', secondary: '#5eead4' };

const MANAGER_COLORS: { primary: string; secondary: string }[] = [
  { primary: '#c8102e', secondary: '#ffffff' },
  { primary: '#1d4ed8', secondary: '#ffffff' },
  { primary: '#b45309', secondary: '#fde68a' },
  { primary: '#15803d', secondary: '#ffffff' },
  { primary: '#6d28d9', secondary: '#ffffff' },
  { primary: '#be123c', secondary: '#fecdd3' },
  { primary: '#0e7490', secondary: '#ffffff' },
  { primary: '#334155', secondary: '#ffffff' },
  { primary: '#a21caf', secondary: '#ffffff' },
  { primary: '#4d7c0f', secondary: '#ffffff' },
  { primary: '#9a3412', secondary: '#ffffff' },
  { primary: '#4338ca', secondary: '#ffffff' },
  { primary: '#0369a1', secondary: '#ffffff' },
  { primary: '#7e22ce', secondary: '#ffffff' },
  { primary: '#b91c1c', secondary: '#ffffff' },
  { primary: '#047857', secondary: '#ffffff' },
  { primary: '#c2410c', secondary: '#ffffff' },
  { primary: '#1e3a8a', secondary: '#ffffff' },
  { primary: '#86198f', secondary: '#ffffff' },
  { primary: '#3f6212', secondary: '#ffffff' },
];

const AI_MANAGER_NAMES = [
  'Marco Vela', 'Ines Duarte', 'Kofi Mensah', 'Lena Brandt', 'Sofia Marchetti', 'Tomas Kral',
  'Amara Okafor', 'Felix Hartmann', 'Noor Jansen', 'Diego Ferrer', 'Yuki Sato', 'Elena Petrova',
  'Owen Mercer', 'Zara Nwosu', 'Hugo Lindqvist', 'Maya Castell', 'Rafael Costa', 'Freya Holm',
  'Dario Ricci', 'Aisha Bello', 'Soren Dahl', 'Lucia Vega', 'Idris Toure', 'Klara Novak',
  'Mateo Rios', 'Hana Mori', 'Bruno Silva', 'Etta Walsh', 'Milan Kovac', 'Nia Adeyemi',
  'Theo Marchand', 'Esme Calder',
];

// ---------------------------------------------------------------------------
// Config helpers
// ---------------------------------------------------------------------------

export function defaultDraftConfig(): DraftConfig {
  return {
    managerName: 'You',
    gender: 'men',
    format: 'knockout',
    participants: 8,
    squadSize: 18,
    redrafts: 1,
    preset: 'worlds-best',
    quality: 'higher',
    filters: { nationality: '', maxAge: 0, minOverall: 0, club: '' },
  };
}

export function participantRule(format: DraftFormat): { min: number; max: number; options?: number[] } {
  if (format === 'knockout') return { min: 2, max: 32 };
  if (format === 'groups_knockout') return { min: 8, max: 32, options: [8, 16, 32] };
  return { min: 2, max: 20 };
}

export function normalizeParticipants(format: DraftFormat, count: number): number {
  const rule = participantRule(format);
  const value = Number.isFinite(count) ? Math.round(count) : rule.min;
  if (rule.options) {
    return rule.options.reduce((best, option) => (Math.abs(option - value) < Math.abs(best - value) ? option : best), rule.options[0]);
  }
  return Math.max(rule.min, Math.min(rule.max, value));
}

export function normalizeDraftConfig(input: Partial<DraftConfig>): DraftConfig {
  const base = defaultDraftConfig();
  const format: DraftFormat = input.format === 'groups_knockout' || input.format === 'league' || input.format === 'knockout' ? input.format : base.format;
  const squadSize = (DRAFT_SQUAD_SIZES as readonly number[]).includes(Number(input.squadSize)) ? (Number(input.squadSize) as DraftSquadSize) : base.squadSize;
  const gender: LeagueId = input.gender === 'women' ? 'women' : 'men';
  const preset: DraftPresetId = DRAFT_PRESETS.some((p) => p.id === input.preset) ? (input.preset as DraftPresetId) : base.preset;
  const quality: DraftQuality = DRAFT_QUALITIES.some((q) => q.id === input.quality) ? (input.quality as DraftQuality) : base.quality;
  const f = input.filters ?? base.filters;
  const club = typeof f.club === 'string' && clubsForLeague(gender).some((c) => c.id === f.club) ? f.club : '';
  const maxAge = typeof f.maxAge === 'number' && Number.isFinite(f.maxAge) ? Math.max(0, Math.min(45, Math.round(f.maxAge))) : 0;
  const minOverall = typeof f.minOverall === 'number' && Number.isFinite(f.minOverall) ? Math.max(0, Math.min(95, Math.round(f.minOverall))) : 0;
  const nationality = typeof f.nationality === 'string' && NATIONALITIES.includes(f.nationality) ? f.nationality : '';
  const redrafts = typeof input.redrafts === 'number' && Number.isFinite(input.redrafts) ? Math.max(0, Math.min(DRAFT_MAX_REDRAFTS, Math.round(input.redrafts))) : base.redrafts;
  const managerName = typeof input.managerName === 'string' ? input.managerName.trim().slice(0, 20) : '';
  return {
    managerName: managerName || base.managerName,
    gender,
    format,
    participants: normalizeParticipants(format, typeof input.participants === 'number' ? input.participants : base.participants),
    squadSize,
    redrafts,
    preset,
    quality,
    filters: { nationality, maxAge, minOverall, club },
  };
}

export function squadQuotas(squadSize: number): Record<DraftGroup, number> {
  const rest = Math.max(0, squadSize - 2);
  const def = Math.round(rest * 0.38);
  const mid = Math.round(rest * 0.34);
  return { GK: 2, DEF: def, MID: mid, ATT: Math.max(0, rest - def - mid) };
}

// ---------------------------------------------------------------------------
// Player pool
// ---------------------------------------------------------------------------

const realPoolCache = new Map<LeagueId, Player[]>();

function realPool(gender: LeagueId): Player[] {
  const cached = realPoolCache.get(gender);
  if (cached) return cached;
  const rng = makeRng(hashString(`draft-real-pool-${gender}`) >>> 0);
  const used = new Set<string>();
  const all: Player[] = [];
  for (const club of clubsForLeague(gender)) {
    const squad = generateSquad(club.id, gender, club.strength, rng, used, `draft-${gender}-${club.id}`);
    for (const p of squad) all.push(p);
  }
  realPoolCache.set(gender, all);
  return all;
}

function passesPreset(p: Player, preset: DraftPresetId): boolean {
  const ovr = playerOverall(p);
  switch (preset) {
    case 'worlds-best':
      return ovr >= 76;
    case 'wonderkids':
      return p.age <= 22;
    case 'veterans':
      return p.age >= 31;
    case 'leaders':
      return p.trait === 'Leader' || p.trait === 'Engine room' || (p.attrs.physical >= 72 && p.attrs.passing >= 68 && p.attrs.defending >= 64);
    case 'physical':
      return p.attrs.pace >= 72 && p.attrs.physical >= 70;
    default:
      return true;
  }
}

function passesQuality(p: Player, quality: DraftQuality): boolean {
  const ovr = playerOverall(p);
  if (quality === 'higher') return ovr >= 68;
  if (quality === 'highest') return ovr >= 76;
  return true;
}

function passesCustom(p: Player, filters: DraftFilters): boolean {
  if (filters.nationality && p.nationality !== filters.nationality) return false;
  if (filters.maxAge > 0 && p.age > filters.maxAge) return false;
  if (filters.minOverall > 0 && playerOverall(p) < filters.minOverall) return false;
  if (filters.club && p.teamId?.split('__')[0] !== filters.club) return false;
  return true;
}

function realCandidates(config: DraftConfig): Player[] {
  const all = realPool(config.gender);
  if (config.preset === 'custom') return all.filter((p) => passesCustom(p, config.filters));
  return all.filter((p) => passesPreset(p, config.preset) && passesQuality(p, config.quality));
}

function groupCount(players: Player[]): Record<DraftGroup, number> {
  const counts: Record<DraftGroup, number> = { GK: 0, DEF: 0, MID: 0, ATT: 0 };
  for (const p of players) counts[groupForPosition(p.position)] += 1;
  return counts;
}

export interface DraftPoolInspection {
  ok: boolean;
  message: string;
  realUsed: number;
  fillers: number;
  needed: number;
}

/** Describes how the player pool will be built for a config, and why it cannot be built if it is too small. */
export function inspectDraftPool(input: DraftConfig): DraftPoolInspection {
  const config = normalizeDraftConfig(input);
  const real = realCandidates(config);
  const counts = groupCount(real);
  const needed = config.participants * DRAFT_SET_SIZE;
  const usedByGroup: Record<DraftGroup, number> = { GK: 0, DEF: 0, MID: 0, ATT: 0 };
  for (const g of DRAFT_GROUPS) usedByGroup[g] = Math.min(counts[g], config.participants * SET_GROUP_QUOTA[g]);
  if (config.preset === 'custom') {
    for (const g of DRAFT_GROUPS) {
      const need = config.participants * SET_GROUP_QUOTA[g];
      if (counts[g] < need) {
        return {
          ok: false,
          realUsed: real.length,
          fillers: 0,
          needed,
          message: `That custom pool has ${counts[g]} ${GROUP_LABEL[g]} but ${config.participants} managers need ${need}. Widen the filters or use fewer managers.`,
        };
      }
    }
    return {
      ok: true,
      realUsed: real.length,
      fillers: 0,
      needed,
      message: `${real.length} real players match your filters. Every manager drafts from a pool of ${needed}.`,
    };
  }
  const realUsed = DRAFT_GROUPS.reduce((sum, g) => sum + usedByGroup[g], 0);
  const fillers = needed - realUsed;
  return {
    ok: true,
    realUsed,
    fillers,
    needed,
    message:
      fillers > 0
        ? `${realUsed} matching real players plus ${fillers} generated squad players fill ${config.participants} sets of 20.`
        : `${realUsed} matching real players fill ${config.participants} sets of 20.`,
  };
}

export function validateDraftConfig(input: DraftConfig): string | null {
  const config = normalizeDraftConfig(input);
  const rule = participantRule(config.format);
  if (rule.options) {
    if (!rule.options.includes(config.participants)) return `This format needs ${rule.options.join(', ')} managers.`;
  } else if (config.participants < rule.min || config.participants > rule.max) {
    return `This format supports ${rule.min} to ${rule.max} managers.`;
  }
  if (config.preset === 'custom' && config.filters.minOverall > 90) return 'That minimum rating is too high for any player in the game.';
  const pool = inspectDraftPool(config);
  return pool.ok ? null : pool.message;
}

function clampAttr(value: number): number {
  return Math.max(30, Math.min(96, value));
}

function fillerTarget(rng: RNG, preset: DraftPresetId, quality: DraftQuality): number {
  const ranges: Record<DraftQuality, [number, number]> = { mixed: [57, 83], higher: [68, 86], highest: [76, 90] };
  let [lo, hi] = ranges[quality];
  if (preset === 'worlds-best') {
    lo = Math.max(lo, 76);
    hi = Math.max(hi, 89);
  } else if (preset === 'wonderkids') {
    lo = Math.max(lo, 63);
    hi = Math.max(hi, 84);
  } else if (preset === 'veterans') {
    lo = Math.max(lo, 67);
    hi = Math.max(hi, 83);
  } else if (preset === 'leaders') {
    lo = Math.max(lo, 68);
    hi = Math.max(hi, 83);
  } else if (preset === 'physical') {
    lo = Math.max(lo, 68);
    hi = Math.max(hi, 85);
  } else if (preset === 'custom') {
    // Generated players (re-drafts) follow the quality tier for custom pools.
    return randInt(rng, lo, hi);
  }
  return randInt(rng, lo, Math.min(92, hi));
}

function shapeGeneratedPlayer(player: Player, group: DraftGroup, preset: DraftPresetId, rng: RNG): void {
  if (group !== 'GK') {
    if (preset === 'physical') {
      player.attrs.pace = clampAttr(player.attrs.pace + 5);
      player.attrs.physical = clampAttr(player.attrs.physical + 5);
    }
    if (preset === 'leaders') {
      player.attrs.physical = clampAttr(player.attrs.physical + 3);
      player.attrs.passing = clampAttr(player.attrs.passing + 3);
    }
  }
  if (preset === 'leaders') player.trait = rng() < 0.6 ? 'Leader' : 'Engine room';
  player.potential = Math.max(player.potential, playerOverall(player));
}

interface PoolBuild {
  sets: string[][];
  players: Record<string, Player>;
  nextSeq: number;
}

function buildPoolSets(config: DraftConfig, rng: RNG): PoolBuild {
  const n = config.participants;
  const sets: string[][] = Array.from({ length: n }, () => []);
  const players: Record<string, Player> = {};
  const real = realCandidates(config);
  const usedNames = new Set(real.map((p) => p.name));
  const realByGroup: Record<DraftGroup, Player[]> = { GK: [], DEF: [], MID: [], ATT: [] };
  for (const p of real) realByGroup[groupForPosition(p.position)].push(p);
  let seq = 0;

  for (const g of DRAFT_GROUPS) {
    const quota = SET_GROUP_QUOTA[g];
    const need = n * quota;
    const candidates = realByGroup[g]
      .slice()
      .sort((a, b) => playerOverall(b) - playerOverall(a) || a.id.localeCompare(b.id))
      .slice(0, need);
    const pool: Player[] = candidates.map((p) => structuredClone(p));
    const positions = GROUP_POSITIONS[g];
    while (pool.length < need) {
      const fillerSeq = seq;
      seq += 1;
      const target = fillerTarget(rng, config.preset, config.quality);
      let age: number;
      if (config.preset === 'wonderkids') age = randInt(rng, 17, 22);
      else if (config.preset === 'veterans') age = randInt(rng, 31, 35);
      else age = rng() < 0.18 ? randInt(rng, 18, 21) : rng() < 0.22 ? randInt(rng, 31, 34) : randInt(rng, 22, 30);
      const filler = makePlayer({
        id: `draft-p-${config.gender}-${fillerSeq}`,
        name: makeName(rng, config.gender === 'women' ? 'women' : 'men', usedNames),
        number: 1 + (fillerSeq % 45),
        position: positions[pool.length % positions.length],
        targetOverall: target,
        age,
        teamId: null,
        leagueId: config.gender,
        rng,
        nationality: pickOne(rng, NATIONALITIES),
        contractYears: 2,
        potentialBoost: config.preset === 'wonderkids' ? 10 : 2,
      });
      shapeGeneratedPlayer(filler, g, config.preset, rng);
      pool.push(filler);
    }
    pool.sort((a, b) => playerOverall(b) - playerOverall(a) || a.id.localeCompare(b.id));
    // Snake distribution: the best player of each tier goes to a different set in turn,
    // so every set has a similar spread of quality and the same 2-7-6-5 position split.
    let cursor = 0;
    for (let tier = 0; tier < quota; tier += 1) {
      const order = tier % 2 === 0 ? Array.from({ length: n }, (_, i) => i) : Array.from({ length: n }, (_, i) => n - 1 - i);
      for (const setIdx of order) {
        const p = pool[cursor];
        cursor += 1;
        if (!p) continue;
        sets[setIdx].push(p.id);
        players[p.id] = p;
      }
    }
  }
  return { sets, players, nextSeq: seq };
}

export function draftPlayerClub(player: Player): { id: string; shortName: string; name: string } | null {
  if (!player.teamId) return null;
  const club = CLUB_MAP[player.teamId.split('__')[0]];
  return club ? { id: club.id, shortName: club.shortName, name: club.name } : null;
}

// ---------------------------------------------------------------------------
// Creation
// ---------------------------------------------------------------------------

function shortManagerName(name: string, isUser: boolean): string {
  const clean = name.trim() || 'Manager';
  if (isUser) {
    if (clean.length <= 10) return clean;
    const last = clean.split(/\s+/).pop() ?? clean;
    return last.length <= 10 ? last : clean.slice(0, 10).trim();
  }
  const last = clean.split(/\s+/).pop() ?? clean;
  return (last.length <= 10 ? last : last.slice(0, 10)).trim();
}

function aiTactic(rng: RNG): Pick<DraftManager, 'mentality' | 'pressing' | 'tempo' | 'width' | 'passing'> {
  const mentalities: Mentality[] = ['Defensive', 'Balanced', 'Balanced', 'Attacking'];
  const styles: PassingStyle[] = ['Short', 'Mixed', 'Mixed', 'Direct'];
  return {
    mentality: pickOne(rng, mentalities),
    pressing: randInt(rng, 40, 66),
    tempo: randInt(rng, 44, 66),
    width: randInt(rng, 42, 62),
    passing: pickOne(rng, styles),
  };
}

export function createDraft(input: DraftConfig): DraftState {
  const config = normalizeDraftConfig(input);
  const seed =
    (Date.now() ^
      hashString(
        `${config.managerName}|${config.gender}|${config.format}|${config.participants}|${config.squadSize}|${config.preset}|${config.quality}|${config.redrafts}|${JSON.stringify(config.filters)}`,
      )) >>>
    0;
  const rng = makeRng(seed);
  const pool = buildPoolSets(config, rng);

  const aiNames = shuffle(AI_MANAGER_NAMES.filter((name) => name.toLowerCase() !== config.managerName.toLowerCase()), rng);
  const managers: DraftManager[] = [
    {
      id: 'draft-team-0',
      name: config.managerName,
      shortName: shortManagerName(config.managerName, true),
      isUser: true,
      colors: USER_COLOR,
      squad: [],
      formationId: '4-3-3',
      lineup: {},
      mentality: 'Balanced',
      pressing: 55,
      tempo: 55,
      width: 50,
      passing: 'Mixed',
    },
  ];
  for (let i = 1; i < config.participants; i += 1) {
    const name = aiNames[(i - 1) % aiNames.length];
    managers.push({
      id: `draft-team-${i}`,
      name,
      shortName: shortManagerName(name, false),
      isUser: false,
      colors: MANAGER_COLORS[(i - 1) % MANAGER_COLORS.length],
      squad: [],
      formationId: FORMATION_IDS[(i - 1) % FORMATION_IDS.length],
      lineup: {},
      ...aiTactic(rng),
    });
  }

  return {
    version: DRAFT_VERSION,
    config,
    phase: 'draft',
    managers,
    players: pool.players,
    sets: pool.sets,
    round: 0,
    picks: [],
    lastRound: null,
    bookmarks: [],
    redraftsUsed: 0,
    redraft: null,
    tournament: null,
    championId: null,
    seed,
    nextPlayerSeq: pool.nextSeq,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

function isValidDraft(data: unknown): data is DraftState {
  if (!data || typeof data !== 'object') return false;
  const d = data as Partial<DraftState>;
  if (d.version !== DRAFT_VERSION) return false;
  if (!d.config || typeof d.config !== 'object') return false;
  if (!Array.isArray(d.managers) || d.managers.length < 2) return false;
  if (!Array.isArray(d.sets) || d.sets.length !== d.managers.length) return false;
  if (!d.players || typeof d.players !== 'object') return false;
  if (typeof d.round !== 'number' || typeof d.nextPlayerSeq !== 'number') return false;
  if (!d.managers[0]?.isUser) return false;
  if (!Array.isArray(d.picks) || !Array.isArray(d.bookmarks)) return false;
  const phases: DraftPhase[] = ['draft', 'redraft', 'tactics', 'tournament', 'complete'];
  if (!phases.includes(d.phase as DraftPhase)) return false;
  return true;
}

export function saveDraft(state: DraftState | null): void {
  try {
    if (!state) {
      localStorage.removeItem(DRAFT_SAVE_KEY);
      return;
    }
    localStorage.setItem(DRAFT_SAVE_KEY, JSON.stringify(state));
  } catch {
    // Storage can be unavailable in private mode or full: the draft still works in memory.
  }
}

export function loadDraft(): DraftState | null {
  try {
    const raw = localStorage.getItem(DRAFT_SAVE_KEY);
    if (!raw) return null;
    const data: unknown = JSON.parse(raw);
    if (!isValidDraft(data)) return null;
    const state = data as DraftState;
    if (!state.lastRound) state.lastRound = null;
    if (!state.redraft) state.redraft = null;
    if (!state.tournament) state.tournament = null;
    return state;
  } catch {
    return null;
  }
}

export function clearDraft(): void {
  saveDraft(null);
}

export function hasSavedDraft(): boolean {
  return loadDraft() !== null;
}

// ---------------------------------------------------------------------------
// Lineups, tactics and team profiles
// ---------------------------------------------------------------------------

export function completeLineup(squadPlayers: Player[], formationId: FormationId, current: Record<string, string>): Record<string, string> {
  const formation = FORMATION_MAP[formationId] ?? FORMATIONS[0];
  const byId = new Map(squadPlayers.map((p) => [p.id, p]));
  const lineup: Record<string, string> = {};
  const used = new Set<string>();
  for (const slot of formation.slots) {
    const id = current[slot.id];
    if (id && byId.has(id) && !used.has(id)) {
      lineup[slot.id] = id;
      used.add(id);
    }
  }
  for (const slot of formation.slots) {
    if (lineup[slot.id]) continue;
    let best: Player | null = null;
    let bestScore = -Infinity;
    for (const p of squadPlayers) {
      if (used.has(p.id)) continue;
      const score = playerOverall(p) * roleFit(p, slot.position) + (p.form - 6.2) * 0.4 + (p.morale - 70) * 0.02;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (best) {
      lineup[slot.id] = best.id;
      used.add(best.id);
    }
  }
  return lineup;
}

export function managerById(state: DraftState, id: string): DraftManager | undefined {
  return state.managers.find((m) => m.id === id);
}

export function userManager(state: DraftState): DraftManager {
  return state.managers[0];
}

export function squadPlayers(state: DraftState, manager: DraftManager): Player[] {
  return manager.squad.map((id) => state.players[id]).filter((p): p is Player => Boolean(p));
}

function profileForManager(players: Record<string, Player>, manager: DraftManager): TeamProfile {
  const squad = manager.squad.map((id) => players[id]).filter((p): p is Player => Boolean(p));
  const tactic: ProfileInput = {
    mentality: manager.mentality,
    pressing: manager.pressing,
    tempo: manager.tempo,
    width: manager.width,
    passing: manager.passing,
    familiarity: DRAFT_FAMILIARITY,
  };
  const lineup = completeLineup(squad, manager.formationId, manager.lineup);
  const computed = computeProfile(squad, manager.formationId, lineup, tactic);
  return {
    teamId: manager.id,
    playerIds: computed.playerIds,
    formationId: manager.formationId,
    tactic,
    att: computed.att,
    mid: computed.mid,
    def: computed.def,
    overall: computed.overall,
  };
}

/** Current strength profile for a drafted manager; used by the UI and by the match engine. */
export function draftProfile(players: Record<string, Player>, manager: DraftManager): TeamProfile {
  return profileForManager(players, manager);
}

function bestFormationFor(squad: Player[], manager: DraftManager): FormationId {
  let best: FormationId = manager.formationId;
  let bestOverall = -Infinity;
  for (const formationId of FORMATION_IDS) {
    const tactic: ProfileInput = {
      mentality: manager.mentality,
      pressing: manager.pressing,
      tempo: manager.tempo,
      width: manager.width,
      passing: manager.passing,
      familiarity: DRAFT_FAMILIARITY,
    };
    const profile = computeProfile(squad, formationId, completeLineup(squad, formationId, {}), tactic);
    if (profile.overall > bestOverall) {
      bestOverall = profile.overall;
      best = formationId;
    }
  }
  return best;
}

export function lineupPlayersFor(state: DraftState, manager: DraftManager): (Player | null)[] {
  const formation = FORMATION_MAP[manager.formationId] ?? FORMATIONS[0];
  return formation.slots.map((slot) => {
    const id = manager.lineup[slot.id];
    return id ? state.players[id] ?? null : null;
  });
}

export function managerTactics(manager: DraftManager): Tactics {
  return {
    formationId: manager.formationId,
    lineup: manager.lineup,
    mentality: manager.mentality,
    pressing: manager.pressing,
    tempo: manager.tempo,
    width: manager.width,
    passing: manager.passing,
  };
}

export function managerOverall(state: DraftState, manager: DraftManager): number {
  return Math.round(profileForManager(state.players, manager).overall);
}

export function setUserFormation(input: DraftState, formationId: FormationId): DraftState {
  if (input.phase !== 'tactics' && input.phase !== 'tournament') return input;
  if (!FORMATION_MAP[formationId]) return input;
  const s = structuredClone(input);
  const user = s.managers[0];
  user.formationId = formationId;
  user.lineup = completeLineup(squadPlayers(s, user), formationId, {});
  s.updatedAt = Date.now();
  return s;
}

export function autoPickUserDraftLineup(input: DraftState): DraftState {
  const s = structuredClone(input);
  const user = s.managers[0];
  user.lineup = completeLineup(squadPlayers(s, user), user.formationId, {});
  s.updatedAt = Date.now();
  return s;
}

/** Puts a squad player into a formation slot; if they were already in another slot, the two swap. */
export function assignDraftSlot(input: DraftState, slotId: string, playerId: string): DraftState {
  const s = structuredClone(input);
  const user = s.managers[0];
  const formation = FORMATION_MAP[user.formationId];
  if (!formation || !formation.slots.some((slot) => slot.id === slotId)) return input;
  if (!user.squad.includes(playerId)) return input;
  const lineup = { ...user.lineup };
  const previous = lineup[slotId];
  const existingSlot = Object.keys(lineup).find((key) => key !== slotId && lineup[key] === playerId);
  if (existingSlot) {
    if (previous) lineup[existingSlot] = previous;
    else delete lineup[existingSlot];
  }
  lineup[slotId] = playerId;
  user.lineup = completeLineup(squadPlayers(s, user), user.formationId, lineup);
  s.updatedAt = Date.now();
  return s;
}

export function updateUserTactics(
  input: DraftState,
  patch: Partial<Pick<DraftManager, 'mentality' | 'pressing' | 'tempo' | 'width' | 'passing'>>,
): DraftState {
  if (input.phase !== 'tactics' && input.phase !== 'tournament') return input;
  const s = structuredClone(input);
  const user = s.managers[0];
  if (patch.mentality) user.mentality = patch.mentality;
  if (patch.passing) user.passing = patch.passing;
  for (const key of ['pressing', 'tempo', 'width'] as const) {
    const value = patch[key];
    if (typeof value === 'number' && Number.isFinite(value)) user[key] = Math.max(20, Math.min(80, Math.round(value)));
  }
  s.updatedAt = Date.now();
  return s;
}

export function toggleDraftBookmark(input: DraftState, playerId: string): DraftState {
  if (!input.players[playerId]) return input;
  const s = structuredClone(input);
  s.bookmarks = s.bookmarks.includes(playerId) ? s.bookmarks.filter((id) => id !== playerId) : [...s.bookmarks, playerId];
  s.updatedAt = Date.now();
  return s;
}

// ---------------------------------------------------------------------------
// Draft room
// ---------------------------------------------------------------------------

function sortSetIds(state: DraftState, ids: string[]): string[] {
  return ids.slice().sort((a, b) => {
    const pa = state.players[a];
    const pb = state.players[b];
    if (!pa || !pb) return 0;
    const groupDiff = GROUP_ORDER[groupForPosition(pa.position)] - GROUP_ORDER[groupForPosition(pb.position)];
    if (groupDiff !== 0) return groupDiff;
    return playerOverall(pb) - playerOverall(pa) || pa.name.localeCompare(pb.name);
  });
}

/** The set the user is picking from this round (the player's set index is round mod managers). */
export function userSetIndex(state: DraftState): number {
  const n = state.managers.length;
  return ((state.round % n) + n) % n;
}

export function currentUserSetIds(state: DraftState): string[] {
  if (state.phase !== 'draft') return [];
  return sortSetIds(state, state.sets[userSetIndex(state)] ?? []);
}

/** Any player id still sitting in one of the sets (for bookmark status). */
export function undraftedPlayerIds(state: DraftState): Set<string> {
  const ids = new Set<string>();
  for (const set of state.sets) for (const id of set) ids.add(id);
  if (state.redraft) for (const id of state.redraft.offered) ids.add(id);
  return ids;
}

export function managerForPlayer(state: DraftState, playerId: string): DraftManager | undefined {
  return state.managers.find((m) => m.squad.includes(playerId));
}

function aiPickFromSet(state: DraftState, manager: DraftManager, setIds: string[], rng: RNG): string | null {
  if (setIds.length === 0) return null;
  const quotas = squadQuotas(state.config.squadSize);
  const counts: Record<DraftGroup, number> = { GK: 0, DEF: 0, MID: 0, ATT: 0 };
  for (const id of manager.squad) {
    const p = state.players[id];
    if (p) counts[groupForPosition(p.position)] += 1;
  }
  const roundsLeft = Math.max(1, state.config.squadSize - state.round);
  let bestId: string | null = null;
  let bestScore = -Infinity;
  for (const id of setIds) {
    const p = state.players[id];
    if (!p) continue;
    const group = groupForPosition(p.position);
    const need = quotas[group] - counts[group];
    let bonus = 0;
    if (need > 0) {
      bonus = group === 'GK' ? 30 : 9;
      if (need >= roundsLeft) bonus += 50;
    } else {
      bonus = -14;
    }
    // Spread picks across the positions so squads end up with a sensible shape.
    bonus -= counts[group] * 1.5;
    const score = playerOverall(p) + bonus + rng() * 6;
    if (score > bestScore) {
      bestScore = score;
      bestId = id;
    }
  }
  return bestId;
}

function finishDraft(s: DraftState): void {
  for (const manager of s.managers) {
    const squad = squadPlayers(s, manager);
    if (!manager.isUser) {
      manager.formationId = bestFormationFor(squad, manager);
      manager.lineup = completeLineup(squad, manager.formationId, {});
    } else {
      const best = bestFormationFor(squad, manager);
      manager.formationId = best;
      manager.lineup = completeLineup(squad, best, {});
    }
  }
  s.phase = 'tactics';
  s.updatedAt = Date.now();
}

/**
 * The user drafts one player from their set. Every AI manager then picks from their own
 * set for the same round (picks happen "simultaneously"), and the round advances.
 */
export function userDraftPick(input: DraftState, playerId: string): DraftState {
  if (input.phase !== 'draft') return input;
  const s = structuredClone(input);
  const n = s.managers.length;
  const round = s.round;
  const setIdx = userSetIndex(s);
  if (!s.sets[setIdx]?.includes(playerId)) return input;
  const user = s.managers[0];
  s.sets[setIdx] = s.sets[setIdx].filter((id) => id !== playerId);
  user.squad.push(playerId);
  const roundPicks: { managerId: string; playerId: string }[] = [{ managerId: user.id, playerId }];
  s.picks.push({ round, managerId: user.id, playerId });

  const rng = makeRng((s.seed + round * 7919 + s.nextPlayerSeq * 31 + s.picks.length) >>> 0);
  for (let mi = 1; mi < n; mi += 1) {
    const manager = s.managers[mi];
    const ownSet = s.sets[(mi + round) % n] ?? [];
    let picked = aiPickFromSet(s, manager, ownSet, rng);
    let pickedFrom = (mi + round) % n;
    if (!picked) {
      // Safety net: a set ran dry; take from any set that still has players.
      for (let alt = 0; alt < n && !picked; alt += 1) {
        picked = aiPickFromSet(s, manager, s.sets[alt] ?? [], rng);
        pickedFrom = alt;
      }
    }
    if (!picked) continue;
    s.sets[pickedFrom] = s.sets[pickedFrom].filter((id) => id !== picked);
    manager.squad.push(picked);
    roundPicks.push({ managerId: manager.id, playerId: picked });
    s.picks.push({ round, managerId: manager.id, playerId: picked });
  }

  s.lastRound = { round, picks: roundPicks };
  s.round = round + 1;
  if (s.round >= s.config.squadSize) finishDraft(s);
  s.updatedAt = Date.now();
  return s;
}

// ---------------------------------------------------------------------------
// Tournament construction
// ---------------------------------------------------------------------------

function shuffle<T>(list: T[], rng: RNG): T[] {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function roundRobinRounds(ids: string[]): [string, string][][] {
  const list = ids.slice();
  if (list.length % 2 === 1) list.push('');
  const count = list.length;
  const rounds: [string, string][][] = [];
  let arr = list.slice();
  for (let r = 0; r < count - 1; r += 1) {
    const pairs: [string, string][] = [];
    for (let i = 0; i < count / 2; i += 1) {
      const a = arr[i];
      const b = arr[count - 1 - i];
      if (!a || !b) continue;
      pairs.push(r % 2 === 0 ? [a, b] : [b, a]);
    }
    rounds.push(pairs);
    arr = [arr[0], arr[count - 1], ...arr.slice(1, count - 1)];
  }
  return rounds;
}

function bracketSeedOrder(size: number): number[] {
  let order = [1, 2];
  while (order.length < size) {
    const total = order.length * 2 + 1;
    const next: number[] = [];
    for (const seed of order) next.push(seed, total - seed);
    order = next;
  }
  return order.map((seed) => seed - 1);
}

function bracketSizeFor(teams: number): number {
  return 1 << Math.max(1, Math.ceil(Math.log2(Math.max(2, teams))));
}

function koStartRound(format: DraftFormat): number {
  return format === 'groups_knockout' ? 3 : 0;
}

export function startTournament(input: DraftState): DraftState {
  if (input.phase !== 'tactics') return input;
  const s = structuredClone(input);
  const rng = makeRng((s.seed ^ 0x51ed270b) >>> 0);
  const ids = shuffle(s.managers.map((m) => m.id), rng);
  const format = s.config.format;
  const t: DraftTournament = {
    format,
    groups: {},
    fixtures: [],
    currentRound: 0,
    totalRounds: 0,
    koByes: {},
    seeds: [],
  };

  if (format === 'league') {
    const rounds = roundRobinRounds(ids);
    rounds.forEach((pairs, r) => {
      pairs.forEach(([home, away], i) => {
        t.fixtures.push({ id: `lg-${r}-${i}`, stage: 'league', round: r, homeTeamId: home, awayTeamId: away });
      });
    });
    t.totalRounds = rounds.length;
  } else if (format === 'knockout') {
    const bracket = bracketSizeFor(s.managers.length);
    const order = bracketSeedOrder(bracket);
    const seeds: string[] = Array.from({ length: bracket }, () => '');
    ids.forEach((id, i) => {
      seeds[i] = id;
    });
    t.seeds = seeds;
    t.bracketSize = bracket;
    t.totalRounds = Math.ceil(Math.log2(bracket));
    const slotCount = bracket / 2;
    for (let slot = 0; slot < slotCount; slot += 1) {
      const a = seeds[order[slot * 2]];
      const b = seeds[order[slot * 2 + 1]];
      if (a && b) {
        t.fixtures.push({ id: `ko-0-${slot}`, stage: 'knockout', round: 0, slot, homeTeamId: a, awayTeamId: b });
      } else if (a || b) {
        t.koByes[`0-${slot}`] = a || b;
      }
    }
  } else {
    const groupCount = s.managers.length / 4;
    const letters = 'ABCDEFGH'.slice(0, groupCount).split('');
    letters.forEach((letter, gi) => {
      t.groups[letter] = ids.slice(gi * 4, gi * 4 + 4);
    });
    letters.forEach((letter) => {
      const rounds = roundRobinRounds(t.groups[letter]);
      rounds.forEach((pairs, r) => {
        pairs.forEach(([home, away], i) => {
          t.fixtures.push({ id: `grp-${letter}-${r}-${i}`, stage: 'group', group: letter, round: r, homeTeamId: home, awayTeamId: away });
        });
      });
    });
    const qualifiers = groupCount * 2;
    t.totalRounds = 3 + Math.ceil(Math.log2(qualifiers));
  }

  // Full recovery: every drafted player starts the tournament fresh.
  const squadIds = new Set(s.managers.flatMap((m) => m.squad));
  for (const id of squadIds) {
    const p = s.players[id];
    if (p) {
      p.fitness = 100;
      p.morale = Math.max(p.morale, 72);
    }
  }

  s.tournament = t;
  s.phase = 'tournament';
  s.redraft = null;
  s.championId = null;
  s.userFinish = undefined;
  advanceToUser(s);
  s.updatedAt = Date.now();
  return s;
}

export function draftStandings(state: DraftState, group?: string): DraftStandingRow[] {
  const t = state.tournament;
  if (!t) return [];
  const ids = group ? t.groups[group] ?? [] : state.managers.map((m) => m.id);
  const rows = new Map<string, DraftStandingRow>();
  for (const id of ids) {
    const manager = managerById(state, id);
    if (!manager) continue;
    rows.set(id, {
      teamId: id,
      name: manager.name,
      isUser: manager.isUser,
      colors: manager.colors,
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
  const fixtures = t.fixtures
    .filter((f) => (group ? f.stage === 'group' && f.group === group : f.stage === 'league'))
    .slice()
    .sort((a, b) => a.round - b.round);
  for (const f of fixtures) {
    const r = f.result;
    if (!r) continue;
    const home = rows.get(f.homeTeamId);
    const away = rows.get(f.awayTeamId);
    if (!home || !away) continue;
    home.played += 1;
    away.played += 1;
    home.gf += r.homeGoals;
    home.ga += r.awayGoals;
    away.gf += r.awayGoals;
    away.ga += r.homeGoals;
    if (r.homeGoals > r.awayGoals) {
      home.won += 1;
      home.points += 3;
      away.lost += 1;
      home.form.push('W');
      away.form.push('L');
    } else if (r.homeGoals < r.awayGoals) {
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
  }
  const list = Array.from(rows.values());
  for (const row of list) {
    row.gd = row.gf - row.ga;
    row.form = row.form.slice(-5);
  }
  return list.sort(
    (a, b) => b.points - a.points || b.gd - a.gd || b.gf - a.gf || b.won - a.won || a.name.localeCompare(b.name),
  );
}

function fixtureWinnerId(f: DraftFixture): string {
  if (!f.result) return '';
  if (f.result.winnerTeamId) return f.result.winnerTeamId;
  if (f.result.homeGoals > f.result.awayGoals) return f.homeTeamId;
  if (f.result.awayGoals > f.result.homeGoals) return f.awayTeamId;
  const hp = f.result.homePens ?? 0;
  const ap = f.result.awayPens ?? 0;
  return hp >= ap ? f.homeTeamId : f.awayTeamId;
}

function simulateDraftFixture(state: DraftState, fixture: DraftFixture): DraftResult {
  const home = managerById(state, fixture.homeTeamId);
  const away = managerById(state, fixture.awayTeamId);
  if (!home || !away) return { homeGoals: 0, awayGoals: 0 };
  const hp = profileForManager(state.players, home);
  const ap = profileForManager(state.players, away);
  const rng = makeRng((Date.now() ^ hashString(`${state.seed}-${fixture.id}`)) >>> 0);
  const result = simulateFixtureBetween(
    state.players,
    { id: fixture.id, leagueId: state.config.gender, round: fixture.round, homeTeamId: home.id, awayTeamId: away.id },
    hp,
    ap,
    rng,
  );
  const out: DraftResult = {
    homeGoals: result.homeGoals,
    awayGoals: result.awayGoals,
    scorers: result.scorers,
    assists: result.assists,
  };
  if (fixture.stage === 'knockout') {
    if (result.homeGoals === result.awayGoals) {
      const pens = resolvePenalties(hp.overall, ap.overall, rng);
      out.homePens = pens.home;
      out.awayPens = pens.away;
      out.winnerTeamId = pens.home > pens.away ? home.id : away.id;
    } else {
      out.winnerTeamId = result.homeGoals > result.awayGoals ? home.id : away.id;
    }
  }
  return out;
}

function koSlotCount(state: DraftState, round: number): number {
  const t = state.tournament!;
  if (t.format === 'knockout') return (t.bracketSize ?? 2) >> (round + 1);
  const qualifiers = Object.keys(t.groups).length * 2;
  return qualifiers >> (round - 3 + 1);
}

function koSlotWinner(state: DraftState, round: number, slot: number): string {
  const t = state.tournament!;
  const f = t.fixtures.find((x) => x.stage === 'knockout' && x.round === round && x.slot === slot);
  if (f) return fixtureWinnerId(f);
  return t.koByes[`${round}-${slot}`] ?? '';
}

function buildNextKnockoutRound(state: DraftState, completedRound: number): void {
  const t = state.tournament!;
  const nextRound = completedRound + 1;
  if (nextRound >= t.totalRounds) return;
  if (t.fixtures.some((f) => f.round === nextRound)) return;
  const prevSlots = koSlotCount(state, completedRound);
  const nextSlots = Math.floor(prevSlots / 2);
  for (let k = 0; k < nextSlots; k += 1) {
    const home = koSlotWinner(state, completedRound, k * 2);
    const away = koSlotWinner(state, completedRound, k * 2 + 1);
    if (!home || !away) continue;
    t.fixtures.push({ id: `ko-${nextRound}-${k}`, stage: 'knockout', round: nextRound, slot: k, homeTeamId: home, awayTeamId: away });
  }
}

function buildGroupKnockout(state: DraftState): void {
  const t = state.tournament!;
  if (t.fixtures.some((f) => f.stage === 'knockout')) return;
  const letters = Object.keys(t.groups).sort();
  const winners = letters.map((letter) => draftStandings(state, letter)[0]?.teamId ?? '');
  const runners = letters.map((letter) => draftStandings(state, letter)[1]?.teamId ?? '');
  const pairs: [string, string][] = [];
  // Standard bracket order: group winners meet the runners-up of the adjacent group,
  // with the first two groups kept in separate halves of the draw.
  for (let i = 0; i < letters.length; i += 2) pairs.push([winners[i], runners[i + 1] ?? '']);
  for (let i = 1; i < letters.length; i += 2) pairs.push([winners[i], runners[i === 1 ? 0 : i - 1] ?? '']);
  pairs.forEach(([home, away], slot) => {
    if (home && away) {
      t.fixtures.push({ id: `ko-3-${slot}`, stage: 'knockout', round: 3, slot, homeTeamId: home, awayTeamId: away });
    }
  });
}

function knockoutHasUser(state: DraftState): boolean {
  const t = state.tournament!;
  const uid = state.managers[0].id;
  return t.fixtures.some((f) => f.stage === 'knockout' && (f.homeTeamId === uid || f.awayTeamId === uid));
}

function knockoutRoundName(state: DraftState, round: number): string {
  const t = state.tournament!;
  let teams: number;
  // Groups + knockout: two qualifiers per group (round 3), halving every round after that.
  if (t.format === 'knockout') teams = (t.bracketSize ?? 2) >> round;
  else teams = (Object.keys(t.groups).length * 2) >> (round - 3);
  if (teams >= 32) return 'Round of 32';
  if (teams >= 16) return 'Round of 16';
  if (teams >= 8) return 'Quarter-final';
  if (teams >= 4) return 'Semi-final';
  return 'Final';
}

function computeUserFinish(state: DraftState, championId: string): string {
  const t = state.tournament!;
  const uid = state.managers[0].id;
  if (championId === uid) return 'Champions';
  if (t.format === 'league') {
    const position = draftStandings(state).findIndex((row) => row.teamId === uid) + 1;
    return `Finished ${position} of ${state.managers.length}`;
  }
  if (t.format === 'groups_knockout' && !knockoutHasUser(state)) return 'Eliminated in the group stage';
  const lost = t.fixtures
    .filter((f) => (f.homeTeamId === uid || f.awayTeamId === uid) && f.result && fixtureWinnerId(f) !== uid)
    .sort((a, b) => b.round - a.round)[0];
  if (!lost) return 'Eliminated';
  if (lost.round === t.totalRounds - 1) return 'Runners-up';
  return `Knocked out in the ${knockoutRoundName(state, lost.round)}`;
}

function finishTournament(state: DraftState): void {
  const t = state.tournament!;
  const user = state.managers[0];
  let champion = '';
  if (t.format === 'league') {
    champion = draftStandings(state)[0]?.teamId ?? '';
  } else {
    const final = t.fixtures.find((f) => f.stage === 'knockout' && f.round === t.totalRounds - 1);
    champion = final ? fixtureWinnerId(final) : '';
  }
  if (!champion) champion = user.id;
  state.championId = champion;
  state.userFinish = computeUserFinish(state, champion);
  state.phase = 'complete';
  state.redraft = null;
  for (const p of Object.values(state.players)) p.fitness = 100;
  state.updatedAt = Date.now();
}

function simulateRestOfRound(state: DraftState, round: number, exceptId?: string): void {
  const t = state.tournament!;
  for (const f of t.fixtures) {
    if (f.round === round && f.id !== exceptId && !f.result) f.result = simulateDraftFixture(state, f);
  }
}

/** Simulates every remaining round when the user can no longer be involved (group exit). */
function simulateToEnd(state: DraftState): void {
  const t = state.tournament!;
  let guard = 0;
  while (t.currentRound < t.totalRounds && guard < 12) {
    guard += 1;
    const round = t.currentRound;
    simulateRestOfRound(state, round);
    t.currentRound = round + 1;
    if (t.format === 'groups_knockout' && round === 2) buildGroupKnockout(state);
    else if (t.format !== 'league' && round >= koStartRound(t.format)) buildNextKnockoutRound(state, round);
  }
  finishTournament(state);
}

function canRedraft(state: DraftState): boolean {
  return state.config.redrafts > 0 && state.redraftsUsed < state.config.redrafts;
}

/** False once the user has been knocked out, so the rest of the tournament is simulated at once. */
function userStillIn(state: DraftState): boolean {
  const t = state.tournament!;
  const uid = state.managers[0].id;
  if (t.format === 'league') return true;
  if (t.format === 'groups_knockout' && t.currentRound <= 2) return true;
  return t.fixtures.some((f) => f.round >= t.currentRound && (f.homeTeamId === uid || f.awayTeamId === uid));
}

function completeRound(state: DraftState, allowRedraft: boolean): 'next' | 'redraft' | 'complete' {
  const t = state.tournament!;
  const round = t.currentRound;
  simulateRestOfRound(state, round);
  t.currentRound = round + 1;

  if (t.format === 'groups_knockout' && round === 2) {
    buildGroupKnockout(state);
    if (!knockoutHasUser(state)) {
      simulateToEnd(state);
      return 'complete';
    }
  } else if (t.format !== 'league' && round >= koStartRound(t.format)) {
    buildNextKnockoutRound(state, round);
  }

  if (t.currentRound >= t.totalRounds) {
    finishTournament(state);
    return 'complete';
  }
  if (!userStillIn(state)) {
    simulateToEnd(state);
    return 'complete';
  }
  if (allowRedraft && canRedraft(state)) {
    openRedraft(state);
    return 'redraft';
  }
  return 'next';
}

/** Moves the tournament on until the user has a fixture to play (simulating AI-only rounds/byes). */
function advanceToUser(state: DraftState): void {
  const t = state.tournament;
  if (!t) return;
  const uid = state.managers[0].id;
  let guard = 0;
  while (guard < 80) {
    guard += 1;
    if (t.currentRound >= t.totalRounds) {
      finishTournament(state);
      return;
    }
    const round = t.currentRound;
    const fixtures = t.fixtures.filter((f) => f.round === round);
    const userFixture = fixtures.find((f) => !f.result && (f.homeTeamId === uid || f.awayTeamId === uid));
    if (userFixture) {
      simulateRestOfRound(state, round, userFixture.id);
      return;
    }
    const outcome = completeRound(state, false);
    if (outcome !== 'next') return;
  }
}

export function userActiveFixture(state: DraftState): DraftFixture | null {
  const t = state.tournament;
  if (!t || state.phase !== 'tournament') return null;
  const uid = state.managers[0].id;
  return t.fixtures.find((f) => f.round === t.currentRound && !f.result && (f.homeTeamId === uid || f.awayTeamId === uid)) ?? null;
}

/** Round name for a knockout round, e.g. "Quarter-final" or "Final". */
export function draftKnockoutRoundLabel(state: DraftState, round: number): string {
  return knockoutRoundName(state, round);
}

/** First knockout round index: 0 for a knockout cup, 3 for groups + knockout (after three group matchdays). */
export function draftKnockoutStartRound(format: DraftFormat): number {
  return koStartRound(format);
}

export function draftRoundLabel(state: DraftState, fixture: DraftFixture): string {
  const t = state.tournament;
  if (!t) return '';
  if (fixture.stage === 'league') return `Matchweek ${fixture.round + 1} of ${t.totalRounds}`;
  if (fixture.stage === 'group') return `Group ${fixture.group ?? ''} · Matchday ${fixture.round + 1} of 3`;
  return knockoutRoundName(state, fixture.round);
}

/** Label for the tournament's current stage, e.g. "Quarter-final" or "Matchweek 3 of 7". */
export function tournamentStageLabel(state: DraftState): string {
  const t = state.tournament;
  if (!t) return '';
  if (state.phase === 'complete') return 'Tournament complete';
  const round = t.currentRound;
  if (t.format === 'league') return `Matchweek ${Math.min(round + 1, t.totalRounds)} of ${t.totalRounds}`;
  if (t.format === 'groups_knockout' && round < 3) return `Group matchday ${round + 1} of 3`;
  return knockoutRoundName(state, round);
}

/** Records the user's result for the active fixture, then simulates the rest of the round. */
export function completeUserFixture(
  input: DraftState,
  fixtureId: string,
  report: MatchReport,
  pens?: { home: number; away: number; winnerTeamId: string },
): DraftState {
  if (input.phase !== 'tournament' || !input.tournament) return input;
  const s = structuredClone(input);
  const t = s.tournament!;
  const fixture = t.fixtures.find((f) => f.id === fixtureId && f.round === t.currentRound);
  if (!fixture || fixture.result) return input;

  const result: DraftResult = {
    homeGoals: report.homeGoals,
    awayGoals: report.awayGoals,
    scorers: report.scorers,
    assists: report.assists,
  };
  if (fixture.stage === 'knockout') {
    if (pens) {
      result.homePens = pens.home;
      result.awayPens = pens.away;
      result.winnerTeamId = pens.winnerTeamId;
    } else if (report.homeGoals === report.awayGoals) {
      const hp = profileForManager(s.players, managerById(s, fixture.homeTeamId)!);
      const ap = profileForManager(s.players, managerById(s, fixture.awayTeamId)!);
      const shootout = resolvePenalties(hp.overall, ap.overall, Math.random);
      result.homePens = shootout.home;
      result.awayPens = shootout.away;
      result.winnerTeamId = shootout.home > shootout.away ? fixture.homeTeamId : fixture.awayTeamId;
    } else {
      result.winnerTeamId = report.homeGoals > report.awayGoals ? fixture.homeTeamId : fixture.awayTeamId;
    }
  }
  fixture.result = result;
  const outcome = completeRound(s, true);
  if (outcome === 'next') advanceToUser(s);
  s.updatedAt = Date.now();
  return s;
}

// ---------------------------------------------------------------------------
// Re-drafts
// ---------------------------------------------------------------------------

export function redraftBudget(state: DraftState): number {
  return Math.min(DRAFT_MAX_REDRAFT_CHANGES, state.config.squadSize);
}

function makeGeneratedPlayer(state: DraftState, group: DraftGroup, position: PositionCode, seq: number, rng: RNG, usedNames: Set<string>): Player {
  const config = state.config;
  const target = fillerTarget(rng, config.preset, config.quality);
  let age: number;
  if (config.preset === 'wonderkids') age = randInt(rng, 17, 22);
  else if (config.preset === 'veterans') age = randInt(rng, 31, 35);
  else age = rng() < 0.2 ? randInt(rng, 18, 21) : rng() < 0.22 ? randInt(rng, 31, 34) : randInt(rng, 22, 30);
  const maxAge = config.preset === 'custom' ? config.filters.maxAge : 0;
  if (maxAge > 0) age = Math.max(17, Math.min(age, maxAge));
  const nationality =
    config.preset === 'custom' && config.filters.nationality ? config.filters.nationality : pickOne(rng, NATIONALITIES);
  const player = makePlayer({
    id: `draft-p-${config.gender}-${seq}`,
    name: makeName(rng, config.gender === 'women' ? 'women' : 'men', usedNames),
    number: 1 + (seq % 45),
    position,
    targetOverall: target,
    age,
    teamId: null,
    leagueId: config.gender,
    rng,
    nationality,
    contractYears: 2,
    potentialBoost: config.preset === 'wonderkids' ? 10 : 2,
  });
  shapeGeneratedPlayer(player, group, config.preset, rng);
  if (config.preset === 'custom' && config.filters.club) {
    // Custom-club pools keep their club badge on generated re-draft players too.
    player.teamId = `${config.filters.club}__${config.gender}`;
  }
  return player;
}

function openRedraft(state: DraftState): void {
  const number = state.redraftsUsed + 1;
  const rng = makeRng((state.seed + number * 100003 + state.nextPlayerSeq * 31) >>> 0);
  const usedNames = new Set(Object.values(state.players).map((p) => p.name));
  const offered: string[] = [];
  for (const g of DRAFT_GROUPS) {
    const positions = GROUP_POSITIONS[g];
    for (let i = 0; i < SET_GROUP_QUOTA[g]; i += 1) {
      const seq = state.nextPlayerSeq;
      state.nextPlayerSeq += 1;
      const player = makeGeneratedPlayer(state, g, positions[i % positions.length], seq, rng, usedNames);
      state.players[player.id] = player;
      offered.push(player.id);
    }
  }
  state.redraft = { number, stage: 'return', selected: [], picksLeft: 0, offered };
  state.phase = 'redraft';
  state.updatedAt = Date.now();
}

/** Step 1 of a re-draft: the user confirms which squad players to return (1 to the budget). */
export function confirmRedraftReturns(input: DraftState, ids: string[]): DraftState {
  if (!input.redraft || input.redraft.stage !== 'return') return input;
  const s = structuredClone(input);
  const r = s.redraft!;
  const user = s.managers[0];
  const unique = Array.from(new Set(ids));
  if (unique.length === 0 || unique.length > redraftBudget(s)) return input;
  if (!unique.every((id) => user.squad.includes(id))) return input;
  user.squad = user.squad.filter((id) => !unique.includes(id));
  r.selected = unique;
  r.stage = 'pick';
  r.picksLeft = unique.length;
  s.updatedAt = Date.now();
  return s;
}

/** Step 2 of a re-draft: the user replaces each returned player from the fresh set of 20. */
export function pickRedraftReplacement(input: DraftState, playerId: string): DraftState {
  if (!input.redraft || input.redraft.stage !== 'pick' || input.redraft.picksLeft <= 0) return input;
  if (!input.redraft.offered.includes(playerId)) return input;
  const s = structuredClone(input);
  const r = s.redraft!;
  const user = s.managers[0];
  r.offered = r.offered.filter((id) => id !== playerId);
  user.squad.push(playerId);
  r.picksLeft -= 1;
  if (r.picksLeft <= 0) finishRedraft(s);
  s.updatedAt = Date.now();
  return s;
}

export function skipRedraft(input: DraftState): DraftState {
  if (!input.redraft || input.redraft.stage !== 'return') return input;
  const s = structuredClone(input);
  s.redraft = null;
  s.phase = 'tournament';
  advanceToUser(s);
  s.updatedAt = Date.now();
  return s;
}

/** AI managers who would be replaced in a re-draft: lowest rated first, keeping a legal core. */
function aiRedraftCandidates(state: DraftState, manager: DraftManager): Player[] {
  const mins: Record<DraftGroup, number> = { GK: 1, DEF: 3, MID: 3, ATT: 2 };
  const counts = groupCount(squadPlayers(state, manager));
  const removable: Player[] = [];
  const sorted = squadPlayers(state, manager).sort((a, b) => playerOverall(a) - playerOverall(b));
  for (const p of sorted) {
    const g = groupForPosition(p.position);
    if (counts[g] - 1 >= mins[g]) {
      removable.push(p);
      counts[g] -= 1;
    }
  }
  return removable;
}

function finishRedraft(state: DraftState): void {
  const r = state.redraft;
  if (!r) return;
  const rng = makeRng((state.seed + r.number * 77771 + state.nextPlayerSeq * 17) >>> 0);
  const usedNames = new Set(Object.values(state.players).map((p) => p.name));

  for (const manager of state.managers) {
    if (manager.isUser) {
      manager.lineup = completeLineup(squadPlayers(state, manager), manager.formationId, manager.lineup);
      continue;
    }
    const removable = aiRedraftCandidates(state, manager);
    if (removable.length > 0) {
      const changes = Math.min(randInt(rng, 1, 3), removable.length);
      const dropped = removable.slice(0, changes);
      for (const old of dropped) {
        manager.squad = manager.squad.filter((id) => id !== old.id);
        const needGroup = groupForPosition(old.position);
        const positions = GROUP_POSITIONS[needGroup];
        const seq = state.nextPlayerSeq;
        state.nextPlayerSeq += 1;
        const replacement = makeGeneratedPlayer(state, needGroup, positions[randInt(rng, 0, positions.length - 1)], seq, rng, usedNames);
        state.players[replacement.id] = replacement;
        manager.squad.push(replacement.id);
      }
    }
    manager.lineup = completeLineup(squadPlayers(state, manager), manager.formationId, manager.lineup);
  }

  // Full recovery between matches for everyone left in the tournament.
  const squadIds = new Set(state.managers.flatMap((m) => m.squad));
  for (const id of squadIds) {
    const p = state.players[id];
    if (p) {
      p.fitness = 100;
      p.morale = Math.max(p.morale, 70);
    }
  }

  state.redraftsUsed += 1;
  state.redraft = null;
  state.phase = 'tournament';
  advanceToUser(state);
  state.updatedAt = Date.now();
}
