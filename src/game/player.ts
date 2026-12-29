import {
  ALT_POSITIONS,
  CLUB_MAP,
  LAST_NAMES,
  LEAGUES,
  MEN_FIRST_NAMES,
  NATIONALITIES,
  SQUAD_TEMPLATE,
  TRAITS,
  WOMEN_FIRST_NAMES,
  groupForPosition,
} from './data';
import { squadsForNewCareer } from './live';
import { nationTeamName } from './nations';
import { clamp, roundTo } from './format';
import type { AttrKey, LeagueId, Player, PositionCode, ScoutRegion } from './types';

export type RNG = () => number;

export function makeRng(seed: number): RNG {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randInt(rng: RNG, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

export function pickOne<T>(rng: RNG, list: readonly T[]): T {
  return list[Math.floor(rng() * list.length)];
}

export function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export const ATTR_KEYS: AttrKey[] = ['pace', 'shooting', 'passing', 'dribbling', 'defending', 'physical'];

export const ATTR_LABELS: Record<AttrKey, string> = {
  pace: 'Pace',
  shooting: 'Shooting',
  passing: 'Passing',
  dribbling: 'Dribbling',
  defending: 'Defending',
  physical: 'Physical',
};

type WeightMap = Partial<Record<AttrKey, number>>;

export function positionWeights(pos: PositionCode): Record<AttrKey, number> {
  const group = groupForPosition(pos);
  let weights: WeightMap;
  if (group === 'GK') weights = { defending: 0.72, passing: 0.13, physical: 0.15 };
  else if (pos === 'CB') weights = { defending: 0.5, physical: 0.26, passing: 0.11, pace: 0.13 };
  else if (['RB', 'LB', 'RWB', 'LWB'].includes(pos)) weights = { defending: 0.32, pace: 0.24, passing: 0.2, dribbling: 0.14, physical: 0.1 };
  else if (pos === 'DM') weights = { defending: 0.36, passing: 0.28, physical: 0.16, dribbling: 0.12, pace: 0.08 };
  else if (pos === 'CM') weights = { passing: 0.34, dribbling: 0.22, defending: 0.16, physical: 0.14, pace: 0.14 };
  else if (pos === 'AM') weights = { passing: 0.32, dribbling: 0.28, shooting: 0.2, pace: 0.14, physical: 0.06 };
  else if (pos === 'RW' || pos === 'LW') weights = { pace: 0.3, dribbling: 0.3, passing: 0.2, shooting: 0.2 };
  else weights = { shooting: 0.42, pace: 0.22, physical: 0.18, dribbling: 0.18 };
  return { pace: 0, shooting: 0, passing: 0, dribbling: 0, defending: 0, physical: 0, ...weights };
}

export function positionBiases(pos: PositionCode): Record<AttrKey, number> {
  const group = groupForPosition(pos);
  if (group === 'GK') return { pace: -14, shooting: -30, passing: -4, dribbling: -18, defending: 12, physical: 2 };
  if (pos === 'CB') return { pace: -4, shooting: -14, passing: -6, dribbling: -8, defending: 10, physical: 6 };
  if (['RB', 'LB', 'RWB', 'LWB'].includes(pos)) return { pace: 5, shooting: -10, passing: 0, dribbling: 2, defending: 6, physical: 0 };
  if (pos === 'DM') return { pace: -3, shooting: -8, passing: 2, dribbling: -3, defending: 7, physical: 4 };
  if (pos === 'CM') return { pace: 0, shooting: -2, passing: 4, dribbling: 2, defending: 0, physical: 0 };
  if (pos === 'AM') return { pace: 1, shooting: 1, passing: 4, dribbling: 5, defending: -10, physical: -6 };
  if (pos === 'RW' || pos === 'LW') return { pace: 6, shooting: 0, passing: 0, dribbling: 6, defending: -12, physical: -5 };
  return { pace: 4, shooting: 8, passing: -5, dribbling: 2, defending: -15, physical: 3 };
}

export function calcOverall(attrs: Record<AttrKey, number>, pos: PositionCode): number {
  const weights = positionWeights(pos);
  let total = 0;
  let weightSum = 0;
  for (const key of ATTR_KEYS) {
    total += attrs[key] * weights[key];
    weightSum += weights[key];
  }
  return clamp(Math.round(total / (weightSum || 1)), 35, 97);
}

export function playerOverall(player: Player): number {
  return calcOverall(player.attrs, player.position);
}

const RELATED_FIT: Partial<Record<PositionCode, Partial<Record<PositionCode, number>>>> = {
  RB: { RWB: 0.92, CB: 0.8, LB: 0.72, RW: 0.8 },
  LB: { LWB: 0.92, CB: 0.8, RB: 0.72, LW: 0.8 },
  RWB: { RB: 0.94, RW: 0.86, CB: 0.76 },
  LWB: { LB: 0.94, LW: 0.86, CB: 0.76 },
  CB: { DM: 0.82, RB: 0.76, LB: 0.76, RWB: 0.72, LWB: 0.72 },
  DM: { CM: 0.92, CB: 0.84, AM: 0.84 },
  CM: { DM: 0.92, AM: 0.9, RW: 0.78, LW: 0.78 },
  AM: { CM: 0.9, RW: 0.88, LW: 0.88, ST: 0.84 },
  RW: { LW: 0.92, AM: 0.88, RWB: 0.8, ST: 0.8 },
  LW: { RW: 0.92, AM: 0.88, LWB: 0.8, ST: 0.8 },
  ST: { AM: 0.82, RW: 0.8, LW: 0.8 },
  GK: {},
};

export function roleFit(player: Player, slotPos: PositionCode): number {
  if (player.position === slotPos) return 1;
  if (player.altPositions.includes(slotPos)) return 0.95;
  if (player.position === 'GK' || slotPos === 'GK') return 0.45;
  return RELATED_FIT[player.position]?.[slotPos] ?? 0.62;
}

export function fitLabel(fit: number): string {
  if (fit >= 0.99) return 'Natural';
  if (fit >= 0.9) return 'Comfortable';
  if (fit >= 0.8) return 'Adapted';
  return 'Out of position';
}

export function marketValue(player: Player): number {
  const ovr = playerOverall(player);
  const base = Math.pow(Math.max(0, ovr - 48), 2.85) * 820;
  let ageFactor = 1;
  if (player.age <= 21) ageFactor = 1.24 + (player.potential - ovr) * 0.014;
  else if (player.age <= 25) ageFactor = 1.12;
  else if (player.age <= 29) ageFactor = 1;
  else if (player.age <= 32) ageFactor = 0.62;
  else ageFactor = 0.35;
  return Math.max(25000, roundTo(base * ageFactor, 25000));
}

export function playerWage(player: Player): number {
  const ovr = playerOverall(player);
  return Math.max(1000, roundTo(Math.pow(Math.max(0, ovr - 45), 2.05) * 26, 500));
}

export function wageDemand(player: Player): number {
  return Math.max(1000, roundTo(Math.pow(Math.max(0, playerOverall(player) - 45), 2.05) * 26 * 1.08, 500));
}

export function makePlayer(opts: {
  id: string;
  name: string;
  number: number;
  position: PositionCode;
  targetOverall: number;
  age: number;
  teamId: string | null;
  leagueId: LeagueId;
  rng: RNG;
  nationality?: string;
  contractYears?: number;
  potentialBoost?: number;
  isAcademy?: boolean;
  wageOverride?: number;
}): Player {
  const { id, name, number, position, targetOverall, age, teamId, leagueId, rng } = opts;
  const weights = positionWeights(position);
  const biases = positionBiases(position);
  const weightedBias = ATTR_KEYS.reduce((sum, key) => sum + weights[key] * biases[key], 0);
  const base = targetOverall - weightedBias;
  const attrs = {} as Record<AttrKey, number>;
  for (const key of ATTR_KEYS) {
    const noise = (rng() + rng() + rng() - 1.5) * 4.2;
    attrs[key] = clamp(Math.round(base + biases[key] + noise), 30, 96);
  }
  const ovr = calcOverall(attrs, position);
  const ageBonus = Math.max(0, 24 - age) * 1.5;
  const potential = clamp(Math.round(ovr + ageBonus + rng() * 5 + (opts.potentialBoost ?? 0)), ovr, 95);
  const footRoll = rng();
  const foot: Player['foot'] = footRoll < 0.2 ? 'Left' : footRoll > 0.94 ? 'Both' : 'Right';
  const altCandidates = (ALT_POSITIONS[position] ?? []).filter(() => rng() < 0.45);
  const player: Player = {
    id,
    name,
    number,
    position,
    altPositions: altCandidates,
    age,
    nationality: opts.nationality ?? pickOne(rng, NATIONALITIES),
    foot,
    attrs,
    potential,
    morale: randInt(rng, 60, 86),
    form: Number((6.1 + rng() * 0.9).toFixed(1)),
    fitness: 100,
    contractYears: opts.contractYears ?? randInt(rng, 1, 4),
    wage: 0,
    teamId,
    leagueId,
    trait: rng() < 0.38 ? pickOne(rng, TRAITS) : undefined,
    isAcademy: opts.isAcademy,
  };
  player.wage = opts.wageOverride ?? playerWage(player);
  return player;
}

export function makeName(rng: RNG, gender: 'men' | 'women', used: Set<string>): string {
  const firstPool = gender === 'men' ? MEN_FIRST_NAMES : WOMEN_FIRST_NAMES;
  const lastPool = LAST_NAMES;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const first = pickOne(rng, firstPool);
    const last = pickOne(rng, lastPool);
    const name = `${first} ${last}`;
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
  }
  const fallback = `${pickOne(rng, firstPool)} ${pickOne(rng, lastPool)} ${used.size}`;
  used.add(fallback);
  return fallback;
}

export function generateSquad(
  clubId: string,
  leagueId: LeagueId,
  strength: number,
  rng: RNG,
  used: Set<string>,
  idPrefix: string,
): Player[] {
  const teamId = `${clubId}__${leagueId}`;
  const seeds = squadsForNewCareer()[clubId] ?? [];
  const players: Player[] = [];
  SQUAD_TEMPLATE.forEach((entry, index) => {
    const seed = seeds[index];
    const age = seed ? seed.age : rng() < 0.16 ? randInt(rng, 18, 20) : rng() < 0.12 ? randInt(rng, 32, 34) : randInt(rng, 21, 30);
    // Real players keep the same rating in every save: squad strength plus the depth-chart delta.
    // Generated names are only a fallback for a club without a real squad.
    const target = seed
      ? clamp(Math.round(strength + entry.delta), 52, 93)
      : clamp(Math.round(strength + entry.delta + (rng() * 4 - 2)), 52, 90);
    if (seed) used.add(seed.name);
    const player = makePlayer({
      id: `${idPrefix}-${index + 1}`,
      name: seed ? seed.name : makeName(rng, leagueId === 'women' ? 'women' : 'men', used),
      number: seed ? seed.number : entry.number,
      position: entry.pos,
      targetOverall: target,
      age,
      teamId,
      leagueId,
      rng,
      nationality: seed?.nationality,
      contractYears: [3, 2, 3, 1, 4][randInt(rng, 0, 4)],
    });
    players.push(player);
  });
  return players;
}

export function regionName(rng: RNG, region: ScoutRegion): string {
  return pickOne(rng, region.nationalities);
}

export function randomUnusedNumber(usedNumbers: Set<number>): number {
  for (let n = 2; n <= 45; n += 1) {
    if (!usedNumbers.has(n)) return n;
  }
  return 46 + usedNumbers.size;
}

export function generateProspect(opts: {
  id: string;
  position: PositionCode;
  age: number;
  baseOverall: number;
  potential: number;
  leagueId: LeagueId;
  region: ScoutRegion;
  usedNames: Set<string>;
  rng: RNG;
  number: number;
  scoutRating: number;
}): Player {
  const { rng } = opts;
  const gender = opts.leagueId === 'women' ? 'women' : 'men';
  const player = makePlayer({
    id: opts.id,
    name: makeName(rng, gender, opts.usedNames),
    number: opts.number,
    position: opts.position,
    targetOverall: opts.baseOverall,
    age: opts.age,
    teamId: null,
    leagueId: opts.leagueId,
    rng,
    nationality: regionName(rng, opts.region),
    contractYears: 2,
    potentialBoost: Math.max(0, opts.potential - opts.baseOverall - Math.max(0, 24 - opts.age) * 1.5),
    wageOverride: roundTo(Math.pow(Math.max(0, opts.baseOverall - 47), 2.03) * 25, 500),
  });
  player.potential = clamp(Math.max(opts.potential, calcOverall(player.attrs, player.position)), 60, 95);
  player.morale = 82;
  player.scoutRating = opts.scoutRating;
  player.scoutNote = scoutVerdict(rng, player);
  return player;
}

export function scoutVerdict(rng: RNG, player: Player): string {
  const gap = player.potential - calcOverall(player.attrs, player.position);
  const options =
    gap >= 10
      ? [
          'Raw now, but the ceiling is very high. Give this one time and games.',
          'A project with star potential. Needs a season of development.',
          'Big long-term upside. Sign now before the price climbs.',
        ]
      : gap >= 5
        ? [
            'Close to first-team level and still improving. A smart squad addition.',
            'Ready for rotation minutes today with room to grow.',
            'Good floor, good ceiling. Fits a high-tempo system.',
          ]
        : [
            'Ready to compete for a starting shirt right away.',
            'First-team quality now. Low risk, steady output.',
            'Can do a job this week. Brings energy and clear habits.',
          ];
  return pickOne(rng, options);
}

export function clubForTeamId(teamId: string) {
  const clubId = teamId.split('__')[0];
  return CLUB_MAP[clubId];
}

/** Labels for teams that are not clubs: national teams ("intl:<nationId>") and Shuffle Draft sides. */
const EXTRA_TEAMS: Record<string, { name: string; short: string }> = {};

export function registerTeamLabels(entries: Record<string, { name: string; short: string }>): void {
  for (const [id, label] of Object.entries(entries)) {
    EXTRA_TEAMS[id] = { name: label.name, short: label.short };
  }
}

export function teamName(teamId: string): string {
  const nation = nationTeamName(teamId);
  if (nation) return nation;
  const extra = EXTRA_TEAMS[teamId];
  if (extra) return extra.name;
  const [clubId, leagueId] = teamId.split('__');
  const club = CLUB_MAP[clubId];
  if (!club) return teamId;
  return `${club.name}${leagueId === 'women' ? LEAGUES.women.teamSuffix : ''}`;
}

export function teamShortName(teamId: string): string {
  const nation = nationTeamName(teamId);
  if (nation) return nation;
  const extra = EXTRA_TEAMS[teamId];
  if (extra) return extra.short;
  const [clubId] = teamId.split('__');
  const club = CLUB_MAP[clubId];
  if (!club) return teamId;
  return club.shortName;
}
