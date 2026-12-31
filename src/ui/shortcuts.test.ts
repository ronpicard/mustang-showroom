import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SHORTCUT_LEGEND, shortcutFor } from './shortcuts.ts'

const press = (key: string, modifiers = {}) => shortcutFor({ key, ctrlKey: false, metaKey: false, altKey: false, ...modifiers })

test('letters work in either case and digits pick cameras', () => {
  assert.deepEqual(press('h'), { action: 'hood' })
  assert.deepEqual(press('H'), { action: 'hood' })
  assert.deepEqual(press('1'), { camera: 'showcase' })
  assert.deepEqual(press('9'), { camera: 'wheel' })
  assert.equal(press('0'), null)
  assert.equal(press('F5'), null)
})

test("the browser's own shortcuts are left alone", () => {
  for (const modifier of ['ctrlKey', 'metaKey', 'altKey']) {
    for (const key of ['r', 't', 'l', 'd', '1', 's']) assert.equal(press(key, { [modifier]: true }), null, `${modifier}+${key}`)
  }
})

test('every single key in the legend does something', () => {
  for (const { keys } of SHORTCUT_LEGEND) {
    const key = { Space: ' ', Esc: 'Escape', '? / I': '?', '1 – 9': '1' }[keys] ?? keys
    assert.ok(press(key), `${keys} is listed but not bound`)
  }
})
