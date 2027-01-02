/* Golden Goal — shared configuration: world geometry, clubs and match rules. */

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

export const TEAMS = [
  {
    id: 'harbour', name: 'Harbour Athletic', short: 'HAR', city: 'Harbour',
    primary: '#1f6bff', secondary: '#eaf2ff', shorts: '#0f2a66', ink: '#ffffff',
    keeper: '#ffd23f', keeperInk: '#1a1402', pattern: 'sash', rating: 4.0,
    style: { tempo: 0.46, direct: 0.36, press: 0.52, width: 0.62, line: 0.52 },
    roster: ['Finn Mercer', 'Leo Tanaka', 'Marco Bell', 'Idris Cole', 'Nico Vega', 'Jonah Price', 'Adil Rahman', 'Elliot Shaw', 'Kai Bennett', 'Rui Matos', 'Danny Okafor'],
  },
  {
    id: 'camden', name: 'Camden Rovers', short: 'CAM', city: 'Camden',
    primary: '#e23a4e', secondary: '#fff1e6', shorts: '#f2f3f7', ink: '#ffffff',
    keeper: '#2ee6c5', keeperInk: '#04231d', pattern: 'stripes', rating: 4.5,
    style: { tempo: 0.66, direct: 0.6, press: 0.8, width: 0.64, line: 0.68 },
    roster: ['Tomas Kral', 'Jude Abbott', 'Rafa Soria', 'Milan Hart', 'Emre Kaya', 'Callum Doyle', 'Youssef Haddad', 'Josh Kilby', 'Andre Voss', 'Charlie Rook', 'Dele Bassey'],
  },
  {
    id: 'vale', name: 'Vale Rangers', short: 'VAL', city: 'Vale',
    primary: '#18a558', secondary: '#f2fff8', shorts: '#0d2b1b', ink: '#ffffff',
    keeper: '#ff9f1c', keeperInk: '#2a1503', pattern: 'hoops', rating: 3.5,
    style: { tempo: 0.6, direct: 0.5, press: 0.64, width: 0.5, line: 0.52 },
    roster: ['Owen Pryce', 'Kofi Mensah', 'Lars Nyberg', 'Sami Odeh', 'Toby Quinn', 'Rob Keane', 'Ismail Nor', 'Gus Lindholm', 'Ethan Pike', 'Marek Duda', 'Neil Barrow'],
  },
  {
    id: 'kingsport', name: 'Kingsport FC', short: 'KGS', city: 'Kingsport',
    primary: '#ffcf3a', secondary: '#14181f', shorts: '#14181f', ink: '#14181f',
    keeper: '#7b3fe4', keeperInk: '#ffffff', pattern: 'halves', rating: 4.0,
    style: { tempo: 0.72, direct: 0.7, press: 0.58, width: 0.7, line: 0.58 },
    roster: ['Abel Ortiz', 'Darius Wynn', 'Jonas Feld', 'Kenji Mori', 'Paul Achebe', 'Matt Lowry', 'Otis Grant', 'Stefan Vukic', 'Jamie Corbin', 'Ibrahim Toure', 'Leon Ashby'],
  },
  {
    id: 'rivermouth', name: 'Rivermouth City', short: 'RIV', city: 'Rivermouth',
    primary: '#63cdf7', secondary: '#0f2a52', shorts: '#0f2a52', ink: '#0b1a33',
    keeper: '#ffd23f', keeperInk: '#1a1402', pattern: 'sash', rating: 3.5,
    style: { tempo: 0.42, direct: 0.36, press: 0.46, width: 0.62, line: 0.46 },
    roster: ['Callum Reid', 'Mateo Silva', 'Ari Bauer', 'Femi Adeyemi', 'Luca Moretti', 'Dan Whitlock', 'Noah Penn', 'Yannick Ebou', 'Sean Callaghan', 'Rico Santos', 'Billy Vane'],
  },
  {
    id: 'northgate', name: 'Northgate United', short: 'NOR', city: 'Northgate',
    primary: '#f4f5f8', secondary: '#1a1f28', shorts: '#1a1f28', ink: '#141a22',
    keeper: '#ff6b4a', keeperInk: '#ffffff', pattern: 'stripes', rating: 3.5,
    style: { tempo: 0.36, direct: 0.34, press: 0.42, width: 0.48, line: 0.38 },
    roster: ['Hugo Lind', 'Petr Novak', 'Zane Carter', 'Musa Diallo', 'Theo Marsh', 'Aaron Holt', 'Kazu Ito', 'Rory MacLeod', 'Sami Nasser', 'Joel Amankwah', 'Pat Dolan'],
  },
  {
    id: 'estrella', name: 'Estrella CF', short: 'EST', city: 'Estrella',
    primary: '#7b3fe4', secondary: '#ffd23f', shorts: '#2a1660', ink: '#ffffff',
    keeper: '#2ee6c5', keeperInk: '#04231d', pattern: 'halves', rating: 4.5,
    style: { tempo: 0.52, direct: 0.44, press: 0.64, width: 0.66, line: 0.56 },
    roster: ['Iker Solano', 'Bruno Tavares', 'Yuri Koval', 'Denis Marchetti', 'Rafa Quintero', 'Nico Arellano', 'Pablo Serra', 'Diego Mendez', 'Toni Vidal', 'Matias Rojas', 'Javi Fuentes'],
  },
  {
    id: 'olympia', name: 'Olympia FC', short: 'OLY', city: 'Olympia',
    primary: '#ff7a2f', secondary: '#1a1a1f', shorts: '#1a1a1f', ink: '#1a0d04',
    keeper: '#3ce0b0', keeperInk: '#04231d', pattern: 'hoops', rating: 4.0,
    style: { tempo: 0.62, direct: 0.72, press: 0.66, width: 0.56, line: 0.58 },
    roster: ['Dario Conti', 'Malik Sow', 'Erik Holm', 'Tariq Aziz', 'Vito Romano', 'Goran Petrov', 'Marek Zielinski', 'Lucas Ferreira', 'Bruno Haas', 'Sergio Pardo', 'Karim Bamba'],
  },
  {
    id: 'stonebridge', name: 'Stonebridge Wanderers', short: 'STO', city: 'Stonebridge',
    primary: '#8f2d3f', secondary: '#ffe9d6', shorts: '#ffe9d6', ink: '#ffffff',
    keeper: '#3ce0b0', keeperInk: '#04231d', pattern: 'stripes', rating: 4.0,
    style: { tempo: 0.5, direct: 0.48, press: 0.58, width: 0.58, line: 0.54 },
    roster: ['Aidan Croft', 'Ruben Vasquez', 'Callum Weir', 'Tobias Lang', 'Nikhil Rao', 'Fraser Dunn', 'Marco Pellegrini', 'Kwame Osei', 'Lukas Brandt', 'Jamie Sutherland', 'Emile Ndiaye'],
  },
  {
    id: 'larkfield', name: 'Larkfield Athletic', short: 'LRK', city: 'Larkfield',
    primary: '#2fb5a6', secondary: '#f4fffb', shorts: '#0b2a2a', ink: '#ffffff',
    keeper: '#ffd23f', keeperInk: '#1a1402', pattern: 'hoops', rating: 3.5,
    style: { tempo: 0.55, direct: 0.42, press: 0.6, width: 0.56, line: 0.5 },
    roster: ['Dev Malhotra', 'Oscar Lindgren', 'Tunde Balogun', 'Rory Kavanagh', 'Milo Jensen', 'Hector Alvarez', 'Benji Osei', 'Sota Nakamura', 'Freddie Wynn', 'Aleks Petrov', 'Danny Mbeki'],
  },
  {
    id: 'westmoor', name: 'Westmoor City', short: 'WST', city: 'Westmoor',
    primary: '#ece8df', secondary: '#1b2029', shorts: '#1b2029', ink: '#1b2029',
    keeper: '#ff6b4a', keeperInk: '#ffffff', pattern: 'stripes', rating: 4.0,
    style: { tempo: 0.58, direct: 0.52, press: 0.64, width: 0.6, line: 0.56 },
    roster: ['Sam Whitaker', 'Diego Farias', 'Ollie Renshaw', 'Yusuf Kaya', 'Lars Vestergaard', 'Mateus Rocha', 'Charlie Nunn', 'Ivo Kovac', 'Rashid Bello', 'Niall Docherty', 'Jonty Marsh'],
  },
  {
    id: 'redcliffe', name: 'Redcliffe United', short: 'RDC', city: 'Redcliffe',
    primary: '#b3282d', secondary: '#f7e6b0', shorts: '#f7e6b0', ink: '#ffffff',
    keeper: '#4cd7f6', keeperInk: '#04202a', pattern: 'solid', rating: 3.5,
    style: { tempo: 0.64, direct: 0.66, press: 0.58, width: 0.54, line: 0.5 },
    roster: ['Matt Kenyon', 'Paulo Andrade', 'Ewan Blair', 'Sami Khelifi', 'Tommy Whelan', 'Dylan Prescott', 'Arjun Mehta', 'Noah Bergstrom', 'Kian Fitzpatrick', 'Marvin Eze', 'Luca Ranieri'],
  },
];

export const TEAM_BY_ID = Object.fromEntries(TEAMS.map((t) => [t.id, t]));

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
