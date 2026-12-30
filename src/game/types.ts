export type LeagueId = 'men' | 'women';

export type PositionCode =
  | 'GK'
  | 'RB'
  | 'CB'
  | 'LB'
  | 'RWB'
  | 'LWB'
  | 'DM'
  | 'CM'
  | 'AM'
  | 'RW'
  | 'LW'
  | 'ST';

export type AttrKey = 'pace' | 'shooting' | 'passing' | 'dribbling' | 'defending' | 'physical';

export type FormationId = '4-3-3' | '4-2-3-1' | '3-5-2' | '4-4-2' | '5-3-2';
export type Mentality = 'Defensive' | 'Balanced' | 'Attacking';
export type PassingStyle = 'Short' | 'Mixed' | 'Direct';
export type TrainingFocus = 'Attacking' | 'Defending' | 'Technical' | 'Physical' | 'Tactical' | 'Recovery';
export type TrainingIntensity = 'Rest' | 'Light' | 'Normal' | 'Intense';
export type MessageType = 'board' | 'match' | 'transfer' | 'scout' | 'club' | 'training' | 'welcome' | 'international';
export type PageId =
  | 'home'
  | 'squad'
  | 'tactics'
  | 'transfers'
  | 'training'
  | 'scouting'
  | 'season'
  | 'club'
  | 'licensing'
  | 'matchday'
  | 'international'
  | 'world-cup';

export type CrestShape = 'shield' | 'circle' | 'diamond' | 'hex' | 'banner' | 'roundel';
export type CrestPattern = 'stripes' | 'sash' | 'chevron' | 'halves' | 'hoops' | 'cross' | 'star' | 'waves';

export interface ClubBrand {
  id: string;
  name: string;
  shortName: string;
  abbr: string;
  city: string;
  nickname: string;
  founded: number;
  stadium: string;
  capacity: number;
  prestige: number;
  colors: { primary: string; secondary: string; accent: string };
  crest: { shape: CrestShape; pattern: CrestPattern };
  /** Base squad rating for this club's league (men's clubs only play in the men's league and so on). */
  strength: number;
  bio: string;
}

export interface LeagueInfo {
  id: LeagueId;
  name: string;
  shortName: string;
  tagline: string;
  teamSuffix: string;
}

export interface Player {
  id: string;
  name: string;
  number: number;
  position: PositionCode;
  altPositions: PositionCode[];
  age: number;
  nationality: string;
  foot: 'Left' | 'Right' | 'Both';
  attrs: Record<AttrKey, number>;
  potential: number;
  morale: number;
  form: number;
  fitness: number;
  contractYears: number;
  wage: number;
  teamId: string | null;
  leagueId: LeagueId;
  trait?: string;
  isAcademy?: boolean;
  scoutNote?: string;
  scoutRating?: number;
}

export interface FormationSlot {
  id: string;
  position: PositionCode;
  x: number;
  y: number;
}

export interface Formation {
  id: FormationId;
  name: string;
  summary: string;
  slots: FormationSlot[];
}

export interface Tactics {
  formationId: FormationId;
  lineup: Record<string, string>;
  mentality: Mentality;
  pressing: number;
  tempo: number;
  width: number;
  passing: PassingStyle;
}

export interface Fixture {
  id: string;
  leagueId: LeagueId;
  round: number;
  homeTeamId: string;
  awayTeamId: string;
}

export interface MatchContribution {
  playerId: string;
  minute: number;
  teamId: string;
}

export interface MatchResult {
  fixtureId: string;
  leagueId: LeagueId;
  round: number;
  homeTeamId: string;
  awayTeamId: string;
  homeGoals: number;
  awayGoals: number;
  scorers: MatchContribution[];
  assists: MatchContribution[];
}

export interface TeamStats {
  possession: number;
  shots: number;
  onTarget: number;
  xG: number;
  passAccuracy: number;
  fouls: number;
  corners: number;
}

export type Side = 'home' | 'away';

export interface MatchEvent {
  id: string;
  minute: number;
  side: Side | 'neutral';
  type: 'goal' | 'chance' | 'save' | 'card' | 'corner' | 'info' | 'halftime' | 'fulltime';
  text: string;
  playerId?: string;
  assistId?: string;
  teamId?: string;
}

export interface PlayerRating {
  playerId: string;
  rating: number;
  goals: number;
  assists: number;
}

export interface LiveMatch {
  fixtureId: string;
  leagueId: LeagueId;
  round: number;
  homeTeamId: string;
  awayTeamId: string;
  userSide: Side;
  minute: number;
  half: 1 | 2;
  status: 'live' | 'halftime' | 'fulltime';
  score: { home: number; away: number };
  stats: { home: TeamStats; away: TeamStats };
  events: MatchEvent[];
  scorers: MatchContribution[];
  assists: MatchContribution[];
  xgPer90: { home: number; away: number };
  mods: { home: { att: number; def: number }; away: { att: number; def: number } };
  userLineupIds: string[];
  oppLineupIds: string[];
  homeLineupIds: string[];
  awayLineupIds: string[];
  ratings?: PlayerRating[];
  motmId?: string;
  chanceCounter: number;
}

export interface MatchReport {
  fixtureId: string;
  leagueId: LeagueId;
  round: number;
  homeTeamId: string;
  awayTeamId: string;
  homeGoals: number;
  awayGoals: number;
  userSide: Side;
  stats: { home: TeamStats; away: TeamStats };
  events: MatchEvent[];
  scorers: MatchContribution[];
  assists: MatchContribution[];
  ratings: PlayerRating[];
  motmId?: string;
  attendance?: number;
}

export interface TrainingDay {
  day: string;
  focus: TrainingFocus;
  intensity: TrainingIntensity;
}

export interface TrainingGain {
  playerId: string;
  name: string;
  attr: AttrKey;
  amount: number;
}

export interface LastTrainingReport {
  week: number;
  improved: TrainingGain[];
  notes: string[];
}

export interface Scout {
  id: string;
  name: string;
  rating: number;
  specialty: string;
}

export interface ScoutRegion {
  id: string;
  name: string;
  cost: number;
  duration: number;
  description: string;
  nationalities: string[];
}

export interface ScoutAssignment {
  scoutId: string;
  regionId: string;
  progress: number;
  duration: number;
  startedRound: number;
}

export interface InboxMessage {
  id: string;
  type: MessageType;
  title: string;
  body: string;
  dateLabel: string;
  read: boolean;
  round: number;
}

export interface TransferRecord {
  playerId: string;
  playerName: string;
  type: 'in' | 'out' | 'renewal';
  fee: number;
  round: number;
  otherClubName?: string;
  bonus?: number;
  installments?: number;
  wage?: number;
}

export interface NegotiationOffer {
  fee: number;
  /** Signing or performance bonus paid from the transfer budget. */
  bonus: number;
  /** Extra years the fee is spread over: 0 means one payment. */
  installments: number;
  wage: number;
  years: number;
}

export interface NegotiationState extends NegotiationOffer {
  playerId: string;
  /** Number of offers made so far. */
  round: number;
  /** 0 to 100. Higher means the club or agent is closer to walking away. */
  tension: number;
  status: 'open' | 'collapsed';
  lastMessage: string;
  updatedRound: number;
}

export interface MediaState {
  lastRound: number | null;
  lastChoiceId: string | null;
  lastResult: string | null;
  lastChatRound: number | null;
  lastChatPlayerId: string | null;
  lastChatChoiceId: string | null;
  lastChatResult: string | null;
}

export interface SeasonHistory {
  season: number;
  year: number;
  leagueId: LeagueId;
  championTeamId: string;
  userPosition: number;
  userPoints: number;
  topScorerName: string;
  topScorerGoals: number;
  transferBudget: number;
}

export type FacilityKey = 'training' | 'youth' | 'stadium' | 'scouting';

export interface Facilities {
  training: number;
  youth: number;
  stadium: number;
  scouting: number;
}

export interface StandingRow {
  teamId: string;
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

export interface Finances {
  balance: number;
  transferBudget: number;
  wageBudget: number;
  seasonIncome: number;
  seasonExpenses: number;
  lastGate: number;
  sponsorPerRound: number;
}

export interface Board {
  confidence: number;
  targetPosition: number;
  targetPoints: number;
}

// ---------- International management & World Cup ----------

export type IntlTrainingFocus = 'Set Pieces' | 'Pressing' | 'Build-up' | 'Finishing' | 'Cohesion' | 'Recovery';

export interface IntlTrainingDay {
  day: string;
  focus: IntlTrainingFocus;
  intensity: TrainingIntensity;
}

export interface IntlTrainingReport {
  week: number;
  improved: TrainingGain[];
  notes: string[];
}

export type IntlStage = 'friendly' | 'group' | 'r16' | 'qf' | 'sf' | 'final';

export interface IntlResult extends MatchResult {
  homePens?: number;
  awayPens?: number;
  winnerTeamId?: string;
}

export interface IntlFixture {
  id: string;
  competition: 'friendly' | 'world-cup';
  stage: IntlStage;
  group?: string;
  /** Friendly: league round after which it can be played. Group: 1-3. Knockout: round order. */
  matchday: number;
  homeTeamId: string;
  awayTeamId: string;
  date: string;
  result?: IntlResult;
}

export type WorldCupStage = 'group' | 'r16' | 'qf' | 'sf' | 'final' | 'done';

export interface WorldCupState {
  year: number;
  /** Group letter -> national team ids. */
  groups: Record<string, string[]>;
  fixtures: IntlFixture[];
  stage: WorldCupStage;
  championTeamId?: string;
  /** How the user's nation went out, for the record book. */
  userFinish?: string;
}

export interface InternationalState {
  nationId: string | null;
  /** Named squad, capped at 23 players (the FM27 World Cup limit, not 26). */
  squad: string[];
  tactics: Tactics;
  training: {
    days: IntlTrainingDay[];
    cohesion: number;
    lastReport: IntlTrainingReport | null;
  };
  /** International friendlies for the current season. */
  friendlies: IntlFixture[];
  worldCup: WorldCupState | null;
  history: { year: number; finish: string; champion: string }[];
}

export interface Career {
  version: number;
  manager: { name: string };
  clubId: string;
  leagueId: LeagueId;
  userTeamId: string;
  season: number;
  seasonYear: number;
  seasonStart: string;
  round: number;
  players: Record<string, Player>;
  fixtures: Record<LeagueId, Fixture[][]>;
  results: MatchResult[];
  tactics: Tactics;
  shortlist: string[];
  freeAgents: string[];
  training: {
    days: TrainingDay[];
    tacticalFamiliarity: number;
    lastReport: LastTrainingReport | null;
  };
  scouts: Scout[];
  assignments: Record<string, ScoutAssignment | undefined>;
  finances: Finances;
  facilities: Facilities;
  board: Board;
  inbox: InboxMessage[];
  history: SeasonHistory[];
  lastMatchReport: MatchReport | null;
  captainId: string | null;
  transferHistory: TransferRecord[];
  negotiations: Record<string, NegotiationState>;
  media: MediaState;
  seasonComplete: boolean;
  international: InternationalState;
  createdAt: number;
  updatedAt: number;
}

export type EngineResult = { ok: true; career: Career } | { ok: false; message: string };
