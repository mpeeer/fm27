/* Golden Goal 27 — shared configuration: world geometry, clubs and match rules. */
import { CLUBS, TEAM_BY_ID, LEAGUES, LEAGUE_IDS, leagueTeams, assetUrl } from './clubs.js';

/* Clubs: the real Premier League and Women's Super League clubs live in js/clubs.js.
   TEAMS keeps every club of both leagues so lookups by id work everywhere. */
export const TEAMS = CLUBS;
export { TEAM_BY_ID, LEAGUES, LEAGUE_IDS, leagueTeams, assetUrl };

export const WORLD = { w: 1400, h: 940 };

/* Full-size pitch proportions (105m x 68m), in world pixels. 1 metre ≈ 11.5 px. */
export const PITCH = {
  x0: 92, x1: 1308, y0: 96, y1: 876,
  cx: 700, cy: 486, w: 1216, h: 780,
  boxDepth: 189, boxHalf: 231,   // penalty area: 16.5m deep, 40.3m wide
  sixDepth: 63, sixHalf: 105,    // goal area: 5.5m deep, 18.3m wide
  spot: 126,                     // penalty spot: 11m
  circle: 105,                   // centre circle / 9.15m clearance
};

export const GOAL = { half: 42, depth: 34, postR: 4.5, height: 34 }; // 7.32m wide, 2.44m high
export const BALL = { r: 7.5 };
export const PLAYER = { r: 11.5 };

export const ROLES = ['GK', 'LB', 'LCB', 'RCB', 'RB', 'LM', 'LCM', 'RCM', 'RM', 'LST', 'RST'];
export const NUMBERS = {
  GK: 1, LB: 3, LCB: 5, RCB: 4, RB: 2,
  LM: 11, LCM: 8, RCM: 6, RM: 7, LST: 9, RST: 10,
};
export const ROLE_GROUP = {
  GK: 'GK', LB: 'DEF', LCB: 'DEF', RCB: 'DEF', RB: 'DEF',
  LM: 'MID', LCM: 'MID', RCM: 'MID', RM: 'MID', LST: 'FWD', RST: 'FWD',
};

/* [t, l]: t runs from own goal line (0) to opponent goal line (1);
   l is the lateral position, mirrored so every left-sided role is on the
   player's left foot side. */
export const FORMATION = {
  GK: [0.035, 0.0],
  LB: [0.20, -0.72], LCB: [0.155, -0.24], RCB: [0.155, 0.24], RB: [0.20, 0.72],
  LM: [0.44, -0.70], LCM: [0.37, -0.19], RCM: [0.37, 0.19], RM: [0.44, 0.70],
  LST: [0.60, -0.13], RST: [0.60, 0.13],
};

export const DEFAULT_STYLE = { tempo: 0.5, direct: 0.45, press: 0.55, width: 0.58, line: 0.5 };

/* The difficulty applies to the opponent. The player's AI team-mates always
   use the "normal" profile so the squad feels consistent. */
export const DIFFICULTY = {
  easy: {
    id: 'easy', label: 'Rookie', blurb: 'Slower reactions and looser marking.',
    speed: 0.93, reaction: 0.42, tackle: 0.38, passError: 26, shotError: 58, gk: 0.72, shootRate: 0.42,
  },
  normal: {
    id: 'normal', label: 'Pro', blurb: 'Balanced football with sharp pressing.',
    speed: 0.98, reaction: 0.28, tackle: 0.6, passError: 13, shotError: 40, gk: 0.86, shootRate: 0.56,
  },
  hard: {
    id: 'hard', label: 'Legend', blurb: 'Quick, compact and clinical.',
    speed: 1.02, reaction: 0.17, tackle: 0.78, passError: 8, shotError: 26, gk: 0.95, shootRate: 0.68,
  },
};

export const HALF_OPTIONS = [
  { id: 'short', label: '3:00', seconds: 180, hint: 'Quick match' },
  { id: 'normal', label: '4:30', seconds: 270, hint: 'Standard match' },
  { id: 'long', label: '6:00', seconds: 360, hint: 'Full match' },
];

export const STEP = 1 / 60;

/* Pace and feel tuning. The pitch is 11.58 px per metre, so these values map to a
   realistic football pace: outfielders run at about 9-11 m/s with a short
   build-up to sprint, passes roll at 15-35 m/s and shots at 33-56 m/s.
   Lower them to slow the whole match further. */
export const TUNE = {
  outSpeed: 108,
  gkSpeed: 138,
  sprintMul: 1.18,
  sprintRamp: 0.8,       // seconds to build from a jog to full sprint speed
  accel: 4.2,            // how fast a player reaches a new velocity (lower = heavier)
  turnRate: 6.2,         // how fast a player turns to face a new direction
  turnDrag: 0.5,         // speed lost when turning sharply at speed
  stopRate: 5.0,         // how fast a player slows down with no input
  recoverMul: 0.68,      // speed and grip multiplier while recovering after a fall
  ballCarryMul: 0.86,
  burstSpeed: 150,
  slideSpeed: 130,
  passSpeed: 400,
  shotSpeed: 520,
  gravity: 520,
  windupMin: 0.18,       // shot wind-up at low power (seconds)
  windupMax: 0.38,       // shot wind-up at full power (seconds)
  settleMin: 0.14,       // time to settle a clean first touch before the next kick
  heavyTouch: 0.37,      // first-touch score above this is a heavy touch (lower = more heavy touches)
  heavyPressure: 0.62,   // first-touch score added by a close opponent
  heavyPace: 0.6,        // first-touch score added by a fast pass
  heavyAwkward: 0.4,     // first-touch score added by receiving the ball from behind
  heavyScrappy: 0.08,    // first-touch score added when the pass was not clean
  heavyMinSpeed: 90,     // a first touch slower than this (px/s) is never heavy
  pokeChance: 0.42,      // chance a defender in front pokes an open sprint touch away
  pokeChanceSide: 0.2,   // chance for a defender beside or behind the ball
  runTriggerTime: 2.2,   // how long a manual team-mate run lasts (seconds)
  magnus: 46,            // side-spin curve on a ball in the air (px/s^2 at spin 1)
  spinDecay: 0.55,       // spin lost per second in the air
  playerR: PLAYER.r,
};
