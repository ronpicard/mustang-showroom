import { useEffect, useRef } from 'react'
import { CAMERA_PRESETS } from '../car/types.ts'
import type { CameraPreset } from '../car/types.ts'
import Icon, { type IconName } from './Icon.tsx'

interface ToolbarProps {
  cameraPreset: CameraPreset | 'custom' | 'part'
  onCameraPreset: (preset: CameraPreset) => void
  partsOpen: boolean
  onToggleParts: () => void
  turntable: boolean
  onToggleTurntable: () => void
  headlights: boolean
  onToggleHeadlights: () => void
  muted: boolean
  onToggleMute: () => void
  onOpenAbout: () => void
}

const CAMERA_LABEL: Record<CameraPreset, string> = {
  showcase: 'Showcase',
  front: 'Front',
  rearThreeQuarter: 'Rear ¾',
  side: 'Side',
  rear: 'Rear',
  top: 'Top',
  engine: 'Engine',
  interior: 'Interior',
  wheel: 'Wheel',
}

function Toggle({ icon, label, on, onClick, className = '' }: {
  icon: IconName
  label: string
  on?: boolean
  onClick: () => void
  className?: string
}) {
  return (
    <button type="button" className={`icon-button ${className}`} aria-label={label} title={label} aria-pressed={on} onClick={onClick}>
      <Icon name={icon} />
    </button>
  )
}

/** The slim bar along the top: the parts list, the camera views and the room's switches. */
export default function Toolbar(props: ToolbarProps) {
  const cameras = useRef<HTMLElement>(null)
  // On a phone the row scrolls, and a view can also be chosen from the keyboard.
  useEffect(() => {
    const row = cameras.current
    const current = row?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (row && current) row.scrollLeft = current.offsetLeft - row.offsetLeft - (row.clientWidth - current.offsetWidth) / 2
  }, [props.cameraPreset])
  return (
    <header className="topbar" data-docked="true">
      <div className="topbar-brand">
        <Toggle icon="parts" label="Parts list" on={props.partsOpen} onClick={props.onToggleParts} className="desk-only" />
        <h1>Mustang <span>Showroom</span></h1>
      </div>
      <nav ref={cameras} className="cameras" aria-label="Camera views">
        {CAMERA_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            className="camera"
            aria-pressed={props.cameraPreset === preset}
            onClick={() => props.onCameraPreset(preset)}
          >
            {CAMERA_LABEL[preset]}
          </button>
        ))}
      </nav>
      <div className="topbar-actions">
        <Toggle icon="turntable" label="Turntable" on={props.turntable} onClick={props.onToggleTurntable} />
        <Toggle icon="lights" label="Headlights" on={props.headlights} onClick={props.onToggleHeadlights} />
        <Toggle icon={props.muted ? 'muted' : 'sound'} label="Sound" on={!props.muted} onClick={props.onToggleMute} />
        <Toggle icon="about" label="About the car and controls" onClick={props.onOpenAbout} />
      </div>
    </header>
  )
}
