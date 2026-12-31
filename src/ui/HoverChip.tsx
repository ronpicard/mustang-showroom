import { useEffect, useRef } from 'react'
import { partById } from '../car/parts.ts'
import type { PartId } from '../car/types.ts'

let pointer = { x: 0, y: 0 }
if (typeof window !== 'undefined') {
  window.addEventListener('pointermove', (event) => {
    pointer = { x: event.clientX, y: event.clientY }
  }, { passive: true })
}

/** The name of the part under the mouse. It follows the pointer without re-rendering the app. */
export default function HoverChip({ id }: { id: PartId }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function place() {
      const chip = ref.current
      if (!chip) return
      const x = Math.min(pointer.x + 16, window.innerWidth - chip.offsetWidth - 8)
      const y = Math.min(pointer.y + 18, window.innerHeight - chip.offsetHeight - 8)
      chip.style.transform = `translate(${x}px, ${y}px)`
    }
    place()
    window.addEventListener('pointermove', place, { passive: true })
    return () => window.removeEventListener('pointermove', place)
  }, [id])

  return <div className="hover-chip" ref={ref} aria-hidden="true">{partById(id).name}</div>
}
