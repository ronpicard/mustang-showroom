import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { CAMERA_PRESETS } from '../car/types.ts'
import { BUMPER_HALF_WIDTH, FRONT_BUMPER_Z, OVERALL_HEIGHT, REAR_BUMPER_Z } from '../car/dimensions.ts'
import { boxCorners, fovForAspect, moveSeconds, partPose, poseBetween, presetPose, type CameraPose, type ViewFrame } from './cameraMath.ts'

function frameFor(width: number, height: number, insets = { left: 0, top: 0, right: 0, bottom: 0 }): ViewFrame {
  return { width, height, insets, fovDegrees: fovForAspect(width / height) }
}

/** Where a point lands on the canvas in CSS pixels, through the same view offset the engine uses. */
function project(point: THREE.Vector3, pose: CameraPose, frame: ViewFrame): { x: number; y: number } {
  const { width, height, insets } = frame
  const camera = new THREE.PerspectiveCamera(frame.fovDegrees, width / height, 1, 5000)
  camera.position.copy(pose.eye)
  camera.lookAt(pose.target)
  camera.setViewOffset(width, height, (insets.right - insets.left) / 2, (insets.bottom - insets.top) / 2, width, height)
  camera.updateMatrixWorld(true)
  const p = point.clone().project(camera)
  return { x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * height }
}

const FRAMES: Record<string, ViewFrame> = {
  'desktop, both panels open': frameFor(1200, 750, { left: 268, top: 64, right: 308, bottom: 84 }),
  'desktop, panels closed': frameFor(1920, 1080, { left: 0, top: 64, right: 0, bottom: 84 }),
  'phone upright': frameFor(390, 844, { left: 0, top: 60, right: 0, bottom: 190 }),
  'small phone upright': frameFor(320, 568, { left: 0, top: 56, right: 0, bottom: 180 }),
  'phone sideways': frameFor(844, 390, { left: 0, top: 48, right: 0, bottom: 64 }),
}
const CAR = boxCorners([-BUMPER_HALF_WIDTH, 0, REAR_BUMPER_Z], [BUMPER_HALF_WIDTH, OVERALL_HEIGHT, FRONT_BUMPER_Z])
const WHOLE_CAR_VIEWS = ['showcase', 'front', 'rear', 'rearThreeQuarter', 'side', 'top'] as const

test('every whole-car view keeps the car clear of the panels on every screen', () => {
  for (const [name, frame] of Object.entries(FRAMES)) {
    for (const preset of WHOLE_CAR_VIEWS) {
      const pose = presetPose(preset, frame)
      for (const corner of CAR) {
        const { x, y } = project(corner, pose, frame)
        const where = `${preset} on ${name}: corner at ${x.toFixed(0)},${y.toFixed(0)}`
        assert.ok(x >= frame.insets.left - 1 && x <= frame.width - frame.insets.right + 1, where)
        assert.ok(y >= frame.insets.top - 1 && y <= frame.height - frame.insets.bottom + 1, where)
      }
    }
  }
})

test('the showcase clears the panels at every angle of the turntable', () => {
  const axis = new THREE.Vector3(0, 1, 0)
  for (const [name, frame] of Object.entries(FRAMES)) {
    const pose = presetPose('showcase', frame)
    for (let degrees = 0; degrees < 360; degrees += 10) {
      for (const corner of CAR.filter((point) => point.y === 0)) {
        const { x } = project(corner.clone().applyAxisAngle(axis, THREE.MathUtils.degToRad(degrees)), pose, frame)
        // The box's corners are square and the car's are round, so allow the few pixels between.
        assert.ok(x > frame.insets.left - frame.width * 0.02 && x < frame.width - frame.insets.right + frame.width * 0.02, `${name} at ${degrees}: ${x}`)
      }
    }
  }
})

test('the fitted views use the space they are given', () => {
  const frame = FRAMES['desktop, both panels open']!
  const pose = presetPose('side', frame)
  const xs = CAR.map((corner) => project(corner, pose, frame).x)
  const freeWidth = frame.width - frame.insets.left - frame.insets.right
  assert.ok(Math.max(...xs) - Math.min(...xs) > freeWidth * 0.8, 'the car should nearly fill the gap')
})

test('a part is centred and fits whatever its size', () => {
  const frame = FRAMES['phone upright']!
  for (const box of [
    new THREE.Box3(new THREE.Vector3(-1, 30, 80), new THREE.Vector3(1, 32, 82)),
    new THREE.Box3(new THREE.Vector3(-35, 8, -94), new THREE.Vector3(35, 38, 93)),
  ]) {
    const pose = partPose(box, new THREE.Vector3(-0.6, 0.4, 0.7).normalize(), frame)
    assert.ok(pose.eye.distanceTo(pose.target) >= 33)
    for (const corner of boxCorners([box.min.x, box.min.y, box.min.z], [box.max.x, box.max.y, box.max.z])) {
      const { x, y } = project(corner, pose, frame)
      assert.ok(x > 0 && x < frame.width && y > frame.insets.top && y < frame.height - frame.insets.bottom)
    }
  }
})

test('the camera swings round the car and never through it', () => {
  const frame = FRAMES['desktop, panels closed']!
  const outside = CAMERA_PRESETS.filter((preset) => (WHOLE_CAR_VIEWS as readonly string[]).includes(preset))
  for (const from of outside) {
    for (const to of outside) {
      if (from === to) continue
      const a = presetPose(from, frame)
      const b = presetPose(to, frame)
      const pose = { eye: new THREE.Vector3(), target: new THREE.Vector3() }
      for (let i = 0; i <= 40; i++) {
        poseBetween(a, b, i / 40, pose)
        assert.ok(pose.eye.length() > 130, `${from} to ${to} comes within ${pose.eye.length().toFixed(0)} in`)
        assert.ok(pose.eye.y > 0, `${from} to ${to} dips under the floor`)
      }
      assert.ok(pose.eye.distanceTo(b.eye) < 1e-6 && pose.target.distanceTo(b.target) < 1e-6)
    }
  }
})

test('a move starts and ends at rest and takes the short way round', () => {
  const at = (degrees: number): CameraPose => ({
    eye: new THREE.Vector3().setFromSphericalCoords(300, 1.3, THREE.MathUtils.degToRad(degrees)),
    target: new THREE.Vector3(),
  })
  const pose = at(0)
  const a = at(170)
  const b = at(-170)
  poseBetween(a, b, 0.5, pose)
  assert.ok(Math.abs(Math.abs(Math.atan2(pose.eye.x, pose.eye.z)) - Math.PI) < 1e-6, 'halfway should be at 180 degrees')
  assert.ok(poseBetween(a, b, 0.02, pose).eye.distanceTo(a.eye) < 0.05, 'the start should be gentle')
  assert.ok(moveSeconds(at(0), at(180)) > moveSeconds(at(0), at(20)))
  assert.ok(moveSeconds(at(0), at(180)) <= 1.7)
})

test('the exploded car fits between the panels in every whole-car view', () => {
  const exploded = new THREE.Box3(new THREE.Vector3(-66, 4, -136), new THREE.Vector3(66, 132, 140))
  for (const [name, frame] of Object.entries(FRAMES)) {
    for (const preset of WHOLE_CAR_VIEWS) {
      const pose = presetPose(preset, frame, exploded)
      assert.ok(pose.eye.distanceTo(pose.target) > presetPose(preset, frame).eye.distanceTo(presetPose(preset, frame).target), `${preset} on ${name} should step back`)
      // The box is empty air at its corners, so check the middle of each face.
      const middle = exploded.getCenter(new THREE.Vector3())
      for (const axis of ['x', 'y', 'z'] as const) for (const end of ['min', 'max'] as const) {
        const point = middle.clone()
        point[axis] = exploded[end][axis]
        const { x, y } = project(point, pose, frame)
        const where = `${preset} on ${name}: ${axis} ${end} at ${x.toFixed(0)},${y.toFixed(0)}`
        assert.ok(x >= frame.insets.left - 1 && x <= frame.width - frame.insets.right + 1, where)
        assert.ok(y >= frame.insets.top - 1 && y <= frame.height - frame.insets.bottom + 1, where)
      }
    }
  }
  assert.deepEqual(presetPose('engine', FRAMES['phone upright']!, exploded), presetPose('engine', FRAMES['phone upright']!))
})
