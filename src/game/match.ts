import {
  ALL_CLUBS,
  CLUB_MAP,
  FORMATION_IDS,
  FORMATION_MAP,
  FORMATIONS,
  HALF_TIME_TALKS,
  PRE_MATCH_TALKS,
  groupForPosition,
} from './data';
import { clamp } from './format';
import {
  calcOverall,
  pickOne,
  playerOverall,
  roleFit,
  teamName,
  teamShortName,
  type RNG,
} from './player';
import type {
  Career,
  Fixture,
  FormationId,
  LiveMatch,
  MatchContribution,
  MatchReport,
  MatchResult,
  Mentality,
  PassingStyle,
  Player,
  PlayerRating,
  PositionCode,
  Side,
  TeamStats,
} from './types';

export interface ProfileInput {
  mentality: Mentality;
  pressing: number;
  tempo: number;
  width: number;
  passing: PassingStyle;
  familiarity: number;
}

export interface TeamProfile {
  teamId: string;
  playerIds: string[];
  formationId: FormationId;
  tactic: ProfileInput;
  att: number;
  mid: number;
  def: number;
  overall: number;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function average(values: number[], fallback = 62): number {
  if (values.length === 0) return fallback;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function teamPlayers(career: Career, teamId: string): Player[] {
  return Object.values(career.players).filter((p) => p.teamId === teamId);
}

export function autoPickLineup(players: Player[], formationId: FormationId): Record<string, string> {
  const formation = FORMATION_MAP[formationId] ?? FORMATIONS[0];
  const used = new Set<string>();
  const result: Record<string, string> = {};
  for (const slot of formation.slots) {
    let best: Player | null = null;
    let bestScore = -Infinity;
    for (const p of players) {
      if (used.has(p.id)) continue;
      const score = playerOverall(p) * roleFit(p, slot.position) + (p.form - 6.2) * 0.4 + (p.morale - 70) * 0.02;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (best) {
      result[slot.id] = best.id;
      used.add(best.id);
    }
  }
  return result;
}

export function computeProfile(
  players: Player[],
  formationId: FormationId,
  lineup: Record<string, string>,
  tactic: ProfileInput,
): { att: number; mid: number; def: number; overall: number; playerIds: string[] } {
  const formation = FORMATION_MAP[formationId] ?? FORMATIONS[0];
  const byId = new Map(players.map((p) => [p.id, p]));
  const assignment: { slotPos: PositionCode; player: Player }[] = [];
  const playerIds: string[] = [];
  for (const slot of formation.slots) {
    const id = lineup[slot.id];
    const player = id ? byId.get(id) : undefined;
    if (player) {
      assignment.push({ slotPos: slot.position, player });
      playerIds.push(player.id);
    }
  }
  const eff = (a: { slotPos: PositionCode; player: Player }) =>
    clamp(calcOverall(a.player.attrs, a.player.position) * roleFit(a.player, a.slotPos), 32, 97);

  const gk = assignment.filter((a) => a.slotPos === 'GK').map(eff);
  const defs = assignment.filter((a) => ['CB', 'RB', 'LB', 'RWB', 'LWB'].includes(a.slotPos)).map(eff);
  const dm = assignment.filter((a) => a.slotPos === 'DM').map(eff);
  const centrals = assignment.filter((a) => ['DM', 'CM', 'AM'].includes(a.slotPos)).map(eff);
  const wings = assignment.filter((a) => ['RW', 'LW'].includes(a.slotPos)).map(eff);
  const strikers = assignment.filter((a) => a.slotPos === 'ST').map(eff);
  const fullbacks = assignment.filter((a) => ['RB', 'LB', 'RWB', 'LWB'].includes(a.slotPos)).map(eff);
  const allOutfield = assignment.filter((a) => a.slotPos !== 'GK').map(eff);

  const avgGk = average(gk, 60);
  const avgDef = average(defs, 60);
  const avgCentral = average(centrals, average(allOutfield, 60));
  const avgDm = average(dm, avgCentral);
  const avgWing = average(wings, strikers.length ? average(strikers, 60) : avgCentral);
  const avgSt = average(strikers, avgCentral);
  const avgFb = average(fullbacks, avgDef);

  let def = 0.28 * avgGk + 0.52 * avgDef + 0.2 * avgDm;
  let att = 0.44 * avgSt + 0.34 * avgWing + 0.22 * avgCentral;
  let mid = 0.66 * avgCentral + 0.22 * avgWing + 0.12 * avgFb;

  let attMod = 0;
  let midMod = 0;
  let defMod = 0;
  if (tactic.mentality === 'Defensive') {
    attMod -= 4;
    defMod += 5;
    midMod -= 1;
  } else if (tactic.mentality === 'Attacking') {
    attMod += 5;
    defMod -= 4;
    midMod += 1;
  }
  const press = (tactic.pressing - 50) * 0.045;
  attMod += press;
  defMod += press * 0.7;
  const tempo = (tactic.tempo - 50) * 0.045;
  attMod += tempo;
  midMod += tempo * 0.4;
  const width = (tactic.width - 50) * 0.02;
  midMod += width;
  attMod += width * 0.5;
  if (tactic.passing === 'Short') {
    midMod += 3;
    defMod += 1;
    attMod -= 1;
  } else if (tactic.passing === 'Direct') {
    attMod += 2.5;
    midMod -= 1.5;
  }
  const fam = (tactic.familiarity - 70) * 0.05;
  attMod += fam;
  midMod += fam;
  defMod += fam;

  def = round1(clamp(def + defMod, 30, 97));
  att = round1(clamp(att + attMod, 30, 97));
  mid = round1(clamp(mid + midMod, 30, 97));
  const overall = round1(0.35 * att + 0.35 * def + 0.3 * mid);
  return { att, mid, def, overall, playerIds };
}

export function getAiFormation(clubId: string): FormationId {
  const index = Math.max(0, ALL_CLUBS.findIndex((c) => c.id === clubId));
  return FORMATION_IDS[index % FORMATION_IDS.length];
}

export function aiTacticFor(clubId: string): ProfileInput {
  const index = Math.max(0, ALL_CLUBS.findIndex((c) => c.id === clubId));
  return {
    mentality: index === 0 || index === 2 ? 'Attacking' : index === 5 || index === 6 ? 'Defensive' : 'Balanced',
    pressing: 52 + (index % 3) * 3,
    tempo: 50 + (index % 4) * 3,
    width: 48 + (index % 3) * 4,
    passing: index % 3 === 0 ? 'Direct' : index % 3 === 1 ? 'Mixed' : 'Short',
    familiarity: 82,
  };
}

export function profileForTeam(career: Career, teamId: string): TeamProfile {
  const clubId = teamId.split('__')[0];
  const players = teamPlayers(career, teamId);
  const formationId = getAiFormation(clubId);
  const lineup = autoPickLineup(players, formationId);
  const tactic = aiTacticFor(clubId);
  const computed = computeProfile(players, formationId, lineup, tactic);
  return { teamId, playerIds: computed.playerIds, formationId, tactic, att: computed.att, mid: computed.mid, def: computed.def, overall: computed.overall };
}

export function userProfile(career: Career): TeamProfile {
  const players = teamPlayers(career, career.userTeamId);
  const tactic: ProfileInput = {
    mentality: career.tactics.mentality,
    pressing: career.tactics.pressing,
    tempo: career.tactics.tempo,
    width: career.tactics.width,
    passing: career.tactics.passing,
    familiarity: career.training.tacticalFamiliarity,
  };
  const computed = computeProfile(players, career.tactics.formationId, career.tactics.lineup, tactic);
  return { teamId: career.userTeamId, playerIds: computed.playerIds, formationId: career.tactics.formationId, tactic, att: computed.att, mid: computed.mid, def: computed.def, overall: computed.overall };
}

export function expectedXg(attack: number, defense: number, base: number): number {
  const ratio = clamp(attack / Math.max(40, defense), 0.55, 1.75);
  return round2(clamp(base * Math.pow(ratio, 1.75), 0.25, 3.4));
}

function poisson(lambda: number, rng: RNG): number {
  const limit = Math.exp(-lambda);
  let product = 1;
  let count = 0;
  do {
    count += 1;
    product *= rng();
  } while (product > limit && count < 30);
  return count - 1;
}

function roleWeight(pos: PositionCode, kind: 'scorer' | 'assist' | 'general'): number {
  const group = groupForPosition(pos);
  if (group === 'GK') return kind === 'general' ? 0.2 : 0.05;
  if (kind === 'assist') {
    if (pos === 'ST') return 0.12;
    if (pos === 'RW' || pos === 'LW') return 0.3;
    if (pos === 'AM') return 0.24;
    if (pos === 'CM') return 0.2;
    if (pos === 'DM') return 0.05;
    if (['RB', 'LB', 'RWB', 'LWB'].includes(pos)) return 0.1;
    return 0.03;
  }
  if (pos === 'ST') return 0.34;
  if (pos === 'RW' || pos === 'LW') return 0.55;
  if (pos === 'AM') return 0.34;
  if (pos === 'CM') return 0.15;
  if (pos === 'DM') return 0.06;
  if (['RB', 'LB', 'RWB', 'LWB'].includes(pos)) return 0.1;
  return 0.06;
}

function pickWeightedPlayer(
  ids: string[],
  players: Record<string, Player>,
  kind: 'scorer' | 'assist' | 'general',
  rng: RNG,
  excludeId?: string,
): Player | null {
  const candidates = ids
    .map((id) => players[id])
    .filter((p): p is Player => Boolean(p) && p.id !== excludeId);
  if (candidates.length === 0) return null;
  const weights = candidates.map((p) => roleWeight(p.position, kind) * (0.9 + p.form * 0.02));
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  for (let i = 0; i < candidates.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

function makeContributions(
  teamId: string,
  ids: string[],
  players: Record<string, Player>,
  goals: number,
  rng: RNG,
): { scorers: MatchContribution[]; assists: MatchContribution[] } {
  const scorers: MatchContribution[] = [];
  const assists: MatchContribution[] = [];
  for (let i = 0; i < goals; i += 1) {
    const minute = Math.floor(rng() * 90) + 1;
    const scorer = pickWeightedPlayer(ids, players, 'scorer', rng);
    if (!scorer) continue;
    scorers.push({ playerId: scorer.id, minute, teamId });
    if (rng() < 0.68) {
      const assister = pickWeightedPlayer(ids, players, 'assist', rng, scorer.id);
      if (assister) assists.push({ playerId: assister.id, minute, teamId });
    }
  }
  scorers.sort((a, b) => a.minute - b.minute);
  assists.sort((a, b) => a.minute - b.minute);
  return { scorers, assists };
}

/** Off-screen result between any two sides whose profiles and players are already known. */
export function simulateFixtureBetween(
  players: Record<string, Player>,
  fixture: Fixture,
  home: TeamProfile,
  away: TeamProfile,
  rng: RNG = Math.random,
): MatchResult {
  const xgHome = expectedXg(home.att + 2.5, away.def + 2, 1.45);
  const xgAway = expectedXg(away.att, home.def + 2, 1.15);
  const homeGoals = Math.min(7, poisson(xgHome, rng));
  const awayGoals = Math.min(7, poisson(xgAway, rng));
  const homeContrib = makeContributions(fixture.homeTeamId, home.playerIds, players, homeGoals, rng);
  const awayContrib = makeContributions(fixture.awayTeamId, away.playerIds, players, awayGoals, rng);
  return {
    fixtureId: fixture.id,
    leagueId: fixture.leagueId,
    round: fixture.round,
    homeTeamId: fixture.homeTeamId,
    awayTeamId: fixture.awayTeamId,
    homeGoals,
    awayGoals,
    scorers: [...homeContrib.scorers, ...awayContrib.scorers].sort((a, b) => a.minute - b.minute),
    assists: [...homeContrib.assists, ...awayContrib.assists].sort((a, b) => a.minute - b.minute),
  };
}

export function simulateAiFixture(career: Career, fixture: Fixture, rng: RNG = Math.random): MatchResult {
  const home = profileForTeam(career, fixture.homeTeamId);
  const away = profileForTeam(career, fixture.awayTeamId);
  return simulateFixtureBetween(career.players, fixture, home, away, rng);
}

/** Penalty shootout between two sides, weighted by overall strength. Always returns a winner. */
export function resolvePenalties(homeOverall: number, awayOverall: number, rng: RNG = Math.random): { home: number; away: number } {
  const homeChance = clamp(0.74 + (homeOverall - awayOverall) * 0.006, 0.6, 0.9);
  const awayChance = clamp(0.74 + (awayOverall - homeOverall) * 0.006, 0.6, 0.9);
  let home = 0;
  let away = 0;
  for (let i = 0; i < 5; i += 1) {
    if (rng() < homeChance) home += 1;
    if (rng() < awayChance) away += 1;
  }
  let guard = 0;
  while (home === away && guard < 15) {
    guard += 1;
    const homeScored = rng() < homeChance;
    const awayScored = rng() < awayChance;
    if (homeScored) home += 1;
    if (awayScored) away += 1;
  }
  if (home === away) home += 1;
  return { home, away };
}

function emptyStats(possession: number, passAccuracy: number): TeamStats {
  return { possession, shots: 0, onTarget: 0, xG: 0, passAccuracy, fouls: 0, corners: 0 };
}

function passingBonus(passing: PassingStyle): number {
  if (passing === 'Short') return 4;
  if (passing === 'Direct') return -4;
  return 0;
}

export type PreTalkId = 'calm' | 'believe' | 'attack';

export interface LiveMatchSetup {
  fixture: Fixture;
  userTeamId: string;
  user: TeamProfile;
  opp: TeamProfile;
  userPassing: PassingStyle;
  players: Record<string, Player>;
  preTalkId: PreTalkId;
}

export function createLiveMatch(career: Career, fixture: Fixture, preTalkId: PreTalkId): LiveMatch {
  const userSide: Side = fixture.homeTeamId === career.userTeamId ? 'home' : 'away';
  const oppTeamId = userSide === 'home' ? fixture.awayTeamId : fixture.homeTeamId;
  return createLiveMatchFor({
    fixture,
    userTeamId: career.userTeamId,
    user: userProfile(career),
    opp: profileForTeam(career, oppTeamId),
    userPassing: career.tactics.passing,
    players: career.players,
    preTalkId,
  });
}

/** Live match for any competition (clubs, national teams, Shuffle Draft) from prepared profiles. */
export function createLiveMatchFor(setup: LiveMatchSetup): LiveMatch {
  const { fixture, userTeamId, user, opp, userPassing, players, preTalkId } = setup;
  const userSide: Side = fixture.homeTeamId === userTeamId ? 'home' : 'away';
  const talk = PRE_MATCH_TALKS.find((t) => t.id === preTalkId) ?? PRE_MATCH_TALKS[1];
  const starters = user.playerIds.map((id) => players[id]).filter((p): p is Player => Boolean(p));
  const moraleBoost = (average(starters.map((p) => p.morale), 70) - 72) * 0.035;

  let uAtt = user.att + talk.att + moraleBoost;
  let uMid = user.mid + talk.att * 0.5 + moraleBoost;
  let uDef = user.def + talk.def + moraleBoost;
  let oAtt = opp.att;
  let oMid = opp.mid;
  let oDef = opp.def;

  if (userSide === 'home') {
    uAtt += 2.5;
    uMid += 1;
    uDef += 2;
  } else {
    oAtt += 2.5;
    oMid += 1;
    oDef += 2;
  }

  const homeAtt = userSide === 'home' ? uAtt : oAtt;
  const homeMid = userSide === 'home' ? uMid : oMid;
  const homeDef = userSide === 'home' ? uDef : oDef;
  const awayAtt = userSide === 'away' ? uAtt : oAtt;
  const awayMid = userSide === 'away' ? uMid : oMid;
  const awayDef = userSide === 'away' ? uDef : oDef;

  const xgHome = expectedXg(homeAtt, awayDef, 1.45);
  const xgAway = expectedXg(awayAtt, homeDef, 1.15);
  const homePassingBonus = userSide === 'home' ? passingBonus(userPassing) : passingBonus(opp.tactic.passing);
  const awayPassingBonus = userSide === 'away' ? passingBonus(userPassing) : passingBonus(opp.tactic.passing);
  const homePoss = Math.round(clamp(50 + (homeMid - awayMid) * 1.35 + homePassingBonus + 1.5, 28, 72));
  const homePass = Math.round(clamp(77 + (homeMid - 70) * 0.35 + homePassingBonus, 62, 93));
  const awayPass = Math.round(clamp(77 + (awayMid - 70) * 0.35 + awayPassingBonus, 62, 93));

  const homeLineupIds = userSide === 'home' ? user.playerIds : opp.playerIds;
  const awayLineupIds = userSide === 'away' ? user.playerIds : opp.playerIds;

  return {
    fixtureId: fixture.id,
    leagueId: fixture.leagueId,
    round: fixture.round,
    homeTeamId: fixture.homeTeamId,
    awayTeamId: fixture.awayTeamId,
    userSide,
    minute: 0,
    half: 1,
    status: 'live',
    score: { home: 0, away: 0 },
    stats: {
      home: emptyStats(homePoss, homePass),
      away: emptyStats(100 - homePoss, awayPass),
    },
    events: [],
    scorers: [],
    assists: [],
    xgPer90: { home: xgHome, away: xgAway },
    mods: { home: { att: 1, def: 1 }, away: { att: 1, def: 1 } },
    userLineupIds: user.playerIds,
    oppLineupIds: opp.playerIds,
    homeLineupIds,
    awayLineupIds,
    chanceCounter: 1,
  };
}

function lineupForSide(match: LiveMatch, side: Side): string[] {
  return side === 'home' ? match.homeLineupIds : match.awayLineupIds;
}

function teamIdForSide(match: LiveMatch, side: Side): string {
  return side === 'home' ? match.homeTeamId : match.awayTeamId;
}

function goalText(scorer: Player, assister: Player | null, teamShort: string, rng: RNG): string {
  const templates = [
    `GOAL! ${scorer.name} finds the bottom corner for ${teamShort}.`,
    `GOAL! ${scorer.name} arrives at the perfect moment to finish for ${teamShort}.`,
    `GOAL! A clinical strike from ${scorer.name}. ${teamShort} celebrate.`,
    `GOAL! ${scorer.name} beats the keeper and the net ripples for ${teamShort}.`,
  ];
  const base = pickOne(rng, templates);
  return assister ? `${base} ${assister.name} with the assist.` : `${base} A fine solo effort.`;
}

export function advanceOneMinute(match: LiveMatch, players: Record<string, Player>, rng: RNG = Math.random): LiveMatch {
  if (match.status !== 'live') return match;
  const m = structuredClone(match) as LiveMatch;
  const minute = m.minute + 1;
  m.minute = minute;
  const hs = m.stats.home;
  const as = m.stats.away;

  const possTarget = clamp(50 + (m.xgPer90.home - m.xgPer90.away) * 12, 32, 68);
  const nextPoss = clamp(hs.possession + (possTarget - hs.possession) * 0.07 + (rng() - 0.5) * 2.2, 28, 72);
  hs.possession = round1(nextPoss);
  as.possession = round1(100 - nextPoss);

  const sides: Side[] = ['home', 'away'];
  for (const side of sides) {
    const oppSide: Side = side === 'home' ? 'away' : 'home';
    const stats = m.stats[side];
    const teamId = teamIdForSide(m, side);
    const ids = lineupForSide(m, side);
    const halfFactor = m.half === 2 ? m.mods[side].att / m.mods[oppSide].def : 1;
    const pGoal = clamp((m.xgPer90[side] / 90) * halfFactor, 0, 0.09);

    const goalRoll = rng();
    if (goalRoll < pGoal) {
      const scorer = pickWeightedPlayer(ids, players, 'scorer', rng);
      if (scorer) {
        const assister = rng() < 0.7 ? pickWeightedPlayer(ids, players, 'assist', rng, scorer.id) : null;
        m.score[side] += 1;
        stats.shots += 1;
        stats.onTarget += 1;
        stats.xG = round2(stats.xG + 0.16 + rng() * 0.34);
        m.scorers.push({ playerId: scorer.id, minute, teamId });
        if (assister) m.assists.push({ playerId: assister.id, minute, teamId });
        m.events.push({
          id: `evt-${m.chanceCounter++}`,
          minute,
          side,
          type: 'goal',
          text: goalText(scorer, assister, teamShortName(teamId), rng),
          playerId: scorer.id,
          assistId: assister?.id,
          teamId,
        });
      }
      continue;
    }

    const roll = rng();
    if (roll < 0.095) {
      const shooter = pickWeightedPlayer(ids, players, 'scorer', rng);
      if (!shooter) continue;
      stats.shots += 1;
      const xgAdd = 0.035 + rng() * 0.11;
      stats.xG = round2(stats.xG + xgAdd);
      const onTarget = rng() < 0.38;
      if (onTarget) {
        stats.onTarget += 1;
        const oppIds = lineupForSide(m, oppSide);
        const keeper = oppIds.map((id) => players[id]).find((p) => p && p.position === 'GK');
        const saveLines = [
          `Smart save! ${keeper ? keeper.name : 'The keeper'} gets down to keep out ${shooter.name}.`,
          `Denied! ${shooter.name} connects cleanly, but ${keeper ? keeper.name : 'the keeper'} stands tall.`,
          `${shooter.name} tests the keeper and forces a strong save.`,
        ];
        m.events.push({
          id: `evt-${m.chanceCounter++}`,
          minute,
          side,
          type: 'save',
          text: pickOne(rng, saveLines),
          playerId: shooter.id,
          teamId,
        });
      } else {
        const missLines = [
          `${shooter.name} drags the effort wide of the far post.`,
          `${shooter.name} heads over from a promising position.`,
          `${shooter.name} curls a shot just past the upright.`,
          `A half-chance falls to ${shooter.name}, but the touch is heavy and the ball runs through.`,
          `${shooter.name} tries a shot from distance. Over the bar.`,
        ];
        m.events.push({
          id: `evt-${m.chanceCounter++}`,
          minute,
          side,
          type: 'chance',
          text: pickOne(rng, missLines),
          playerId: shooter.id,
          teamId,
        });
      }
      continue;
    }

    if (roll < 0.106) {
      const offender = pickWeightedPlayer(ids, players, 'general', rng);
      stats.fouls += 1;
      if (offender) {
        const cardLines = [
          `${offender.name} goes into the book for a late challenge.`,
          `Yellow card for ${offender.name} after stopping a quick break.`,
          `${offender.name} catches their opponent on the follow-through. The referee reaches for the card.`,
        ];
        m.events.push({
          id: `evt-${m.chanceCounter++}`,
          minute,
          side,
          type: 'card',
          text: pickOne(rng, cardLines),
          playerId: offender.id,
          teamId,
        });
      }
      continue;
    }

    if (roll < 0.132) {
      stats.corners += 1;
      const cornerLines = [
        `Corner to ${teamShortName(teamId)}. The crowd rises.`,
        `${teamShortName(teamId)} win another set piece out wide.`,
        `A deflected cross gives ${teamShortName(teamId)} a corner.`,
      ];
      m.events.push({
        id: `evt-${m.chanceCounter++}`,
        minute,
        side,
        type: 'corner',
        text: pickOne(rng, cornerLines),
        teamId,
      });
    }
  }

  if (minute === 45 && m.half === 1) {
    m.status = 'halftime';
    m.events.push({
      id: `evt-${m.chanceCounter++}`,
      minute: 45,
      side: 'neutral',
      type: 'halftime',
      text: `Half-time: ${teamShortName(m.homeTeamId)} ${m.score.home}–${m.score.away} ${teamShortName(m.awayTeamId)}.`,
    });
  } else if (minute >= 90) {
    m.minute = 90;
    m.status = 'fulltime';
    m.events.push({
      id: `evt-${m.chanceCounter++}`,
      minute: 90,
      side: 'neutral',
      type: 'fulltime',
      text: `Full-time: ${teamShortName(m.homeTeamId)} ${m.score.home}–${m.score.away} ${teamShortName(m.awayTeamId)}.`,
    });
  }
  return m;
}

export function applyHalftime(match: LiveMatch, choiceId: 'push' | 'steady' | 'shape'): LiveMatch {
  if (match.status !== 'halftime') return match;
  const m = structuredClone(match) as LiveMatch;
  const talk = HALF_TIME_TALKS.find((t) => t.id === choiceId) ?? HALF_TIME_TALKS[1];
  m.half = 2;
  m.status = 'live';
  m.mods[m.userSide] = { att: talk.att, def: talk.def };
  m.events.push({
    id: `evt-${m.chanceCounter++}`,
    minute: 45,
    side: m.userSide,
    type: 'info',
    text: `Second half under way. Instruction: ${talk.label}.`,
    teamId: teamIdForSide(m, m.userSide),
  });
  return m;
}

export function simulateToFullTime(
  match: LiveMatch,
  players: Record<string, Player>,
  halftimeChoice: 'push' | 'steady' | 'shape' = 'steady',
): LiveMatch {
  let m = match;
  let guard = 0;
  while (m.status !== 'fulltime' && guard < 130) {
    guard += 1;
    if (m.status === 'halftime') {
      m = applyHalftime(m, halftimeChoice);
    } else {
      m = advanceOneMinute(m, players);
    }
  }
  return m;
}

export function resumeSecondHalf(match: LiveMatch, choiceId: 'push' | 'steady' | 'shape'): LiveMatch {
  return applyHalftime(match, choiceId);
}

export function finishLiveMatch(match: LiveMatch, players: Record<string, Player>): { match: LiveMatch; report: MatchReport } {
  const m = structuredClone(match) as LiveMatch;
  const homePoss = Math.round(clamp(m.stats.home.possession, 28, 72));
  m.stats.home.possession = homePoss;
  m.stats.away.possession = 100 - homePoss;
  m.stats.home.xG = round2(m.stats.home.xG);
  m.stats.away.xG = round2(m.stats.away.xG);

  const userSide = m.userSide;
  const otherSide: Side = userSide === 'home' ? 'away' : 'home';
  const userTeamId = teamIdForSide(m, userSide);
  const userGoals = m.score[userSide];
  const oppGoals = m.score[otherSide];
  const win = userGoals > oppGoals;
  const draw = userGoals === oppGoals;
  const goalDiff = userGoals - oppGoals;
  const cleanSheet = oppGoals === 0;

  const goalsFor = new Map<string, number>();
  const assistsFor = new Map<string, number>();
  for (const s of m.scorers) {
    if (s.teamId === userTeamId) goalsFor.set(s.playerId, (goalsFor.get(s.playerId) ?? 0) + 1);
  }
  for (const a of m.assists) {
    if (a.teamId === userTeamId) assistsFor.set(a.playerId, (assistsFor.get(a.playerId) ?? 0) + 1);
  }

  const ratings: PlayerRating[] = [];
  for (const id of m.userLineupIds) {
    const p = players[id];
    if (!p) continue;
    const goals = goalsFor.get(id) ?? 0;
    const assists = assistsFor.get(id) ?? 0;
    const group = groupForPosition(p.position);
    let rating = 6.14 + (win ? 0.68 : draw ? 0.12 : -0.28) + clamp(goalDiff * 0.055, -0.28, 0.35);
    if (goals > 0) rating += goals * 0.95;
    if (assists > 0) rating += assists * 0.45;
    if (cleanSheet && (group === 'GK' || group === 'DEF')) rating += 0.45;
    if (group === 'GK') rating += Math.min(0.5, m.stats[otherSide].onTarget * 0.07);
    if (group === 'ATT' && goals === 0 && assists === 0) rating -= 0.12;
    rating += (Math.random() - 0.5) * 0.7;
    ratings.push({ playerId: id, rating: clamp(round1(rating), 5.2, 9.9), goals, assists });
  }
  ratings.sort((a, b) => b.rating - a.rating);
  m.ratings = ratings;
  m.motmId = ratings[0]?.playerId;

  const report: MatchReport = {
    fixtureId: m.fixtureId,
    leagueId: m.leagueId,
    round: m.round,
    homeTeamId: m.homeTeamId,
    awayTeamId: m.awayTeamId,
    homeGoals: m.score.home,
    awayGoals: m.score.away,
    userSide: m.userSide,
    stats: m.stats,
    events: m.events,
    scorers: m.scorers,
    assists: m.assists,
    ratings,
    motmId: m.motmId,
  };
  return { match: m, report };
}

export function reportToResult(report: MatchReport): MatchResult {
  return {
    fixtureId: report.fixtureId,
    leagueId: report.leagueId,
    round: report.round,
    homeTeamId: report.homeTeamId,
    awayTeamId: report.awayTeamId,
    homeGoals: report.homeGoals,
    awayGoals: report.awayGoals,
    scorers: report.scorers,
    assists: report.assists,
  };
}

export function userLineupPlayers(career: Career): (Player | null)[] {
  const formation = FORMATION_MAP[career.tactics.formationId] ?? FORMATIONS[0];
  return formation.slots.map((slot) => {
    const id = career.tactics.lineup[slot.id];
    return id ? career.players[id] ?? null : null;
  });
}

export function clubLabelForTeamId(teamId: string): string {
  const clubId = teamId.split('__')[0];
  return CLUB_MAP[clubId]?.name ?? teamName(teamId);
}

export function formationSummary(formationId: FormationId): string {
  return FORMATION_MAP[formationId]?.summary ?? '';
}

export function bestAvailableXI(career: Career, teamId: string): Player[] {
  return teamPlayers(career, teamId)
    .slice()
    .sort((a, b) => playerOverall(b) - playerOverall(a))
    .slice(0, 11);
}

export function userTeamRating(career: Career): number {
  const xi = userProfile(career).playerIds
    .map((id) => career.players[id])
    .filter((p): p is Player => Boolean(p));
  if (xi.length === 0) return 0;
  return Math.round(average(xi.map((p) => playerOverall(p))));
}

export function tacticalFamiliarityLabel(value: number): string {
  if (value >= 90) return 'Fluid';
  if (value >= 78) return 'Cohesive';
  if (value >= 65) return 'Developing';
  return 'Unfamiliar';
}

