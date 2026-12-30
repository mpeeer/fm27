export const CAMERA_MODE_IDS = ['pitch', 'firstperson', 'broadcast', 'tactical'] as const;

export type CameraMode = (typeof CAMERA_MODE_IDS)[number];

/** Aspect ratio at which the pitch is wide enough for the landscape framing. */
export const WIDE_ASPECT = 1.15;

export interface CameraModeOption {
  id: CameraMode;
  label: string;
  short: string;
  blurb: string;
}

export const CAMERA_MODES: CameraModeOption[] = [
  {
    id: 'pitch',
    label: 'On the Pitch',
    short: 'Pitch',
    blurb: 'A low chase camera just behind your player. This is the closest view of the action.',
  },
  {
    id: 'firstperson',
    label: 'First Person',
    short: 'First Person',
    blurb: 'A player-height view from just behind your player’s head, with your own body and nearby players hidden.',
  },
  {
    id: 'broadcast',
    label: 'Broadcast',
    short: 'Broadcast',
    blurb: 'A low side-on TV camera that follows the ball across the pitch.',
  },
  {
    id: 'tactical',
    label: 'Tactical',
    short: 'Tactical',
    blurb: 'A high wide view of the whole pitch for reading shape and space.',
  },
];

export function isCameraMode(value: unknown): value is CameraMode {
  return typeof value === 'string' && (CAMERA_MODE_IDS as readonly string[]).includes(value);
}

export function cameraModeOption(id: CameraMode): CameraModeOption {
  return CAMERA_MODES.find((mode) => mode.id === id) ?? CAMERA_MODES[0];
}

export function nextCameraMode(id: CameraMode): CameraMode {
  const index = CAMERA_MODE_IDS.indexOf(id);
  return CAMERA_MODE_IDS[(index + 1) % CAMERA_MODE_IDS.length];
}

/** True when the camera sits behind the play and looks down the pitch toward the goal. */
export function cameraAlongPitch(mode: CameraMode, wide: boolean): boolean {
  return mode === 'pitch' || mode === 'firstperson' || (mode === 'tactical' && !wide);
}

/** Direction of the user's attack: +1 toward x = PITCH_L, -1 toward x = 0. */
export function attackDirFor(team: 0 | 1, half: 1 | 2): 1 | -1 {
  return team === 0 ? (half === 1 ? 1 : -1) : half === 1 ? -1 : 1;
}

export function isWideView(width: number, height: number): boolean {
  return width / Math.max(1, height) >= WIDE_ASPECT;
}
