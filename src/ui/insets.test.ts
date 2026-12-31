import assert from 'node:assert/strict'
import { test } from 'node:test'
import { insetsFor } from './insets.ts'

test('each edge loses the space of the deepest box docked to it', () => {
  const insets = insetsFor([
    { edge: 'top', left: 0, top: 0, width: 1200, height: 56 },
    { edge: 'bottom', left: 100, top: 670, width: 1000, height: 68 },
    { edge: 'bottom', left: 0, top: 500, width: 1200, height: 250 },
    { edge: 'left', left: 12, top: 68, width: 260, height: 580 },
    { edge: 'right', left: 880, top: 68, width: 308, height: 400 },
  ], 1200, 750)
  assert.deepEqual(insets, { left: 280, top: 64, right: 328, bottom: 258 })
})

test('hidden boxes and boxes without an edge take nothing', () => {
  assert.deepEqual(
    insetsFor([
      { edge: 'left', left: 0, top: 0, width: 0, height: 0 },
      { edge: '', left: 0, top: 0, width: 400, height: 400 },
    ], 1200, 750),
    { left: 0, top: 0, right: 0, bottom: 0 },
  )
})
