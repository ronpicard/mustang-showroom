import { isHingedPart, partById } from '../car/parts.ts'
import type { HingedPartId, PartId } from '../car/types.ts'
import Icon from './Icon.tsx'
import { GROUP_LABEL } from './PartsPanel.tsx'

interface InfoPanelProps {
  selected: PartId | null
  /** What to keep on show while the panel slides away. */
  last: PartId | null
  open: Record<HingedPartId, boolean>
  onStep: (direction: 1 | -1) => void
  onToggleOpen: (part: HingedPartId) => void
  onClose: () => void
}

/** The selected part's story. It is only there while something is selected. */
export default function InfoPanel({ selected, last, open, onStep, onToggleOpen, onClose }: InfoPanelProps) {
  const shown = selected ?? last
  const part = shown ? partById(shown) : null
  const hinged = part && isHingedPart(part.id) ? (part.id as HingedPartId) : null

  return (
    <aside className="panel info" data-docked={selected !== null} inert={selected === null} aria-label="Selected part">
      {part && (
        <>
          <div className="panel-head">
            <div aria-live="polite">
              <p className="info-group">{GROUP_LABEL[part.group]}</p>
              <h2>{part.name}</h2>
            </div>
            <button type="button" className="icon-button" aria-label="Close part details" onClick={onClose}><Icon name="close" /></button>
          </div>
          <div className="panel-scroll" key={part.id} tabIndex={0} role="region" aria-label={`About the ${part.name}`}>
            <p>{part.description}</p>
            <dl className="specs">
              {part.specs.map((spec) => (
                <div key={spec.label}>
                  <dt>{spec.label}</dt>
                  <dd>{spec.value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="info-actions">
            {hinged && (
              <button type="button" className="button" aria-pressed={open[hinged]} onClick={() => onToggleOpen(hinged)}>
                {open[hinged] ? 'Shut' : 'Open'}
              </button>
            )}
            <span className="spacer" />
            <button type="button" className="icon-button" aria-label="Previous part" title="Previous part" onClick={() => onStep(-1)}><Icon name="previous" /></button>
            <button type="button" className="icon-button" aria-label="Next part" title="Next part" onClick={() => onStep(1)}><Icon name="next" /></button>
          </div>
        </>
      )}
    </aside>
  )
}
