import * as THREE from 'three'
import type { CameraPreset, Vec3 } from '../car/types.ts'
import type { ViewInsets } from './engineApi.ts'
import {
  BUMPER_HALF_WIDTH,
  FRONT_AXLE_Z,
  FRONT_BUMPER_Z,
  OVERALL_HEIGHT,
  REAR_BUMPER_Z,
  TIRE_RADIUS,
  WHEEL_CENTER_X_FRONT,
} from '../car/dimensions.ts'

/**
 * The camera's arithmetic, kept apart from the renderer so it can be tested: how far back a view
 * has to stand for its subject to fit between the panels, and the path from one view to the next.
 */

export interface CameraPose {
  eye: THREE.Vector3
  target: THREE.Vector3
  /** The lens, when the shot needs another one than the screen's shape calls for. */
  fovDegrees?: number
}

/** The size of the canvas, the part of it the panels leave free, and the lens. */
export interface ViewFrame {
  width: number
  height: number
  insets: ViewInsets
  fovDegrees: number
}

const LANDSCAPE_FOV = 28
const PORTRAIT_FOV = 40

/** A long lens keeps the car's proportions; a phone held upright needs a wider one. */
export function fovForAspect(aspect: number): number {
  return THREE.MathUtils.lerp(PORTRAIT_FOV, LANDSCAPE_FOV, THREE.MathUtils.smoothstep(aspect, 0.6, 1.3))
}

/** The free rectangle's share of the canvas, never less than a fifth so a fit always exists. */
export function freeFractions(frame: ViewFrame): { x: number; y: number } {
  const { width, height, insets } = frame
  return {
    x: THREE.MathUtils.clamp((width - insets.left - insets.right) / Math.max(1, width), 0.2, 1),
    y: THREE.MathUtils.clamp((height - insets.top - insets.bottom) / Math.max(1, height), 0.2, 1),
  }
}

const viewScratch = new THREE.Matrix4()
const pointScratch = new THREE.Vector3()
const originScratch = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)

/**
 * The shortest distance from `target` along `direction` at which every point lands inside the
 * free rectangle, with `margin` (1 = touching the edge, 1.1 = a tenth of air). The view offset
 * centres the target in that rectangle, so only the rectangle's size matters here.
 */
export function fitDistance(
  points: readonly THREE.Vector3[],
  target: THREE.Vector3,
  direction: THREE.Vector3,
  frame: ViewFrame,
  margin = 1,
): number {
  const free = freeFractions(frame)
  const tanY = Math.tan(THREE.MathUtils.degToRad(frame.fovDegrees) / 2)
  const tanX = tanY * (frame.width / Math.max(1, frame.height))
  const limitX = (tanX * free.x) / margin
  const limitY = (tanY * free.y) / margin
  // A camera at the origin looking down -direction; a point is `depth` nearer than the target.
  viewScratch.lookAt(direction, originScratch.set(0, 0, 0), UP).transpose()
  let distance = 0
  for (const point of points) {
    pointScratch.copy(point).sub(target).applyMatrix4(viewScratch)
    distance = Math.max(
      distance,
      pointScratch.z + Math.abs(pointScratch.x) / limitX,
      pointScratch.z + Math.abs(pointScratch.y) / limitY,
    )
  }
  return distance
}

export function boxCorners(min: Vec3, max: Vec3): THREE.Vector3[] {
  const corners: THREE.Vector3[] = []
  for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]]) corners.push(new THREE.Vector3(x, y, z))
  return corners
}

const CAR_CORNERS = boxCorners([-BUMPER_HALF_WIDTH, 0, REAR_BUMPER_Z], [BUMPER_HALF_WIDTH, OVERALL_HEIGHT, FRONT_BUMPER_Z])

/** The turning car sweeps a cylinder, so the showcase has to clear that and not one pose of it. */
const SWEPT_CAR = Array.from({ length: 32 }, (_, i) => {
  const angle = (i / 32) * Math.PI * 2
  // The corners are far out and low; the roof is high and close in.
  const reach = Math.hypot(FRONT_BUMPER_Z, BUMPER_HALF_WIDTH * 0.72)
  return [
    new THREE.Vector3(Math.sin(angle) * reach, 0, Math.cos(angle) * reach),
    new THREE.Vector3(Math.sin(angle) * reach, 34, Math.cos(angle) * reach),
    new THREE.Vector3(Math.sin(angle) * 34, OVERALL_HEIGHT, Math.cos(angle) * 34),
  ]
}).flat()

interface PresetShot {
  /** From the target towards the eye, in car space. */
  direction: Vec3
  target: Vec3
  points: readonly THREE.Vector3[]
  margin: number
}

const PRESET_SHOTS: Record<Exclude<CameraPreset, 'interior'>, PresetShot> = {
  showcase: { direction: [-0.62, 0.25, 0.79], target: [0, 21, 0], points: SWEPT_CAR, margin: 1.03 },
  front: { direction: [0, 0.1, 1], target: [0, 24, 0], points: CAR_CORNERS, margin: 1.25 },
  rear: { direction: [0, 0.13, -1], target: [0, 25, 0], points: CAR_CORNERS, margin: 1.25 },
  rearThreeQuarter: { direction: [-0.66, 0.24, -0.72], target: [0, 22, -4], points: CAR_CORNERS, margin: 1.12 },
  side: { direction: [-1, 0.09, 0], target: [0, 24, 0], points: CAR_CORNERS, margin: 1.12 },
  top: { direction: [-0.12, 1, 0.02], target: [0, 14, 0], points: CAR_CORNERS, margin: 1.1 },
  engine: {
    direction: [-0.5, 0.78, 0.62], target: [0, 28, 58],
    points: boxCorners([-26, 14, 26], [26, 37, 88]), margin: 1.02,
  },
  wheel: {
    direction: [-0.86, 0.16, 0.5], target: [-WHEEL_CENTER_X_FRONT, TIRE_RADIUS + 1, FRONT_AXLE_Z],
    points: boxCorners(
      [-WHEEL_CENTER_X_FRONT - 5, 0, FRONT_AXLE_Z - 17],
      [-WHEEL_CENTER_X_FRONT + 5, 30, FRONT_AXLE_Z + 17],
    ),
    margin: 1.15,
  },
}

/** The cabin is a place rather than a subject: it stands still whatever the panels do. */
const INTERIOR_POSE: { eye: Vec3; target: Vec3 } = { eye: [3.6, 41.5, -20], target: [0.8, 29, 12] }
const INTERIOR_FOV = 58
/** An upright phone sees a narrow slice of the cabin, so it gets a wider lens. */
const INTERIOR_PORTRAIT_FOV = 78

/** Views of the whole car, which have to step back when its parts fly out. */
export function isWholeCarView(preset: CameraPreset): boolean {
  return preset !== 'interior' && preset !== 'engine' && preset !== 'wheel'
}

/**
 * The space an exploded car sweeps as the turntable turns: widest at half height, where the bumpers
 * fly, and narrower at the top and bottom, where the roof and the exhaust are nearer the middle.
 */
function sweptBox({ min, max }: THREE.Box3): THREE.Vector3[] {
  const reach = Math.max(-min.x, max.x, -min.z, max.z)
  const rings = [[min.y, reach * 0.65], [(min.y + max.y) / 2, reach], [max.y, reach * 0.5]] as const
  return Array.from({ length: 32 }, (_, i) => {
    const angle = (i / 32) * Math.PI * 2
    return rings.map(([y, radius]) => new THREE.Vector3(Math.sin(angle) * radius, y, Math.cos(angle) * radius))
  }).flat()
}

/**
 * A camera preset as a pose in car space, fitted to the space between the panels. `exploded` is
 * the box the flying parts fill, when they are out.
 */
export function presetPose(preset: CameraPreset, frame: ViewFrame, exploded: THREE.Box3 | null = null): CameraPose {
  if (preset === 'interior') {
    return {
      eye: new THREE.Vector3(...INTERIOR_POSE.eye),
      target: new THREE.Vector3(...INTERIOR_POSE.target),
      fovDegrees: frame.width < frame.height ? INTERIOR_PORTRAIT_FOV : INTERIOR_FOV,
    }
  }
  const shot = PRESET_SHOTS[preset]
  const target = new THREE.Vector3(...shot.target)
  let points = shot.points
  if (exploded && isWholeCarView(preset)) {
    const { min, max } = exploded
    target.y = (min.y + max.y) / 2
    if (preset !== 'showcase') target.z = (min.z + max.z) / 2
    points = preset === 'showcase' ? sweptBox(exploded) : boxCorners([min.x, min.y, min.z], [max.x, max.y, max.z])
  }
  const direction = new THREE.Vector3(...shot.direction)
  // An upright phone has height to spare, so the showcase looks down a little more on the car.
  if (preset === 'showcase' && frame.width < frame.height) direction.y += 0.16
  direction.normalize()
  const distance = fitDistance(points, target, direction, frame, points === shot.points ? shot.margin : EXPLODED_MARGIN)
  return { eye: direction.multiplyScalar(distance).add(target), target }
}

/** A part's focus shot from its bounding box (in whatever space the box is given). */
export function partPose(bounds: THREE.Box3, direction: THREE.Vector3, frame: ViewFrame): CameraPose {
  const target = bounds.getCenter(new THREE.Vector3())
  const { min, max } = bounds
  const points = boxCorners([min.x, min.y, min.z], [max.x, max.y, max.z])
  const distance = Math.max(PART_MIN_DISTANCE, fitDistance(points, target, direction, frame, PART_MARGIN))
  const eye = direction.clone().normalize().multiplyScalar(distance).add(target)
  eye.y = Math.max(eye.y, MIN_EYE_Y)
  return { eye, target }
}
/** The exploded box is already mostly air at its corners. */
const EXPLODED_MARGIN = 0.98
const PART_MIN_DISTANCE = 34
const PART_MARGIN = 1.35
const MIN_EYE_Y = 5

// -------------------------------------------------------------------------------------------
// Moving between two views
// -------------------------------------------------------------------------------------------

const MIN_MOVE_SECONDS = 0.7
const MAX_MOVE_SECONDS = 1.7

function shortestAngle(from: number, to: number): number {
  const turn = (to - from) % (Math.PI * 2)
  return turn > Math.PI ? turn - Math.PI * 2 : turn < -Math.PI ? turn + Math.PI * 2 : turn
}

/** Longer journeys get more time, so a half turn round the car does not whip past. */
export function moveSeconds(from: CameraPose, to: CameraPose): number {
  const a = new THREE.Spherical().setFromVector3(from.eye.clone().sub(from.target))
  const b = new THREE.Spherical().setFromVector3(to.eye.clone().sub(to.target))
  const turn = Math.abs(shortestAngle(a.theta, b.theta)) * Math.sin((a.phi + b.phi) / 2) + Math.abs(a.phi - b.phi)
  const zoom = Math.abs(Math.log(Math.max(1, b.radius) / Math.max(1, a.radius)))
  return THREE.MathUtils.clamp(MIN_MOVE_SECONDS + turn * 0.3 + zoom * 0.25, MIN_MOVE_SECONDS, MAX_MOVE_SECONDS)
}

/**
 * A point on the way between two poses. The eye swings round the car on an arc with its distance
 * changing by a steady ratio, instead of cutting straight through the bodywork.
 */
export function poseBetween(from: CameraPose, to: CameraPose, progress: number, out: CameraPose): CameraPose {
  const t = THREE.MathUtils.clamp(progress, 0, 1)
  const s = t * t * t * (t * (t * 6 - 15) + 10)
  if (from.fovDegrees !== undefined && to.fovDegrees !== undefined) out.fovDegrees = THREE.MathUtils.lerp(from.fovDegrees, to.fovDegrees, s)
  else out.fovDegrees = to.fovDegrees
  if (s >= 1) {
    out.eye.copy(to.eye)
    out.target.copy(to.target)
    return out
  }
  const a = new THREE.Spherical().setFromVector3(from.eye.clone().sub(from.target))
  const b = new THREE.Spherical().setFromVector3(to.eye.clone().sub(to.target))
  const radius = Math.exp(THREE.MathUtils.lerp(Math.log(Math.max(1, a.radius)), Math.log(Math.max(1, b.radius)), s))
  out.target.lerpVectors(from.target, to.target, s)
  out.eye.setFromSphericalCoords(radius, THREE.MathUtils.lerp(a.phi, b.phi, s), a.theta + shortestAngle(a.theta, b.theta) * s).add(out.target)
  return out
}
