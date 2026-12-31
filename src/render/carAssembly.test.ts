import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import type { PartId } from '../car/types.ts'
import { createCarAssembly } from './carAssembly.ts'
import { FAN_SPINNER_NAME } from './carEngine.ts'

const wrapDelta = (a: number, b: number): number => {
  const d = (b - a) % (Math.PI * 2)
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d
}

test('the fan turns smoothly about its own hub while the shake amount changes, and rests at zero', () => {
  const assembly = createCarAssembly()
  const fan = assembly.partObjects('fan')[0]!
  const spinner = fan.getObjectByName(FAN_SPINNER_NAME)!
  assembly.group.updateMatrixWorld(true)
  const restingCentre = new THREE.Box3().setFromObject(fan).getCenter(new THREE.Vector3())
  const restingHub = spinner.getWorldPosition(new THREE.Vector3())

  assembly.setEngineShake(0, 100)
  assembly.setEngineShake(0, 100.016)
  assert.equal(spinner.rotation.z, 0)
  let previous = spinner.rotation.z
  // A catch flare decaying towards idle over a second of frames: every step is a small forward turn.
  for (let frame = 1; frame <= 60; frame++) {
    const amount = 1 + 1.6 * Math.exp(-frame / 20)
    assembly.setEngineShake(amount, 100.016 + frame / 60)
    const step = wrapDelta(previous, spinner.rotation.z)
    assert.ok(step > 0 && step < 1, `frame ${frame}: the fan jumped by ${step.toFixed(3)} rad`)
    previous = spinner.rotation.z
  }
  // Turning the fan must not move it: it spins in place at the hub, not around the car's origin.
  assembly.setEngineShake(0, 200)
  assembly.group.updateMatrixWorld(true)
  assert.ok(spinner.getWorldPosition(new THREE.Vector3()).distanceTo(restingHub) < 1e-6, 'the hub moved while turning')
  // The pitched blades' bounding box changes shape a little as they turn; the old orbit around
  // the car's origin moved the whole part by tens of inches.
  const turnedCentre = new THREE.Box3().setFromObject(fan).getCenter(new THREE.Vector3())
  assert.ok(turnedCentre.distanceTo(restingCentre) < 1.5, `the fan drifted ${turnedCentre.distanceTo(restingCentre).toFixed(2)} in while turning`)
  assembly.dispose()
})

test('the glass, handle and mirror swing with their own door and leave the other side shut', () => {
  const assembly = createCarAssembly()
  const centre = (id: PartId, index: number): THREE.Vector3 => {
    assembly.group.updateMatrixWorld(true)
    return new THREE.Box3().setFromObject(assembly.partObjects(id)[index]!).getCenter(new THREE.Vector3())
  }
  for (const id of ['doorGlass', 'doorHandles', 'mirrors'] as const) {
    const left = centre(id, 1)
    const right = centre(id, 0)
    assembly.setOpenness('doorLeft', 1)
    assert.ok(centre(id, 1).x > left.x + 3, `${id} did not follow the left door out`)
    assert.ok(centre(id, 0).distanceTo(right) < 1e-6, `the right ${id} moved with the left door`)
    assembly.setOpenness('doorLeft', 0)
    assert.ok(centre(id, 1).distanceTo(left) < 1e-6, `${id} did not come back when the door shut`)
  }
  assembly.dispose()
})

test('the driver sits on the left: facing forward, left parts and the steering wheel are at +X', () => {
  const assembly = createCarAssembly()
  const box = new THREE.Box3()
  const x = (id: PartId): number => assembly.partBounds(id, box).getCenter(new THREE.Vector3()).x
  // Up x forward points left in a right-handed frame.
  assert.equal(new THREE.Vector3(0, 1, 0).cross(new THREE.Vector3(0, 0, 1)).x, 1)
  for (const id of ['fenderLeft', 'doorLeft', 'quarterLeft', 'wheelFrontLeft', 'wheelRearLeft', 'steeringWheel'] as const) assert.ok(x(id) > 5, `${id} is on the wrong side`)
  for (const id of ['fenderRight', 'doorRight', 'quarterRight', 'wheelFrontRight', 'wheelRearRight'] as const) assert.ok(x(id) < -5, `${id} is on the wrong side`)
  assembly.setExplode(1)
  assert.ok(x('doorLeft') > 40 && x('doorRight') < -40, 'the doors must fly outward')
  assembly.dispose()
})
