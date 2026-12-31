import type { ViewInsets } from '../render/engineApi.ts'

/** A piece of the interface that takes space from the car, as laid out (transforms ignored). */
export interface DockedBox {
  /** The window edge it belongs to; the stylesheet says which through `--edge`. */
  edge: string
  left: number
  top: number
  width: number
  height: number
}

/** A little air between the car and whatever is beside it, in CSS pixels. */
const GAP = 8

/**
 * How much of the window each edge loses to the interface. Boxes on the same edge overlap rather
 * than stack, so the deepest one counts.
 */
export function insetsFor(boxes: readonly DockedBox[], width: number, height: number): ViewInsets {
  const insets: ViewInsets = { left: 0, top: 0, right: 0, bottom: 0 }
  for (const box of boxes) {
    if (box.width <= 0 || box.height <= 0) continue
    if (box.edge === 'top') insets.top = Math.max(insets.top, box.top + box.height + GAP)
    if (box.edge === 'bottom') insets.bottom = Math.max(insets.bottom, height - box.top + GAP)
    if (box.edge === 'left') insets.left = Math.max(insets.left, box.left + box.width + GAP)
    if (box.edge === 'right') insets.right = Math.max(insets.right, width - box.left + GAP)
  }
  return insets
}

/** Reads every open box marked `data-docked` in the page. */
export function measureInsets(root: ParentNode = document): ViewInsets {
  const boxes = [...root.querySelectorAll<HTMLElement>('[data-docked="true"]')].map((element) => ({
    edge: getComputedStyle(element).getPropertyValue('--edge').trim(),
    left: element.offsetLeft,
    top: element.offsetTop,
    width: element.offsetWidth,
    height: element.offsetHeight,
  }))
  return insetsFor(boxes, window.innerWidth, window.innerHeight)
}
