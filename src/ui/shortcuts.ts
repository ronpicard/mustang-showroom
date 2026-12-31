import { CAMERA_PRESETS } from '../car/types.ts'
import type { CameraPreset } from '../car/types.ts'

export type ShortcutAction =
  | 'explode' | 'hood' | 'doors' | 'trunk' | 'headlights' | 'engine' | 'turntable'
  | 'paint' | 'mute' | 'parts' | 'about' | 'escape' | 'rev'

export type Shortcut = { camera: CameraPreset } | { action: ShortcutAction }

const LETTERS: Readonly<Record<string, ShortcutAction>> = {
  e: 'explode', h: 'hood', d: 'doors', t: 'trunk', l: 'headlights', s: 'engine', r: 'turntable',
  p: 'paint', m: 'mute', b: 'parts', i: 'about', '?': 'about', escape: 'escape', ' ': 'rev',
}

/** Every binding, for the Controls page. */
export const SHORTCUT_LEGEND: readonly { label: string; keys: string }[] = [
  { label: 'Camera views', keys: '1 – 9' },
  { label: 'Pull apart / put together', keys: 'E' },
  { label: 'Hood', keys: 'H' },
  { label: 'Doors', keys: 'D' },
  { label: 'Trunk', keys: 'T' },
  { label: 'Headlights', keys: 'L' },
  { label: 'Start / stop engine', keys: 'S' },
  { label: 'Rev (hold, engine running)', keys: 'Space' },
  { label: 'Turntable', keys: 'R' },
  { label: 'Next paint', keys: 'P' },
  { label: 'Sound', keys: 'M' },
  { label: 'Parts list', keys: 'B' },
  { label: 'About', keys: '? / I' },
  { label: 'Close / deselect', keys: 'Esc' },
]

/** What a key press means here, or null for one that belongs to the browser. */
export function shortcutFor(event: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean }): Shortcut | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null
  if (/^[1-9]$/.test(event.key)) {
    const camera = CAMERA_PRESETS[Number(event.key) - 1]
    return camera ? { camera } : null
  }
  const action = LETTERS[event.key.toLowerCase()]
  return action ? { action } : null
}
