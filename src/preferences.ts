import { AREA_SCREENS, isScreenId, type AreaId, type ScreenId } from './navigation';

export const PREFS_KEY = 'football27-prefs-v1';

export type Density = 'default' | 'detailed' | 'condensed';

export type ShortcutActionId = AreaId | 'matchday' | 'messages' | 'preferences';

export interface ShortcutActionDef {
  id: ShortcutActionId;
  label: string;
  defaultKey: string;
}

/** Editable keyboard shortcuts. Single keys are used unless a modifier is held. */
export const SHORTCUT_ACTIONS: ShortcutActionDef[] = [
  { id: 'portal', label: 'Open Portal', defaultKey: '1' },
  { id: 'squad', label: 'Open Squad', defaultKey: '2' },
  { id: 'tactics', label: 'Open Tactics', defaultKey: '3' },
  { id: 'recruitment', label: 'Open Recruitment', defaultKey: '4' },
  { id: 'training', label: 'Open Training', defaultKey: '5' },
  { id: 'club', label: 'Open Club', defaultKey: '6' },
  { id: 'international', label: 'Open International', defaultKey: '7' },
  { id: 'matchday', label: 'Go to Matchday', defaultKey: 'm' },
  { id: 'messages', label: 'Open Messages', defaultKey: 'i' },
  { id: 'preferences', label: 'Open Preferences', defaultKey: 'p' },
];

export const TILE_CHOICES = {
  side: [
    { id: 'pulse', label: 'League pulse' },
    { id: 'squad', label: 'Squad snapshot' },
  ],
  table: [
    { id: 'table', label: 'League table' },
    { id: 'inbox', label: 'Club inbox' },
  ],
} as const;

export type SideTile = (typeof TILE_CHOICES.side)[number]['id'];
export type TableTile = (typeof TILE_CHOICES.table)[number]['id'];

export interface TilePrefs {
  side: SideTile;
  table: TableTile;
}

export interface Prefs {
  density: Density;
  landing: Record<AreaId, ScreenId>;
  shortcuts: Record<ShortcutActionId, string>;
  bookmarks: ScreenId[];
  tiles: TilePrefs;
}

export const DENSITY_OPTIONS: { id: Density; label: string; hint: string }[] = [
  { id: 'default', label: 'Default', hint: 'Balanced spacing for most screens.' },
  { id: 'detailed', label: 'Detailed', hint: 'Larger text and roomier rows for easier reading.' },
  { id: 'condensed', label: 'Condensed', hint: 'Tighter rows and fewer sub-labels so more fits on screen.' },
];

export const LANDING_AREAS: { id: AreaId; label: string }[] = [
  { id: 'portal', label: 'Portal' },
  { id: 'squad', label: 'Squad' },
  { id: 'tactics', label: 'Tactics' },
  { id: 'recruitment', label: 'Recruitment' },
  { id: 'training', label: 'Training' },
  { id: 'club', label: 'Club' },
  { id: 'international', label: 'International' },
];

const DEFAULT_LANDING: Record<AreaId, ScreenId> = {
  portal: 'portal/overview',
  squad: 'squad/first-team',
  tactics: 'tactics/board',
  recruitment: 'recruitment/market',
  training: 'training/planner',
  club: 'club/office',
  international: 'international/team',
};

export const DEFAULT_BOOKMARKS: ScreenId[] = [
  'squad/first-team',
  'recruitment/market',
  'training/planner',
];

export function defaultShortcuts(): Record<ShortcutActionId, string> {
  return Object.fromEntries(SHORTCUT_ACTIONS.map((a) => [a.id, a.defaultKey])) as Record<ShortcutActionId, string>;
}

export function defaultPrefs(): Prefs {
  return {
    density: 'default',
    landing: { ...DEFAULT_LANDING },
    shortcuts: defaultShortcuts(),
    bookmarks: [...DEFAULT_BOOKMARKS],
    tiles: { side: 'pulse', table: 'table' },
  };
}

/** A screen can be a landing spot or bookmark only when it lives inside a primary area. */
export function isAreaScreen(area: AreaId, screen: string): screen is ScreenId {
  return isScreenId(screen) && AREA_SCREENS[area].some((s) => s.id === screen);
}

export function loadPrefs(): Prefs {
  const base = defaultPrefs();
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return base;
    const data = JSON.parse(raw) as Partial<Prefs>;
    const density: Density =
      data.density === 'detailed' || data.density === 'condensed' || data.density === 'default' ? data.density : base.density;

    const landing = { ...base.landing };
    if (data.landing && typeof data.landing === 'object') {
      for (const area of LANDING_AREAS) {
        const value = (data.landing as Record<string, unknown>)[area.id];
        if (typeof value === 'string' && isAreaScreen(area.id, value)) landing[area.id] = value;
      }
    }

    // Every action ends up with a unique key, even when saved data has clashes.
    const shortcuts = { ...base.shortcuts };
    const savedShortcuts = data.shortcuts && typeof data.shortcuts === 'object' ? (data.shortcuts as Record<string, unknown>) : {};
    const used = new Set<string>();
    for (const action of SHORTCUT_ACTIONS) {
      const raw = savedShortcuts[action.id];
      const value = typeof raw === 'string' && raw.length > 0 && raw.length <= 12 ? raw : null;
      if (value && !used.has(value.toLowerCase())) {
        shortcuts[action.id] = value;
        used.add(value.toLowerCase());
        continue;
      }
      let fallback = action.defaultKey;
      if (used.has(fallback.toLowerCase())) {
        let n = 1;
        while (used.has(`f${n}`)) n += 1;
        fallback = `F${n}`;
      }
      shortcuts[action.id] = fallback;
      used.add(fallback.toLowerCase());
    }

    const bookmarks: ScreenId[] = [];
    if (Array.isArray(data.bookmarks)) {
      for (const item of data.bookmarks) {
        if (typeof item === 'string' && isScreenId(item) && item !== 'matchday' && !bookmarks.includes(item)) {
          bookmarks.push(item);
        }
      }
    } else {
      bookmarks.push(...base.bookmarks);
    }

    const tiles = { ...base.tiles };
    if (data.tiles && typeof data.tiles === 'object') {
      const tileData = data.tiles as unknown as Record<string, unknown>;
      const side = tileData.side;
      const table = tileData.table;
      if (side === 'pulse' || side === 'squad') tiles.side = side;
      if (table === 'table' || table === 'inbox') tiles.table = table;
    }

    return { density, landing, shortcuts, bookmarks, tiles };
  } catch {
    return base;
  }
}

export function savePrefs(prefs: Prefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Preferences are a convenience: ignore storage failures (private mode, quota).
  }
}

/** Normalises a keyboard event into the short label stored in preferences. Modifier combos are left to the browser. */
export function shortcutFromEvent(event: KeyboardEvent): string | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  if (event.key === 'Escape' || event.key === 'Tab' || event.key === 'Enter' || event.key === 'Backspace' || event.key === ' ') {
    return null;
  }
  if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'OS'].includes(event.key)) return null;
  return event.key.length === 1 ? event.key.toLowerCase() : event.key;
}

export function shortcutLabel(key: string): string {
  if (key === ' ') return 'Space';
  const parts = key.split('+');
  const last = parts[parts.length - 1];
  const names: Record<string, string> = { ' ': 'Space', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
  parts[parts.length - 1] = names[last] ?? (last.length === 1 ? last.toUpperCase() : last);
  return parts.join(' + ');
}
