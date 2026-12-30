import { DIFFICULTIES, HALF_LENGTHS, type Difficulty, type HalfLength } from './game/arcade';
import { isCameraMode, type CameraMode } from './game/cameraModes';

export interface ArcadePrefs {
  difficulty: Difficulty;
  halfLength: HalfLength;
  camera: CameraMode;
}

export const ARCADE_PREFS_KEY = 'football27-arcade-v1';

const DEFAULTS: ArcadePrefs = { difficulty: 'Semi-Pro', halfLength: 'normal', camera: 'pitch' };

export function loadArcadePrefs(): ArcadePrefs {
  try {
    const raw = localStorage.getItem(ARCADE_PREFS_KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<ArcadePrefs>;
    const difficulty = DIFFICULTIES.includes(parsed.difficulty as Difficulty) ? (parsed.difficulty as Difficulty) : DEFAULTS.difficulty;
    const halfLength = HALF_LENGTHS.some((h) => h.id === parsed.halfLength) ? (parsed.halfLength as HalfLength) : DEFAULTS.halfLength;
    const camera = isCameraMode(parsed.camera) ? parsed.camera : DEFAULTS.camera;
    return { difficulty, halfLength, camera };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveArcadePrefs(prefs: ArcadePrefs): void {
  try {
    localStorage.setItem(ARCADE_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Storage can be unavailable in private mode; preferences simply fall back to defaults.
  }
}
