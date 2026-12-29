import {
  CLUBS_BY_LEAGUE,
  CREST_FILES,
  LEAGUE_IDS,
  LEAGUE_LOGO_FILES,
  assetUrl,
} from './clubs';
import { REAL_SQUADS, type SquadSeed } from './squads';
import type { Career, LeagueId, Player } from './types';

/** Live data feed written by scripts/build-live-data.mjs into public/data/. */
export const LIVE_FEED_PATH = 'data/live.json';
/** How often an open game checks the feed for newer squads or crests. */
export const LIVE_POLL_MS = 30000;

export interface LiveFeed {
  version: string;
  updatedAt: string;
  squads: Record<string, SquadSeed[]>;
  /** Club id -> relative crest path, including a cache-busting version query. */
  crests: Record<string, string>;
  /** League id -> relative logo path, including a cache-busting version query. */
  logos: Record<LeagueId, string>;
}

const CLUB_IDS: string[] = LEAGUE_IDS.flatMap((leagueId) => CLUBS_BY_LEAGUE[leagueId].map((club) => club.id));
const RELATIVE_ASSET = /^[a-z0-9][a-z0-9/_.-]*(\?v=[a-z0-9]+)?$/i;

// Squads used for new careers. Starts as the built-in list and is replaced when a newer feed arrives.
let activeSquads: Record<string, SquadSeed[]> = REAL_SQUADS;

export function squadsForNewCareer(): Record<string, SquadSeed[]> {
  return activeSquads;
}

export function setActiveSquads(squads: Record<string, SquadSeed[]>): void {
  activeSquads = squads;
}

function isSeed(value: unknown): value is SquadSeed {
  if (!value || typeof value !== 'object') return false;
  const seed = value as Record<string, unknown>;
  return (
    typeof seed.name === 'string' &&
    seed.name.trim().length > 0 &&
    typeof seed.number === 'number' &&
    Number.isInteger(seed.number) &&
    seed.number >= 0 &&
    seed.number <= 999 &&
    typeof seed.age === 'number' &&
    Number.isInteger(seed.age) &&
    seed.age >= 15 &&
    seed.age <= 60 &&
    typeof seed.nationality === 'string' &&
    seed.nationality.trim().length > 0
  );
}

function isAssetPath(value: unknown): value is string {
  return typeof value === 'string' && RELATIVE_ASSET.test(value) && !value.includes('..');
}

/** Check an untrusted feed before the game uses it. Invalid feeds are ignored. */
export function normalizeFeed(raw: unknown): LiveFeed | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  if (typeof data.version !== 'string' || data.version.length === 0) return null;
  if (typeof data.updatedAt !== 'string' || Number.isNaN(Date.parse(data.updatedAt))) return null;
  if (!data.squads || typeof data.squads !== 'object') return null;

  const rawSquads = data.squads as Record<string, unknown>;
  const squads: Record<string, SquadSeed[]> = {};
  for (const clubId of CLUB_IDS) {
    const list = rawSquads[clubId];
    if (!Array.isArray(list) || list.length !== 20 || !list.every(isSeed)) return null;
    const numbers = new Set<number>();
    const seeds: SquadSeed[] = [];
    for (const seed of list) {
      if (numbers.has(seed.number)) return null;
      numbers.add(seed.number);
      seeds.push({
        name: seed.name.trim(),
        number: seed.number,
        age: seed.age,
        nationality: seed.nationality.trim(),
      });
    }
    squads[clubId] = seeds;
  }

  const rawCrests =
    data.crests && typeof data.crests === 'object' ? (data.crests as Record<string, unknown>) : {};
  const crests: Record<string, string> = {};
  for (const clubId of CLUB_IDS) {
    const value = rawCrests[clubId];
    crests[clubId] = isAssetPath(value) ? value : CREST_FILES[clubId];
  }

  const rawLogos =
    data.logos && typeof data.logos === 'object' ? (data.logos as Record<string, unknown>) : {};
  const logos: Record<LeagueId, string> = {
    men: isAssetPath(rawLogos.men) ? rawLogos.men : LEAGUE_LOGO_FILES.men,
    women: isAssetPath(rawLogos.women) ? rawLogos.women : LEAGUE_LOGO_FILES.women,
  };

  return { version: data.version, updatedAt: data.updatedAt, squads, crests, logos };
}

export async function fetchLiveFeed(signal?: AbortSignal): Promise<LiveFeed> {
  const url = assetUrl(`${LIVE_FEED_PATH}?t=${Date.now()}`);
  const response = await fetch(url, {
    cache: 'no-store',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!response.ok) throw new Error(`Live feed request failed (${response.status})`);
  const feed = normalizeFeed(await response.json());
  if (!feed) throw new Error('Live feed is not valid');
  return feed;
}

export function resolveFeedAssets(feed: LiveFeed): {
  crests: Record<string, string>;
  logos: Record<LeagueId, string>;
} {
  const crests: Record<string, string> = {};
  for (const clubId of CLUB_IDS) {
    crests[clubId] = assetUrl(feed.crests[clubId] ?? CREST_FILES[clubId]);
  }
  return {
    crests,
    logos: { men: assetUrl(feed.logos.men), women: assetUrl(feed.logos.women) },
  };
}

/**
 * Bring the real players in a career up to date with a squad list without touching
 * game data such as ratings, contracts, morale or the user's tactics. A player is
 * matched by the fixed slot id used at career creation and only updated while they
 * still play for their original club. Ages follow the live list at the game's
 * current season, so real players still age normally when a season rolls over.
 */
export function applySquadsToCareer(
  career: Career,
  squads: Record<string, SquadSeed[]>,
): { career: Career; changed: number } {
  let players: Record<string, Player> | null = null;
  let changed = 0;

  for (const leagueId of LEAGUE_IDS) {
    for (const club of CLUBS_BY_LEAGUE[leagueId]) {
      const seeds = squads[club.id];
      if (!seeds) continue;
      const teamId = `${club.id}__${leagueId}`;
      const realIds = new Set<string>();
      let teamTouched = false;

      for (let slot = 0; slot < seeds.length; slot += 1) {
        const seed = seeds[slot];
        const id = `${leagueId}-${club.id}-${slot + 1}`;
        const player = (players ?? career.players)[id];
        if (!player || player.teamId !== teamId) continue;
        realIds.add(id);
        // The live list gives the age for season 1 (2027/28); later seasons add a year each.
        const age = seed.age + Math.max(0, career.season - 1);
        if (
          player.name === seed.name &&
          player.number === seed.number &&
          player.age === age &&
          player.nationality === seed.nationality
        ) {
          continue;
        }
        players ??= { ...career.players };
        players[id] = {
          ...players[id],
          name: seed.name,
          number: seed.number,
          age,
          nationality: seed.nationality,
        };
        teamTouched = true;
        changed += 1;
      }

      if (!teamTouched || !players) continue;
      const working: Record<string, Player> = players;
      const teamPlayers = Object.values(working).filter((player) => player.teamId === teamId);

      // Real squad numbers are unique in a valid feed. If a new number clashes with a
      // generated or signed player, that player moves to the next free shirt number.
      const taken = new Set<number>();
      for (const player of teamPlayers) {
        if (realIds.has(player.id)) taken.add(player.number);
      }
      for (const player of teamPlayers) {
        if (realIds.has(player.id)) continue;
        if (!taken.has(player.number)) {
          taken.add(player.number);
          continue;
        }
        let free = 2;
        while (free < 100 && taken.has(free)) free += 1;
        taken.add(free);
        working[player.id] = { ...player, number: free };
      }
    }
  }

  if (!players) return { career, changed: 0 };
  return { career: { ...career, players, updatedAt: Date.now() }, changed };
}
