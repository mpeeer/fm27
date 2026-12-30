import { ArrowLeftRight, LayoutDashboard, Trophy, Users, type LucideIcon } from 'lucide-react';

export type ScreenId = 'hub' | 'squad' | 'transfers' | 'league';

export interface ScreenDef {
  id: ScreenId;
  label: string;
  blurb: string;
  icon: LucideIcon;
}

export const SCREENS: ScreenDef[] = [
  { id: 'hub', label: 'Career', blurb: 'Next fixture, form and club overview', icon: LayoutDashboard },
  { id: 'squad', label: 'Squad', blurb: 'Player ratings, attributes and sales', icon: Users },
  { id: 'transfers', label: 'Transfers', blurb: 'Sign players and free agents', icon: ArrowLeftRight },
  { id: 'league', label: 'League', blurb: 'Table, fixtures and top scorers', icon: Trophy },
];

export const SCREEN_MAP: Record<ScreenId, ScreenDef> = Object.fromEntries(SCREENS.map((s) => [s.id, s])) as Record<
  ScreenId,
  ScreenDef
>;
