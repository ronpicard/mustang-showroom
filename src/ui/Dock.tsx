import { useState } from 'react'
import { PAINTS, paintById } from '../car/paints.ts'
import type { HingedPartId, PaintId } from '../car/types.ts'
import Icon, { type IconName } from './Icon.tsx'

type DockTab = 'paint' | 'explode' | 'open' | 'engine'

interface DockProps {
  hidden: boolean
  paint: PaintId
  onSelectPaint: (id: PaintId) => void
  explode: number
  onExplode: (value: number) => void
  open: Record<HingedPartId, boolean>
  onToggleHood: () => void
  onToggleDoors: () => void
  onToggleTrunk: () => void
  engineRunning: boolean
  onToggleEngine: () => void
  onRevStart: () => void
  onRevEnd: () => void
  partsOpen: boolean
  onToggleParts: () => void
}

const TABS: readonly { id: DockTab; label: string; icon: IconName }[] = [
  { id: 'paint', label: 'Paint', icon: 'paint' },
  { id: 'explode', label: 'Explode', icon: 'explode' },
  { id: 'open', label: 'Open', icon: 'open' },
  { id: 'engine', label: 'Engine', icon: 'engine' },
]

/**
 * What a visitor does to the car. One row on a wide window; on a narrow one the same four groups
 * take turns above a tab bar, so the dock never grows past two rows.
 */
export default function Dock(props: DockProps) {
  const [tab, setTab] = useState<DockTab>('paint')
  const { explode, engineRunning, open } = props
  const doorsOpen = open.doorLeft && open.doorRight

  return (
    <section className="dock" data-docked={!props.hidden} data-tab={tab} aria-label="Car controls" inert={props.hidden}>
      <div className="dock-group" data-group="paint" role="group" aria-label="Paint">
        <div className="swatches">
          {PAINTS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className="swatch"
              aria-pressed={props.paint === entry.id}
              aria-label={entry.name}
              title={entry.name}
              style={{ '--paint': entry.hex } as React.CSSProperties}
              onClick={() => props.onSelectPaint(entry.id)}
            />
          ))}
        </div>
        <output className="paint-name">{paintById(props.paint).name}</output>
      </div>

      <div className="dock-group" data-group="explode" role="group" aria-label="Exploded view">
        <input
          type="range"
          min={0}
          max={100}
          value={explode}
          aria-label="Explode"
          aria-valuetext={explode === 0 ? 'Assembled' : `${explode}% apart`}
          style={{ '--value': `${explode}%` } as React.CSSProperties}
          onChange={(event) => props.onExplode(Number(event.target.value))}
        />
        <button type="button" className="button explode-button" onClick={() => props.onExplode(explode > 0 ? 0 : 100)}>
          {explode > 0 ? 'Assemble' : 'Explode'}
        </button>
      </div>

      <div className="dock-group" data-group="open" role="group" aria-label="Open and close">
        <button type="button" className="button" aria-pressed={open.hood} onClick={props.onToggleHood}>Hood</button>
        <button type="button" className="button" aria-pressed={doorsOpen} onClick={props.onToggleDoors}>Doors</button>
        <button type="button" className="button" aria-pressed={open.trunkLid} onClick={props.onToggleTrunk}>Trunk</button>
      </div>

      <div className="dock-group" data-group="engine" role="group" aria-label="Engine">
        <button type="button" className="button engine-button" onClick={props.onToggleEngine}>
          {engineRunning ? 'Stop' : 'Start'}<span className="visually-hidden"> engine</span>
        </button>
        <button
          type="button"
          className="button rev-button"
          disabled={!engineRunning}
          title="Hold to rev"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId)
            props.onRevStart()
          }}
          onPointerUp={props.onRevEnd}
          onPointerCancel={props.onRevEnd}
          onLostPointerCapture={props.onRevEnd}
          onContextMenu={(event) => event.preventDefault()}
          onKeyDown={(event) => {
            if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) props.onRevStart()
          }}
          onKeyUp={props.onRevEnd}
          onBlur={props.onRevEnd}
        >
          Rev
        </button>
      </div>

      <div className="dock-tabs" role="group" aria-label="Choose controls">
        {TABS.map(({ id, label, icon }) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>
            <Icon name={icon} />
            {label}
          </button>
        ))}
        <button type="button" aria-expanded={props.partsOpen} onClick={props.onToggleParts}>
          <Icon name="parts" />
          Parts
        </button>
      </div>
    </section>
  )
}
