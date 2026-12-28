import type {
  AttrKey,
  ClubBrand,
  Formation,
  FormationId,
  LeagueId,
  LeagueInfo,
  Mentality,
  PassingStyle,
  PositionCode,
  Scout,
  ScoutRegion,
  TrainingFocus,
  TrainingIntensity,
} from './types';

export const TEAM_COUNT = 8;
export const TOTAL_ROUNDS = 14;
export const MAX_SQUAD = 25;
export const MIN_SQUAD_TO_SELL = 15;

export const CLUBS: ClubBrand[] = [
  {
    id: 'kingsport',
    name: 'Kingsport FC',
    shortName: 'Kingsport',
    abbr: 'KGS',
    city: 'Kingsport',
    nickname: 'The Mariners',
    founded: 1897,
    stadium: 'Harbour Park',
    capacity: 30400,
    prestige: 4,
    colors: { primary: '#0c2d48', secondary: '#59c7e8', accent: '#f4c84a' },
    crest: { shape: 'roundel', pattern: 'waves' },
    menStrength: 76,
    womenStrength: 74,
    bio: 'A port-city institution with a patient board and a crowd that expects brave football.',
  },
  {
    id: 'ashford',
    name: 'Ashford Athletic',
    shortName: 'Ashford',
    abbr: 'ASH',
    city: 'Ashford',
    nickname: 'The Forge',
    founded: 1904,
    stadium: 'Ironworks Stadium',
    capacity: 23800,
    prestige: 4,
    colors: { primary: '#a61b2b', secondary: '#f3e7d3', accent: '#1d1d1b' },
    crest: { shape: 'shield', pattern: 'stripes' },
    menStrength: 74,
    womenStrength: 73,
    bio: 'Steel-town grit, a tight old ground and a production line of fearless academy players.',
  },
  {
    id: 'northgate',
    name: 'Northgate United',
    shortName: 'Northgate',
    abbr: 'NGU',
    city: 'Northgate',
    nickname: 'The Chancellors',
    founded: 1888,
    stadium: 'Northgate Arena',
    capacity: 34200,
    prestige: 5,
    colors: { primary: '#1c1c1e', secondary: '#f4f1e8', accent: '#d4a437' },
    crest: { shape: 'circle', pattern: 'star' },
    menStrength: 78,
    womenStrength: 76,
    bio: 'The league’s heavyweight. Rich history, deep pockets and a board that tolerates nothing less than silverware.',
  },
  {
    id: 'vale',
    name: 'Vale Rangers',
    shortName: 'Vale',
    abbr: 'VLR',
    city: 'Vale',
    nickname: 'The Royals',
    founded: 1911,
    stadium: 'Crown Meadow',
    capacity: 21400,
    prestige: 4,
    colors: { primary: '#2346a6', secondary: '#f4c84a', accent: '#ffffff' },
    crest: { shape: 'diamond', pattern: 'halves' },
    menStrength: 73,
    womenStrength: 75,
    bio: 'A women’s football pioneer with a royal blue kit and a quick, cultured passing game.',
  },
  {
    id: 'eastbrook',
    name: 'Eastbrook City',
    shortName: 'Eastbrook',
    abbr: 'EBC',
    city: 'Eastbrook',
    nickname: 'The Current',
    founded: 1922,
    stadium: 'Riverside Bowl',
    capacity: 25600,
    prestige: 3,
    colors: { primary: '#0f766e', secondary: '#f6f2e9', accent: '#f59e0b' },
    crest: { shape: 'banner', pattern: 'chevron' },
    menStrength: 72,
    womenStrength: 71,
    bio: 'A modern, data-led club by the river. The board backs long-term ideas and clever signings.',
  },
  {
    id: 'harrowgate',
    name: 'Harrowgate Town',
    shortName: 'Harrowgate',
    abbr: 'HRG',
    city: 'Harrowgate',
    nickname: 'The Larks',
    founded: 1936,
    stadium: 'Larkfield',
    capacity: 17900,
    prestige: 2,
    colors: { primary: '#f2c230', secondary: '#242424', accent: '#ffffff' },
    crest: { shape: 'hex', pattern: 'hoops' },
    menStrength: 70,
    womenStrength: 69,
    bio: 'The league’s smallest budget and loudest away end. Every point feels like a cup final.',
  },
  {
    id: 'calder',
    name: 'Calder Rovers',
    shortName: 'Calder',
    abbr: 'CLR',
    city: 'Calder',
    nickname: 'The Colliers',
    founded: 1908,
    stadium: 'Calder Pit',
    capacity: 19500,
    prestige: 2,
    colors: { primary: '#e05a2b', secondary: '#16324f', accent: '#f4f1e8' },
    crest: { shape: 'shield', pattern: 'sash' },
    menStrength: 71,
    womenStrength: 70,
    bio: 'Mining-town passion, a sloping pitch and a scouting network that finds talent everywhere.',
  },
  {
    id: 'westmoor',
    name: 'Westmoor Albion',
    shortName: 'Westmoor',
    abbr: 'WMA',
    city: 'Westmoor',
    nickname: 'The Moor',
    founded: 1919,
    stadium: 'Westmoor Common',
    capacity: 22300,
    prestige: 3,
    colors: { primary: '#1e5b3a', secondary: '#f1efe6', accent: '#c9a646' },
    crest: { shape: 'banner', pattern: 'cross' },
    menStrength: 72,
    womenStrength: 72,
    bio: 'Community-owned and fiercely local. A balanced squad that is greater than the sum of its parts.',
  },
];

export const CLUB_MAP: Record<string, ClubBrand> = Object.fromEntries(CLUBS.map((c) => [c.id, c]));

export const LEAGUES: Record<LeagueId, LeagueInfo> = {
  men: {
    id: 'men',
    name: "Meridian Men's League",
    shortName: "Men's League",
    tagline: 'Eight clubs. Fourteen matchdays. One crown.',
    teamSuffix: '',
  },
  women: {
    id: 'women',
    name: "Meridian Women's League",
    shortName: "Women's League",
    tagline: 'The fastest-growing league in the game, with its own stars and stories.',
    teamSuffix: ' Women',
  },
};

export const LEAGUE_IDS: LeagueId[] = ['men', 'women'];

export const FORMATION_IDS: FormationId[] = ['4-3-3', '4-2-3-1', '3-5-2', '4-4-2', '5-3-2'];

export const FORMATIONS: Formation[] = [
  {
    id: '4-3-3',
    name: '4-3-3',
    summary: 'One holder, two eights and wide forwards. A balanced front-foot shape.',
    slots: [
      { id: 'gk', position: 'GK', x: 50, y: 93 },
      { id: 'rb', position: 'RB', x: 84, y: 76 },
      { id: 'cb1', position: 'CB', x: 64, y: 82 },
      { id: 'cb2', position: 'CB', x: 36, y: 82 },
      { id: 'lb', position: 'LB', x: 16, y: 76 },
      { id: 'dm', position: 'DM', x: 50, y: 62 },
      { id: 'cm1', position: 'CM', x: 68, y: 49 },
      { id: 'cm2', position: 'CM', x: 32, y: 49 },
      { id: 'rw', position: 'RW', x: 83, y: 25 },
      { id: 'st', position: 'ST', x: 50, y: 14 },
      { id: 'lw', position: 'LW', x: 17, y: 25 },
    ],
  },
  {
    id: '4-2-3-1',
    name: '4-2-3-1',
    summary: 'A double pivot shields the back four while a number ten pulls the strings.',
    slots: [
      { id: 'gk', position: 'GK', x: 50, y: 93 },
      { id: 'rb', position: 'RB', x: 84, y: 76 },
      { id: 'cb1', position: 'CB', x: 64, y: 82 },
      { id: 'cb2', position: 'CB', x: 36, y: 82 },
      { id: 'lb', position: 'LB', x: 16, y: 76 },
      { id: 'dm1', position: 'DM', x: 64, y: 64 },
      { id: 'dm2', position: 'DM', x: 36, y: 64 },
      { id: 'am', position: 'AM', x: 50, y: 45 },
      { id: 'rw', position: 'RW', x: 83, y: 32 },
      { id: 'lw', position: 'LW', x: 17, y: 32 },
      { id: 'st', position: 'ST', x: 50, y: 14 },
    ],
  },
  {
    id: '3-5-2',
    name: '3-5-2',
    summary: 'Wing-backs supply the width and two strikers attack the box together.',
    slots: [
      { id: 'gk', position: 'GK', x: 50, y: 93 },
      { id: 'cb1', position: 'CB', x: 72, y: 82 },
      { id: 'cb2', position: 'CB', x: 50, y: 85 },
      { id: 'cb3', position: 'CB', x: 28, y: 82 },
      { id: 'rwb', position: 'RWB', x: 88, y: 60 },
      { id: 'cm1', position: 'CM', x: 67, y: 55 },
      { id: 'dm', position: 'DM', x: 50, y: 65 },
      { id: 'cm2', position: 'CM', x: 33, y: 55 },
      { id: 'lwb', position: 'LWB', x: 12, y: 60 },
      { id: 'st1', position: 'ST', x: 61, y: 20 },
      { id: 'st2', position: 'ST', x: 39, y: 20 },
    ],
  },
  {
    id: '4-4-2',
    name: '4-4-2',
    summary: 'Two banks of four and a strike partnership. Simple, direct and hard to break.',
    slots: [
      { id: 'gk', position: 'GK', x: 50, y: 93 },
      { id: 'rb', position: 'RB', x: 84, y: 76 },
      { id: 'cb1', position: 'CB', x: 64, y: 82 },
      { id: 'cb2', position: 'CB', x: 36, y: 82 },
      { id: 'lb', position: 'LB', x: 16, y: 76 },
      { id: 'rw', position: 'RW', x: 84, y: 51 },
      { id: 'cm1', position: 'CM', x: 63, y: 56 },
      { id: 'cm2', position: 'CM', x: 37, y: 56 },
      { id: 'lw', position: 'LW', x: 16, y: 51 },
      { id: 'st1', position: 'ST', x: 61, y: 20 },
      { id: 'st2', position: 'ST', x: 39, y: 20 },
    ],
  },
  {
    id: '5-3-2',
    name: '5-3-2',
    summary: 'A low, compact block with wing-backs ready to break at speed.',
    slots: [
      { id: 'gk', position: 'GK', x: 50, y: 93 },
      { id: 'rwb', position: 'RWB', x: 88, y: 72 },
      { id: 'cb1', position: 'CB', x: 69, y: 82 },
      { id: 'cb2', position: 'CB', x: 50, y: 85 },
      { id: 'cb3', position: 'CB', x: 31, y: 82 },
      { id: 'lwb', position: 'LWB', x: 12, y: 72 },
      { id: 'cm1', position: 'CM', x: 68, y: 53 },
      { id: 'dm', position: 'DM', x: 50, y: 60 },
      { id: 'cm2', position: 'CM', x: 32, y: 53 },
      { id: 'st1', position: 'ST', x: 61, y: 20 },
      { id: 'st2', position: 'ST', x: 39, y: 20 },
    ],
  },
];

export const FORMATION_MAP: Record<FormationId, Formation> = Object.fromEntries(
  FORMATIONS.map((f) => [f.id, f]),
) as Record<FormationId, Formation>;

export const MENTALITIES: Mentality[] = ['Defensive', 'Balanced', 'Attacking'];
export const PASSING_STYLES: PassingStyle[] = ['Short', 'Mixed', 'Direct'];

export const TRAINING_FOCUSES: {
  id: TrainingFocus;
  label: string;
  description: string;
  attrs: AttrKey[];
}[] = [
  { id: 'Attacking', label: 'Attacking', description: 'Finishing and movement in the final third.', attrs: ['shooting', 'dribbling'] },
  { id: 'Defending', label: 'Defending', description: 'Duels, positioning and defensive shape.', attrs: ['defending', 'physical'] },
  { id: 'Technical', label: 'Technical', description: 'Touch, close control and distribution.', attrs: ['passing', 'dribbling'] },
  { id: 'Physical', label: 'Physical', description: 'Speed, strength and repeat sprinting.', attrs: ['pace', 'physical'] },
  { id: 'Tactical', label: 'Tactical', description: 'Shape work. Builds tactical familiarity.', attrs: ['passing', 'defending'] },
  { id: 'Recovery', label: 'Recovery', description: 'Restore legs and lift morale. No attribute work.', attrs: [] },
];

export const TRAINING_INTENSITIES: TrainingIntensity[] = ['Rest', 'Light', 'Normal', 'Intense'];

export const TRAINING_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const POSITION_GROUPS: Record<'GK' | 'DEF' | 'MID' | 'ATT', PositionCode[]> = {
  GK: ['GK'],
  DEF: ['RB', 'CB', 'LB', 'RWB', 'LWB'],
  MID: ['DM', 'CM', 'AM'],
  ATT: ['RW', 'LW', 'ST'],
};

export function groupForPosition(pos: PositionCode): 'GK' | 'DEF' | 'MID' | 'ATT' {
  if (pos === 'GK') return 'GK';
  if (['RB', 'CB', 'LB', 'RWB', 'LWB'].includes(pos)) return 'DEF';
  if (['DM', 'CM', 'AM'].includes(pos)) return 'MID';
  return 'ATT';
}

export const SQUAD_TEMPLATE: { pos: PositionCode; delta: number; number: number }[] = [
  { pos: 'GK', delta: 0, number: 1 },
  { pos: 'GK', delta: -5, number: 13 },
  { pos: 'RB', delta: -1, number: 2 },
  { pos: 'RB', delta: -5, number: 22 },
  { pos: 'CB', delta: 1, number: 5 },
  { pos: 'CB', delta: -1, number: 4 },
  { pos: 'CB', delta: -5, number: 26 },
  { pos: 'LB', delta: -1, number: 3 },
  { pos: 'LB', delta: -5, number: 18 },
  { pos: 'DM', delta: 1, number: 6 },
  { pos: 'DM', delta: -4, number: 16 },
  { pos: 'CM', delta: 2, number: 8 },
  { pos: 'CM', delta: -1, number: 14 },
  { pos: 'CM', delta: -5, number: 25 },
  { pos: 'AM', delta: 2, number: 10 },
  { pos: 'AM', delta: -4, number: 20 },
  { pos: 'RW', delta: 1, number: 7 },
  { pos: 'LW', delta: 1, number: 11 },
  { pos: 'ST', delta: 4, number: 9 },
  { pos: 'ST', delta: -2, number: 19 },
];

export const ALT_POSITIONS: Partial<Record<PositionCode, PositionCode[]>> = {
  RB: ['RWB', 'CB'],
  LB: ['LWB', 'CB'],
  RWB: ['RB', 'RW'],
  LWB: ['LB', 'LW'],
  CB: ['DM'],
  DM: ['CM', 'CB'],
  CM: ['DM', 'AM'],
  AM: ['CM', 'RW', 'LW', 'ST'],
  RW: ['LW', 'AM', 'RWB'],
  LW: ['RW', 'AM', 'LWB'],
  ST: ['AM'],
  GK: [],
};

export const TRAITS = [
  'Long-range passer',
  'Penalty specialist',
  'Aerial threat',
  'Quick off the mark',
  'Press resistant',
  'Set-piece taker',
  'Engine room',
  'Poacher',
  'Leader',
];

export const SCOUT_REGIONS: ScoutRegion[] = [
  {
    id: 'home',
    name: 'Home Nations',
    cost: 90000,
    duration: 3,
    description: 'Honest, tactically rounded players from the domestic pyramid.',
    nationalities: ['Albion', 'Caledonia', 'Hibernia', 'Cymru'],
  },
  {
    id: 'iberia',
    name: 'Iberia & Latin America',
    cost: 150000,
    duration: 4,
    description: 'Technically gifted creators with a high ceiling.',
    nationalities: ['Espéria', 'Lusitania', 'Andoria', 'Castellón', 'Veraguas'],
  },
  {
    id: 'nordics',
    name: 'Nordics & Baltics',
    cost: 110000,
    duration: 4,
    description: 'Athletic, disciplined and strong in one-v-one duels.',
    nationalities: ['Nordland', 'Svealand', 'Jutland', 'Baltica', 'Suomi'],
  },
  {
    id: 'westafrica',
    name: 'West Africa',
    cost: 135000,
    duration: 4,
    description: 'Explosive athletes and fearless dribblers.',
    nationalities: ['Senegal', 'Nigeria', 'Ghana', 'Mali', 'Ivoria'],
  },
  {
    id: 'balkans',
    name: 'Central & Eastern Europe',
    cost: 125000,
    duration: 4,
    description: 'Tactically sharp midfielders and complete defenders.',
    nationalities: ['Drava', 'Morava', 'Carpathia', 'Vistula', 'Danubia'],
  },
];

export const SCOUTS: Scout[] = [
  { id: 'mara', name: 'Mara Voss', rating: 4, specialty: 'Technical midfielders' },
  { id: 'idris', name: 'Idris Bello', rating: 3, specialty: 'Wingers and strikers' },
  { id: 'tomas', name: 'Tomas Kral', rating: 4, specialty: 'Defenders and goalkeepers' },
];

export const NATIONALITIES = [
  'Albion', 'Caledonia', 'Hibernia', 'Cymru', 'Espéria', 'Lusitania', 'Nordland', 'Svealand',
  'Jutland', 'Baltica', 'Senegal', 'Nigeria', 'Ghana', 'Mali', 'Ivoria', 'Drava', 'Morava',
  'Carpathia', 'Vistula', 'Danubia', 'Andoria', 'Castellón', 'Veraguas', 'Suomi',
];

export const MEN_FIRST_NAMES = [
  'Luca', 'Mateo', 'Elias', 'Theo', 'Oscar', 'Amir', 'Tobias', 'Silas', 'Emil', 'Rafael',
  'Kwame', 'Idris', 'Sami', 'Niko', 'Dario', 'Hugo', 'Felix', 'Aron', 'Milan', 'Jonas',
  'Kian', 'Cole', 'Reuben', 'Ezra', 'Dante', 'Finn', 'Levi', 'Otto', 'Viktor', 'Marek',
  'Tariq', 'Rowan', 'Soren', 'Enzo', 'Niall', 'Callum', 'Rory', 'Dylan', 'Jude', 'Ewan',
  'Lars', 'Ansel', 'Bruno', 'Cesar', 'Ivo', 'Pavel', 'Yusuf', 'Ibrahim', 'Malik', 'Kofi',
  'Andre', 'Joel', 'Nolan', 'Rico', 'Sasha', 'Timo', 'Uriel', 'Vince', 'Willem', 'Zane',
];

export const WOMEN_FIRST_NAMES = [
  'Mara', 'Elena', 'Noor', 'Ines', 'Ava', 'Maya', 'Sofia', 'Freya', 'Zara', 'Lena',
  'Imani', 'Amara', 'Sana', 'Nia', 'Klara', 'Daria', 'Mila', 'Hanna', 'Ada', 'Yara',
  'Talia', 'Rhea', 'Cora', 'Etta', 'Nova', 'Liv', 'Isla', 'Maeve', 'Esme', 'Tessa',
  'Aisha', 'Fatou', 'Keira', 'Luz', 'Pia', 'Selma', 'Vera', 'Wren', 'Ximena', 'Yuki',
  'Anouk', 'Bianca', 'Cleo', 'Demi', 'Eira', 'Gia', 'Halle', 'Iris', 'Juno', 'Kaja',
  'Lux', 'Maren', 'Nell', 'Oona', 'Perla', 'Quinn', 'Roma', 'Sena', 'Thea', 'Uma',
];

export const LAST_NAMES = [
  'Vale', 'Mercer', 'Okafor', 'Lindqvist', 'Moretti', 'Costa', 'Novak', 'Harbour', 'Adeyemi',
  'Brennan', 'Calder', 'Dahl', 'Eriksen', 'Ferrer', 'Grove', 'Halvorsen', 'Ibarra', 'Jensen',
  'Keller', 'Larsen', 'Marchetti', 'Nakamura', 'Ortega', 'Pereira', 'Quill', 'Ramos', 'Sato',
  'Tavares', 'Ueda', 'Vega', 'Walsh', 'Xavier', 'Yilmaz', 'Zoric', 'Ainsworth', 'Bakker',
  'Cardoso', 'Dumont', 'Esposito', 'Falk', 'Gallo', 'Hartmann', 'Ionescu', 'Jansen', 'Kovac',
  'Lombardi', 'Mendes', 'Nilsen', 'Olsen', 'Petrov', 'Quintero', 'Ricci', 'Silva', 'Torres',
  'Ulrich', 'Vidal', 'Weber', 'Yates', 'Zeller', 'Ashby', 'Boateng', 'Cullen', 'Diop', 'Ekland',
  'Fontaine', 'Guerra', 'Holm', 'Iversen', 'Jarvis', 'Keane', 'Lund', 'Molina', 'Nwosu', 'Ortiz',
  'Prieto', 'Roux', 'Sorensen', 'Toure', 'Valdez', 'Whitlock', 'Ziegler', 'Adeleke', 'Bergstrom',
];

export const PRE_MATCH_TALKS = [
  {
    id: 'calm',
    label: 'Calm and composed',
    hint: 'Keep our shape. Give nothing away early.',
    att: 0,
    def: 3,
  },
  {
    id: 'believe',
    label: 'Back yourselves',
    hint: 'A balanced message. Trust the plan.',
    att: 1.5,
    def: 1.5,
  },
  {
    id: 'attack',
    label: 'Go and express yourselves',
    hint: 'Take the game to them. Accept the risk.',
    att: 4,
    def: -2,
  },
] as const;

export type PreMatchTalkId = (typeof PRE_MATCH_TALKS)[number]['id'];

export const HALF_TIME_TALKS = [
  {
    id: 'push',
    label: 'Push higher',
    hint: 'More bodies forward. More chances at both ends.',
    att: 1.28,
    def: 0.9,
  },
  {
    id: 'steady',
    label: 'Stay calm',
    hint: 'Keep the same plan with sharper focus.',
    att: 1.06,
    def: 1.06,
  },
  {
    id: 'shape',
    label: 'Hold our shape',
    hint: 'Protect the middle and hit on the break.',
    att: 0.9,
    def: 1.2,
  },
] as const;

export type HalfTimeTalkId = (typeof HALF_TIME_TALKS)[number]['id'];

export const FOCUS_LABEL: Record<TrainingFocus, string> = {
  Attacking: 'Attacking',
  Defending: 'Defending',
  Technical: 'Technical',
  Physical: 'Physical',
  Tactical: 'Tactical',
  Recovery: 'Recovery',
};

export const INTENSITY_WEIGHT: Record<TrainingIntensity, number> = {
  Rest: 0,
  Light: 0.55,
  Normal: 1,
  Intense: 1.4,
};

export const DEFAULT_TRAINING_FOCUSES: TrainingFocus[] = [
  'Attacking',
  'Defending',
  'Technical',
  'Physical',
  'Tactical',
  'Recovery',
];
