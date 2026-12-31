import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { CarMaterials } from './carMaterials.ts'
import { tagPart, type PartBuild } from './partBuild.ts'
import { rearValanceBow } from './carBody.ts'
import { greenhouseAt, loft, sectionHalfWidth, stationAt } from './bodyProfile.ts'
import {
  BODY_HALF_WIDTH,
  BUMPER_CENTER_Y,
  BUMPER_HALF_WIDTH,
  BUMPER_HEIGHT,
  BUMPER_WRAP_DEPTH,
  DOOR_HANDLE_Y,
  DOOR_HANDLE_Z,
  EXHAUST_TIP_DIAMETER,
  EXHAUST_TIP_X,
  EXHAUST_TIP_Y,
  FRONT_BUMPER_Z,
  FUEL_CAP_DIAMETER,
  FUEL_CAP_Y,
  BACKUP_LIGHT_DIAMETER,
  BACKUP_LIGHT_X,
  BACKUP_LIGHT_Y,
  REAR_PLATE_Y,
  TAIL_PANEL_FACE_Z,
  GRILLE_BOTTOM_Y,
  GRILLE_HALF_WIDTH,
  GRILLE_TOP_Y,
  GRILLE_Z,
  HEADLIGHT_DIAMETER,
  HEADLIGHT_INNER_X,
  HEADLIGHT_INNER_Z,
  HEADLIGHT_OUTER_X,
  HEADLIGHT_OUTER_Z,
  HEADLIGHT_Y,
  HOOD_FRONT_Z,
  HOOD_PIN_X,
  HOOD_PIN_Z,
  HOOD_REAR_Z,
  HOOD_SCOOP_FRONT_Z,
  HOOD_SCOOP_REAR_Z,
  MIRROR_X,
  MIRROR_Y,
  MIRROR_Z,
  REAR_BUMPER_Z,
  SIDE_SCOOP_HEIGHT,
  SIDE_SCOOP_LENGTH,
  SIDE_SCOOP_Y,
  SIDE_SCOOP_Z,
  TAILLIGHT_BAR_GAP,
  TAILLIGHT_BAR_HEIGHT,
  TAILLIGHT_BAR_WIDTH,
  TAILLIGHT_CENTER_X,
  TAILLIGHT_Y,
  TAILLIGHT_Z,
  TAIL_Z,
  WINDSHIELD_BASE_Y,
  WINDSHIELD_BASE_Z,
} from '../car/dimensions.ts'

/**
 * The bright and black-out trim that dresses the 1969 SportsRoof: the grille, lights, bumpers,
 * the Boss 429 hood scoop and pins, the Mach 1 quarter scoops, mirrors, handles, fuel cap,
 * exhaust tips and wipers. Everything here is small, separately explodable hardware bolted or
 * clipped to the body panels built in `carBody.ts` (not read by this file).
 *
 * Chrome pieces get real detail rather than flat shiny boxes: rounded edges (`RoundedBoxGeometry`
 * or a bevelled `ExtrudeGeometry`), bezel rings, a fluted lens over the lights and fine
 * recessed metal mesh behind the grille surround.
 */

// -------------------------------------------------------------------------------------------
// Trim-only tuning constants. Everything shared across builders (position, size) lives in
// `car/dimensions.ts`; these are geometry choices local to how this file models each part.
// -------------------------------------------------------------------------------------------

/** Thin chrome surround and the fine rectangular grille mesh. */
const GRILLE_SURROUND_WIDTH = 0.35
const GRILLE_SURROUND_DEPTH = 0.7
const GRILLE_MESH_COLS = 48
const GRILLE_MESH_ROWS = 8
const GRILLE_RIB_WIDTH = 0.1
const GRILLE_RIB_DEPTH = 0.14
/** The running-horse emblem, offset to the driver side. */
const EMBLEM_WIDTH = 4
const EMBLEM_HEIGHT = 2
const EMBLEM_X = 12
const EMBLEM_Y = 26.5

/** Headlight bezel, reflector and lens tuning (shared by the outer and inner units). */
const HEADLIGHT_BEZEL_THICKNESS = 0.6
const HEADLIGHT_LENS_BULGE = 0.55
const HEADLIGHT_FLUTE_COUNT = 18
const HEADLIGHT_FLUTE_DEPTH = 0.05
const HEADLIGHT_BUCKET_DEPTH = 3.4
const HEADLIGHT_FILAMENT_RADIUS = 0.5

/** Taillight bezel frame and lens tuning. */
const TAILLIGHT_BEZEL_WIDTH = 0.7
const TAILLIGHT_LENS_BEZEL_WIDTH = 0.2
const TAILLIGHT_FRAME_DEPTH = 1
const TAILLIGHT_LENS_BULGE = 0.35
const TAILLIGHT_FLUTE_COUNT = 6
const TAILLIGHT_FLUTE_DEPTH = 0.06

/** Bumper blade cross-section and its hardware. */
const BUMPER_DEPTH = 2.2
const BUMPER_CORNER_RADIUS = 1
const BUMPER_GUARD_X = 14
const BUMPER_GUARD_HEIGHT = 4
const LICENSE_PLATE_WIDTH = 12
const LICENSE_PLATE_HEIGHT = 6
const LICENSE_PLATE_FRAME_WIDTH = 0.6

/** Compact hood scoop profile and mouth details. */
const HOOD_SCOOP_HALF_WIDTH = 8.5
const HOOD_SCOOP_TOP_HEIGHT = 3
const HOOD_SCOOP_REAR_HEIGHT = 0.25
/** How far the scoop's base sinks below the hood skin, so its walls meet the crown without a gap. */
const HOOD_SCOOP_SINK = 0.5
/** The dome across the scoop's roof at the mouth; it fades to nothing at the rear. */
const HOOD_SCOOP_CROWN = 0.7
const HOOD_SCOOP_MOUTH_INSET = 0.55
const HOOD_SCOOP_LIP_RADIUS = 0.16

/** Hood pin hardware: scuff plate, post, hairpin clip and its tethered cable. */
const HOOD_PIN_PLATE_DIAMETER = 2.5
const HOOD_PIN_POST_HEIGHT = 1.4
const HOOD_PIN_POST_DIAMETER = 0.5
const HOOD_PIN_CABLE_SAG = 1.2

/** Quarter (side) scoop stand-off and how far its dark opening is inset from the blister's edge. */
const SIDE_SCOOP_PROUD = 1.5

/** Block-letter font grid (5 wide x 7 tall unit cells) and the default gutter between letters. */
const BLOCK_LETTER_GRID_COLUMNS = 5
const BLOCK_LETTER_GRID_ROWS = 7
const BLOCK_LETTER_DEFAULT_GAP = 1.5

/** Tail-panel MUSTANG lettering: size, height and the width it is spread to spread across the panel. */
const BADGE_TAIL_LETTER_HEIGHT = 1.7
const BADGE_TAIL_LETTER_DEPTH = 0.25
const BADGE_TAIL_Y = 36.3
const BADGE_TAIL_SPAN = 46
/** Fender and quarter script size, height, and how far its back face stands off the body skin. */
const BADGE_SIDE_LETTER_HEIGHT = 1.15
const BADGE_SIDE_LETTER_DEPTH = 0.18
const BADGE_SIDE_Y = 17.2
const BADGE_STANDOFF = 0.05
/** Fender MUSTANG script runs nose to tail between these two z stations. */
const BADGE_FENDER_Z_FRONT = 35.5
const BADGE_FENDER_Z_REAR = 20.5
/** Quarter MACH 1 script is centred here, spaced like the fender script. */
const BADGE_QUARTER_CENTER_Z = -76
const BADGE_SIDE_LETTER_STEP = 2.5

/** Rear window slats (SportSlats): count, span along the glass, and each slat's own proportions. */
const LOUVER_COUNT = 8
const LOUVER_Z_FRONT = -27
const LOUVER_Z_REAR = -59
const LOUVER_WIDTH_INSET = 1.6
const LOUVER_THICKNESS = 0.22
const LOUVER_CHORD = 2.6
/** How much more open each slat is pitched than the glass itself, so the leading edge lifts clear. */
const LOUVER_PITCH_OPEN = THREE.MathUtils.degToRad(12)
/** How far a slat sits above the glass surface along the surface normal. */
const LOUVER_STANDOFF = 1.3
/** The two side rails bracketing the slats: cross-section and how far in from the glass edge. */
const LOUVER_RAIL_SIZE = 0.5
const LOUVER_RAIL_INSET = 1.2
const LOUVER_RAIL_Z_FRONT = -26
const LOUVER_RAIL_Z_REAR = -60

/** Hood-scoop rear indicator lenses: size and where they sit on the scoop's narrow rear face. */
const SCOOP_INDICATOR_WIDTH = 1.6
const SCOOP_INDICATOR_HEIGHT = 0.55
const SCOOP_INDICATOR_DEPTH = 0.2
const SCOOP_INDICATOR_X = 3.2
const SCOOP_INDICATOR_Z_OFFSET = 2
const SCOOP_INDICATOR_Y_LIFT = 0.55

/** Bullet mirror proportions. */
const MIRROR_BODY_LENGTH = 5
const MIRROR_BODY_RADIUS = 1.9

/** Door handle proportions; the lock cylinder sits this far below the handle, driver side only. */
const DOOR_HANDLE_BAR_LENGTH = 6
const DOOR_HANDLE_BAR_RADIUS = 0.35
const DOOR_HANDLE_BUTTON_RADIUS = 0.7
const DOOR_HANDLE_LOCK_DROP = 3

/** Fuel cap hardware. */
const FUEL_CAP_RIM_HEIGHT = 0.5
const FUEL_CAP_HINGE_SIZE = 0.8

/** Exhaust tip proportions: 5 in long per the spec, with a thin wall around the dark bore. */
const EXHAUST_TIP_LENGTH = 5
const EXHAUST_TIP_WALL = 0.25

/** Wiper pivots (through the cowl) and the parked span each arm sweeps from. */
const WIPER_PIVOT_DRIVER_X = 14
const WIPER_PIVOT_PASSENGER_X = -10
const WIPER_DRIVER_SPAN: readonly [number, number] = [24, 4]
const WIPER_PASSENGER_SPAN: readonly [number, number] = [0, -20]
const WIPER_BLADE_HEIGHT = 0.9
const WIPER_BLADE_THICKNESS = 0.25

// -------------------------------------------------------------------------------------------
// Small geometry helpers shared by several parts below.
// -------------------------------------------------------------------------------------------

/** Sets the standard shadow flags for every mesh under `object` (glass and lenses pass `false`). */
function finish<T extends THREE.Object3D>(object: T, castsShadow = true): T {
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = castsShadow
      child.receiveShadow = true
    }
  })
  return object
}

/**
 * Height of the hood's outer skin at a given z and x: the same crease-to-centre crown the hood
 * panel is lofted over (see `crownRow` in carBody), so scoop and pins sit on the real surface.
 */
function hoodSurfaceY(z: number, x = 0): number {
  const station = stationAt(THREE.MathUtils.clamp(z, HOOD_REAR_Z, HOOD_FRONT_Z))
  const u = THREE.MathUtils.clamp(x / station.crease[0], -1, 1)
  return station.crease[1] + (station.center[1] - station.crease[1]) * (1 - u * u)
}

/** Draws a rounded-rectangle outline into a Shape (outer boundary) or a Path (a hole). */
function roundedRectOutline(target: THREE.Path, width: number, height: number, radius: number): void {
  const hw = width / 2
  const hh = height / 2
  const r = Math.min(radius, hw, hh)
  target.moveTo(-hw + r, -hh)
  target.lineTo(hw - r, -hh)
  target.quadraticCurveTo(hw, -hh, hw, -hh + r)
  target.lineTo(hw, hh - r)
  target.quadraticCurveTo(hw, hh, hw - r, hh)
  target.lineTo(-hw + r, hh)
  target.quadraticCurveTo(-hw, hh, -hw, hh - r)
  target.lineTo(-hw, -hh + r)
  target.quadraticCurveTo(-hw, -hh, -hw + r, -hh)
}

/** A flat rounded-rectangle ring frame (outer minus inner), bevelled and extruded: chrome bezels. */
function buildFrame(
  outerWidth: number,
  outerHeight: number,
  innerWidth: number,
  innerHeight: number,
  cornerRadius: number,
  depth: number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape()
  roundedRectOutline(shape, outerWidth, outerHeight, cornerRadius)
  const hole = new THREE.Path()
  roundedRectOutline(hole, innerWidth, innerHeight, Math.max(cornerRadius - 0.3, 0.1))
  shape.holes.push(hole)
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.15,
    bevelSize: 0.15,
    bevelSegments: 2,
    curveSegments: 10,
  })
  geometry.translate(0, 0, -depth / 2)
  return geometry
}

/** The rounded-rectangle profile used as a bumper blade's cross-section, as loft points. */
function roundedRectProfile(width: number, height: number, radius: number): THREE.Vector2[] {
  const shape = new THREE.Shape()
  roundedRectOutline(shape, width, height, radius)
  return shape.getPoints(4)
}

/** A rounded-rectangle ring at a given z used as one loft station (see `loftStations`). */
function roundedRectRing(halfWidth: number, bottom: number, top: number, radius: number): THREE.Vector2[] {
  const shape = new THREE.Shape()
  const height = top - bottom
  roundedRectOutline(shape, halfWidth * 2, height, Math.min(radius, halfWidth, height / 2))
  const midY = (top + bottom) / 2
  return shape.getPoints(4).map((p) => new THREE.Vector2(p.x, p.y + midY))
}

/**
 * Extrudes a 2D cross-section along a 3D path using a stable frame (the path's tangent crossed
 * with world up) instead of a Frenet frame, so a mostly horizontal path does not twist the
 * profile. Leaves both ends open (the bumper's wrapped ends tuck behind the fenders).
 */
function loftAlongPath(profile: readonly THREE.Vector2[], path: THREE.Curve<THREE.Vector3>, steps: number): THREE.BufferGeometry {
  const up = new THREE.Vector3(0, 1, 0)
  const positions: number[] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const point = path.getPointAt(t)
    const tangent = path.getTangentAt(t).normalize()
    let binormal = new THREE.Vector3().crossVectors(tangent, up)
    if (binormal.lengthSq() < 1e-6) binormal = new THREE.Vector3(1, 0, 0)
    binormal.normalize()
    const normal = new THREE.Vector3().crossVectors(binormal, tangent).normalize()
    for (const p of profile) {
      const vertex = point.clone().addScaledVector(binormal, p.x).addScaledVector(normal, p.y)
      positions.push(vertex.x, vertex.y, vertex.z)
    }
  }
  return ringsToGeometry(positions, profile.length, steps)
}

/** Lofts a stack of same-size rings, each at its own z, into one tapering shell (no caps). */
function loftStations(stations: readonly { z: number; ring: readonly THREE.Vector2[] }[]): THREE.BufferGeometry {
  const ringSize = stations[0]?.ring.length ?? 0
  const positions: number[] = []
  for (const station of stations) {
    for (const point of station.ring) positions.push(point.x, point.y, station.z)
  }
  return ringsToGeometry(positions, ringSize, stations.length - 1)
}

/** Shared triangulation for a stack of `steps + 1` same-size rings already flattened into `positions`. */
function ringsToGeometry(positions: number[], ringSize: number, steps: number): THREE.BufferGeometry {
  const indices: number[] = []
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < ringSize; j++) {
      const jn = (j + 1) % ringSize
      const a = i * ringSize + j
      const b = i * ringSize + jn
      const c = (i + 1) * ringSize + j
      const d = (i + 1) * ringSize + jn
      indices.push(a, c, b, b, c, d)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

/** Fine rectangular ribs, split where they meet the inner headlight openings. */
function buildGrilleMesh(
  width: number,
  height: number,
  holes: readonly { x: number; y: number; radius: number }[],
): THREE.BufferGeometry {
  const ribs: THREE.BufferGeometry[] = []
  const addRib = (position: number, min: number, max: number, vertical: boolean): void => {
    const blocked = holes.flatMap((hole) => {
      const offset = position - (vertical ? hole.x : hole.y)
      const radius = hole.radius + GRILLE_RIB_WIDTH / 2
      if (Math.abs(offset) >= radius) return []
      const halfSpan = Math.sqrt(radius * radius - offset * offset)
      const center = vertical ? hole.y : hole.x
      return [{ start: center - halfSpan, end: center + halfSpan }]
    }).sort((a, b) => a.start - b.start)
    let start = min
    for (const opening of [...blocked, { start: max, end: max }]) {
      const end = Math.min(opening.start, max)
      if (end - start > 0.01) {
        const length = end - start
        const rib = new THREE.BoxGeometry(
          vertical ? GRILLE_RIB_WIDTH : length,
          vertical ? length : GRILLE_RIB_WIDTH,
          GRILLE_RIB_DEPTH,
        )
        rib.translate(vertical ? position : (start + end) / 2, vertical ? (start + end) / 2 : position, 0)
        ribs.push(rib)
      }
      start = Math.max(start, opening.end)
    }
  }
  for (let col = 0; col < GRILLE_MESH_COLS; col++) {
    addRib(-width / 2 + (col + 0.5) * width / GRILLE_MESH_COLS, -height / 2, height / 2, true)
  }
  for (let row = 0; row < GRILLE_MESH_ROWS; row++) {
    addRib(-height / 2 + (row + 0.5) * height / GRILLE_MESH_ROWS, -width / 2, width / 2, false)
  }
  return mergeGeometries(ribs, false)
}

/** A round, slightly domed lens with fine ridges radiating from its centre (headlights). */
function buildRoundFlutedLens(radius: number, bulge: number, flutes: number, fluteDepth: number): THREE.BufferGeometry {
  const geometry = new THREE.CircleGeometry(radius, 40)
  const position = geometry.attributes.position
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const y = position.getY(i)
    const r = Math.hypot(x, y) / radius
    const theta = Math.atan2(y, x)
    const dome = bulge * (1 - r * r)
    const ripple = fluteDepth * Math.sin(theta * flutes) * r
    position.setZ(i, dome + ripple)
  }
  geometry.computeVertexNormals()
  return geometry
}

/** A rectangular, slightly domed lens with fine horizontal or vertical ridges (taillights). */
function buildFlutedLens(
  width: number,
  height: number,
  bulge: number,
  flutes: number,
  fluteDepth: number,
  direction: 'vertical' | 'horizontal',
): THREE.BufferGeometry {
  const segments = 12
  const geometry = new THREE.PlaneGeometry(width, height, segments, segments)
  const position = geometry.attributes.position
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const y = position.getY(i)
    const nx = x / (width / 2)
    const ny = y / (height / 2)
    const dome = bulge * (1 - nx * nx) * (1 - ny * ny)
    const rippleCoord = direction === 'vertical' ? nx : ny
    const ripple = fluteDepth * Math.sin(rippleCoord * flutes * Math.PI)
    position.setZ(i, dome + ripple)
  }
  geometry.computeVertexNormals()
  return geometry
}

// -------------------------------------------------------------------------------------------
// Grille
// -------------------------------------------------------------------------------------------

function buildGrille(materials: CarMaterials): THREE.Group {
  const group = new THREE.Group()
  const centerY = (GRILLE_TOP_Y + GRILLE_BOTTOM_Y) / 2
  const width = GRILLE_HALF_WIDTH * 2
  const height = GRILLE_TOP_Y - GRILLE_BOTTOM_Y
  const innerWidth = width - GRILLE_SURROUND_WIDTH * 2
  const innerHeight = height - GRILLE_SURROUND_WIDTH * 2

  const frame = finish(new THREE.Mesh(buildFrame(width, height, innerWidth, innerHeight, 1.5, GRILLE_SURROUND_DEPTH), materials.chrome))
  frame.position.set(0, centerY, GRILLE_Z)
  group.add(frame)

  const holes = [
    { x: -HEADLIGHT_INNER_X, y: HEADLIGHT_Y - centerY, radius: HEADLIGHT_DIAMETER / 2 + 0.5 },
    { x: HEADLIGHT_INNER_X, y: HEADLIGHT_Y - centerY, radius: HEADLIGHT_DIAMETER / 2 + 0.5 },
  ]
  const mesh = finish(new THREE.Mesh(buildGrilleMesh(innerWidth - 0.2, innerHeight - 0.2, holes), materials.blackTrim))
  mesh.position.set(0, centerY, GRILLE_Z - 0.18)
  group.add(mesh)

  const backingShape = new THREE.Shape()
  backingShape.moveTo(-innerWidth / 2, -innerHeight / 2)
  backingShape.lineTo(innerWidth / 2, -innerHeight / 2)
  backingShape.lineTo(innerWidth / 2, innerHeight / 2)
  backingShape.lineTo(-innerWidth / 2, innerHeight / 2)
  backingShape.closePath()
  for (const hole of holes) {
    const opening = new THREE.Path()
    opening.absarc(hole.x, hole.y, hole.radius, 0, Math.PI * 2, true)
    backingShape.holes.push(opening)
  }
  const backing = finish(new THREE.Mesh(new THREE.ShapeGeometry(backingShape), materials.blackTrim))
  backing.position.set(0, centerY, GRILLE_Z - 0.65)
  group.add(backing)

  const inset = finish(new THREE.Mesh(new RoundedBoxGeometry(EMBLEM_WIDTH, EMBLEM_HEIGHT, 0.12, 2, 0.08), materials.blackTrim))
  inset.position.set(EMBLEM_X, EMBLEM_Y, GRILLE_Z + GRILLE_SURROUND_DEPTH / 2 + 0.2)
  group.add(inset)

  const horse = new THREE.Shape()
  horse.moveTo(-1.15, 0.3)
  horse.lineTo(-1.75, 0.65)
  horse.lineTo(-1.5, 0.12)
  horse.lineTo(-1.25, -0.08)
  horse.lineTo(-1.02, -0.18)
  horse.lineTo(-0.94, -0.68)
  horse.lineTo(-0.72, -0.68)
  horse.lineTo(-0.64, -0.14)
  horse.lineTo(-0.12, -0.2)
  horse.lineTo(0.3, -0.16)
  horse.lineTo(0.42, -0.68)
  horse.lineTo(0.64, -0.68)
  horse.lineTo(0.62, -0.1)
  horse.lineTo(0.92, 0.02)
  horse.lineTo(1.18, -0.18)
  horse.lineTo(1.35, -0.12)
  horse.lineTo(1.18, 0.12)
  horse.lineTo(0.92, 0.28)
  horse.lineTo(0.8, 0.62)
  horse.lineTo(1.08, 0.72)
  horse.lineTo(1.32, 0.56)
  horse.lineTo(1.43, 0.65)
  horse.lineTo(1.12, 0.86)
  horse.lineTo(0.72, 0.76)
  horse.lineTo(0.5, 0.45)
  horse.lineTo(-0.18, 0.4)
  horse.lineTo(-0.72, 0.44)
  horse.closePath()
  const emblem = finish(new THREE.Mesh(new THREE.ExtrudeGeometry(horse, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
  }), materials.chrome))
  emblem.position.set(EMBLEM_X, EMBLEM_Y, inset.position.z + 0.08)
  group.add(emblem)

  return group
}

// -------------------------------------------------------------------------------------------
// Headlights
// -------------------------------------------------------------------------------------------

/** One sealed-beam unit: chrome bezel, concave reflector, filament and a fluted lens, facing +z. */
function buildHeadlightUnit(materials: CarMaterials, hasBucket: boolean): THREE.Group {
  const group = new THREE.Group()
  const radius = HEADLIGHT_DIAMETER / 2

  const bezel = finish(new THREE.Mesh(new THREE.TorusGeometry(radius - HEADLIGHT_BEZEL_THICKNESS / 2, HEADLIGHT_BEZEL_THICKNESS / 2, 10, 24), materials.chrome))
  group.add(bezel)

  const dishProfile = [
    new THREE.Vector2(0, -HEADLIGHT_BUCKET_DEPTH * 0.4),
    new THREE.Vector2(radius * 0.3, -HEADLIGHT_BUCKET_DEPTH * 0.35),
    new THREE.Vector2(radius * 0.75, -HEADLIGHT_BUCKET_DEPTH * 0.15),
    new THREE.Vector2(radius - HEADLIGHT_BEZEL_THICKNESS, 0),
  ]
  const dishGeometry = new THREE.LatheGeometry(dishProfile, 24)
  dishGeometry.rotateX(Math.PI / 2)
  const dish = finish(new THREE.Mesh(dishGeometry, materials.chrome))
  group.add(dish)

  const filament = finish(new THREE.Mesh(new THREE.SphereGeometry(HEADLIGHT_FILAMENT_RADIUS, 10, 8), materials.headlightBulb))
  filament.position.z = -HEADLIGHT_BUCKET_DEPTH * 0.3
  group.add(filament)

  const lens = finish(new THREE.Mesh(buildRoundFlutedLens(radius - 0.1, HEADLIGHT_LENS_BULGE, HEADLIGHT_FLUTE_COUNT, HEADLIGHT_FLUTE_DEPTH), materials.headlightLens), false)
  group.add(lens)

  if (hasBucket) {
    const bucketGeometry = new THREE.CylinderGeometry(radius, radius, HEADLIGHT_BUCKET_DEPTH, 24, 1, true)
    bucketGeometry.rotateX(Math.PI / 2)
    bucketGeometry.translate(0, 0, -HEADLIGHT_BUCKET_DEPTH / 2)
    const bucket = finish(new THREE.Mesh(bucketGeometry, materials.chrome))
    group.add(bucket)

    const backCap = finish(new THREE.Mesh(new THREE.CircleGeometry(radius, 24), materials.chrome))
    backCap.rotation.y = Math.PI
    backCap.position.z = -HEADLIGHT_BUCKET_DEPTH
    group.add(backCap)
  }

  return group
}

function buildHeadlightSide(materials: CarMaterials, sign: number): THREE.Group {
  const group = new THREE.Group()

  const outer = buildHeadlightUnit(materials, true)
  outer.position.set(sign * HEADLIGHT_OUTER_X, HEADLIGHT_Y, HEADLIGHT_OUTER_Z)
  group.add(outer)

  const inner = buildHeadlightUnit(materials, false)
  inner.position.set(sign * HEADLIGHT_INNER_X, HEADLIGHT_Y, HEADLIGHT_INNER_Z)
  group.add(inner)

  return group
}

// -------------------------------------------------------------------------------------------
// Taillights
// -------------------------------------------------------------------------------------------

function buildTaillightCluster(materials: CarMaterials): THREE.Group {
  const group = new THREE.Group()
  const clusterWidth = 3 * TAILLIGHT_BAR_WIDTH + 2 * TAILLIGHT_BAR_GAP

  const frame = finish(
    new THREE.Mesh(
      buildFrame(
        clusterWidth + TAILLIGHT_BEZEL_WIDTH * 2,
        TAILLIGHT_BAR_HEIGHT + TAILLIGHT_BEZEL_WIDTH * 2,
        clusterWidth,
        TAILLIGHT_BAR_HEIGHT,
        0.6,
        TAILLIGHT_FRAME_DEPTH,
      ),
      materials.chrome,
    ),
  )
  group.add(frame)

  // A bright reflector inside the housing (forward of the lenses, +z), so they read red unlit.
  const backing = finish(new THREE.Mesh(new THREE.BoxGeometry(clusterWidth, TAILLIGHT_BAR_HEIGHT, 0.4), materials.chrome))
  backing.position.z = 0.7
  group.add(backing)

  const lensWidth = TAILLIGHT_BAR_WIDTH - 0.3
  const lensHeight = TAILLIGHT_BAR_HEIGHT - 0.4
  for (let i = 0; i < 3; i++) {
    const barX = (i - 1) * (TAILLIGHT_BAR_WIDTH + TAILLIGHT_BAR_GAP)
    const lensGeometry = buildFlutedLens(lensWidth, lensHeight, TAILLIGHT_LENS_BULGE, TAILLIGHT_FLUTE_COUNT, TAILLIGHT_FLUTE_DEPTH, 'horizontal')
    lensGeometry.rotateY(Math.PI)
    const lens = finish(new THREE.Mesh(lensGeometry, materials.taillightLens), false)
    lens.position.set(barX, 0, 0.2)
    group.add(lens)
    // Each lens wears its own thin chrome bezel inside the cluster frame.
    const bezel = finish(
      new THREE.Mesh(
        buildFrame(lensWidth + TAILLIGHT_LENS_BEZEL_WIDTH * 2, lensHeight + TAILLIGHT_LENS_BEZEL_WIDTH * 2, lensWidth, lensHeight, 0.3, 0.5),
        materials.chrome,
      ),
    )
    bezel.position.set(barX, 0, 0.05)
    group.add(bezel)
  }

  return group
}

// -------------------------------------------------------------------------------------------
// Bumpers
// -------------------------------------------------------------------------------------------

function buildBumper(materials: CarMaterials, z: number, wrapSign: 1 | -1, withGuards: boolean): THREE.Group {
  const half = BUMPER_HALF_WIDTH
  const wrap = BUMPER_WRAP_DEPTH
  const y = BUMPER_CENTER_Y

  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-half, y, z + wrapSign * wrap),
    new THREE.Vector3(-half * 0.9, y, z + wrapSign * wrap * 0.15),
    new THREE.Vector3(0, y, z),
    new THREE.Vector3(half * 0.9, y, z + wrapSign * wrap * 0.15),
    new THREE.Vector3(half, y, z + wrapSign * wrap),
  ])
  const profile = roundedRectProfile(BUMPER_DEPTH, BUMPER_HEIGHT, BUMPER_CORNER_RADIUS)
  const blade = finish(new THREE.Mesh(loftAlongPath(profile, path, 48), materials.chrome))

  const group = new THREE.Group()
  group.add(blade)

  if (withGuards) {
    for (const sign of [-1, 1]) {
      const guard = finish(new THREE.Mesh(new RoundedBoxGeometry(1.6, BUMPER_GUARD_HEIGHT, BUMPER_DEPTH + 0.6, 3, 0.5), materials.chrome))
      guard.position.set(sign * BUMPER_GUARD_X, y + BUMPER_GUARD_HEIGHT / 2 - BUMPER_HEIGHT / 2, z + wrapSign * 0.2)
      group.add(guard)
    }
  }

  return group
}

/** A black plate in a chrome frame, standing off a surface at `z` toward `facing` (+z nose, -z tail). */
function buildLicensePlate(materials: CarMaterials, y: number, z: number, facing: 1 | -1): THREE.Group {
  const group = new THREE.Group()
  const plateBacking = finish(new THREE.Mesh(new RoundedBoxGeometry(LICENSE_PLATE_WIDTH, LICENSE_PLATE_HEIGHT, 0.3, 2, 0.2), materials.blackTrim))
  plateBacking.position.set(0, y, z + facing * 0.6)
  group.add(plateBacking)

  const plateFrame = finish(
    new THREE.Mesh(
      buildFrame(
        LICENSE_PLATE_WIDTH + LICENSE_PLATE_FRAME_WIDTH * 2,
        LICENSE_PLATE_HEIGHT + LICENSE_PLATE_FRAME_WIDTH * 2,
        LICENSE_PLATE_WIDTH,
        LICENSE_PLATE_HEIGHT,
        0.4,
        0.3,
      ),
      materials.chrome,
    ),
  )
  plateFrame.position.set(0, y, z + facing * 0.45)
  group.add(plateFrame)
  return group
}

function buildFrontBumper(materials: CarMaterials): THREE.Group {
  const group = buildBumper(materials, FRONT_BUMPER_Z, -1, true)
  group.add(buildLicensePlate(materials, BUMPER_CENTER_Y, FRONT_BUMPER_Z, 1))
  return group
}

/** A round chrome-bezelled backup light, its clear lens facing the tail (-z). */
function buildBackupLight(materials: CarMaterials): THREE.Group {
  const group = new THREE.Group()
  const radius = BACKUP_LIGHT_DIAMETER / 2
  const bezel = finish(new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.35, radius + 0.35, 1, 24), materials.chrome))
  bezel.rotation.x = Math.PI / 2
  group.add(bezel)
  const lens = finish(new THREE.Mesh(new THREE.CircleGeometry(radius, 24), materials.headlightLens), false)
  lens.rotation.y = Math.PI
  lens.position.z = -0.52
  group.add(lens)
  return group
}

function buildRearBumper(materials: CarMaterials): THREE.Group {
  const group = buildBumper(materials, REAR_BUMPER_Z, 1, false)
  // The plate and backup lights hang in the valance below the blade, as on the 1969 car.
  group.add(buildLicensePlate(materials, REAR_PLATE_Y, TAIL_Z - 0.1, -1))
  for (const sign of [-1, 1] as const) {
    const lamp = buildBackupLight(materials)
    // The valance bows forward toward its ends (see buildRearValance); sit the lamp in that bow.
    const bow = rearValanceBow(BACKUP_LIGHT_X)
    lamp.position.set(sign * BACKUP_LIGHT_X, BACKUP_LIGHT_Y, TAIL_Z + bow - 0.6)
    group.add(lamp)
  }
  return group
}

// -------------------------------------------------------------------------------------------
// Hood scoop
// -------------------------------------------------------------------------------------------

function buildHoodScoop(materials: CarMaterials): THREE.Group {
  const group = new THREE.Group()
  const frontZ = HOOD_SCOOP_FRONT_Z - 10
  const stationCount = 16
  const stations = Array.from({ length: stationCount + 1 }, (_, index) => {
    const t = index / stationCount
    const eased = t * t * (3 - 2 * t)
    const z = THREE.MathUtils.lerp(HOOD_SCOOP_REAR_Z, frontZ, t)
    const hoodY = hoodSurfaceY(z)
    // Narrow and low at the rear, where it fades into the hood, swelling to the full mouth.
    const halfWidth = HOOD_SCOOP_HALF_WIDTH * (0.45 + 0.55 * eased)
    const height = THREE.MathUtils.lerp(HOOD_SCOOP_REAR_HEIGHT, HOOD_SCOOP_TOP_HEIGHT, eased)
    const ring = crownedRing(halfWidth, hoodY - HOOD_SCOOP_SINK, hoodY + height, 0.3 + 1.2 * eased, HOOD_SCOOP_CROWN * eased)
    return { z, ring }
  })

  const shell = finish(new THREE.Mesh(loftStations(stations), materials.satinBlack))
  group.add(shell)

  // The mouth fills the whole front ring (inset by the lip) so the domed roof never shows a gap.
  const frontRing = stations[stationCount].ring
  const mouthCentreY = hoodSurfaceY(frontZ) + (HOOD_SCOOP_TOP_HEIGHT - HOOD_SCOOP_SINK) / 2
  const mouth = new THREE.Shape(frontRing.map((point) => new THREE.Vector2(
    point.x * (1 - HOOD_SCOOP_MOUTH_INSET / HOOD_SCOOP_HALF_WIDTH),
    mouthCentreY + (point.y - mouthCentreY) * (1 - HOOD_SCOOP_MOUTH_INSET / HOOD_SCOOP_TOP_HEIGHT),
  )))
  const interior = finish(new THREE.Mesh(new THREE.ShapeGeometry(mouth), materials.blackTrim))
  interior.position.z = frontZ - 0.25
  group.add(interior)

  const lipPath = new THREE.CatmullRomCurve3(
    frontRing.map((point) => new THREE.Vector3(point.x, point.y, frontZ + 0.02)),
    true,
  )
  const lip = finish(new THREE.Mesh(new THREE.TubeGeometry(lipPath, 80, HOOD_SCOOP_LIP_RADIUS, 6, true), materials.satinBlack))
  group.add(lip)

  // A pair of amber indicator lenses set into the scoop's narrow rear face, over the hood skin.
  const indicatorZ = HOOD_SCOOP_REAR_Z + SCOOP_INDICATOR_Z_OFFSET
  const indicatorY = hoodSurfaceY(indicatorZ) + SCOOP_INDICATOR_Y_LIFT
  for (const sign of [-1, 1] as const) {
    const indicator = finish(
      new THREE.Mesh(new THREE.BoxGeometry(SCOOP_INDICATOR_WIDTH, SCOOP_INDICATOR_HEIGHT, SCOOP_INDICATOR_DEPTH), materials.amberLens),
      false,
    )
    indicator.position.set(sign * SCOOP_INDICATOR_X, indicatorY, indicatorZ)
    group.add(indicator)
  }

  return group
}

/** A rounded-rectangle ring whose top edge bows upward by `crown` at the centre. */
function crownedRing(halfWidth: number, bottom: number, top: number, radius: number, crown: number): THREE.Vector2[] {
  const midY = (top + bottom) / 2
  return roundedRectRing(halfWidth, bottom, top, radius).map((point) => {
    const across = 1 - (point.x / halfWidth) ** 2
    const upward = THREE.MathUtils.clamp((point.y - midY) / (top - midY), 0, 1)
    return new THREE.Vector2(point.x, point.y + crown * across * upward)
  })
}

// -------------------------------------------------------------------------------------------
// Hood pins
// -------------------------------------------------------------------------------------------

function buildHoodPin(materials: CarMaterials): THREE.Group {
  const group = new THREE.Group()
  const baseY = hoodSurfaceY(HOOD_PIN_Z, HOOD_PIN_X) - 0.05

  const plate = finish(new THREE.Mesh(new THREE.CylinderGeometry(HOOD_PIN_PLATE_DIAMETER / 2, HOOD_PIN_PLATE_DIAMETER / 2, 0.25, 20), materials.chrome))
  plate.position.y = baseY + 0.125
  group.add(plate)

  const postBaseY = baseY + 0.25
  const post = finish(new THREE.Mesh(new THREE.CylinderGeometry(HOOD_PIN_POST_DIAMETER / 2, HOOD_PIN_POST_DIAMETER / 2, HOOD_PIN_POST_HEIGHT, 12), materials.chrome))
  post.position.y = postBaseY + HOOD_PIN_POST_HEIGHT / 2
  group.add(post)

  const postTopY = postBaseY + HOOD_PIN_POST_HEIGHT
  const clipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.5, postTopY, 0),
    new THREE.Vector3(0.9, postTopY + 0.6, 0.1),
    new THREE.Vector3(0.5, postTopY + 1.1, 0.2),
    new THREE.Vector3(0.1, postTopY + 0.6, 0.1),
  ])
  const clip = finish(new THREE.Mesh(new THREE.TubeGeometry(clipCurve, 24, 0.09, 8, false), materials.chrome))
  group.add(clip)

  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.9, postTopY + 0.4, 0.1),
    new THREE.Vector3(2, postTopY - HOOD_PIN_CABLE_SAG, 0.3),
    new THREE.Vector3(3.2, postTopY, 0.1),
  ])
  const cable = finish(new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 20, 0.06, 6, false), materials.blackTrim))
  group.add(cable)

  return group
}

// -------------------------------------------------------------------------------------------
// Side (quarter) scoops
// -------------------------------------------------------------------------------------------

/**
 * The Mach 1 quarter scoop: it grows out of the panel toward the front, where a dark mouth faces
 * the airflow behind the door.
 */
function buildSideScoop(materials: CarMaterials, sign: number): THREE.Group {
  const group = new THREE.Group()
  const steps = 14
  const across = 16
  const point = (t: number, v: number, scale = 1): THREE.Vector3 => {
    const eased = t * t * (3 - 2 * t)
    const y = v * scale * (SIDE_SCOOP_HEIGHT / 2) * (0.5 + 0.5 * eased)
    const z = THREE.MathUtils.lerp(-SIDE_SCOOP_LENGTH / 2, SIDE_SCOOP_LENGTH / 2, t)
    const skin = sectionHalfWidth(stationAt(SIDE_SCOOP_Z + z), SIDE_SCOOP_Y + y, false) - BODY_HALF_WIDTH
    const proud = SIDE_SCOOP_PROUD * eased * (1 - Math.abs(v) ** 4) * scale
    return new THREE.Vector3(sign * (skin + proud - 0.03), y, z)
  }
  const ring = (t: number, scale = 1) => Array.from({ length: across + 1 }, (_, i) => point(t, (i / across) * 2 - 1, scale))
  const rows = Array.from({ length: steps + 1 }, (_, i) => ring(i / steps))
  const base = (row: readonly THREE.Vector3[], inset: number) => row.map((p) => new THREE.Vector3(sign * (point(1, 0).x * sign - SIDE_SCOOP_PROUD - inset), p.y, p.z))
  const front = rows[steps]!
  group.add(finish(new THREE.Mesh(mergeGeometries([loft(rows, sign > 0), loft([front, base(front, 0.1)], sign > 0)]), materials.paint)))

  const mouthTop = ring(1, 0.82).map((p) => p.setZ(p.z + 0.03))
  const mouth = finish(new THREE.Mesh(loft([mouthTop, base(mouthTop, -0.04)]), materials.interiorBlack))
  ;(mouth.geometry as THREE.BufferGeometry).computeVertexNormals()
  group.add(mouth)
  return group
}

// -------------------------------------------------------------------------------------------
// Badges and lettering: a local stroke font plus the chrome MUSTANG and MACH 1 lettering.
// -------------------------------------------------------------------------------------------

/**
 * Each glyph as seven rows of five characters, top row first, 'X' filled and '.' empty, on the
 * `BLOCK_LETTER_GRID_COLUMNS` x `BLOCK_LETTER_GRID_ROWS` unit grid `buildGlyphMesh` reads.
 */
const BLOCK_LETTER_FONT: Readonly<Record<string, readonly string[]>> = {
  M: ['X...X', 'XX.XX', 'X.X.X', 'X...X', 'X...X', 'X...X', 'X...X'],
  U: ['X...X', 'X...X', 'X...X', 'X...X', 'X...X', 'X...X', '.XXX.'],
  S: ['.XXXX', 'X....', 'X....', '.XXX.', '....X', '....X', 'XXXX.'],
  T: ['XXXXX', '..X..', '..X..', '..X..', '..X..', '..X..', '..X..'],
  A: ['..X..', '.X.X.', 'X...X', 'X...X', 'XXXXX', 'X...X', 'X...X'],
  N: ['X...X', 'XX..X', 'X.X.X', 'X..XX', 'X...X', 'X...X', 'X...X'],
  G: ['.XXX.', 'X...X', 'X....', 'X.XXX', 'X...X', 'X...X', '.XXX.'],
  C: ['.XXX.', 'X...X', 'X....', 'X....', 'X....', 'X...X', '.XXX.'],
  H: ['X...X', 'X...X', 'X...X', 'XXXXX', 'X...X', 'X...X', 'X...X'],
  '1': ['..X..', '.XX..', '..X..', '..X..', '..X..', '..X..', '.XXX.'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
}

/**
 * One glyph's filled cells as `cellSize`-square boxes merged into a single mesh, centred at
 * x = 0, y = 0, extruding toward +Z by `depth` (front face at z = depth, back face at z = 0).
 * An unknown character (or a space) falls back to a blank cell so callers never see a hole.
 */
function buildGlyphMesh(char: string, cellSize: number, depth: number, material: THREE.Material): THREE.Mesh {
  const rows = BLOCK_LETTER_FONT[char.toUpperCase()] ?? BLOCK_LETTER_FONT[' ']!
  const cells: THREE.BufferGeometry[] = []
  for (let row = 0; row < BLOCK_LETTER_GRID_ROWS; row++) {
    const line = rows[row]!
    for (let col = 0; col < BLOCK_LETTER_GRID_COLUMNS; col++) {
      if (line[col] !== 'X') continue
      const gridY = BLOCK_LETTER_GRID_ROWS - 1 - row
      const cell = new THREE.BoxGeometry(cellSize, cellSize, depth)
      cell.translate(
        (col - (BLOCK_LETTER_GRID_COLUMNS - 1) / 2) * cellSize,
        (gridY - (BLOCK_LETTER_GRID_ROWS - 1) / 2) * cellSize,
        depth / 2,
      )
      cells.push(cell)
    }
  }
  const geometry = cells.length > 0 ? mergeGeometries(cells, false) : new THREE.BoxGeometry(1e-4, 1e-4, 1e-4)
  return new THREE.Mesh(geometry, material)
}

/**
 * `text` as chrome/satin block letters on the 5x7 `BLOCK_LETTER_FONT` grid, laid left to right
 * along +X with a `gap`-unit gutter (grid units, like the glyph's own width) between letters and
 * centred on x = 0. See `buildGlyphMesh` for the per-letter geometry and facing.
 */
function buildBlockLetters(
  text: string,
  letterHeight: number,
  depth: number,
  material: THREE.Material,
  gap: number = BLOCK_LETTER_DEFAULT_GAP,
): THREE.Group {
  const group = new THREE.Group()
  const cellSize = letterHeight / BLOCK_LETTER_GRID_ROWS
  const glyphWidth = BLOCK_LETTER_GRID_COLUMNS * cellSize
  const advance = glyphWidth + gap * cellSize
  let cursor = 0
  for (const char of text) {
    const glyph = buildGlyphMesh(char, cellSize, depth, material)
    glyph.position.x = cursor + glyphWidth / 2
    group.add(glyph)
    cursor += advance
  }
  const totalWidth = cursor - gap * cellSize
  for (const glyph of group.children) glyph.position.x -= totalWidth / 2
  return group
}

/**
 * One word's letters placed individually along the curved body side rather than on a flat
 * plane: letter `i` sits at its own z (evenly spaced from `zStart` to `zEnd`), its back face on
 * the body skin (`sectionHalfWidth` at that z and `y`, plus `BADGE_STANDOFF`), rotated so its
 * front face points outward (+X for the driver side, -X for the passenger side).
 */
function buildSideWord(
  text: string,
  side: -1 | 1,
  zStart: number,
  zEnd: number,
  y: number,
  letterHeight: number,
  depth: number,
  material: THREE.Material,
): THREE.Group {
  const group = new THREE.Group()
  const cellSize = letterHeight / BLOCK_LETTER_GRID_ROWS
  const count = text.length
  for (let i = 0; i < count; i++) {
    const t = count > 1 ? i / (count - 1) : 0
    // A viewer outside the passenger side sees the nose on their right, so the word runs rear to
    // front there and front to rear on the driver side; either way it reads left to right.
    const z = side < 0 ? THREE.MathUtils.lerp(zEnd, zStart, t) : THREE.MathUtils.lerp(zStart, zEnd, t)
    const glyph = buildGlyphMesh(text[i]!, cellSize, depth, material)
    const halfWidth = sectionHalfWidth(stationAt(z), y, false)
    glyph.position.set(side * (halfWidth + BADGE_STANDOFF), y, z)
    glyph.rotation.y = side < 0 ? -Math.PI / 2 : Math.PI / 2
    group.add(glyph)
  }
  return group
}

/**
 * Chrome MUSTANG lettering on the tail panel and each front fender, and MACH 1 on each quarter:
 * one group per location, gathered under a single `badges` group (`buildTrim` pushes it as the
 * part's one object; see `carAssembly.ts`, which requires exactly one object for a part not in
 * `MIRRORED_PARTS`).
 */
function buildBadges(materials: CarMaterials): THREE.Group {
  const group = new THREE.Group()

  const tailGap = (BADGE_TAIL_SPAN - 'MUSTANG'.length * (BADGE_TAIL_LETTER_HEIGHT / BLOCK_LETTER_GRID_ROWS) * BLOCK_LETTER_GRID_COLUMNS)
    / ('MUSTANG'.length - 1) / (BADGE_TAIL_LETTER_HEIGHT / BLOCK_LETTER_GRID_ROWS)
  const tail = buildBlockLetters('MUSTANG', BADGE_TAIL_LETTER_HEIGHT, BADGE_TAIL_LETTER_DEPTH, materials.chrome, tailGap)
  // The front face already reads toward +Z; spin it around so it faces the tail (-Z) instead.
  tail.rotation.y = Math.PI
  tail.position.set(0, BADGE_TAIL_Y, TAIL_PANEL_FACE_Z - 0.05)
  group.add(tail)

  for (const side of [-1, 1] as const) {
    group.add(buildSideWord('MUSTANG', side, BADGE_FENDER_Z_FRONT, BADGE_FENDER_Z_REAR, BADGE_SIDE_Y, BADGE_SIDE_LETTER_HEIGHT, BADGE_SIDE_LETTER_DEPTH, materials.chrome))
  }

  const quarterHalfSpan = (('MACH 1'.length - 1) * BADGE_SIDE_LETTER_STEP) / 2
  for (const side of [-1, 1] as const) {
    group.add(
      buildSideWord(
        'MACH 1',
        side,
        BADGE_QUARTER_CENTER_Z + quarterHalfSpan,
        BADGE_QUARTER_CENTER_Z - quarterHalfSpan,
        BADGE_SIDE_Y,
        BADGE_SIDE_LETTER_HEIGHT,
        BADGE_SIDE_LETTER_DEPTH,
        materials.chrome,
      ),
    )
  }

  return group
}

// -------------------------------------------------------------------------------------------
// Rear window slats (the SportSlats louvre)
// -------------------------------------------------------------------------------------------

/** The glass surface point (x = 0, at its half-width's y) at `z`, for the slope calculation below. */
function glassSurfaceY(z: number): number {
  return greenhouseAt(z).top[1]
}

/**
 * Eight satin-black slats standing just proud of the fastback glass, each nearly parallel to the
 * surface but pitched `LOUVER_PITCH_OPEN` further open so the leading (nose-ward) edge lifts
 * clear, plus two side rails along the glass edges. The local slope is sampled a inch to either
 * side of each slat's z with `glassSurfaceY` and turned into a surface-normal offset, so the
 * whole assembly follows the glass's curve from the roof down to the deck.
 */
function buildRearLouvers(materials: CarMaterials): THREE.Group {
  const group = new THREE.Group()

  function slopeAt(z: number): { tangentAngle: number; normalY: number; normalZ: number } {
    const dz = 2
    const dy = glassSurfaceY(z + 1) - glassSurfaceY(z - 1)
    const length = Math.hypot(dz, dy)
    const tangent = { z: dz / length, y: dy / length }
    // Perpendicular to the tangent, rotated toward +Y: points up and back, away from the car.
    const normal = { z: -tangent.y, y: tangent.z }
    return { tangentAngle: Math.atan2(tangent.y, tangent.z), normalY: normal.y, normalZ: normal.z }
  }

  for (let i = 0; i < LOUVER_COUNT; i++) {
    const t = i / (LOUVER_COUNT - 1)
    const z = THREE.MathUtils.lerp(LOUVER_Z_FRONT, LOUVER_Z_REAR, t)
    const halfWidth = greenhouseAt(z).top[0] - LOUVER_WIDTH_INSET
    const { tangentAngle, normalY, normalZ } = slopeAt(z)
    const slat = finish(new THREE.Mesh(new THREE.BoxGeometry(halfWidth * 2, LOUVER_THICKNESS, LOUVER_CHORD), materials.satinBlack))
    slat.rotation.x = -(tangentAngle + LOUVER_PITCH_OPEN)
    slat.position.set(0, glassSurfaceY(z) + normalY * LOUVER_STANDOFF, z + normalZ * LOUVER_STANDOFF)
    group.add(slat)
  }

  const railCenterZ = (LOUVER_RAIL_Z_FRONT + LOUVER_RAIL_Z_REAR) / 2
  const railHalfWidth = greenhouseAt(railCenterZ).top[0] - LOUVER_RAIL_INSET
  const railLength = Math.abs(LOUVER_RAIL_Z_FRONT - LOUVER_RAIL_Z_REAR)
  const { tangentAngle: railAngle, normalY: railNormalY, normalZ: railNormalZ } = slopeAt(railCenterZ)
  for (const sign of [-1, 1] as const) {
    const rail = finish(
      new THREE.Mesh(new THREE.BoxGeometry(LOUVER_RAIL_SIZE, LOUVER_RAIL_SIZE, railLength), materials.satinBlack),
    )
    rail.rotation.x = -railAngle
    rail.position.set(
      sign * railHalfWidth,
      glassSurfaceY(railCenterZ) + railNormalY * LOUVER_STANDOFF,
      railCenterZ + railNormalZ * LOUVER_STANDOFF,
    )
    group.add(rail)
  }

  return group
}

// -------------------------------------------------------------------------------------------
// Mirrors
// -------------------------------------------------------------------------------------------

/** A bullet racing mirror on a swept foot that stands on the door's shoulder. */
function buildMirror(materials: CarMaterials, sign: number): THREE.Group {
  const group = new THREE.Group()
  const half = MIRROR_BODY_LENGTH / 2
  const shell = new THREE.LatheGeometry(
    Array.from({ length: 13 }, (_, i) => {
      const t = i / 12
      return new THREE.Vector2(MIRROR_BODY_RADIUS * Math.sqrt(Math.max(0, 1 - (1 - t) ** 2.4)), half - t * MIRROR_BODY_LENGTH)
    }).reverse(),
    28,
  )
  shell.rotateX(Math.PI / 2)
  group.add(finish(new THREE.Mesh(shell, materials.paint)))

  const face = finish(new THREE.Mesh(new THREE.CircleGeometry(MIRROR_BODY_RADIUS - 0.12, 28), materials.chrome))
  face.rotation.y = Math.PI
  face.position.z = -half - 0.02
  group.add(face)
  const rim = finish(new THREE.Mesh(new THREE.TorusGeometry(MIRROR_BODY_RADIUS - 0.06, 0.12, 8, 32), materials.chrome))
  rim.position.z = -half
  group.add(rim)

  // The foot follows the shoulder it is bolted to, so there is never daylight under it.
  const shoulder = stationAt(MIRROR_Z).belt
  const foot = new THREE.Vector3(sign * (shoulder[0] - MIRROR_X - 0.35), shoulder[1] - MIRROR_Y - 0.1, 0)
  const rows = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8
    const centre = foot.clone().lerp(new THREE.Vector3(0, -MIRROR_BODY_RADIUS * 0.6, 0.3), t)
    const flare = 1 + 0.9 * (1 - t) ** 3
    return Array.from({ length: 17 }, (_, j) => {
      const angle = (j / 16) * Math.PI * 2
      return new THREE.Vector3(centre.x + 0.42 * flare * Math.cos(angle), centre.y, centre.z + 1.05 * flare * Math.sin(angle))
    })
  })
  group.add(finish(new THREE.Mesh(loft(rows, true), materials.paint)))
  return group
}

// -------------------------------------------------------------------------------------------
// Door handles
// -------------------------------------------------------------------------------------------

function buildDoorHandle(materials: CarMaterials, sign: number): THREE.Group {
  const group = new THREE.Group()

  const bar = finish(new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.9, DOOR_HANDLE_BAR_LENGTH, 3, DOOR_HANDLE_BAR_RADIUS), materials.chrome))
  group.add(bar)

  const button = finish(new THREE.Mesh(new THREE.CylinderGeometry(DOOR_HANDLE_BUTTON_RADIUS, DOOR_HANDLE_BUTTON_RADIUS, 0.4, 14), materials.chrome))
  button.rotation.z = Math.PI / 2
  button.position.set(sign * 0.6, 0, 0)
  group.add(button)

  if (sign > 0) {
    const lock = finish(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.6, 12), materials.chrome))
    lock.rotation.z = Math.PI / 2
    lock.position.set(0, -DOOR_HANDLE_LOCK_DROP, 0)
    group.add(lock)
  }

  return group
}

// -------------------------------------------------------------------------------------------
// Fuel cap
// -------------------------------------------------------------------------------------------

function buildFuelCap(materials: CarMaterials): THREE.Group {
  const group = new THREE.Group()
  const radius = FUEL_CAP_DIAMETER / 2

  const cap = finish(new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.6, 24), materials.chrome))
  cap.rotation.x = Math.PI / 2
  group.add(cap)

  const rim = finish(new THREE.Mesh(new THREE.TorusGeometry(radius - 0.15, FUEL_CAP_RIM_HEIGHT / 2, 10, 24), materials.chrome))
  rim.position.z = -0.3
  group.add(rim)

  const hinge = finish(new THREE.Mesh(new RoundedBoxGeometry(FUEL_CAP_HINGE_SIZE, FUEL_CAP_HINGE_SIZE, 0.3, 2, 0.1), materials.chrome))
  hinge.position.set(0, radius - 0.1, -0.3)
  group.add(hinge)

  return group
}

// -------------------------------------------------------------------------------------------
// Exhaust tips
// -------------------------------------------------------------------------------------------

function buildExhaustTip(materials: CarMaterials): THREE.Group {
  const group = new THREE.Group()
  const radius = EXHAUST_TIP_DIAMETER / 2

  const tube = finish(new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.05, EXHAUST_TIP_LENGTH, 20, 1, true), materials.chrome))
  tube.rotation.x = Math.PI / 2
  group.add(tube)

  const bore = finish(new THREE.Mesh(new THREE.CircleGeometry(radius - EXHAUST_TIP_WALL, 20), materials.blackTrim))
  bore.rotation.y = Math.PI
  bore.position.z = -EXHAUST_TIP_LENGTH / 2 + 0.02
  group.add(bore)

  return group
}

// -------------------------------------------------------------------------------------------
// Wipers
// -------------------------------------------------------------------------------------------

function buildWiperArm(materials: CarMaterials, pivotX: number, restX: number): THREE.Group {
  const group = new THREE.Group()
  const length = Math.abs(restX - pivotX)
  const direction = Math.sign(restX - pivotX)

  const armGeometry = new RoundedBoxGeometry(length, 0.4, 0.5, 2, 0.15)
  armGeometry.translate((direction * length) / 2, 0, 0)
  const arm = finish(new THREE.Mesh(armGeometry, materials.blackTrim))
  group.add(arm)

  const pivotNut = finish(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.5, 12), materials.chrome))
  pivotNut.rotation.x = Math.PI / 2
  group.add(pivotNut)

  const bladeLength = length * 0.94
  const bladeGeometry = new RoundedBoxGeometry(bladeLength, WIPER_BLADE_HEIGHT, WIPER_BLADE_THICKNESS, 2, 0.08)
  bladeGeometry.translate(direction * (length * 0.06 + bladeLength / 2), -WIPER_BLADE_HEIGHT / 2 - 0.25, 0)
  const blade = finish(new THREE.Mesh(bladeGeometry, materials.rubber))
  group.add(blade)

  return group
}

function buildWipers(materials: CarMaterials): THREE.Group {
  const group = new THREE.Group()
  const y = WINDSHIELD_BASE_Y + 0.6
  const z = WINDSHIELD_BASE_Z

  const driver = buildWiperArm(materials, WIPER_PIVOT_DRIVER_X, WIPER_DRIVER_SPAN[0])
  driver.position.set(WIPER_PIVOT_DRIVER_X, y, z)
  group.add(driver)

  const passenger = buildWiperArm(materials, WIPER_PIVOT_PASSENGER_X, WIPER_PASSENGER_SPAN[1])
  passenger.position.set(WIPER_PIVOT_PASSENGER_X, y, z)
  group.add(passenger)

  return group
}

// -------------------------------------------------------------------------------------------
// Assembly
// -------------------------------------------------------------------------------------------

export function buildTrim(materials: CarMaterials): PartBuild[] {
  const parts: PartBuild[] = []

  const grille = tagPart(buildGrille(materials), 'grille')
  parts.push({ id: 'grille', objects: [grille] })

  const headlightPassenger = tagPart(buildHeadlightSide(materials, -1), 'headlights')
  const headlightDriver = tagPart(buildHeadlightSide(materials, 1), 'headlights')
  parts.push({ id: 'headlights', objects: [headlightPassenger, headlightDriver] })

  const taillightPassenger = tagPart(buildTaillightCluster(materials), 'taillights')
  taillightPassenger.position.set(-TAILLIGHT_CENTER_X, TAILLIGHT_Y, TAILLIGHT_Z)
  const taillightDriver = tagPart(buildTaillightCluster(materials), 'taillights')
  taillightDriver.position.set(TAILLIGHT_CENTER_X, TAILLIGHT_Y, TAILLIGHT_Z)
  parts.push({ id: 'taillights', objects: [taillightPassenger, taillightDriver] })

  const frontBumper = tagPart(buildFrontBumper(materials), 'frontBumper')
  parts.push({ id: 'frontBumper', objects: [frontBumper] })

  const rearBumper = tagPart(buildRearBumper(materials), 'rearBumper')
  parts.push({ id: 'rearBumper', objects: [rearBumper] })

  const hoodScoop = tagPart(buildHoodScoop(materials), 'hoodScoop')
  parts.push({ id: 'hoodScoop', objects: [hoodScoop] })

  const hoodPins = new THREE.Group()
  const hoodPinPassenger = buildHoodPin(materials)
  hoodPinPassenger.position.set(-HOOD_PIN_X, 0, HOOD_PIN_Z)
  const hoodPinDriver = buildHoodPin(materials)
  hoodPinDriver.position.set(HOOD_PIN_X, 0, HOOD_PIN_Z)
  hoodPins.add(hoodPinPassenger, hoodPinDriver)
  tagPart(hoodPins, 'hoodPins')
  parts.push({ id: 'hoodPins', objects: [hoodPins] })

  const sideScoopPassenger = tagPart(buildSideScoop(materials, -1), 'sideScoops')
  sideScoopPassenger.position.set(-BODY_HALF_WIDTH, SIDE_SCOOP_Y, SIDE_SCOOP_Z)
  const sideScoopDriver = tagPart(buildSideScoop(materials, 1), 'sideScoops')
  sideScoopDriver.position.set(BODY_HALF_WIDTH, SIDE_SCOOP_Y, SIDE_SCOOP_Z)
  parts.push({ id: 'sideScoops', objects: [sideScoopPassenger, sideScoopDriver] })

  const badges = tagPart(buildBadges(materials), 'badges')
  parts.push({ id: 'badges', objects: [badges] })

  const rearLouvers = tagPart(buildRearLouvers(materials), 'rearLouvers')
  parts.push({ id: 'rearLouvers', objects: [rearLouvers] })

  const mirrorPassenger = tagPart(buildMirror(materials, -1), 'mirrors')
  mirrorPassenger.position.set(-MIRROR_X, MIRROR_Y, MIRROR_Z)
  const mirrorDriver = tagPart(buildMirror(materials, 1), 'mirrors')
  mirrorDriver.position.set(MIRROR_X, MIRROR_Y, MIRROR_Z)
  parts.push({ id: 'mirrors', objects: [mirrorPassenger, mirrorDriver] })

  const doorHandlePassenger = tagPart(buildDoorHandle(materials, -1), 'doorHandles')
  doorHandlePassenger.position.set(-(BODY_HALF_WIDTH + 0.2), DOOR_HANDLE_Y, DOOR_HANDLE_Z)
  const doorHandleDriver = tagPart(buildDoorHandle(materials, 1), 'doorHandles')
  doorHandleDriver.position.set(BODY_HALF_WIDTH + 0.2, DOOR_HANDLE_Y, DOOR_HANDLE_Z)
  parts.push({ id: 'doorHandles', objects: [doorHandlePassenger, doorHandleDriver] })

  const fuelCap = tagPart(buildFuelCap(materials), 'fuelCap')
  fuelCap.position.set(0, FUEL_CAP_Y, TAIL_PANEL_FACE_Z - 0.3)
  parts.push({ id: 'fuelCap', objects: [fuelCap] })

  const exhaustTips = new THREE.Group()
  const exhaustTipPassenger = buildExhaustTip(materials)
  exhaustTipPassenger.position.set(-EXHAUST_TIP_X, EXHAUST_TIP_Y, TAIL_Z + 2.5)
  const exhaustTipDriver = buildExhaustTip(materials)
  exhaustTipDriver.position.set(EXHAUST_TIP_X, EXHAUST_TIP_Y, TAIL_Z + 2.5)
  exhaustTips.add(exhaustTipPassenger, exhaustTipDriver)
  tagPart(exhaustTips, 'exhaustTips')
  parts.push({ id: 'exhaustTips', objects: [exhaustTips] })

  const wipers = tagPart(buildWipers(materials), 'wipers')
  parts.push({ id: 'wipers', objects: [wipers] })

  return parts
}
