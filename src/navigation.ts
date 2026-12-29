import {
  ArrowLeftRight,
  Building2,
  CalendarDays,
  CirclePlay,
  ClipboardList,
  FileText,
  Globe,
  Handshake,
  LayoutDashboard,
  Mail,
  Scale,
  Star,
  Telescope,
  TrendingUp,
  Trophy,
  Users,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import type { PageId } from './game/types';

export type AreaId = 'portal' | 'squad' | 'tactics' | 'recruitment' | 'training' | 'club' | 'international';

export type ScreenId =
  | 'portal/overview'
  | 'portal/messages'
  | 'squad/first-team'
  | 'squad/shortlist'
  | 'squad/expiring'
  | 'tactics/board'
  | 'tactics/selector'
  | 'recruitment/market'
  | 'recruitment/shortlist'
  | 'recruitment/free-agents'
  | 'recruitment/scouting'
  | 'training/planner'
  | 'training/development'
  | 'club/office'
  | 'club/competitions'
  | 'club/licensing'
  | 'international/team'
  | 'international/training'
  | 'international/world-cup'
  | 'matchday';

export interface AreaDef {
  id: AreaId;
  label: string;
  blurb: string;
  icon: LucideIcon;
}

export interface ScreenDef {
  id: ScreenId;
  area: AreaId | 'matchday';
  label: string;
  blurb: string;
  icon: LucideIcon;
}

/** Primary navigation, in the order shown at the top of the game. */
export const AREAS: AreaDef[] = [
  { id: 'portal', label: 'Portal', blurb: 'Your dashboard and club messages', icon: LayoutDashboard },
  { id: 'squad', label: 'Squad', blurb: 'Players, shortlist and contracts', icon: Users },
  { id: 'tactics', label: 'Tactics', blurb: 'Shape, XI and team instructions', icon: ClipboardList },
  { id: 'recruitment', label: 'Recruitment', blurb: 'Transfers, free agents and scouting', icon: ArrowLeftRight },
  { id: 'training', label: 'Training', blurb: 'Weekly plan and player development', icon: CalendarDays },
  { id: 'club', label: 'Club', blurb: 'Club office, competitions and licensing', icon: Building2 },
  { id: 'international', label: 'International', blurb: 'National team, international training and World Cup', icon: Globe },
];

export const AREA_MAP: Record<AreaId, AreaDef> = Object.fromEntries(AREAS.map((a) => [a.id, a])) as Record<
  AreaId,
  AreaDef
>;

/** Every screen in the game, grouped by area through the `area` field. */
export const SCREENS: ScreenDef[] = [
  { id: 'portal/overview', area: 'portal', label: 'Overview', blurb: 'Fixtures, table, squad and training at a glance', icon: LayoutDashboard },
  { id: 'portal/messages', area: 'portal', label: 'Messages', blurb: 'Club news, colour-coded by topic', icon: Mail },

  { id: 'squad/first-team', area: 'squad', label: 'First team', blurb: 'Every registered player and contract', icon: Users },
  { id: 'squad/shortlist', area: 'squad', label: 'Shortlist', blurb: 'Players you are tracking', icon: Star },
  { id: 'squad/expiring', area: 'squad', label: 'Expiring deals', blurb: 'Contracts with two years or fewer left', icon: FileText },

  { id: 'tactics/board', area: 'tactics', label: 'Tactics board', blurb: 'Pitch, formation and team instructions', icon: ClipboardList },
  { id: 'tactics/selector', area: 'tactics', label: 'Squad selector', blurb: 'Bench, role list and XI swaps', icon: UsersRound },

  { id: 'recruitment/market', area: 'recruitment', label: 'Transfer market', blurb: 'Bid for players across your league', icon: ArrowLeftRight },
  { id: 'recruitment/shortlist', area: 'recruitment', label: 'Shortlist', blurb: 'Tracked transfer targets', icon: Star },
  { id: 'recruitment/free-agents', area: 'recruitment', label: 'Free agents', blurb: 'Unattached players and scouted prospects', icon: Handshake },
  { id: 'recruitment/scouting', area: 'recruitment', label: 'Scouting network', blurb: 'Send scouts and read their reports', icon: Telescope },

  { id: 'training/planner', area: 'training', label: 'Weekly plan', blurb: 'Schedule, intensity and focus', icon: CalendarDays },
  { id: 'training/development', area: 'training', label: 'Development', blurb: 'Players with room to grow and the latest report', icon: TrendingUp },

  { id: 'club/office', area: 'club', label: 'Club office', blurb: 'Identity, board, finances and facilities', icon: Building2 },
  { id: 'club/competitions', area: 'club', label: 'Competitions', blurb: 'League table, leaderboards and fixtures', icon: Trophy },
  { id: 'club/licensing', area: 'club', label: 'Licensing', blurb: 'Register, open-source notices and charter', icon: Scale },

  { id: 'international/team', area: 'international', label: 'National team', blurb: 'Take charge, pick a 23-player squad and set tactics', icon: Globe },
  { id: 'international/training', area: 'international', label: 'International training', blurb: 'Dedicated camp sessions for national team managers', icon: CalendarDays },
  { id: 'international/world-cup', area: 'international', label: 'World Cup', blurb: 'Groups, knockout bracket and fixtures in your career', icon: Trophy },

  { id: 'matchday', area: 'matchday', label: 'Matchday', blurb: 'Pre-match talk, live 2D match and full-time report', icon: CirclePlay },
];

export const SCREEN_MAP: Record<ScreenId, ScreenDef> = Object.fromEntries(SCREENS.map((s) => [s.id, s])) as Record<
  ScreenId,
  ScreenDef
>;

export const AREA_SCREENS: Record<AreaId, ScreenDef[]> = {
  portal: SCREENS.filter((s) => s.area === 'portal'),
  squad: SCREENS.filter((s) => s.area === 'squad'),
  tactics: SCREENS.filter((s) => s.area === 'tactics'),
  recruitment: SCREENS.filter((s) => s.area === 'recruitment'),
  training: SCREENS.filter((s) => s.area === 'training'),
  club: SCREENS.filter((s) => s.area === 'club'),
  international: SCREENS.filter((s) => s.area === 'international'),
};

export function areaOf(screen: ScreenId): AreaId | 'matchday' {
  return SCREEN_MAP[screen].area;
}

export function isAreaId(value: string): value is AreaId {
  return Object.prototype.hasOwnProperty.call(AREA_MAP, value);
}

export function isScreenId(value: string): value is ScreenId {
  return Object.prototype.hasOwnProperty.call(SCREEN_MAP, value);
}

/** Maps the older page ids used by page components and links to the new screen ids. */
export const PAGE_TO_SCREEN: Record<PageId, ScreenId> = {
  home: 'portal/overview',
  squad: 'squad/first-team',
  tactics: 'tactics/board',
  transfers: 'recruitment/market',
  training: 'training/planner',
  scouting: 'recruitment/scouting',
  season: 'club/competitions',
  club: 'club/office',
  licensing: 'club/licensing',
  matchday: 'matchday',
  international: 'international/team',
  'world-cup': 'international/world-cup',
};
