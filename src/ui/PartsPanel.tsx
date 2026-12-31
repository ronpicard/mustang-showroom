import { useEffect, useRef, useState } from 'react'
import { partsInGroup } from '../car/parts.ts'
import { PART_GROUPS } from '../car/types.ts'
import type { PartGroup, PartId } from '../car/types.ts'
import Icon from './Icon.tsx'

interface PartsPanelProps {
  selected: PartId | null
  onSelect: (id: PartId) => void
  open: boolean
  onClose: () => void
}

/** Display labels for `PartGroup`, shared with `InfoPanel.tsx`. */
export const GROUP_LABEL: Record<PartGroup, string> = {
  body: 'Body',
  exterior: 'Exterior trim',
  glass: 'Glass',
  wheels: 'Wheels',
  chassis: 'Chassis',
  engine: 'Engine bay',
  interior: 'Interior',
}

/** Every part of the car by name: a side panel on a wide window, a bottom sheet on a phone. */
export default function PartsPanel({ selected, onSelect, open, onClose }: PartsPanelProps) {
  const [query, setQuery] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const needle = query.trim().toLowerCase()
  const groups = PART_GROUPS
    .map((group) => ({ group, parts: partsInGroup(group).filter((part) => part.name.toLowerCase().includes(needle)) }))
    .filter(({ parts }) => parts.length > 0)

  // A part picked on the car itself is brought into view in the list.
  useEffect(() => {
    if (!open || !selected) return
    const list = listRef.current
    const row = list?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!list || !row) return
    const top = row.offsetTop - list.offsetTop
    if (top < list.scrollTop + 30 || top + row.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = top - list.clientHeight / 2
    }
  }, [open, selected])

  return (
    <aside className="panel parts" data-docked={open} inert={!open} aria-label="Parts list">
      <div className="panel-head">
        <h2>Parts</h2>
        <button type="button" className="icon-button" aria-label="Close parts list" onClick={onClose}><Icon name="close" /></button>
      </div>
      <input
        type="search"
        className="parts-search"
        placeholder="Find a part"
        aria-label="Find a part"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <div className="panel-scroll" ref={listRef}>
        {groups.map(({ group, parts }) => (
          <section key={group}>
            <h3>{GROUP_LABEL[group]}</h3>
            {parts.map((part) => (
              <button key={part.id} type="button" className="parts-row" aria-pressed={selected === part.id} onClick={() => onSelect(part.id)}>
                {part.name}
              </button>
            ))}
          </section>
        ))}
        {groups.length === 0 && <p className="parts-none">No part by that name.</p>}
      </div>
    </aside>
  )
}
