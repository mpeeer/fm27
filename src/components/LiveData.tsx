import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { RefreshCw } from 'lucide-react';
import { ASSET_VERSIONS } from '../game/asset-manifest';
import { CREST_FILES, LEAGUE_LOGO_FILES, assetUrl } from '../game/clubs';
import { LIVE_POLL_MS, fetchLiveFeed, resolveFeedAssets, type LiveFeed } from '../game/live';
import type { LeagueId } from '../game/types';

function versioned(file: string): string {
  const version = ASSET_VERSIONS[file];
  return version ? `${file}?v=${version}` : file;
}

// Same versioned URLs the feed carries, so the first paint does not reload every crest.
const STATIC_CRESTS: Record<string, string> = Object.fromEntries(
  Object.entries(CREST_FILES).map(([clubId, file]) => [clubId, assetUrl(versioned(file))]),
);
const STATIC_LOGOS: Record<LeagueId, string> = {
  men: assetUrl(versioned(LEAGUE_LOGO_FILES.men)),
  women: assetUrl(versioned(LEAGUE_LOGO_FILES.women)),
};

export type LiveStatus = 'checking' | 'live' | 'offline';

export interface LiveStatusValue {
  status: LiveStatus;
  lastSync: number | null;
  /** True once a feed has been applied, so the badge can say what is still in use offline. */
  hasFeed: boolean;
  refresh: () => void;
}

export interface LiveAssetsValue {
  crests: Record<string, string>;
  logos: Record<LeagueId, string>;
}

const LiveAssetsContext = createContext<LiveAssetsValue>({ crests: STATIC_CRESTS, logos: STATIC_LOGOS });
const LiveFeedContext = createContext<LiveFeed | null>(null);
const LiveStatusContext = createContext<LiveStatusValue>({
  status: 'checking',
  lastSync: null,
  hasFeed: false,
  refresh: () => {},
});

/** Crest and logo URLs. The value changes only when a new feed version brings new assets. */
export function useLiveAssets(): LiveAssetsValue {
  return useContext(LiveAssetsContext);
}

/** Latest valid feed, or null before the first sync. The value changes only on a new feed version. */
export function useLiveFeed(): LiveFeed | null {
  return useContext(LiveFeedContext);
}

/** Sync status and manual refresh for the live data badge. */
export function useLiveData(): LiveStatusValue {
  return useContext(LiveStatusContext);
}

// Crest and logo images that failed to load (for example during a short network drop)
// listen here and try again after the next successful check, even if the URL is unchanged.
const syncListeners = new Set<() => void>();

export function subscribeLiveSync(listener: () => void): () => void {
  syncListeners.add(listener);
  return () => {
    syncListeners.delete(listener);
  };
}

/**
 * Polls data/live.json on load, every 30 seconds, and whenever the tab regains focus
 * or the network returns. A feed is applied only when its version is new and its
 * updatedAt is not older than the feed already in use. When that happens the crest
 * and logo URLs switch at once; App applies the new squads to the open career and
 * to new careers.
 */
export function LiveDataProvider({ children }: { children: ReactNode }) {
  const [feed, setFeed] = useState<LiveFeed | null>(null);
  const [status, setStatus] = useState<LiveStatus>('checking');
  const [lastSync, setLastSync] = useState<number | null>(null);
  const activeRequest = useRef<AbortController | null>(null);
  const feedRef = useRef<LiveFeed | null>(null);

  const check = useCallback(async (manual: boolean) => {
    if (activeRequest.current) {
      if (!manual) return;
      activeRequest.current.abort();
    }
    const controller = new AbortController();
    activeRequest.current = controller;
    if (manual) setStatus('checking');
    try {
      const next = await fetchLiveFeed(controller.signal);
      if (activeRequest.current !== controller) return;
      activeRequest.current = null;
      const previous = feedRef.current;
      const newer =
        !previous ||
        (previous.version !== next.version && Date.parse(next.updatedAt) >= Date.parse(previous.updatedAt));
      if (newer) {
        feedRef.current = next;
        setFeed(next);
      }
      setStatus('live');
      setLastSync(Date.now());
      syncListeners.forEach((listener) => listener());
    } catch {
      if (activeRequest.current !== controller) return;
      activeRequest.current = null;
      setStatus('offline');
    }
  }, []);

  useEffect(() => {
    void check(false);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void check(false);
    }, LIVE_POLL_MS);
    const recheck = () => {
      if (document.visibilityState === 'visible') void check(false);
    };
    window.addEventListener('focus', recheck);
    window.addEventListener('online', recheck);
    document.addEventListener('visibilitychange', recheck);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', recheck);
      window.removeEventListener('online', recheck);
      document.removeEventListener('visibilitychange', recheck);
      activeRequest.current?.abort();
      activeRequest.current = null;
    };
  }, [check]);

  const refresh = useCallback(() => {
    void check(true);
  }, [check]);

  const assets = useMemo<LiveAssetsValue>(
    () => (feed ? resolveFeedAssets(feed) : { crests: STATIC_CRESTS, logos: STATIC_LOGOS }),
    [feed],
  );
  const statusValue = useMemo<LiveStatusValue>(
    () => ({ status, lastSync, hasFeed: feed !== null, refresh }),
    [status, lastSync, feed, refresh],
  );

  return (
    <LiveStatusContext.Provider value={statusValue}>
      <LiveFeedContext.Provider value={feed}>
        <LiveAssetsContext.Provider value={assets}>{children}</LiveAssetsContext.Provider>
      </LiveFeedContext.Provider>
    </LiveStatusContext.Provider>
  );
}

/** Small status control shown on the title screen and in the game header. */
export function LiveBadge({ className = '' }: { className?: string }) {
  const live = useLiveData();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, []);

  const ageSeconds = live.lastSync === null ? null : Math.max(0, Math.round((now - live.lastSync) / 1000));
  const syncLabel =
    ageSeconds === null
      ? ''
      : ageSeconds < 10
        ? 'synced just now'
        : ageSeconds < 60
          ? `synced ${ageSeconds} s ago`
          : `synced ${Math.round(ageSeconds / 60)} min ago`;
  const label = live.status === 'live' ? 'Live data' : live.status === 'checking' ? 'Checking…' : 'Data offline';
  const title =
    live.status === 'offline'
      ? live.hasFeed
        ? 'The live data feed is not reachable. The last synced squads, crests and logos are still in use. Press to try again.'
        : 'The live data feed is not reachable. The built-in squad list and crests are still in use. Press to try again.'
      : `Squads, crests and logos refresh automatically every 30 seconds${syncLabel ? ` (${syncLabel})` : ''}. Press to check now.`;

  return (
    <button
      type="button"
      className={`live-badge live-${live.status} ${className}`.trim()}
      onClick={live.refresh}
      title={title}
      aria-label={title}
    >
      <span className="live-badge-dot" aria-hidden="true" />
      <span className="live-badge-text">{label}</span>
      {live.status === 'live' && syncLabel ? <small>{syncLabel}</small> : null}
      <RefreshCw size={12} className={live.status === 'checking' ? 'live-badge-spin' : ''} aria-hidden="true" />
    </button>
  );
}
