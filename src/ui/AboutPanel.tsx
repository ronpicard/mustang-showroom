import { useEffect, useRef, useState } from 'react'
import { FACT_SECTIONS, VEHICLE_SUBTITLE, VEHICLE_TITLE } from '../car/facts.ts'
import Icon from './Icon.tsx'
import { SHORTCUT_LEGEND } from './shortcuts.ts'

interface AboutPanelProps {
  onClose: () => void
}

const CONTROLS_SECTION_ID = 'controls'

/** The car's story, the controls and the credits, in a native modal dialog (which keeps the
 * keyboard inside it, closes on Escape and hands focus back afterwards). */
export default function AboutPanel({ onClose }: AboutPanelProps) {
  const [activeId, setActiveId] = useState(FACT_SECTIONS[0]!.id)
  const active = FACT_SECTIONS.find((section) => section.id === activeId) ?? FACT_SECTIONS[0]!
  const showingControls = activeId === CONTROLS_SECTION_ID

  const dialogRef = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
    return () => dialog?.close()
  }, [])

  return (
      <dialog
        ref={dialogRef}
        className="about"
        aria-label="About the car"
        onCancel={(event) => {
          event.preventDefault()
          onClose()
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) onClose()
        }}
      >
        <div className="about-header">
          <div>
            <h2 className="about-title">{VEHICLE_TITLE}</h2>
            <p className="about-subtitle">{VEHICLE_SUBTITLE}</p>
          </div>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>

        <div className="about-body">
          <nav className="about-nav" aria-label="Sections">
            {FACT_SECTIONS.map((section) => (
              <button
                key={section.id}
                type="button"
                className={`about-nav-item${section.id === activeId ? ' about-nav-item-active' : ''}`}
                aria-pressed={section.id === activeId}
                onClick={() => setActiveId(section.id)}
              >
                {section.title}
              </button>
            ))}
            <button
              type="button"
              className={`about-nav-item${showingControls ? ' about-nav-item-active' : ''}`}
              aria-pressed={showingControls}
              onClick={() => setActiveId(CONTROLS_SECTION_ID)}
            >
              Controls
            </button>
          </nav>

          {showingControls ? (
            <div className="about-content" tabIndex={0} role="region" aria-label={showingControls ? 'Controls' : active.title} key={activeId}>
              <h3 className="about-content-title">Controls</h3>
              <p className="about-paragraph">
                Drag to look round the car, and scroll or pinch to zoom. Click or tap any part to read about it.
                On a keyboard:
              </p>
              <dl className="legend-list">
                {SHORTCUT_LEGEND.map((row) => (
                  <div className="legend-row" key={row.label}>
                    <dt>{row.label}</dt>
                    <dd className="tabular">{row.keys}</dd>
                  </div>
                ))}
              </dl>
              <p className="about-paragraph about-credits">
                Engine recordings: the start is a Studebaker V8 and the idle and blip are a Chevrolet 350, both by{' '}
                <a href="https://freesound.org/people/lonemonk/" target="_blank" rel="noreferrer">
                  lonemonk
                </a>{' '}
                (
                <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
                  CC BY 4.0
                </a>
                ), and the hard-rev layer is a 1969 Mustang 302 by{' '}
                <a href="https://freesound.org/people/FlaxGod/sounds/653226/" target="_blank" rel="noreferrer">
                  FlaxGod
                </a>{' '}
                (CC0), all from Freesound.
              </p>
            </div>
          ) : (
          <div className="about-content" tabIndex={0} role="region" aria-label={showingControls ? 'Controls' : active.title} key={activeId}>
            <h3 className="about-content-title">{active.title}</h3>
            {active.paragraphs.map((paragraph, index) => (
              <p className="about-paragraph" key={index}>
                {paragraph}
              </p>
            ))}
            {active.table && (
              <dl className="specs">
                  {active.table.map((row) => (
                    <div key={row.label}>
                      <dt>{row.label}</dt>
                      <dd>{row.value}</dd>
                    </div>
                  ))}
              </dl>
            )}
          </div>
          )}
        </div>
      </dialog>
  )
}
