// Arcade 2D football engine: 11 v 11 on a full-size pitch, played at 60 fps in the browser.
// Pure logic with no DOM access, so the same engine runs the live match, the "simulate rest"
// option and headless checks. Coordinates are in metres: the pitch is 105 x 68, x runs from
// the left goal line (0) to the right goal line (105), y from one touchline (0) to the other (68).
import { FORMATIONS, FORMATION_MAP, groupForPosition } from './data';
import { autoPickLineup, profileForTeam, teamPlayers } from './match';
import { teamShortName } from './player';
import { clamp } from './format';
import type {
  Career,
  Fixture,
  FormationId,
  MatchContribution,
  MatchEvent,
  MatchReport,
  PlayerRating,
  PositionCode,
  TeamStats,
} from './types';

export const PITCH_L = 105;
export const PITCH_W = 68;
export const GOAL_HALF = 3.66;
export const CENTER_Y = PITCH_W / 2;

const FRICTION = 10;
// Pass weight: the ball reaches the receiver with 4.2-7.2 m/s of pace, and a full-power driven pass leaves at up to 34 m/s.
const PASS_ARRIVE_NEAR = 4.2;
const PASS_ARRIVE_FAR = 7.2;
const PASS_MAX_SPEED = 34;
const CAPTURE_RADIUS = 1.65;
const RECEIVE_RADIUS = 2.6;
const MAX_CAPTURE_SPEED = 20;
const MAX_RECEIVE_SPEED = 34;
const MAX_SHOT_SPEED = 31;

export type ArcadeTeam = 0 | 1;
export type ArcadeRole = 'GK' | 'DEF' | 'MID' | 'FWD';
export type Difficulty = 'Amateur' | 'Semi-Pro' | 'Pro' | 'Legend';
export type HalfLength = 'short' | 'normal' | 'long';
export type ArcadeStatus = 'kickoff' | 'live' | 'goal' | 'halftime' | 'fulltime';

export const DIFFICULTIES: Difficulty[] = ['Amateur', 'Semi-Pro', 'Pro', 'Legend'];

export const DIFFICULTY_INFO: Record<Difficulty, { blurb: string; aiSpeed: number; aiSkill: number; keeper: number }> = {
  Amateur: { blurb: 'Relaxed opponents and slower reactions. Room to learn the controls.', aiSpeed: 0.88, aiSkill: 0.72, keeper: 0.86 },
  'Semi-Pro': { blurb: 'A fair test. Opponents press and pass with purpose.', aiSpeed: 0.95, aiSkill: 0.87, keeper: 0.94 },
  Pro: { blurb: 'Sharp, quick and clinical. Defend well and take your chances.', aiSpeed: 1.0, aiSkill: 1.0, keeper: 1.0 },
  Legend: { blurb: 'The hardest test. Ruthless at both ends of the pitch.', aiSpeed: 1.05, aiSkill: 1.12, keeper: 1.08 },
};

export const HALF_LENGTHS: { id: HalfLength; label: string; halfSeconds: number; blurb: string }[] = [
  { id: 'short', label: 'Short', halfSeconds: 105, blurb: 'about 3½ min' },
  { id: 'normal', label: 'Normal', halfSeconds: 150, blurb: 'about 5 min' },
  { id: 'long', label: 'Long', halfSeconds: 210, blurb: 'about 7 min' },
];

export function halfSecondsFor(id: HalfLength): number {
  return HALF_LENGTHS.find((h) => h.id === id)?.halfSeconds ?? 150;
}

export interface ArcadePlayer {
  id: string;
  name: string;
  number: number;
  team: ArcadeTeam;
  role: ArcadeRole;
  slotId: string;
  /** Home position in the canonical (attacking +x) orientation. */
  baseX: number;
  baseY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  pace: number;
  shooting: number;
  passing: number;
  dribbling: number;
  defending: number;
  physical: number;
  maxSpeed: number;
  accel: number;
  stamina: number;
  kickCooldown: number;
  tackleCooldown: number;
  thinking: number;
  gkHold: number;
  react: number;
  reacting: number;
  dirX: number;
  dirY: number;
  /** Passer who set up the current spell for this player (for assists). */
  assistFrom: string | null;
  goals: number;
  assists: number;
  saves: number;
  /** Metres left on a triggered forward run; 0 when the player is not on a run. */
  runLeft: number;
  /** Team-mate who triggered the current run. */
  runFor: string | null;
}

export interface ArcadeBall {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ownerId: string | null;
  lastTouchId: string | null;
  lastTouchTeam: ArcadeTeam | null;
  intendedFor: string | null;
  passFromId: string | null;
  passTeam: ArcadeTeam | null;
  shotBy: string | null;
  shotTeam: ArcadeTeam | null;
  onTargetPending: boolean;
  onTargetCounted: boolean;
  /** Receiver flagged offside when the pass was played; cleared on any other touch. */
  offsideId?: string | null;
}

export interface ArcadeEvent {
  minute: number;
  type: 'goal' | 'save' | 'chance' | 'info' | 'halftime' | 'fulltime' | 'corner';
  team?: ArcadeTeam;
  playerId?: string;
  assistId?: string;
  text: string;
}

export interface ArcadeTeamStats {
  shots: number;
  onTarget: number;
  xg: number;
  corners: number;
  passes: number;
  passesCompleted: number;
  saves: number;
}

export interface ArcadeGoal {
  team: ArcadeTeam;
  scorerId: string | null;
  assistId: string | null;
  minute: number;
}

export interface ArcadeInput {
  dx: number;
  dy: number;
  sprint: boolean;
  /** Edge: pass pressed. In possession it passes; out of possession it tackles. */
  pass: boolean;
  /** Held: shoot button (charges the shot when the user has the ball). */
  shootDown: boolean;
  /** Edge: shoot button released. */
  shootUp: boolean;
  /** Edge: switch player. */
  switchPlayer: boolean;
  /** Optional shot aim override from -1 (far/top corner) to 1 (near/bottom corner), used by the mouse. */
  aimY?: number;
}

export interface ArcadeState {
  players: ArcadePlayer[];
  ball: ArcadeBall;
  userTeam: ArcadeTeam;
  teamIds: [string, string];
  lineups: [string[], string[]];
  score: [number, number];
  minute: number;
  half: 1 | 2;
  status: ArcadeStatus;
  timer: number;
  events: ArcadeEvent[];
  stats: [ArcadeTeamStats, ArcadeTeamStats];
  possTime: [number, number];
  scorers: MatchContribution[];
  assists: MatchContribution[];
  controlledId: string;
  kickoffTeam: ArcadeTeam;
  firstKickoffTeam: ArcadeTeam;
  lastGoal: ArcadeGoal | null;
  charge: number;
  chargeActive: boolean;
  userAimY: number;
  halfSeconds: number;
  difficulty: Difficulty;
  rngState: number;
  autoControlled: boolean;
  fixture: Fixture;
}

function emptyTeamStats(): ArcadeTeamStats {
  return { shots: 0, onTarget: 0, xg: 0, corners: 0, passes: 0, passesCompleted: 0, saves: 0 };
}

function attackDir(team: ArcadeTeam, half: 1 | 2): 1 | -1 {
  if (team === 0) return half === 1 ? 1 : -1;
  return half === 1 ? -1 : 1;
}

// Second-last defender from the attacking team's point of view: the offside line.
function offsideLineX(s: ArcadeState, attackingTeam: ArcadeTeam): number {
  const dir = attackDir(attackingTeam, s.half);
  const defenders = s.players
    .filter((p) => p.team !== attackingTeam)
    .sort((a, b) => (dir === 1 ? b.x - a.x : a.x - b.x));
  if (defenders.length < 2) return dir === 1 ? PITCH_L : 0;
  return defenders[1].x;
}

// Furthest x an attacker may move to and stay onside: level with the ball or the second-last defender.
function onsideLimitX(s: ArcadeState, team: ArcadeTeam): number {
  const dir = attackDir(team, s.half);
  const line = offsideLineX(s, team);
  return dir === 1 ? Math.max(line, s.ball.x) - 0.35 : Math.min(line, s.ball.x) + 0.35;
}

function isOffsideTarget(s: ArcadeState, target: ArcadePlayer, passer: ArcadePlayer): boolean {
  const dir = attackDir(target.team, s.half);
  const line = offsideLineX(s, target.team);
  const inOppHalf = dir === 1 ? target.x > PITCH_L / 2 : target.x < PITCH_L / 2;
  const beyondLine = dir === 1 ? target.x > line + 0.3 : target.x < line - 0.3;
  const aheadOfBall = dir === 1 ? target.x > s.ball.x + 0.3 : target.x < s.ball.x - 0.3;
  const aheadOfPasser = dir === 1 ? target.x > passer.x + 0.1 : target.x < passer.x - 0.1;
  return inOppHalf && beyondLine && aheadOfBall && aheadOfPasser;
}

// Shared back line for the defending team: deep when the ball is near their goal, higher up as the ball moves away.
function defensiveLineFor(s: ArcadeState, team: ArcadeTeam, ballX: number): number {
  const dir = attackDir(team, s.half);
  const ownGoalX = dir === 1 ? 0 : PITCH_L;
  const progress = dir === 1 ? clamp(ballX / PITCH_L, 0, 1) : clamp(1 - ballX / PITCH_L, 0, 1);
  return ownGoalX + dir * (21 + progress * 30);
}

function callOffside(s: ArcadeState, receiver: ArcadePlayer): void {
  const b = s.ball;
  const winner = s.players
    .filter((p) => p.team !== receiver.team)
    .sort((a, c) => dist(a.x, a.y, receiver.x, receiver.y) - dist(c.x, c.y, receiver.x, receiver.y))[0];
  if (!winner) return;
  s.events.push({
    minute: clamp(Math.round(s.minute), 0, 90),
    type: 'info',
    team: receiver.team,
    playerId: receiver.id,
    text: `Offside against ${receiver.name}.`,
  });
  b.ownerId = winner.id;
  b.vx = 0;
  b.vy = 0;
  b.x = winner.x;
  b.y = winner.y;
  b.intendedFor = null;
  b.passFromId = null;
  b.passTeam = null;
  b.shotBy = null;
  b.shotTeam = null;
  b.onTargetPending = false;
  b.onTargetCounted = false;
  b.offsideId = null;
  b.lastTouchId = winner.id;
  b.lastTouchTeam = winner.team;
  winner.kickCooldown = 0;
  winner.thinking = 0.15;
  winner.assistFrom = null;
  winner.gkHold = 0;
  if (winner.team === s.userTeam) {
    if (winner.role !== 'GK') s.controlledId = winner.id;
  } else {
    autoSwitch(s);
  }
  s.charge = 0;
  s.chargeActive = false;
}

function rnd(s: ArcadeState): number {
  s.rngState = (s.rngState + 0x6d2b79f5) | 0;
  let t = s.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

function slotBase(slot: { position: PositionCode; x: number; y: number }): { x: number; y: number } {
  if (slot.position === 'GK') return { x: 4.6, y: CENTER_Y };
  const depth = 100 - slot.y; // 0 at the opponent goal line, 100 at own goal line
  const x = 3.5 + clamp(depth / 100, 0, 1) * 86;
  const y = 2.5 + (slot.x / 100) * (PITCH_W - 5);
  return { x, y };
}

function roleForSlot(position: PositionCode): ArcadeRole {
  const group = groupForPosition(position);
  return group === 'ATT' ? 'FWD' : group;
}

function buildTeam(
  career: Career,
  formationId: FormationId,
  lineup: Record<string, string>,
  team: ArcadeTeam,
): ArcadePlayer[] {
  const formation = FORMATION_MAP[formationId] ?? FORMATIONS[0];
  const out: ArcadePlayer[] = [];
  for (const slot of formation.slots) {
    const id = lineup[slot.id];
    const pl = id ? career.players[id] : undefined;
    if (!pl) continue;
    const role = roleForSlot(slot.position);
    const base = slotBase(slot);
    const a = pl.attrs;
    const maxSpeed = role === 'GK' ? 6.9 + a.pace * 0.012 : 7.15 + a.pace * 0.026;
    out.push({
      id: pl.id,
      name: pl.name,
      number: pl.number,
      team,
      role,
      slotId: slot.id,
      baseX: base.x,
      baseY: base.y,
      x: base.x,
      y: base.y,
      vx: 0,
      vy: 0,
      pace: a.pace,
      shooting: a.shooting,
      passing: a.passing,
      dribbling: a.dribbling,
      defending: a.defending,
      physical: a.physical,
      maxSpeed,
      accel: 26 + a.physical * 0.16,
      stamina: 1,
      kickCooldown: 0,
      tackleCooldown: 0,
      thinking: 0.2,
      gkHold: 0,
      react: 0,
      reacting: 0,
      dirX: team === 0 ? 1 : -1,
      dirY: 0,
      assistFrom: null,
      goals: 0,
      assists: 0,
      saves: 0,
      runLeft: 0,
      runFor: null,
    });
  }
  return out;
}

function validLineup(career: Career, formationId: FormationId, lineup: Record<string, string>, teamId: string): boolean {
  const formation = FORMATION_MAP[formationId] ?? FORMATIONS[0];
  return formation.slots.every((slot) => {
    const id = lineup[slot.id];
    return Boolean(id && career.players[id] && career.players[id].teamId === teamId);
  });
}

export interface ArcadeOptions {
  difficulty: Difficulty;
  halfSeconds: number;
  seed?: number;
}

export function createArcadeMatch(career: Career, fixture: Fixture, options: ArcadeOptions): ArcadeState {
  const userTeam: ArcadeTeam = fixture.homeTeamId === career.userTeamId ? 0 : 1;
  const oppTeamId = userTeam === 0 ? fixture.awayTeamId : fixture.homeTeamId;
  const userFormationId = career.tactics.formationId;
  const userLineup = validLineup(career, userFormationId, career.tactics.lineup, career.userTeamId)
    ? career.tactics.lineup
    : autoPickLineup(teamPlayers(career, career.userTeamId), userFormationId);
  const oppProfile = profileForTeam(career, oppTeamId);
  const oppLineup = autoPickLineup(teamPlayers(career, oppTeamId), oppProfile.formationId);

  const homePlayers =
    userTeam === 0
      ? buildTeam(career, userFormationId, userLineup, 0)
      : buildTeam(career, oppProfile.formationId, oppLineup, 0);
  const awayPlayers =
    userTeam === 1
      ? buildTeam(career, userFormationId, userLineup, 1)
      : buildTeam(career, oppProfile.formationId, oppLineup, 1);
  const players = [...homePlayers, ...awayPlayers];
  const userOutfield = players.find((p) => p.team === userTeam && p.role !== 'GK') ?? players[0];

  const state: ArcadeState = {
    players,
    ball: {
      x: PITCH_L / 2,
      y: CENTER_Y,
      vx: 0,
      vy: 0,
      ownerId: null,
      lastTouchId: null,
      lastTouchTeam: null,
      intendedFor: null,
      passFromId: null,
      passTeam: null,
      shotBy: null,
      shotTeam: null,
      onTargetPending: false,
      onTargetCounted: false,
    },
    userTeam,
    teamIds: [fixture.homeTeamId, fixture.awayTeamId],
    lineups: [homePlayers.map((p) => p.id), awayPlayers.map((p) => p.id)],
    score: [0, 0],
    minute: 0,
    half: 1,
    status: 'kickoff',
    timer: 1.3,
    events: [],
    stats: [emptyTeamStats(), emptyTeamStats()],
    possTime: [0, 0],
    scorers: [],
    assists: [],
    controlledId: userOutfield.id,
    kickoffTeam: 0,
    firstKickoffTeam: 0,
    lastGoal: null,
    charge: 0,
    chargeActive: false,
    userAimY: 0,
    halfSeconds: options.halfSeconds,
    difficulty: options.difficulty,
    rngState: (options.seed ?? Date.now()) >>> 0,
    autoControlled: false,
    fixture,
  };
  setupKickoff(state, 0);
  return state;
}

function homePos(p: ArcadePlayer, half: 1 | 2): { x: number; y: number } {
  const dir = attackDir(p.team, half);
  return dir === 1 ? { x: p.baseX, y: p.baseY } : { x: PITCH_L - p.baseX, y: PITCH_W - p.baseY };
}

function playerById(s: ArcadeState, id: string | null): ArcadePlayer | null {
  if (!id) return null;
  return s.players.find((p) => p.id === id) ?? null;
}

function teamIdAt(s: ArcadeState, team: ArcadeTeam): string {
  return s.teamIds[team];
}

function scoreLine(s: ArcadeState): string {
  return `${teamShortName(s.teamIds[0])} ${s.score[0]}–${s.score[1]} ${teamShortName(s.teamIds[1])}`;
}

function autoSwitch(s: ArcadeState): void {
  let best: ArcadePlayer | null = null;
  let bestD = Infinity;
  for (const p of s.players) {
    if (p.team !== s.userTeam || p.role === 'GK') continue;
    const d = dist(p.x, p.y, s.ball.x, s.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (best) s.controlledId = best.id;
}

function pushOutOf(s: ArcadeState, x: number, y: number, radius: number, skipId: string | null): void {
  for (const p of s.players) {
    if (p.id === skipId) continue;
    const d = dist(p.x, p.y, x, y);
    if (d < radius) {
      const ux = d > 0.01 ? (p.x - x) / d : 0;
      const uy = d > 0.01 ? (p.y - y) / d : p.team === 0 ? 1 : -1;
      p.x = clamp(x + ux * radius, 0.5, PITCH_L - 0.5);
      p.y = clamp(y + uy * radius, 0.5, PITCH_W - 0.5);
      p.vx = 0;
      p.vy = 0;
    }
  }
}

function giveBallTo(s: ArcadeState, p: ArcadePlayer, atX: number, atY: number): void {
  const b = s.ball;
  p.x = clamp(atX, 0.6, PITCH_L - 0.6);
  p.y = clamp(atY, 0.6, PITCH_W - 0.6);
  p.vx = 0;
  p.vy = 0;
  p.kickCooldown = 0;
  p.thinking = 0.18;
  p.assistFrom = null;
  p.gkHold = 0;
  b.x = p.x;
  b.y = p.y;
  b.vx = 0;
  b.vy = 0;
  b.ownerId = p.id;
  b.intendedFor = null;
  b.passFromId = null;
  b.passTeam = null;
  b.shotBy = null;
  b.shotTeam = null;
  b.onTargetPending = false;
  b.onTargetCounted = false;
  b.lastTouchId = p.id;
  b.lastTouchTeam = p.team;
  s.charge = 0;
  s.chargeActive = false;
  if (p.team === s.userTeam) {
    if (p.role === 'GK') autoSwitch(s);
    else s.controlledId = p.id;
  } else {
    autoSwitch(s);
  }
}

function setupKickoff(s: ArcadeState, team: ArcadeTeam): void {
  s.status = 'kickoff';
  s.timer = 1.3;
  s.kickoffTeam = team;
  for (const p of s.players) {
    const home = homePos(p, s.half);
    const pd = attackDir(p.team, s.half);
    let x = home.x;
    const y = home.y;
    if (p.role !== 'GK') {
      // Every player starts in their own half.
      x = pd === 1 ? Math.min(x, PITCH_L / 2 - 2.4) : Math.max(x, PITCH_L / 2 + 2.4);
    }
    p.x = clamp(x, 1.2, PITCH_L - 1.2);
    p.y = clamp(y, 1.5, PITCH_W - 1.5);
    p.vx = 0;
    p.vy = 0;
    p.kickCooldown = 0;
    p.tackleCooldown = 0;
    p.gkHold = 0;
    p.react = 0;
    p.reacting = 0;
    p.thinking = 0.22;
    p.assistFrom = null;
    p.dirX = pd;
    p.dirY = 0;
  }
  const dir = attackDir(team, s.half);
  const kickers = s.players
    .filter((p) => p.team === team && p.role !== 'GK')
    .sort((a, b) => b.baseX - a.baseX);
  const kicker = kickers[0];
  const support = kickers[1];
  for (const p of s.players) {
    if (p.team !== team && p.role !== 'GK') {
      // Opponents must stay outside the centre circle.
      const d = dist(p.x, p.y, PITCH_L / 2, CENTER_Y);
      if (d < 9.3) {
        const ux = d > 0.01 ? (p.x - PITCH_L / 2) / d : -dir;
        const uy = d > 0.01 ? (p.y - CENTER_Y) / d : 0;
        p.x = clamp(PITCH_L / 2 + ux * 9.4, 1.5, PITCH_L - 1.5);
        p.y = clamp(CENTER_Y + uy * 9.4, 1.5, PITCH_W - 1.5);
      }
    }
  }
  if (kicker) {
    kicker.x = PITCH_L / 2 - dir * 1.5;
    kicker.y = CENTER_Y;
    kicker.dirX = dir;
    kicker.dirY = 0;
  }
  if (support) {
    support.x = PITCH_L / 2 - dir * 5.5;
    support.y = CENTER_Y + (team === 0 ? 4.5 : -4.5);
  }
  const b = s.ball;
  b.x = PITCH_L / 2;
  b.y = CENTER_Y;
  b.vx = 0;
  b.vy = 0;
  b.ownerId = kicker ? kicker.id : null;
  b.lastTouchId = kicker ? kicker.id : null;
  b.lastTouchTeam = kicker ? team : null;
  b.intendedFor = null;
  b.passFromId = null;
  b.passTeam = null;
  b.shotBy = null;
  b.shotTeam = null;
  b.onTargetPending = false;
  b.onTargetCounted = false;
  s.charge = 0;
  s.chargeActive = false;
  if (team === s.userTeam && kicker) s.controlledId = kicker.id;
  else autoSwitch(s);
}

export function startSecondHalf(s: ArcadeState): void {
  if (s.status !== 'halftime') return;
  s.half = 2;
  s.minute = 45;
  s.events.push({ minute: 45, type: 'info', text: 'Second half under way. The teams have changed ends.' });
  setupKickoff(s, (1 - s.firstKickoffTeam) as ArcadeTeam);
}

// ---------- Ball actions ----------

function kickBall(s: ArcadeState, p: ArcadePlayer, dirX: number, dirY: number, speed: number): void {
  const len = Math.hypot(dirX, dirY) || 1;
  const b = s.ball;
  b.x = p.x + (dirX / len) * 1.1;
  b.y = p.y + (dirY / len) * 1.1;
  b.vx = (dirX / len) * speed;
  b.vy = (dirY / len) * speed;
  b.ownerId = null;
  b.intendedFor = null;
  b.passFromId = null;
  b.passTeam = null;
  b.shotBy = null;
  b.shotTeam = null;
  b.onTargetPending = false;
  b.onTargetCounted = false;
  b.offsideId = null;
  b.lastTouchId = p.id;
  b.lastTouchTeam = p.team;
  p.kickCooldown = 0.34;
  p.assistFrom = null;
  p.dirX = dirX / len;
  p.dirY = dirY / len;
}

function doPass(s: ArcadeState, passer: ArcadePlayer, target: ArcadePlayer): void {
  const b = s.ball;
  // Weighted pass: aim at the spot where the receiver will be when the ball arrives, then roll the
  // ball so it reaches them with a pace that suits the distance: soft for short passes, driven for long ones.
  const userPass = passer.team === s.userTeam && !s.autoControlled;
  const passDir = attackDir(passer.team, s.half);
  const passProgress = passDir === 1 ? passer.x / PITCH_L : 1 - passer.x / PITCH_L;
  // A cross is a ball played from a wide final-third position into the penalty-area lane.
  const isCross =
    passProgress > 0.66 &&
    Math.abs(passer.y - CENTER_Y) > 16 &&
    Math.abs(target.y - CENTER_Y) < 20 &&
    (passDir === 1 ? target.x > passer.x + 6 : target.x < passer.x - 6);
  const rv = Math.hypot(target.vx, target.vy);
  // You drive the receiver yourself as soon as the ball is played, and a held direction reaches close to full pace
  // within a step, so a team-mate already running forward is led at close to full pace rather than at his current
  // speed. Every other pass leads the receiver at the speed he is running now.
  const strideLead = userPass && rv > 1.2 && (target.vx / rv) * attackDir(target.team, s.half) > 0.35;
  const leadSpeed = strideLead ? Math.max(rv, target.maxSpeed * 1.1 * (0.86 + 0.14 * target.stamina)) : rv;
  let leadX = target.x;
  let leadY = target.y;
  let d = 1;
  let arrive = PASS_ARRIVE_NEAR;
  let speed = 10;
  // Work out the lead point and the pass weight together: the ball must arrive where the receiver will be
  // at the moment it gets there, so the flight time and the lead distance are solved as a fixed point.
  const passAt = (t: number) => {
    if (rv > 1.2) {
      leadX = clamp(target.x + (target.vx / rv) * leadSpeed * t, 1.5, PITCH_L - 1.5);
      leadY = clamp(target.y + (target.vy / rv) * leadSpeed * t, 1.5, PITCH_W - 1.5);
    } else {
      leadX = target.x;
      leadY = target.y;
    }
    d = Math.hypot(leadX - b.x, leadY - b.y) || 1;
    // Short passes are rolled into the feet; long passes are driven so they still arrive with pace.
    arrive = PASS_ARRIVE_NEAR + Math.min(1, d / 28) * (PASS_ARRIVE_FAR - PASS_ARRIVE_NEAR);
    speed = clamp(Math.sqrt(arrive * arrive + 2 * FRICTION * Math.max(d, 3)), 8, PASS_MAX_SPEED);
  };
  let flight = 0.3;
  let solved = false;
  for (let i = 0; i < 6; i += 1) {
    passAt(flight);
    // Flight time of a ball that starts at `speed` and slows by FRICTION each second: d = v t - F t^2 / 2.
    const disc = speed * speed - 2 * FRICTION * d;
    solved = disc > 0;
    if (!solved) {
      // The receiver is out of reach at this lead; try a shorter one.
      flight *= 0.55;
      continue;
    }
    flight = (speed - Math.sqrt(disc)) / FRICTION;
  }
  if (!solved) {
    // A runner at full pace can be out of reach of a full-power pass: drive the ball as far up his path as full
    // power allows, so he can check back a few metres and collect it instead of leaving the pass at his old spot.
    const range = (PASS_MAX_SPEED * PASS_MAX_SPEED - PASS_ARRIVE_NEAR * PASS_ARRIVE_NEAR) / (2 * FRICTION);
    if (rv > 1.2) {
      const reach = Math.max(1.5, range - Math.hypot(target.x - b.x, target.y - b.y) - 1);
      passAt(reach / leadSpeed);
    } else {
      passAt(0.15);
    }
  }
  let aimX = leadX - b.x;
  let aimY = leadY - b.y;
  const al = Math.hypot(aimX, aimY) || 1;
  aimX /= al;
  aimY /= al;
  // The passing attribute sets the quality of the weight and the line: weaker passers misplace long balls,
  // and crosses lean even more on the passer's delivery attribute.
  const err = clamp(1 - passer.passing / 100, 0, 0.6);
  const wobble = userPass ? 0.65 : 1;
  const crossErr = isCross ? clamp(1.4 - passer.passing / 100, 0.35, 1.15) : 1;
  const angleErr = (rnd(s) - 0.5) * (0.024 + err * 0.05) * wobble * crossErr;
  const weightErr = 1 + (rnd(s) - 0.5) * (0.05 + err * 0.1) * wobble;
  const ca = Math.cos(angleErr);
  const sa = Math.sin(angleErr);
  const dirX = aimX * ca - aimY * sa;
  const dirY = aimX * sa + aimY * ca;
  // Crosses are driven with pace so they arrive at the far post rather than rolling into a defender's feet.
  const v0 = clamp(speed * weightErr * (isCross ? 1.32 : 1), isCross ? 16 : 8, PASS_MAX_SPEED);
  b.x = passer.x + dirX * 1.1;
  b.y = passer.y + dirY * 1.1;
  b.vx = dirX * v0;
  b.vy = dirY * v0;
  b.ownerId = null;
  b.intendedFor = target.id;
  b.passFromId = passer.id;
  b.passTeam = passer.team;
  b.shotBy = null;
  b.shotTeam = null;
  b.onTargetPending = false;
  b.onTargetCounted = false;
  b.offsideId = isOffsideTarget(s, target, passer) ? target.id : null;
  b.lastTouchId = passer.id;
  b.lastTouchTeam = passer.team;
  passer.kickCooldown = 0.34;
  passer.assistFrom = null;
  passer.dirX = dirX;
  passer.dirY = dirY;
  target.kickCooldown = 0;
  target.thinking = 0.12;
  s.stats[passer.team].passes += 1;
  if (userPass && target.role !== 'GK') {
    s.controlledId = target.id;
  }
}

function pickPassTarget(
  s: ArcadeState,
  passer: ArcadePlayer,
  aimX: number,
  aimY: number,
  forward: boolean,
  maxDist: number,
  strict: boolean,
  minAlign = -1,
): ArcadePlayer | null {
  const dirGoal = attackDir(passer.team, s.half);
  const al = Math.hypot(aimX, aimY) || 1;
  const nx = aimX / al;
  const ny = aimY / al;
  let best: ArcadePlayer | null = null;
  let bestScore = -Infinity;
  for (const q of s.players) {
    if (q.team !== passer.team || q.id === passer.id || q.role === 'GK') continue;
    const dx = q.x + q.vx * 0.25 - s.ball.x;
    const dy = q.y + q.vy * 0.25 - s.ball.y;
    const d = Math.hypot(dx, dy);
    if (d < 2.5 || d > maxDist) continue;
    const ux = dx / d;
    const uy = dy / d;
    const align = ux * nx + uy * ny;
    if (align < minAlign) continue;
    let score = align * 1.3;
    score += ux * dirGoal * (forward ? 0.4 : 0.18);
    let open = 30;
    for (const o of s.players) {
      if (o.team === passer.team) continue;
      const od = dist(o.x, o.y, q.x, q.y);
      if (od < open) open = od;
    }
    score += clamp(open, 0, 9) * 0.055;
    let risk = 0;
    for (const o of s.players) {
      if (o.team === passer.team) continue;
      const t = clamp(((o.x - s.ball.x) * dx + (o.y - s.ball.y) * dy) / (d * d), 0, 1);
      if (t < 0.06 || t > 0.92) continue;
      const px = s.ball.x + dx * t;
      const py = s.ball.y + dy * t;
      const od = dist(o.x, o.y, px, py);
      if (od < 2.1) risk += 2.1 - od;
    }
    score -= risk * 0.42;
    score -= d * 0.007;
    if (q.role === 'FWD') score += 0.12;
    if (q.role === 'DEF') score -= 0.12;
    // Attackers curve their runs to stay onside, so AI passers avoid an offside target.
    // A user pass can still pick a clearly offside runner if that is the best option in the held direction;
    // the flag is then raised when the pass is played.
    if (isOffsideTarget(s, q, passer)) score -= passer.team === s.userTeam && !s.autoControlled ? 1.6 : 4.5;
    if (score > bestScore) {
      bestScore = score;
      best = q;
    }
  }
  if (!best) return null;
  if (strict && bestScore < 0.05) return null;
  if (!strict && bestScore < -1.2) return null;
  return best;
}

function doShoot(s: ArcadeState, shooter: ArcadePlayer, power: number, aimed: boolean): void {
  const dirGoal = attackDir(shooter.team, s.half);
  const goalX = dirGoal === 1 ? PITCH_L : 0;
  const b = s.ball;
  const dGoal = dist(b.x, b.y, goalX, CENTER_Y);
  // Simulated rest (auto control) treats the user's side as an AI side for difficulty balance.
  const isAiOpponent = shooter.team !== s.userTeam || s.autoControlled;
  const diff = DIFFICULTY_INFO[s.difficulty];
  // Shot weight: the shooting attribute, the angle to goal and the power timing all set the error.
  // A light or green-zone power shot is placed; blasting at full power or shooting from a tight angle sprays it.
  const p = clamp(power, 0.3, 1);
  const lateral = Math.abs(b.y - CENTER_Y);
  const dxGoal = Math.max(2, Math.abs(goalX - b.x));
  const narrow = clamp(lateral / Math.max(6, dxGoal), 0, 1.5);
  const timing = clamp(1 - Math.abs(p - 0.72) / 0.36, 0, 1);
  const anglePenalty = 1 + narrow * 0.85;
  const accuracy = aimed
    ? (1.75 + p * 0.65 - shooter.shooting * 0.018 + (1 - timing) * (0.5 + narrow * 0.45)) * anglePenalty
    : (2.7 - shooter.shooting * 0.02 + narrow * 0.45) * (isAiOpponent ? 1.45 - diff.aiSkill * 0.45 : 1.1) * anglePenalty;
  const side = rnd(s) < 0.5 ? -1 : 1;
  let aimY = CENTER_Y + side * (1.7 + rnd(s) * 1.4);
  if (aimed) aimY = CENTER_Y + clamp(s.userAimY, -1, 1) * 3.0;
  aimY += (rnd(s) - 0.5) * 2 * accuracy;
  const maxOff = aimed || dGoal < 18 ? GOAL_HALF - 0.25 : GOAL_HALF + 1.0;
  aimY = CENTER_Y + clamp(aimY - CENTER_Y, -maxOff, maxOff);
  let vx = goalX - b.x;
  let vy = aimY - b.y;
  const l = Math.hypot(vx, vy) || 1;
  vx /= l;
  vy /= l;
  const speed = clamp(19.5 + p * 8.5 + timing * 1.2 + shooter.shooting * 0.03, 18, MAX_SHOT_SPEED);
  b.x = shooter.x + vx * 1.1;
  b.y = shooter.y + vy * 1.1;
  b.vx = vx * speed;
  b.vy = vy * speed;
  b.ownerId = null;
  b.intendedFor = null;
  b.passFromId = null;
  b.passTeam = null;
  b.shotBy = shooter.id;
  b.shotTeam = shooter.team;
  b.onTargetPending = Math.abs(aimY - CENTER_Y) <= GOAL_HALF;
  b.onTargetCounted = false;
  b.offsideId = null;
  b.lastTouchId = shooter.id;
  b.lastTouchTeam = shooter.team;
  shooter.kickCooldown = 0.45;
  shooter.dirX = vx;
  shooter.dirY = vy;
  s.stats[shooter.team].shots += 1;
  const angleQuality = clamp(1 - narrow * 0.62, 0.18, 1);
  s.stats[shooter.team].xg += clamp(0.9 * Math.exp(-dGoal / 8.5) * (0.35 + 0.65 * angleQuality), 0.02, 0.82);
  s.charge = 0;
  s.chargeActive = false;
}

function nearestOpponent(s: ArcadeState, p: ArcadePlayer): { p: ArcadePlayer; d: number } | null {
  let best: ArcadePlayer | null = null;
  let bestD = Infinity;
  for (const o of s.players) {
    if (o.team === p.team) continue;
    const d = dist(o.x, o.y, p.x, p.y);
    if (d < bestD) {
      bestD = d;
      best = o;
    }
  }
  return best ? { p: best, d: bestD } : null;
}

// ---------- Movement ----------

function moveDir(p: ArcadePlayer, dx: number, dy: number, dt: number, sprint: boolean, speedMul: number): void {
  const l = Math.hypot(dx, dy);
  if (l < 0.01) {
    steerVelocity(p, 0, 0, dt, false, speedMul);
    return;
  }
  const canSprint = sprint && p.stamina > 0.1;
  const sp = p.maxSpeed * speedMul * (canSprint ? 1.16 : 1) * (0.86 + 0.14 * p.stamina);
  steerVelocity(p, (dx / l) * sp, (dy / l) * sp, dt, canSprint && sp > 5, speedMul);
}

function moveTowards(p: ArcadePlayer, tx: number, ty: number, dt: number, sprint: boolean, speedMul: number, arrive = true): void {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.08) {
    steerVelocity(p, 0, 0, dt, false, speedMul);
    return;
  }
  const canSprint = sprint && p.stamina > 0.1 && d > 4;
  const sp = p.maxSpeed * speedMul * (canSprint ? 1.16 : 1) * (0.86 + 0.14 * p.stamina);
  const factor = arrive ? clamp(d / 1.8, 0.3, 1) : 1;
  steerVelocity(p, (dx / d) * sp * factor, (dy / d) * sp * factor, dt, canSprint && sp > 5, speedMul);
}

function steerVelocity(p: ArcadePlayer, dvx: number, dvy: number, dt: number, sprinting: boolean, speedMul: number): void {
  const acc = p.accel * speedMul * (0.8 + 0.2 * p.stamina) * (sprinting ? 1.15 : 1);
  let ddx = dvx - p.vx;
  let ddy = dvy - p.vy;
  const dl = Math.hypot(ddx, ddy);
  const maxDv = acc * dt;
  if (dl > maxDv && dl > 0) {
    ddx = (ddx / dl) * maxDv;
    ddy = (ddy / dl) * maxDv;
  }
  p.vx += ddx;
  p.vy += ddy;
  if (sprinting) p.stamina = Math.max(0, p.stamina - 0.055 * dt);
  else p.stamina = Math.min(1, p.stamina + 0.05 * dt);
}

// ---------- Goalkeeper ----------

function keeperDistribute(s: ArcadeState, gk: ArcadePlayer): void {
  const dir = attackDir(gk.team, s.half);
  let target = pickPassTarget(s, gk, dir, 0, true, 28, true);
  if (!target) target = pickPassTarget(s, gk, dir, 0, true, 56, false);
  if (target) doPass(s, gk, target);
  else kickBall(s, gk, dir, (rnd(s) - 0.5) * 0.5, 28);
}

function keeperStep(s: ArcadeState, gk: ArcadePlayer, dt: number): void {
  const dir = attackDir(gk.team, s.half);
  const ownLine = dir === 1 ? 0 : PITCH_L;
  const into = dir === 1 ? 1 : -1;
  const b = s.ball;
  const diff = DIFFICULTY_INFO[s.difficulty];
  const userKeeper = gk.team === s.userTeam && !s.autoControlled;
  const speedMul = userKeeper ? 1 : diff.aiSpeed;

  if (b.ownerId === gk.id) {
    gk.gkHold += dt;
    moveTowards(gk, ownLine + into * 4.2, CENTER_Y + clamp((b.y - CENTER_Y) * 0.2, -3, 3), dt, false, speedMul);
    if (gk.gkHold > 1.2) {
      gk.gkHold = 0;
      keeperDistribute(s, gk);
    }
    return;
  }
  gk.gkHold = 0;

  // Shot incoming: react after a short delay, then dive toward the predicted crossing point.
  if (!b.ownerId && b.vx * into < -4) {
    const t = (ownLine - b.x) / b.vx;
    if (t > 0 && t < 0.95) {
      const predY = b.y + b.vy * t;
      if (Math.abs(predY - CENTER_Y) <= GOAL_HALF + 1.5) {
        if (!gk.reacting) {
          gk.reacting = 1;
          gk.react = 0.15 + 0.11 / (userKeeper ? 1 : diff.keeper);
        }
        gk.react -= dt;
        if (gk.react <= 0 && t < 0.8) {
          const ty = clamp(predY, CENTER_Y - 5.6, CENTER_Y + 5.6);
          moveTowards(gk, ownLine + into * 1.1, ty, dt, true, speedMul * 1.5, false);
          return;
        }
        moveTowards(gk, ownLine + into * 1.6, CENTER_Y + clamp((b.y - CENTER_Y) * 0.15, -3, 3), dt, false, speedMul, false);
        return;
      }
    }
  }
  gk.reacting = 0;
  gk.react = 0;

  const dBall = dist(b.x, b.y, gk.x, gk.y);
  const ballSpeed = Math.hypot(b.vx, b.vy);
  const inBox = (dir === 1 ? b.x < 16.5 : b.x > PITCH_L - 16.5) && Math.abs(b.y - CENTER_Y) < 20.16;
  const ownerNow = playerById(s, b.ownerId);
  const oppDribblingIn = ownerNow !== null && ownerNow.team !== gk.team;
  if (inBox && ((!b.ownerId && dBall < 9.5 && ballSpeed < 14) || (oppDribblingIn && dBall < 6))) {
    moveTowards(gk, b.x, b.y, dt, true, speedMul, false);
    return;
  }
  const dGoal = dist(b.x, b.y, ownLine, CENTER_Y);
  const advance = clamp(1 - dGoal / 55, 0, 1) * 2.6;
  const tx = ownLine + into * (1.4 + advance);
  // Near-post positioning: the closer and wider the ball, the more the keeper shifts across to guard the near post.
  const wideBall = Math.abs(b.y - CENTER_Y) > 11;
  const closeBall = dGoal < 30;
  const nearPostBias = clamp((b.y - CENTER_Y) / 24, -1, 1);
  const ty = CENTER_Y + clamp(
    (b.y - CENTER_Y) * (0.24 + (closeBall ? 0.18 : 0.06)) + (wideBall && closeBall ? nearPostBias * 1.15 : 0),
    -5.2,
    5.2,
  );
  moveTowards(gk, tx, ty, dt, false, speedMul, false);
}

function keeperSaveCheck(s: ArcadeState, gk: ArcadePlayer): void {
  const b = s.ball;
  if (b.ownerId || gk.kickCooldown > 0) return;
  const dir = attackDir(gk.team, s.half);
  const ownLine = dir === 1 ? 0 : PITCH_L;
  const into = dir === 1 ? 1 : -1;
  if (b.vx * into >= -4) return;
  const t = (ownLine - b.x) / b.vx;
  if (t < -0.05 || t > 0.9) return;
  const predY = b.y + b.vy * Math.max(0, t);
  if (Math.abs(predY - CENTER_Y) > GOAL_HALF + 1.5) return;
  const diff = DIFFICULTY_INFO[s.difficulty];
  const keeperMul = gk.team === s.userTeam && !s.autoControlled ? 1 : diff.keeper;
  const reach = 0.95 + gk.defending * 0.006 + (keeperMul - 1) * 1.1;
  const d = dist(gk.x, gk.y, b.x, b.y);
  if (d > reach) return;
  const speed = Math.hypot(b.vx, b.vy);
  const shotTeam = b.shotTeam;
  const shooter = b.shotBy;
  // A save.
  if (shotTeam !== null && b.onTargetPending && !b.onTargetCounted) {
    s.stats[shotTeam].onTarget += 1;
    b.onTargetCounted = true;
  }
  gk.saves += 1;
  s.stats[gk.team].saves += 1;
  const shooterName = shooter ? playerById(s, shooter)?.name ?? 'the striker' : 'the striker';
  s.events.push({
    minute: clamp(Math.round(s.minute), 0, 90),
    type: 'save',
    team: gk.team,
    playerId: gk.id,
    text: `Save! ${gk.name} keeps out ${shooterName}.`,
  });
  const parry = speed > 22 && rnd(s) < 0.5;
  b.shotBy = null;
  b.shotTeam = null;
  b.onTargetPending = false;
  b.offsideId = null;
  b.lastTouchId = gk.id;
  b.lastTouchTeam = gk.team;
  if (parry) {
    b.vx = -b.vx * 0.32;
    b.vy = (rnd(s) - 0.5) * 13 + (b.y < CENTER_Y ? 2 : -2);
    gk.kickCooldown = 0.2;
  } else {
    b.ownerId = gk.id;
    b.vx = 0;
    b.vy = 0;
    b.x = gk.x;
    b.y = gk.y;
    gk.gkHold = 0;
    gk.assistFrom = null;
    autoSwitch(s);
  }
}

// ---------- User actions ----------

function tackleAttempt(s: ArcadeState, p: ArcadePlayer, skill = 1, lunge = 1): void {
  if (p.tackleCooldown > 0) return;
  const owner = playerById(s, s.ball.ownerId);
  if (!owner || owner.team === p.team) return;
  const d = dist(p.x, p.y, s.ball.x, s.ball.y);
  p.tackleCooldown = 0.55;
  if (d > 3.4) return;
  // Shielding: the carrier's body is between the ball and a defender arriving from behind.
  // The carrier rides the contact, so a tackle from behind has a much lower chance and never wins a cheap ball.
  const behind = (p.x - owner.x) * owner.dirX + (p.y - owner.y) * owner.dirY < -0.15;
  const shield = clamp(0.55 + (owner.physical - 60) * 0.006 + (owner.dribbling - 60) * 0.004, 0.4, 1.05);
  let chance = clamp((0.4 + (p.defending - owner.dribbling) * 0.012) * skill, 0.08, 0.9);
  if (behind) chance *= shield * 0.72;
  if (rnd(s) < chance) {
    takeBall(s, p, owner);
  } else if (behind) {
    // Off-balance contact absorbed: the defender bounces off the carrier's back and the carrier keeps momentum.
    p.vx -= owner.dirX * 4.2 * lunge;
    p.vy -= owner.dirY * 4.2 * lunge;
  } else {
    // Lunge past the ball. AI defenders stay on their feet (lower lunge) so they can challenge again.
    p.vx += p.dirX * 3 * lunge;
    p.vy += p.dirY * 3 * lunge;
  }
}

function doSwitch(s: ArcadeState): void {
  const owner = playerById(s, s.ball.ownerId);
  if (owner && owner.team === s.userTeam && owner.role !== 'GK') return;
  const candidates = s.players
    .filter((p) => p.team === s.userTeam && p.role !== 'GK')
    .sort((a, b) => dist(a.x, a.y, s.ball.x, s.ball.y) - dist(b.x, b.y, s.ball.x, s.ball.y));
  if (candidates.length === 0) return;
  const idx = candidates.findIndex((p) => p.id === s.controlledId);
  const next = candidates[(idx + 1) % candidates.length];
  s.controlledId = next.id;
}

function takeBall(s: ArcadeState, thief: ArcadePlayer, owner: ArcadePlayer): void {
  const b = s.ball;
  b.ownerId = thief.id;
  b.vx = 0;
  b.vy = 0;
  b.intendedFor = null;
  b.passFromId = null;
  b.passTeam = null;
  b.shotBy = null;
  b.shotTeam = null;
  b.onTargetPending = false;
  b.onTargetCounted = false;
  b.offsideId = null;
  b.lastTouchId = thief.id;
  b.lastTouchTeam = thief.team;
  thief.kickCooldown = 0;
  thief.thinking = 0.12;
  thief.assistFrom = null;
  thief.gkHold = 0;
  owner.kickCooldown = 0.4;
  owner.assistFrom = null;
  s.charge = 0;
  s.chargeActive = false;
  if (thief.team === s.userTeam) {
    if (thief.role === 'GK') autoSwitch(s);
    else s.controlledId = thief.id;
  } else {
    autoSwitch(s);
  }
}

function stealChecks(s: ArcadeState, owner: ArcadePlayer, dt: number): void {
  // Manual defending: in a played match nobody wins the ball by just standing next to the carrier.
  // The active player tackles with the pass button, and AI opponents make deliberate tackle attempts.
  // Headless simulation keeps passive steals so a simulated match still turns over possession.
  if (!s.autoControlled) return;
  const diff = DIFFICULTY_INFO[s.difficulty];
  for (const p of s.players) {
    if (p.team === owner.team) continue;
    if (p.tackleCooldown > 0) continue;
    const d = dist(p.x, p.y, s.ball.x, s.ball.y);
    if (d > 1.75) continue;
    let rate = clamp(0.42 + (p.defending - owner.dribbling) * 0.022, 0.12, 1.25);
    if (p.team !== s.userTeam || s.autoControlled) rate *= diff.aiSkill;
    // A defender arriving from behind must go through the carrier's shielding body.
    const behind = (p.x - owner.x) * owner.dirX + (p.y - owner.y) * owner.dirY < -0.15;
    if (behind) rate *= clamp(0.62 - (owner.physical - 60) * 0.005, 0.3, 0.7);
    if (rnd(s) < rate * dt) {
      takeBall(s, p, owner);
      return;
    }
  }
}

const TRIGGER_RUN_BUDGET = 13;
const TRIGGER_RUN_RANGE = 26;

// Send the best-placed team-mate on a forward run. Each run has a distance budget and ends when the
// carrier moves out of range, so runners never drift endlessly offside.
function triggerTeammateRun(s: ArcadeState, carrier: ArcadePlayer): void {
  if (s.players.some((p) => p.team === carrier.team && p.runLeft > 0)) return;
  const dir = attackDir(carrier.team, s.half);
  let best: ArcadePlayer | null = null;
  let bestScore = Infinity;
  for (const p of s.players) {
    if (p.team !== carrier.team || p.id === carrier.id || p.role === 'GK' || p.role === 'DEF') continue;
    const d = dist(p.x, p.y, carrier.x, carrier.y);
    if (d > TRIGGER_RUN_RANGE + 2) continue;
    const ahead = (p.x - carrier.x) * dir;
    const score = d - ahead * 0.35 - (p.role === 'FWD' ? 4 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = p;
    }
  }
  if (!best) return;
  best.runLeft = TRIGGER_RUN_BUDGET + clamp(best.pace * 0.025, 0, 3);
  best.runFor = carrier.id;
}

// ---------- AI ----------

function ballTeamOf(s: ArcadeState): { owner: ArcadePlayer | null; team: ArcadeTeam | null } {
  const owner = playerById(s, s.ball.ownerId);
  if (owner) return { owner, team: owner.team };
  const intended = playerById(s, s.ball.intendedFor);
  if (intended) return { owner: null, team: intended.team };
  return { owner: null, team: s.ball.lastTouchTeam };
}

function chaserFor(s: ArcadeState, team: ArcadeTeam, ballTeam: ArcadeTeam | null, bx: number, by: number): ArcadePlayer | null {
  if (ballTeam === team) return null;
  let best: ArcadePlayer | null = null;
  let bestT = Infinity;
  for (const p of s.players) {
    if (p.team !== team || p.role === 'GK') continue;
    if (!s.autoControlled && p.id === s.controlledId) continue;
    const t = dist(p.x, p.y, bx, by) / (p.maxSpeed * (0.86 + 0.14 * p.stamina));
    if (t < bestT) {
      bestT = t;
      best = p;
    }
  }
  return best;
}

function aiCarrierStep(s: ArcadeState, p: ArcadePlayer, dt: number): void {
  const dir = attackDir(p.team, s.half);
  const goalX = dir === 1 ? PITCH_L : 0;
  const b = s.ball;
  const dGoal = dist(b.x, b.y, goalX, CENTER_Y);
  const near = nearestOpponent(s, p);
  const pressure = near ? near.d : 99;
  const diff = DIFFICULTY_INFO[s.difficulty];
  const userSide = p.team === s.userTeam && !s.autoControlled;
  const skill = userSide ? 0.88 : diff.aiSkill;
  const speedMul = userSide ? 1 : diff.aiSpeed;
  const progress = dir === 1 ? b.x / PITCH_L : 1 - b.x / PITCH_L;
  p.thinking -= dt;
  if (p.thinking <= 0) {
    p.thinking = 0.16 + rnd(s) * 0.1;
    const shootRange = 10 + (p.shooting / 100) * 8;
    const angleOk = Math.abs(b.y - CENTER_Y) < 19 || dGoal < 14;
    // Shoot more readily the closer the carrier is to goal; long-range efforts stay rare.
    const shootProb = dGoal < 8 ? 0.58 : dGoal < 13 ? 0.36 : 0.18;
    if (dGoal < shootRange && angleOk && rnd(s) < shootProb * skill) {
      doShoot(s, p, 0.45 + rnd(s) * 0.55, false);
      return;
    }
    const wide = Math.abs(b.y - CENTER_Y) > 19;
    if (wide && progress > 0.72) {
      const t = pickPassTarget(s, p, dir, (CENTER_Y - b.y) * 0.03, true, 34, false);
      if (t) {
        doPass(s, p, t);
        return;
      }
    }
    const wantPass = pressure < 3.1 || rnd(s) < 0.15;
    if (wantPass) {
      const t = pickPassTarget(s, p, dir, 0, true, 46, true);
      if (t) {
        doPass(s, p, t);
        return;
      }
    }
    if (progress < 0.26 && pressure < 1.9) {
      const t = pickPassTarget(s, p, dir, 0, true, 60, false);
      if (t) doPass(s, p, t);
      else kickBall(s, p, dir, (rnd(s) - 0.5) * 0.5, 26);
      return;
    }
  }
  // Dribble toward goal and veer around the nearest defender.
  let ax = goalX - p.x;
  let ay = CENTER_Y - p.y;
  const al = Math.hypot(ax, ay) || 1;
  ax /= al;
  ay /= al;
  if (near && near.d < 6.5) {
    const ox = (near.p.x - p.x) / (near.d || 1);
    const oy = (near.p.y - p.y) / (near.d || 1);
    const ahead = ox * ax + oy * ay;
    if (ahead > 0.2) {
      const sideX = -ay;
      const sideY = ax;
      const sign = ox * sideX + oy * sideY > 0 ? -1 : 1;
      const push = 1.15 * (1 - near.d / 6.5) + 0.35;
      ax += sideX * sign * push;
      ay += sideY * sign * push;
      const l = Math.hypot(ax, ay) || 1;
      ax /= l;
      ay /= l;
    }
  }
  moveDir(p, ax, ay, dt, pressure > 2.6, speedMul);
}

function aiOffBallStep(
  s: ArcadeState,
  p: ArcadePlayer,
  dt: number,
  ballTeam: ArcadeTeam | null,
  chaserId: string | null,
  supportId: string | null,
  defLineX: number,
): void {
  const b = s.ball;
  const dir = attackDir(p.team, s.half);
  const goalX = dir === 1 ? PITCH_L : 0;
  const progress = dir === 1 ? clamp(b.x / PITCH_L, 0, 1) : clamp(1 - b.x / PITCH_L, 0, 1);
  const weHave = ballTeam === p.team;
  const diff = DIFFICULTY_INFO[s.difficulty];
  const speedMul = p.team === s.userTeam && !s.autoControlled ? 1 : diff.aiSpeed;
  const base = homePos(p, s.half);
  let tx: number;
  let ty: number;
  let sprint = false;

  if (!s.ball.ownerId && s.ball.intendedFor === p.id) {
    // Run onto the pass.
    const lead = 0.14;
    moveTowards(p, clamp(b.x + b.vx * lead, 1, PITCH_L - 1), clamp(b.y + b.vy * lead, 1, PITCH_W - 1), dt, true, speedMul, false);
    return;
  }

  // AI opponents make a deliberate tackle attempt when the ball is in range, whether they are the
  // chaser or tracking a runner. User team-mates never auto-tackle, and the controlled player must
  // tackle manually. Every AI opponent shares the same cooldown, so extra defenders do not swarm.
  const ownerNow = ballTeamOf(s).owner;
  if (!weHave && p.team !== s.userTeam && ownerNow && ownerNow.team !== p.team && p.tackleCooldown <= 0) {
    // Range is measured to the carrier and the ball: a jockey sits about 1.55 m goal-side of the
    // carrier, so the ball itself is roughly 2.3 m away. Difficulty sets how fast AI defenders
    // commit and how clean the tackle is, so a straight rush is much harder on Pro and Legend.
    const inRange = dist(p.x, p.y, ownerNow.x, ownerNow.y) < 2.15 || dist(p.x, p.y, b.x, b.y) < 2.6;
    if (inRange) {
      if (rnd(s) < 0.42 + diff.aiSkill * 0.42) {
        tackleAttempt(s, p, 0.72 + diff.aiSkill * 0.28, 0.28);
        if (s.ball.ownerId === p.id) return;
      } else {
        p.tackleCooldown = 0.3;
      }
    }
  }

  if (!weHave && p.id === chaserId) {
    const owner = ballTeamOf(s).owner;
    if (owner && !s.autoControlled) {
      // Manual defending: the chaser jockeys on the goal side of the carrier instead of diving in.
      const ownGoalX = dir === 1 ? 0 : PITCH_L;
      const gx = ownGoalX - owner.x;
      const gy = CENTER_Y - owner.y;
      const gl = Math.hypot(gx, gy) || 1;
      tx = clamp(owner.x + (gx / gl) * 1.55, 1, PITCH_L - 1);
      ty = clamp(owner.y + (gy / gl) * 1.55, 1, PITCH_W - 1);
      // Sprint to reach the jockey spot, not only when far from the carrier, so a straight rush is met.
      sprint = dist(p.x, p.y, tx, ty) > 2;
      moveTowards(p, tx, ty, dt, sprint, speedMul, false);
      return;
    }
    const lead = 0.24;
    tx = clamp(b.x + b.vx * lead, 1, PITCH_L - 1);
    ty = clamp(b.y + b.vy * lead, 1, PITCH_W - 1);
    sprint = true;
    moveTowards(p, tx, ty, dt, sprint, speedMul, false);
    return;
  }

  if (p.runLeft > 0) {
    const owner = ballTeamOf(s).owner;
    if (!weHave || !owner || owner.id !== p.runFor || dist(owner.x, owner.y, p.x, p.y) > TRIGGER_RUN_RANGE) {
      // The run ends: out of range, possession lost, or the budget is spent.
      p.runLeft = 0;
      p.runFor = null;
    } else {
      const limitX = onsideLimitX(s, p.team);
      const aheadX = p.x + dir * (p.runLeft + 1.5);
      tx = dir === 1 ? Math.min(aheadX, limitX, PITCH_L - 3) : Math.max(aheadX, limitX, 3);
      ty = clamp(base.y * 0.7 + CENTER_Y * 0.3, 4, PITCH_W - 4);
      moveTowards(p, tx, ty, dt, true, speedMul, false);
      return;
    }
  }

  if (weHave) {
    if (p.id === supportId) {
      const owner = ballTeamOf(s).owner;
      const ox = owner ? owner.x : b.x;
      const oy = owner ? owner.y : b.y;
      tx = ox - dir * 5.5;
      ty = oy + clamp((p.baseY - CENTER_Y) * 0.35, -10, 10);
    } else if (p.role === 'FWD' && progress > 0.62) {
      tx = goalX - dir * (7 + (p.number % 3) * 1.6);
      ty = CENTER_Y + clamp((p.baseY - CENTER_Y) * 0.5 + ((p.number % 3) - 1) * 2.4, -12, 12);
      sprint = progress > 0.72;
    } else {
      tx = base.x + dir * ((progress - 0.42) * 22 + (p.role === 'FWD' ? 5 : p.role === 'MID' ? 2 : 0));
      ty = base.y + (b.y - CENTER_Y) * 0.2;
    }
    // Curve the run so the attacker holds the shoulder of the last defender and stays onside.
    const limitX = onsideLimitX(s, p.team);
    tx = dir === 1 ? Math.min(tx, limitX) : Math.max(tx, limitX);
  } else {
    tx = base.x + dir * ((progress - 0.5) * 26);
    ty = base.y + (b.y - CENTER_Y) * 0.28;
    if (p.role === 'DEF') {
      // Full-backs and centre-backs hold one flat back line unless one is tracking a direct threat.
      let threat: ArcadePlayer | null = null;
      let threatD = 10.5;
      for (const o of s.players) {
        if (o.team === p.team || o.role === 'GK' || o.role === 'DEF') continue;
        // The ball carrier is always a direct threat; other attackers are threats when they are
        // goal-side of the ball. Without this, a flat back line never steps up to a dribbler.
        const goalSide = o.id === ownerNow?.id || (dir === 1 ? o.x < b.x : o.x > b.x);
        const d = dist(o.x, o.y, p.x, p.y);
        if (goalSide && d < threatD) {
          threatD = d;
          threat = o;
        }
      }
      if (threat) {
        tx = threat.x - dir * 1.9;
        ty = threat.y * 0.72 + CENTER_Y * 0.28;
        sprint = dist(p.x, p.y, tx, ty) > 2.5;
      } else {
        tx = defLineX;
        ty = base.y + (b.y - CENTER_Y) * 0.18;
      }
      const maxAdvance = dir === 1 ? PITCH_L * 0.64 : PITCH_L * 0.36;
      tx = dir === 1 ? Math.min(tx, maxAdvance) : Math.max(tx, maxAdvance);
    } else {
      sprint = progress > 0.6;
    }
  }
  tx = clamp(tx, 2.2, PITCH_L - 2.2);
  ty = clamp(ty, 2.2, PITCH_W - 2.2);
  moveTowards(p, tx, ty, dt, sprint, speedMul);
}

// ---------- Restarts and goals ----------

function attackingTeamAt(s: ArcadeState, lineX: number): ArcadeTeam {
  const d0 = attackDir(0, s.half);
  const team0AttacksRight = d0 === 1;
  return lineX === PITCH_L === team0AttacksRight ? 0 : 1;
}

function throwIn(s: ArcadeState, lineY: number): void {
  const b = s.ball;
  const award: ArcadeTeam = b.lastTouchTeam === null ? (rnd(s) < 0.5 ? 0 : 1) : ((1 - b.lastTouchTeam) as ArcadeTeam);
  const spotX = clamp(b.x, 2, PITCH_L - 2);
  const spotY = lineY <= 0 ? 0.5 : PITCH_W - 0.5;
  let taker: ArcadePlayer | null = null;
  let bestD = Infinity;
  for (const p of s.players) {
    if (p.team !== award || p.role === 'GK') continue;
    const d = dist(p.x, p.y, spotX, spotY);
    if (d < bestD) {
      bestD = d;
      taker = p;
    }
  }
  if (!taker) return;
  pushOutOf(s, spotX, lineY <= 0 ? 0 : PITCH_W, 4.2, taker.id);
  giveBallTo(s, taker, spotX, lineY <= 0 ? 1.6 : PITCH_W - 1.6);
  b.x = taker.x;
  b.y = taker.y;
}

function corner(s: ArcadeState, attTeam: ArcadeTeam, lineX: number): void {
  const b = s.ball;
  const cornerY = b.y < CENTER_Y ? 0.5 : PITCH_W - 0.5;
  const spotX = lineX === 0 ? 0.5 : PITCH_L - 0.5;
  s.stats[attTeam].corners += 1;
  s.events.push({
    minute: clamp(Math.round(s.minute), 0, 90),
    type: 'corner',
    team: attTeam,
    text: `Corner to ${teamShortName(teamIdAt(s, attTeam))}.`,
  });
  let taker: ArcadePlayer | null = null;
  let bestD = Infinity;
  for (const p of s.players) {
    if (p.team !== attTeam || p.role === 'GK') continue;
    const d = dist(p.x, p.y, spotX, cornerY);
    if (d < bestD) {
      bestD = d;
      taker = p;
    }
  }
  if (!taker) return;
  const inX = lineX === 0 ? 1.8 : PITCH_L - 1.8;
  const inY = cornerY < CENTER_Y ? 1.8 : PITCH_W - 1.8;
  pushOutOf(s, spotX, cornerY, 4.5, taker.id);
  giveBallTo(s, taker, inX, inY);
  b.x = taker.x;
  b.y = taker.y;
}

function goalKick(s: ArcadeState, defTeam: ArcadeTeam, lineX: number): void {
  const gk = s.players.find((p) => p.team === defTeam && p.role === 'GK');
  if (!gk) return;
  const into = lineX === 0 ? 1 : -1;
  giveBallTo(s, gk, lineX + into * 5.5, CENTER_Y);
  gk.gkHold = 0;
}

function scoreGoal(s: ArcadeState, scoringTeam: ArcadeTeam, lineX: number): void {
  const b = s.ball;
  b.ownerId = null;
  b.vx = 0;
  b.vy = 0;
  b.onTargetPending = false;
  b.intendedFor = null;
  s.score[scoringTeam] += 1;
  // Credit the scorer: the shooter or last attacker to touch it, otherwise the nearest attacker.
  let scorer: ArcadePlayer | null = null;
  if (b.lastTouchTeam === scoringTeam) scorer = playerById(s, b.lastTouchId);
  if (!scorer || scorer.team !== scoringTeam || scorer.role === 'GK') {
    let bestD = Infinity;
    for (const p of s.players) {
      if (p.team !== scoringTeam || p.role === 'GK') continue;
      const d = dist(p.x, p.y, lineX, CENTER_Y);
      if (d < bestD) {
        bestD = d;
        scorer = p;
      }
    }
  }
  const scorerId = scorer ? scorer.id : null;
  let assistId: string | null = null;
  if (scorer && b.passTeam === scoringTeam && b.passFromId && b.passFromId !== scorer.id && b.lastTouchId === scorer.id) {
    assistId = b.passFromId;
  } else if (scorer && scorer.assistFrom && scorer.assistFrom !== scorer.id) {
    assistId = scorer.assistFrom;
  }
  if (scorer) {
    scorer.goals += 1;
    scorer.assistFrom = null;
  }
  const assist = playerById(s, assistId);
  if (assist && assist.team === scoringTeam && assistId !== scorerId) {
    assist.assists += 1;
    s.assists.push({ playerId: assist.id, minute: clamp(Math.round(s.minute), 0, 90), teamId: teamIdAt(s, scoringTeam) });
  } else {
    assistId = null;
  }
  if (scorerId) {
    s.scorers.push({ playerId: scorerId, minute: clamp(Math.round(s.minute), 0, 90), teamId: teamIdAt(s, scoringTeam) });
  }
  const minute = clamp(Math.round(s.minute), 0, 90);
  const teamShort = teamShortName(teamIdAt(s, scoringTeam));
  if (b.shotBy && b.shotTeam === scoringTeam) {
    // A goal from a shot is always on target, even if it came off the post or a defender.
    if (!b.onTargetCounted) {
      s.stats[scoringTeam].onTarget += 1;
      b.onTargetCounted = true;
    }
  } else {
    // A tap-in, a rebound or a ball bundled over the line still counts as a shot on target.
    s.stats[scoringTeam].shots += 1;
    s.stats[scoringTeam].onTarget += 1;
    s.stats[scoringTeam].xg += 0.25;
  }
  const text = assist
    ? `GOAL! ${scorer ? scorer.name : teamShort} scores for ${teamShort}. ${assist.name} with the assist.`
    : `GOAL! ${scorer ? scorer.name : teamShort} scores for ${teamShort}.`;
  s.events.push({ minute, type: 'goal', team: scoringTeam, playerId: scorerId ?? undefined, assistId: assistId ?? undefined, text });
  s.lastGoal = { team: scoringTeam, scorerId, assistId, minute };
  s.status = 'goal';
  s.timer = 2.4;
  s.charge = 0;
  s.chargeActive = false;
  b.shotBy = null;
  b.shotTeam = null;
}

function checkBounds(s: ArcadeState): void {
  const b = s.ball;
  if (b.y < 0 || b.y > PITCH_W) {
    throwIn(s, b.y);
    return;
  }
  if (b.x >= 0 && b.x <= PITCH_L) return;
  const lineX = b.x < 0 ? 0 : PITCH_L;
  const gy = Math.abs(b.y - CENTER_Y);
  if (gy <= GOAL_HALF) {
    scoreGoal(s, attackingTeamAt(s, lineX), lineX);
    return;
  }
  if (gy <= GOAL_HALF + 0.6) {
    // Off the post: the ball bounces back into play.
    const into = lineX === 0 ? 1 : -1;
    b.x = lineX + into * 0.35;
    b.vx = Math.abs(b.vx) * 0.42 * into;
    b.vy = b.vy * 0.6 + (b.y < CENTER_Y ? 2.5 : -2.5);
    b.shotBy = null;
    b.shotTeam = null;
    b.onTargetPending = false;
    s.events.push({ minute: clamp(Math.round(s.minute), 0, 90), type: 'info', text: 'Off the post!' });
    return;
  }
  const attTeam = attackingTeamAt(s, lineX);
  const defTeam: ArcadeTeam = (1 - attTeam) as ArcadeTeam;
  if (b.lastTouchTeam === defTeam) corner(s, attTeam, lineX);
  else goalKick(s, defTeam, lineX);
}

// ---------- Main step ----------

export const EMPTY_INPUT: ArcadeInput = {
  dx: 0,
  dy: 0,
  sprint: false,
  pass: false,
  shootDown: false,
  shootUp: false,
  switchPlayer: false,
};

export function stepArcade(s: ArcadeState, dt: number, input: ArcadeInput, autoControl = false): void {
  if (dt <= 0) return;
  s.autoControlled = autoControl;
  if (s.status === 'halftime' || s.status === 'fulltime') return;
  if (s.status === 'kickoff') {
    s.timer -= dt;
    if (s.timer <= 0) s.status = 'live';
    return;
  }
  if (s.status === 'goal') {
    s.timer -= dt;
    if (s.timer <= 0 && s.lastGoal) setupKickoff(s, (1 - s.lastGoal.team) as ArcadeTeam);
    return;
  }

  s.minute += dt * (45 / s.halfSeconds);
  if (s.half === 1 && s.minute >= 45) {
    s.minute = 45;
    s.status = 'halftime';
    s.charge = 0;
    s.chargeActive = false;
    s.events.push({ minute: 45, type: 'halftime', text: `Half-time: ${scoreLine(s)}.` });
    return;
  }
  if (s.half === 2 && s.minute >= 90) {
    s.minute = 90;
    s.status = 'fulltime';
    s.charge = 0;
    s.chargeActive = false;
    s.events.push({ minute: 90, type: 'fulltime', text: `Full-time: ${scoreLine(s)}.` });
    return;
  }

  const b = s.ball;

  // Cooldowns and timers.
  for (const p of s.players) {
    if (p.kickCooldown > 0) p.kickCooldown = Math.max(0, p.kickCooldown - dt);
    if (p.tackleCooldown > 0) p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
  }

  const userP = playerById(s, s.controlledId);
  if (!userP || userP.team !== s.userTeam || userP.role === 'GK') autoSwitch(s);
  const ctrl = playerById(s, s.controlledId);
  const active = !autoControl && ctrl !== null;

  // ---- User actions ----
  let owner = playerById(s, b.ownerId);
  if (s.chargeActive && (!owner || !ctrl || owner.id !== ctrl.id || autoControl || (!input.shootDown && !input.shootUp))) {
    s.chargeActive = false;
    s.charge = 0;
  }
  if (active && ctrl) {
    // Keyboard and touch aim up/down with the movement keys; the mouse supplies its own aim from the pointer.
    const aimY = input.aimY !== undefined ? clamp(input.aimY, -1, 1) : clamp(input.dy, -1, 1);
    if (input.shootDown && owner && owner.id === ctrl.id) {
      s.chargeActive = true;
      s.charge = Math.min(1, s.charge + dt / 0.55);
      // Aim follows the pointer, stick or up/down keys live while the power bar fills.
      s.userAimY = aimY;
    }
    if (input.shootUp) {
      if (s.chargeActive && owner && owner.id === ctrl.id) {
        s.userAimY = aimY;
        doShoot(s, ctrl, 0.35 + s.charge * 0.65, true);
      }
      s.chargeActive = false;
      s.charge = 0;
    }
    if (input.pass) {
      owner = playerById(s, b.ownerId);
      if (owner && owner.id === ctrl.id) {
        const len = Math.hypot(input.dx, input.dy);
        const held = len > 0.15;
        const dirGoal = attackDir(ctrl.team, s.half);
        const ax = held ? input.dx / len : ctrl.dirX;
        const ay = held ? input.dy / len : ctrl.dirY;
        // E plays the ball the way you hold (or face): to the best team-mate in that direction, never to a man
        // well behind you. With no direction held it also tries the best man in front, then the safest ball
        // backwards. If nobody is available it knocks the ball into space that way, so E also works as a clearance.
        const target =
          pickPassTarget(s, ctrl, ax, ay, false, 46, false, -0.2) ??
          (held
            ? null
            : pickPassTarget(s, ctrl, dirGoal, 0, true, 46, false) ??
              pickPassTarget(s, ctrl, -dirGoal, 0, false, 30, false, -0.2));
        if (target) doPass(s, ctrl, target);
        else kickBall(s, ctrl, ax, ay, 16);
      } else {
        tackleAttempt(s, ctrl);
      }
    }
    if (input.switchPlayer) doSwitch(s);
    // Holding sprint with the ball triggers the best-placed team-mate to make a range-limited forward run.
    const carrierNow = playerById(s, b.ownerId);
    if (input.sprint && carrierNow && carrierNow.id === ctrl.id) triggerTeammateRun(s, ctrl);
  }

  // ---- Decide movement ----
  const bt = ballTeamOf(s);
  const ballTeam = bt.team;
  // Predicted ball point for chasers.
  const lead = 0.24;
  const bx = clamp(b.x + b.vx * lead, 1, PITCH_L - 1);
  const by = clamp(b.y + b.vy * lead, 1, PITCH_W - 1);
  const chaser0 = chaserFor(s, 0, ballTeam, bx, by);
  const chaser1 = chaserFor(s, 1, ballTeam, bx, by);
  // Support runner: nearest teammate to the ball carrier.
  let supportId: string | null = null;
  if (bt.owner) {
    let bestD = Infinity;
    for (const p of s.players) {
      if (p.team !== bt.owner.team || p.id === bt.owner.id || p.role === 'GK') continue;
      const d = dist(p.x, p.y, bt.owner.x, bt.owner.y);
      if (d < bestD) {
        bestD = d;
        supportId = p.id;
      }
    }
  }

  const userCharging = active && s.chargeActive && ctrl !== null && b.ownerId === ctrl.id;
  // Every defending team holds one flat back line per step unless a defender is tracking a direct threat.
  const defLine: [number, number] = [defensiveLineFor(s, 0, b.x), defensiveLineFor(s, 1, b.x)];
  for (const p of s.players) {
    if (p.id === s.controlledId && active && ctrl) {
      // User-controlled player.
      const len = Math.hypot(input.dx, input.dy);
      const canSprint = input.sprint && p.stamina > 0.1;
      const sp = p.maxSpeed * (canSprint ? 1.16 : 1) * (0.86 + 0.14 * p.stamina);
      if (userCharging) {
        // Plant the feet while winding up a shot, so up/down on the pad only aims.
        steerVelocity(p, 0, 0, dt, false, 1);
      } else if (len > 0.12) {
        const nx = input.dx / len;
        const ny = input.dy / len;
        steerVelocity(p, nx * sp, ny * sp, dt, canSprint && sp > 5, 1);
      } else {
        steerVelocity(p, 0, 0, dt, false, 1);
      }
    } else if (p.role === 'GK') {
      keeperStep(s, p, dt);
    } else {
      owner = playerById(s, b.ownerId);
      if (owner && owner.id === p.id) {
        aiCarrierStep(s, p, dt);
      } else {
        aiOffBallStep(s, p, dt, ballTeam, p.team === 0 ? chaser0?.id ?? null : chaser1?.id ?? null, supportId, defLine[p.team]);
      }
    }
  }

  // ---- Integrate players ----
  for (const p of s.players) {
    const pxBefore = p.x;
    const pyBefore = p.y;
    p.x = clamp(p.x + p.vx * dt, 0.2, PITCH_L - 0.2);
    p.y = clamp(p.y + p.vy * dt, 0.2, PITCH_W - 0.2);
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > 0.6) {
      p.dirX = p.vx / sp;
      p.dirY = p.vy / sp;
    }
    if (p.runLeft > 0) {
      // A triggered run spends its budget by the distance the runner covers.
      p.runLeft = Math.max(0, p.runLeft - Math.hypot(p.x - pxBefore, p.y - pyBefore));
      if (p.runLeft <= 0) p.runFor = null;
    }
  }

  // ---- Ball ----
  owner = playerById(s, b.ownerId);
  if (owner) {
    const carry = 1.15 + clamp(Math.hypot(owner.vx, owner.vy) / owner.maxSpeed, 0, 1) * 0.25;
    const tx = owner.x + owner.dirX * carry;
    const ty = owner.y + owner.dirY * carry;
    const k = Math.min(1, dt * 16);
    b.x += (tx - b.x) * k;
    b.y += (ty - b.y) * k;
    b.vx = owner.vx;
    b.vy = owner.vy;
    s.possTime[owner.team] += dt;
  } else {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > 0) {
      const drop = Math.min(speed, FRICTION * dt);
      const ns = speed - drop;
      b.vx = (b.vx / speed) * ns;
      b.vy = (b.vy / speed) * ns;
      if (ns < 0.35) {
        b.vx = 0;
        b.vy = 0;
      }
    }
    const bt2 = b.intendedFor ? playerById(s, b.intendedFor)?.team ?? b.lastTouchTeam : b.lastTouchTeam;
    if (bt2 !== null) s.possTime[bt2] += dt;
  }

  // ---- Goalkeeper saves (before the ball can cross the line) ----
  for (const p of s.players) {
    if (p.role === 'GK') keeperSaveCheck(s, p);
  }

  // ---- Captures, deflections and steals ----
  if (!b.ownerId) {
    const speed = Math.hypot(b.vx, b.vy);
    const sorted = s.players.slice().sort((a, c) => dist(a.x, a.y, b.x, b.y) - dist(c.x, c.y, b.x, b.y));
    for (const p of sorted) {
      if (p.kickCooldown > 0) continue;
      const d = dist(p.x, p.y, b.x, b.y);
      const intended = b.intendedFor === p.id;
      const radius = intended ? RECEIVE_RADIUS : p.role === 'GK' ? 1.9 : CAPTURE_RADIUS;
      if (d > radius) continue;
      if (intended) {
        if (speed > MAX_RECEIVE_SPEED) continue;
      } else if (p.role === 'GK') {
        if (speed > 27) continue;
      } else {
        if (speed > MAX_CAPTURE_SPEED) {
          if (d < 0.95 && speed > 14 && b.shotBy) {
            // A defender throws his body in front of the shot.
            b.vx = -b.vx * 0.26 + (rnd(s) - 0.5) * 4;
            b.vy = -b.vy * 0.26 + (rnd(s) - 0.5) * 6;
            b.shotBy = null;
            b.shotTeam = null;
            b.onTargetPending = false;
            b.offsideId = null;
            b.intendedFor = null;
            b.lastTouchId = p.id;
            b.lastTouchTeam = p.team;
            p.kickCooldown = 0.25;
          }
          continue;
        }
      }
      // Offside: the flagged receiver may not touch the pass. The other side gets the ball.
      if (intended && b.offsideId === p.id) {
        callOffside(s, p);
        break;
      }
      // Capture.
      const fromId = intended ? b.passFromId : null;
      const fromTeam = b.passTeam;
      p.assistFrom = fromId && fromTeam === p.team && fromId !== p.id ? fromId : null;
      if (intended && fromId && fromTeam === p.team) s.stats[p.team].passesCompleted += 1;
      // First touch: a firmly struck pass takes a moment to bring under control, so weight matters.
      if (intended && p.role !== 'GK' && speed > 8) {
        const heavy = clamp((speed - 8) / 18, 0, 1);
        p.vx *= 1 - 0.36 * heavy;
        p.vy *= 1 - 0.36 * heavy;
      }
      b.ownerId = p.id;
      b.vx = 0;
      b.vy = 0;
      b.x = p.x;
      b.y = p.y;
      b.intendedFor = null;
      b.passFromId = null;
      b.passTeam = null;
      b.shotBy = null;
      b.shotTeam = null;
      b.onTargetPending = false;
      b.onTargetCounted = false;
      b.offsideId = null;
      b.lastTouchId = p.id;
      b.lastTouchTeam = p.team;
      p.thinking = 0.16;
      p.gkHold = 0;
      if (p.team === s.userTeam) {
        if (p.role === 'GK') autoSwitch(s);
        else s.controlledId = p.id;
      } else {
        autoSwitch(s);
      }
      break;
    }
  } else {
    owner = playerById(s, b.ownerId);
    if (owner) stealChecks(s, owner, dt);
  }

  // ---- Boundaries, goals and restarts ----
  checkBounds(s);

  // ---- Keep control on the user's ball carrier ----
  if (b.ownerId) {
    const o = playerById(s, b.ownerId);
    if (o && o.team === s.userTeam && o.role !== 'GK' && o.id !== s.controlledId && !autoControl) {
      s.controlledId = o.id;
    }
  }
}

/** Run the rest of the match headlessly with AI in charge of both teams. */
export function simulateArcadeRest(s: ArcadeState): void {
  if (s.status === 'halftime') startSecondHalf(s);
  const dt = 1 / 30;
  let guard = 0;
  while (s.status !== 'fulltime' && guard < 90000) {
    guard += 1;
    if (s.status === 'halftime') {
      startSecondHalf(s);
      continue;
    }
    stepArcade(s, dt, EMPTY_INPUT, true);
  }
}

// ---------- Report ----------

export function arcadePossession(s: ArcadeState): [number, number] {
  const total = s.possTime[0] + s.possTime[1];
  if (total <= 0) return [50, 50];
  const home = Math.round(clamp((s.possTime[0] / total) * 100, 25, 75));
  return [home, 100 - home];
}

function toTeamStats(s: ArcadeState, team: ArcadeTeam, possession: number): TeamStats {
  const st = s.stats[team];
  const passAccuracy = st.passes > 0 ? clamp(Math.round((st.passesCompleted / st.passes) * 100), 40, 99) : 80;
  return {
    possession,
    shots: st.shots,
    onTarget: st.onTarget,
    xG: round2(st.xg),
    passAccuracy,
    fouls: 0,
    corners: st.corners,
  };
}

export function buildArcadeReport(s: ArcadeState): MatchReport {
  const [homePoss, awayPoss] = arcadePossession(s);
  const userTeam = s.userTeam;
  const userSide = userTeam === 0 ? 'home' : 'away';
  const oppTeam: ArcadeTeam = (1 - userTeam) as ArcadeTeam;
  const userGoals = s.score[userTeam];
  const oppGoals = s.score[oppTeam];
  const win = userGoals > oppGoals;
  const draw = userGoals === oppGoals;
  const goalDiff = userGoals - oppGoals;
  const cleanSheet = oppGoals === 0;

  const goalsFor = new Map<string, number>();
  const assistsFor = new Map<string, number>();
  for (const sc of s.scorers) {
    if (sc.teamId === teamIdAt(s, userTeam)) goalsFor.set(sc.playerId, (goalsFor.get(sc.playerId) ?? 0) + 1);
  }
  for (const a of s.assists) {
    if (a.teamId === teamIdAt(s, userTeam)) assistsFor.set(a.playerId, (assistsFor.get(a.playerId) ?? 0) + 1);
  }
  const savesBy = new Map<string, number>();
  for (const p of s.players) {
    if (p.team === userTeam) savesBy.set(p.id, p.saves);
  }

  const ratings: PlayerRating[] = [];
  for (const id of s.lineups[userTeam]) {
    const p = playerById(s, id);
    if (!p) continue;
    const goals = goalsFor.get(id) ?? 0;
    const assists = assistsFor.get(id) ?? 0;
    let rating = 6.15 + (win ? 0.68 : draw ? 0.12 : -0.28) + clamp(goalDiff * 0.055, -0.28, 0.35);
    if (goals > 0) rating += goals * 0.95;
    if (assists > 0) rating += assists * 0.45;
    if (cleanSheet && (p.role === 'GK' || p.role === 'DEF')) rating += 0.45;
    if (p.role === 'GK') rating += Math.min(0.55, (savesBy.get(id) ?? 0) * 0.14);
    if (p.role === 'FWD' && goals === 0 && assists === 0) rating -= 0.12;
    rating += (rnd(s) - 0.5) * 0.6;
    ratings.push({ playerId: id, rating: clamp(round1(rating), 5.2, 9.9), goals, assists });
  }
  ratings.sort((a, b) => b.rating - a.rating);

  const events: MatchEvent[] = s.events.map((e, i) => ({
    id: `arc-${i + 1}`,
    minute: e.minute,
    side: e.team === undefined ? 'neutral' : e.team === 0 ? 'home' : 'away',
    type: e.type,
    text: e.text,
    playerId: e.playerId,
    assistId: e.assistId,
    teamId: e.team === undefined ? undefined : teamIdAt(s, e.team),
  }));
  if (!events.some((e) => e.type === 'fulltime')) {
    events.push({ id: 'arc-ft', minute: 90, side: 'neutral', type: 'fulltime', text: `Full-time: ${scoreLine(s)}.` });
  }

  return {
    fixtureId: s.fixture.id,
    leagueId: s.fixture.leagueId,
    round: s.fixture.round,
    homeTeamId: s.teamIds[0],
    awayTeamId: s.teamIds[1],
    homeGoals: s.score[0],
    awayGoals: s.score[1],
    userSide: userSide as 'home' | 'away',
    stats: {
      home: toTeamStats(s, 0, homePoss),
      away: toTeamStats(s, 1, awayPoss),
    },
    events,
    scorers: s.scorers.slice(),
    assists: s.assists.slice(),
    ratings,
    motmId: ratings[0]?.playerId,
  };
}
