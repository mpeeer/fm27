import type { LeagueId } from './types';

/**
 * National teams used by the International & World Cup screens. The names match the
 * nationality strings of the real squads exactly. Badges are original code-drawn
 * roundels in each nation's colours; no official federation crests are used.
 */
export interface NationBrand {
  id: string;
  name: string;
  abbr: string;
  colors: { primary: string; secondary: string };
}

export const NATIONS: Record<string, NationBrand> = {
  england: { id: 'england', name: 'England', abbr: 'ENG', colors: { primary: '#c8102e', secondary: '#ffffff' } },
  netherlands: { id: 'netherlands', name: 'Netherlands', abbr: 'NED', colors: { primary: '#f36c21', secondary: '#ffffff' } },
  france: { id: 'france', name: 'France', abbr: 'FRA', colors: { primary: '#1d3a8a', secondary: '#ffffff' } },
  brazil: { id: 'brazil', name: 'Brazil', abbr: 'BRA', colors: { primary: '#f7d117', secondary: '#009c3b' } },
  spain: { id: 'spain', name: 'Spain', abbr: 'ESP', colors: { primary: '#c60b1e', secondary: '#ffc400' } },
  germany: { id: 'germany', name: 'Germany', abbr: 'GER', colors: { primary: '#1f2937', secondary: '#f4c84a' } },
  argentina: { id: 'argentina', name: 'Argentina', abbr: 'ARG', colors: { primary: '#74acdf', secondary: '#ffffff' } },
  sweden: { id: 'sweden', name: 'Sweden', abbr: 'SWE', colors: { primary: '#006aa7', secondary: '#fecc00' } },
  portugal: { id: 'portugal', name: 'Portugal', abbr: 'POR', colors: { primary: '#046a38', secondary: '#da291c' } },
  wales: { id: 'wales', name: 'Wales', abbr: 'WAL', colors: { primary: '#c8102e', secondary: '#0a9648' } },
  belgium: { id: 'belgium', name: 'Belgium', abbr: 'BEL', colors: { primary: '#111827', secondary: '#f4c84a' } },
  italy: { id: 'italy', name: 'Italy', abbr: 'ITA', colors: { primary: '#1e40af', secondary: '#ffffff' } },
  'republic-of-ireland': { id: 'republic-of-ireland', name: 'Republic of Ireland', abbr: 'IRL', colors: { primary: '#169b62', secondary: '#ffffff' } },
  denmark: { id: 'denmark', name: 'Denmark', abbr: 'DEN', colors: { primary: '#c60c30', secondary: '#ffffff' } },
  norway: { id: 'norway', name: 'Norway', abbr: 'NOR', colors: { primary: '#ba0c2f', secondary: '#00205b' } },
  japan: { id: 'japan', name: 'Japan', abbr: 'JPN', colors: { primary: '#1e3a8a', secondary: '#ffffff' } },
  scotland: { id: 'scotland', name: 'Scotland', abbr: 'SCO', colors: { primary: '#005eb8', secondary: '#ffffff' } },
  switzerland: { id: 'switzerland', name: 'Switzerland', abbr: 'SUI', colors: { primary: '#d52b1e', secondary: '#ffffff' } },
  ghana: { id: 'ghana', name: 'Ghana', abbr: 'GHA', colors: { primary: '#006b3f', secondary: '#fcd116' } },
  'ivory-coast': { id: 'ivory-coast', name: 'Ivory Coast', abbr: 'CIV', colors: { primary: '#f77f00', secondary: '#009e60' } },
  senegal: { id: 'senegal', name: 'Senegal', abbr: 'SEN', colors: { primary: '#00853f', secondary: '#fdef42' } },
  nigeria: { id: 'nigeria', name: 'Nigeria', abbr: 'NGA', colors: { primary: '#008751', secondary: '#ffffff' } },
  greece: { id: 'greece', name: 'Greece', abbr: 'GRE', colors: { primary: '#0d5eaf', secondary: '#ffffff' } },
  'united-states': { id: 'united-states', name: 'United States', abbr: 'USA', colors: { primary: '#1e3a8a', secondary: '#b22234' } },
  morocco: { id: 'morocco', name: 'Morocco', abbr: 'MAR', colors: { primary: '#c1272d', secondary: '#006233' } },
  ecuador: { id: 'ecuador', name: 'Ecuador', abbr: 'ECU', colors: { primary: '#ffdd00', secondary: '#034ea2' } },
  serbia: { id: 'serbia', name: 'Serbia', abbr: 'SRB', colors: { primary: '#c6363c', secondary: '#1c3f94' } },
  hungary: { id: 'hungary', name: 'Hungary', abbr: 'HUN', colors: { primary: '#c8102e', secondary: '#436f4d' } },
  uruguay: { id: 'uruguay', name: 'Uruguay', abbr: 'URU', colors: { primary: '#5cbfeb', secondary: '#ffffff' } },
  paraguay: { id: 'paraguay', name: 'Paraguay', abbr: 'PAR', colors: { primary: '#d52b1e', secondary: '#0038a8' } },
  austria: { id: 'austria', name: 'Austria', abbr: 'AUT', colors: { primary: '#ed2939', secondary: '#ffffff' } },
  'dr-congo': { id: 'dr-congo', name: 'Democratic Republic of the Congo', abbr: 'COD', colors: { primary: '#007fff', secondary: '#f7d618' } },
  australia: { id: 'australia', name: 'Australia', abbr: 'AUS', colors: { primary: '#00843d', secondary: '#ffcd00' } },
  canada: { id: 'canada', name: 'Canada', abbr: 'CAN', colors: { primary: '#d80621', secondary: '#ffffff' } },
  'northern-ireland': { id: 'northern-ireland', name: 'Northern Ireland', abbr: 'NIR', colors: { primary: '#1b7f4b', secondary: '#ffffff' } },
  finland: { id: 'finland', name: 'Finland', abbr: 'FIN', colors: { primary: '#1d4ed8', secondary: '#ffffff' } },
  jamaica: { id: 'jamaica', name: 'Jamaica', abbr: 'JAM', colors: { primary: '#009b3a', secondary: '#fed100' } },
  colombia: { id: 'colombia', name: 'Colombia', abbr: 'COL', colors: { primary: '#fcd116', secondary: '#003893' } },
  'south-korea': { id: 'south-korea', name: 'South Korea', abbr: 'KOR', colors: { primary: '#c60c30', secondary: '#003478' } },
  'puerto-rico': { id: 'puerto-rico', name: 'Puerto Rico', abbr: 'PUR', colors: { primary: '#d52b1e', secondary: '#0050a4' } },
  philippines: { id: 'philippines', name: 'Philippines', abbr: 'PHI', colors: { primary: '#0038a8', secondary: '#ce1126' } },
  mexico: { id: 'mexico', name: 'Mexico', abbr: 'MEX', colors: { primary: '#006847', secondary: '#ce1126' } },
  algeria: { id: 'algeria', name: 'Algeria', abbr: 'ALG', colors: { primary: '#006233', secondary: '#d21034' } },
  slovenia: { id: 'slovenia', name: 'Slovenia', abbr: 'SVN', colors: { primary: '#005da4', secondary: '#ffffff' } },
};

/** The 32 men's national teams in the game: the 32 nationalities with the most players in the Premier League squads. */
export const MEN_WORLD_CUP_NATIONS: string[] = [
  'england', 'netherlands', 'france', 'brazil', 'spain', 'germany', 'argentina', 'sweden',
  'portugal', 'wales', 'belgium', 'italy', 'republic-of-ireland', 'denmark', 'norway', 'japan',
  'scotland', 'switzerland', 'ghana', 'ivory-coast', 'senegal', 'nigeria', 'greece', 'united-states',
  'morocco', 'ecuador', 'serbia', 'hungary', 'uruguay', 'paraguay', 'austria', 'dr-congo',
];

/** The 32 women's national teams in the game: every nationality in the Women's Super League squads. */
export const WOMEN_WORLD_CUP_NATIONS: string[] = [
  'england', 'japan', 'france', 'spain', 'netherlands', 'norway', 'sweden', 'scotland',
  'australia', 'germany', 'republic-of-ireland', 'united-states', 'canada', 'switzerland', 'wales', 'northern-ireland',
  'finland', 'denmark', 'jamaica', 'nigeria', 'colombia', 'italy', 'greece', 'south-korea',
  'serbia', 'puerto-rico', 'belgium', 'philippines', 'slovenia', 'austria', 'mexico', 'algeria',
];

const NATION_TEAM_PREFIX = 'intl:';

export function nationsForLeague(leagueId: LeagueId): NationBrand[] {
  const ids = leagueId === 'women' ? WOMEN_WORLD_CUP_NATIONS : MEN_WORLD_CUP_NATIONS;
  return ids.map((id) => NATIONS[id]).filter((nation): nation is NationBrand => Boolean(nation));
}

export function nationForId(id: string): NationBrand | undefined {
  return NATIONS[id];
}

export function nationForName(name: string): NationBrand | undefined {
  return Object.values(NATIONS).find((nation) => nation.name === name);
}

export function nationTeamId(nationId: string): string {
  return `${NATION_TEAM_PREFIX}${nationId}`;
}

export function isNationTeamId(teamId: string): boolean {
  return teamId.startsWith(NATION_TEAM_PREFIX);
}

/** Nation id for a national-team id like "intl:england"; null for club ids. */
export function parseNationTeamId(teamId: string): string | null {
  if (!isNationTeamId(teamId)) return null;
  const id = teamId.slice(NATION_TEAM_PREFIX.length);
  return NATIONS[id] ? id : null;
}

/** Display name for a national-team id, or null when the id is not a national team. */
export function nationTeamName(teamId: string): string | null {
  const id = parseNationTeamId(teamId);
  return id ? NATIONS[id].name : null;
}
