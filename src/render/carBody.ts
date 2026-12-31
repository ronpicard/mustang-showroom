import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { PartId } from '../car/types.ts'
import {
  BELT_Y,
  BODY_HALF_WIDTH,
  COWL_REAR_Z,
  COWL_Y,
  DECK_Y,
  DOOR_FRONT_Z,
  DOOR_REAR_Z,
  EXHAUST_TIP_X,
  EXHAUST_TIP_Y,
  FRONT_AXLE_Z,
  GRILLE_BOTTOM_Y,
  GRILLE_HALF_WIDTH,
  HEADLIGHT_DIAMETER,
  HEADLIGHT_OUTER_X,
  HEADLIGHT_OUTER_Z,
  HEADLIGHT_Y,
  HOOD_FRONT_Y,
  HOOD_FRONT_Z,
  HOOD_HALF_WIDTH_REAR,
  HOOD_REAR_Z,
  NOSE_Z,
  QUARTER_GLASS_FRONT_Z,
  QUARTER_GLASS_REAR_Z,
  QUARTER_GLASS_TOP_Y,
  REAR_AXLE_Z,
  REAR_GLASS_BASE_HALF_WIDTH,
  REAR_GLASS_BASE_Z,
  ROCKER_BOTTOM_Y,
  ROCKER_TOP_Y,
  ROOF_FRONT_Z,
  ROOF_HALF_WIDTH,
  ROOF_REAR_Z,
  SIDE_STRIPE_BOTTOM_Y,
  SIDE_STRIPE_FRONT_Z,
  SIDE_STRIPE_REAR_Z,
  SIDE_STRIPE_TOP_Y,
  TAIL_BOTTOM_Y,
  TAIL_PANEL_HALF_WIDTH,
  TAIL_PANEL_RECESS,
  TAIL_TOP_Y,
  TAIL_Z,
  TRUNK_FRONT_Z,
  TRUNK_REAR_Z,
  TURN_SIGNAL_X,
  TURN_SIGNAL_Y,
  VALANCE_BOTTOM_Y,
  WHEEL_ARCH_CENTER_Y,
  WHEEL_ARCH_RADIUS,
  WINDSHIELD_BASE_HALF_WIDTH,
  WINDSHIELD_BASE_Y,
  WINDSHIELD_BASE_Z,
  WINDSHIELD_TOP_HALF_WIDTH,
  WINDSHIELD_TOP_Y,
  WINDSHIELD_TOP_Z,
} from '../car/dimensions.ts'
import { greenhouseAt, loft, noseLean, sectionHalfWidth, stationAt } from './bodyProfile.ts'
import type { Station } from './bodyProfile.ts'
import type { CarMaterials } from './carMaterials.ts'
import { tagPart } from './partBuild.ts'
import type { PartBuild } from './partBuild.ts'

/**
 * The 1969 SportsRoof shell: 13 body panels plus the windshield, rear glass and the mirrored
 * door/quarter glass — 17 `PartBuild`s in all. Every curved surface is a loft over
 * `bodyProfile.ts`'s stations, smooth-shaded; the only hard edges are the fender crease and the
 * belt line, which stay sharp because the panels either side of them are separate
 * `THREE.BufferGeometry`s merged into one mesh (`computeVertexNormals` never sees across the
 * join — see `bodyProfile.ts`'s doc comment). `paint`, `satinBlack` and `glass` are all
 * double-sided (see `carMaterials.ts`), so triangle winding only matters for the few meshes built
 * from front-face-only materials: the underbody wheelhouses, the door trim panel and the chrome
 * mouldings (built as tubes, which are winding-safe by construction).
 */

/** +1 builds the driver's (left, +X) side, -1 the passenger's (right, -X) side. */
type Side = 1 | -1

// -------------------------------------------------------------------------------------------
// Tuning constants (every other number below is derived from `dimensions.ts` or one of these).
// -------------------------------------------------------------------------------------------

/** Every panel's outline is inset this far from the true seam, so a dark gap line shows. */
const PANEL_GAP = 0.1
/** The inward-turned return lip at an open panel edge, so it reads as folded steel, not paper. */
const FLANGE_DEPTH = 0.5
/** Hood, trunk and roof inner skins sit this far below their outer skin. */
const INNER_SKIN_DROP = 0.7
/** Width of the chrome moulding strip around each glass pane. */
const MOULDING_WIDTH = 0.32
/** Width of the chrome drip rail along the roof edge. */
const DRIP_RAIL_WIDTH = 0.5
/** Radius of the rolled lip around each wheel arch opening. */
const ARCH_LIP_TUBE_RADIUS = 0.2
/** Turn-signal lamps in the front valance. Each one is set square to the panel where it sits. */
const TURN_SIGNAL_HOLE_RADIUS = 1.6
const TURN_SIGNAL_LENS_RADIUS = 1.85
const TURN_SIGNAL_BEZEL_RADIUS = 0.22

/** 1969 Mach 1 pedestal rear spoiler: the blade's span, tip to tip. */
const SPOILER_SPAN = 62
/** Blade chord (leading to trailing edge) at every span station. */
const SPOILER_CHORD = 6
/** Z of the blade's leading edge; the trailing edge sits `SPOILER_CHORD` further aft. */
const SPOILER_LEADING_Z = -80.5
/** Height of the blade's underside above the deck at the spoiler's centreline (x = 0). */
const SPOILER_HEIGHT = 4.4
/** Peak camber of the section's top surface above its underside baseline, at 35% chord. */
const SPOILER_CAMBER = 0.7
/** Peak thickness of the section, at 30% chord; it tapers to a thin trailing edge. */
const SPOILER_THICKNESS = 1
/** How far the blade's underside droops down at the tips relative to the centreline. */
const SPOILER_TIP_DROOP = 0.6
/** X of each stanchion's centreline. */
const SPOILER_STANCHION_X = 21.5
/** Height of each end plate box, bottom flush with the blade's underside at the tip. */
const SPOILER_END_PLATE_HEIGHT = 2.6

// -------------------------------------------------------------------------------------------
// Small shared helpers
// -------------------------------------------------------------------------------------------

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material)
  m.castShadow = true
  m.receiveShadow = true
  return m
}

function glassMesh(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material)
  m.castShadow = false
  m.receiveShadow = true
  return m
}

function dropped(row: readonly THREE.Vector3[], axis: 'x' | 'y' | 'z', amount: number): THREE.Vector3[] {
  return row.map((p) => {
    const q = p.clone()
    q[axis] -= amount
    return q
  })
}

/**
 * The one grid-to-mesh primitive `loft` (in `bodyProfile.ts`) doesn't cover: a quad-strip grid
 * with an optional hole (used for the wheel arches and the valance/tail-panel cut-outs).
 * Triangles crossing a cut-out are clipped at its contour, keeping curved edges smooth.
 */
function gridGeometry(
  rows: readonly (readonly THREE.Vector3[])[],
  flipWinding: boolean,
  isHole?: (p: THREE.Vector3) => boolean,
): THREE.BufferGeometry {
  const rowCount = rows.length
  const colCount = rows[0].length
  const positions = new Array<number>(rowCount * colCount * 3)
  const uvs = new Array<number>(rowCount * colCount * 2)
  for (let i = 0; i < rowCount; i++) {
    for (let j = 0; j < colCount; j++) {
      const p = rows[i][j]
      const k = i * colCount + j
      positions[k * 3] = p.x
      positions[k * 3 + 1] = p.y
      positions[k * 3 + 2] = p.z
      uvs[k * 2] = j / Math.max(1, colCount - 1)
      uvs[k * 2 + 1] = i / Math.max(1, rowCount - 1)
    }
  }
  const indices: number[] = []
  const cutVertices = new Map<string, number>()
  const point = (index: number): THREE.Vector3 => new THREE.Vector3().fromArray(positions, index * 3)
  function boundary(a: number, b: number): number {
    const key = `${Math.min(a, b)}:${Math.max(a, b)}`
    const cached = cutVertices.get(key)
    if (cached !== undefined) return cached
    const start = point(a)
    const end = point(b)
    const startInside = isHole!(start)
    let low = 0
    let high = 1
    const probe = new THREE.Vector3()
    for (let i = 0; i < 16; i++) {
      const t = (low + high) / 2
      probe.lerpVectors(start, end, t)
      if (isHole!(probe) === startInside) low = t
      else high = t
    }
    const t = (low + high) / 2
    probe.lerpVectors(start, end, t)
    const index = positions.length / 3
    positions.push(probe.x, probe.y, probe.z)
    uvs.push(THREE.MathUtils.lerp(uvs[a * 2], uvs[b * 2], t), THREE.MathUtils.lerp(uvs[a * 2 + 1], uvs[b * 2 + 1], t))
    cutVertices.set(key, index)
    return index
  }
  function triangle(a: number, b: number, c: number): void {
    if (!isHole) {
      indices.push(a, b, c)
      return
    }
    const vertices = [a, b, c]
    const polygon: number[] = []
    for (let i = 0; i < 3; i++) {
      const current = vertices[i]
      const next = vertices[(i + 1) % 3]
      const outside = !isHole(point(current))
      if (outside) polygon.push(current)
      if (outside !== !isHole(point(next))) polygon.push(boundary(current, next))
    }
    for (let i = 1; i + 1 < polygon.length; i++) indices.push(polygon[0], polygon[i], polygon[i + 1])
  }
  for (let i = 0; i < rowCount - 1; i++) {
    for (let j = 0; j < colCount - 1; j++) {
      const a = i * colCount + j
      const b = a + 1
      const c = a + colCount
      const d = c + 1
      if (flipWinding) { triangle(a, c, b); triangle(b, c, d) }
      else { triangle(a, b, c); triangle(b, d, c) }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

/** A flat rectangle at constant x, rows over z (descending) and columns over y (ascending). */
function flatRect(x: number, zFrom: number, zTo: number, yFrom: number, yTo: number, zSeg: number, ySeg: number): THREE.Vector3[][] {
  const rows: THREE.Vector3[][] = []
  for (let i = 0; i <= zSeg; i++) {
    const z = zFrom + (zTo - zFrom) * (i / zSeg)
    const row: THREE.Vector3[] = []
    for (let j = 0; j <= ySeg; j++) {
      row.push(new THREE.Vector3(x, yFrom + (yTo - yFrom) * (j / ySeg), z))
    }
    rows.push(row)
  }
  return rows
}

/**
 * Rows for a side surface (fender, door or quarter) between `zFrom` and `zTo` (descending),
 * sampled from `yLow(station)` to `yHigh(station)` at each z. `sectionHalfWidth` gives the
 * outward half-width, signed by `side`.
 */
export function buildProfileRows(
  zFrom: number,
  zTo: number,
  zSeg: number,
  ySeg: number,
  side: Side,
  yLow: (s: Station) => number,
  yHigh: (s: Station) => number,
  includeCrease: boolean,
): THREE.Vector3[][] {
  const rows: THREE.Vector3[][] = []
  for (let i = 0; i <= zSeg; i++) {
    const z = zFrom + (zTo - zFrom) * (i / zSeg)
    const s = stationAt(z)
    const y0 = yLow(s)
    const y1 = yHigh(s)
    const row: THREE.Vector3[] = []
    for (let j = 0; j <= ySeg; j++) {
      const y = y0 + (y1 - y0) * (j / ySeg)
      row.push(new THREE.Vector3(sectionHalfWidth(s, y, includeCrease) * side, y, z + noseLean(z, y)))
    }
    rows.push(row)
  }
  return rows
}

/** One row of a top surface (hood/cowl/trunk/roof): the crease-to-centre-to-crease crown. */
function crownRow(halfWidth: number, creaseY: number, centerY: number, z: number, xSeg: number): THREE.Vector3[] {
  const row: THREE.Vector3[] = []
  for (let j = 0; j <= xSeg; j++) {
    const u = (j / xSeg) * 2 - 1
    const y = creaseY + (centerY - creaseY) * (1 - u * u)
    row.push(new THREE.Vector3(halfWidth * u, y, z + noseLean(z, y)))
  }
  return row
}

/** Top-surface rows between `zFrom` and `zTo` (descending), the crease inset by `insetX`. */
function topRows(zFrom: number, zTo: number, zSeg: number, xSeg: number, insetX: number): THREE.Vector3[][] {
  const rows: THREE.Vector3[][] = []
  for (let i = 0; i <= zSeg; i++) {
    const z = zFrom + (zTo - zFrom) * (i / zSeg)
    const s = stationAt(z)
    rows.push(crownRow(s.crease[0] - insetX, s.crease[1], s.center[1], z, xSeg))
  }
  return rows
}

/** The Mach 1 lower side stripe: a satin-black band lying on the panel's skin just above the rocker,
 * clipped to `zFrom..zTo` (the stripe ends short of each wheel opening) and to the arch when given. */
function sideStripe(zFrom: number, zTo: number, side: Side, materials: CarMaterials, arch?: { z: number; y: number; r: number }): THREE.Mesh {
  const rows = buildProfileRows(zFrom, zTo, 24, 3, side, () => SIDE_STRIPE_BOTTOM_Y, () => SIDE_STRIPE_TOP_Y, false)
    .map((row) => row.map((p) => new THREE.Vector3(p.x + side * 0.06, p.y, p.z)))
  const stripe = mesh(gridGeometry(rows, side === 1, arch ? (p) => insideCircleZY(p, arch) : undefined), materials.satinBlack)
  stripe.name = 'sideStripe'
  stripe.castShadow = false
  return stripe
}

/** Low-gloss rally bands follow the actual panel skin, including its crown and hinge motion. */
function rallyStripes(rows: readonly (readonly THREE.Vector3[])[], materials: CarMaterials): THREE.Group {
  const group = new THREE.Group()
  group.name = 'rallyStripes'
  for (const side of [-1, 1]) {
    const stripeRows = rows.map((row) => Array.from({ length: 13 }, (_, i) => {
      const x = side < 0 ? -11 + 9 * i / 12 : 2 + 9 * i / 12
      const index = row.findIndex((p, j) => j < row.length - 1 && p.x <= x && row[j + 1].x >= x)
      const a = row[index]
      const b = row[index + 1]
      const y = THREE.MathUtils.lerp(a.y, b.y, (x - a.x) / (b.x - a.x))
      return new THREE.Vector3(x, y + 0.06, a.z)
    }))
    const stripe = mesh(loft(stripeRows), materials.satinBlack)
    stripe.castShadow = false
    group.add(stripe)
  }
  return group
}

function insideCircleZY(p: THREE.Vector3, c: { z: number; y: number; r: number }): boolean {
  const a = p.z - c.z
  const b = p.y - c.y
  return a * a + b * b < c.r * c.r
}

function insideCircleXY(p: THREE.Vector3, c: { x: number; y: number; r: number }): boolean {
  const a = p.x - c.x
  const b = p.y - c.y
  return a * a + b * b < c.r * c.r
}

/** The closed boundary loop of a grid, walked clockwise from the first row. */
function perimeterLoop(rows: readonly (readonly THREE.Vector3[])[]): THREE.Vector3[] {
  const colCount = rows[0].length
  const loop: THREE.Vector3[] = []
  for (let j = 0; j < colCount; j++) loop.push(rows[0][j])
  for (let i = 1; i < rows.length; i++) loop.push(rows[i][colCount - 1])
  for (let j = colCount - 2; j >= 0; j--) loop.push(rows[rows.length - 1][j])
  for (let i = rows.length - 2; i > 0; i--) loop.push(rows[i][0])
  return loop
}

/** A thin chrome frame following a glass pane's outline. */
function boundaryMoulding(rows: readonly (readonly THREE.Vector3[])[]): THREE.BufferGeometry {
  const loop = perimeterLoop(rows)
  const curve = new THREE.CatmullRomCurve3(loop, true)
  return new THREE.TubeGeometry(curve, Math.max(24, loop.length), MOULDING_WIDTH / 2, 6, true)
}

/**
 * A flat, arch-shaped patch of dark inner-fender panel behind the wheel opening. Built as a
 * masked grid (not `THREE.CircleGeometry`) because the arch's full circle — centre
 * `WHEEL_ARCH_CENTER_Y`, radius `WHEEL_ARCH_RADIUS` — dips below the ground on this car. It stops
 * at the panel's lower edge like the real inner fender: any lower and it hangs beneath the
 * sill as a dark wall that shows ahead of and behind the tyre from a low camera, flickering in
 * and out as the turntable turns its single face toward and away from the viewer.
 */
function wheelhouseGeometry(side: Side, axleZ: number, panelX: number): THREE.BufferGeometry {
  const r = WHEEL_ARCH_RADIUS + 1.5
  const ZSEG = 16
  const YSEG = 16
  const yLow = ROCKER_TOP_Y
  const yHigh = WHEEL_ARCH_CENTER_Y + r
  const rows: THREE.Vector3[][] = []
  for (let i = 0; i <= ZSEG; i++) {
    const z = axleZ - r + 2 * r * (i / ZSEG)
    const row: THREE.Vector3[] = []
    for (let j = 0; j <= YSEG; j++) {
      row.push(new THREE.Vector3((panelX - 3) * side, yLow + (yHigh - yLow) * (j / YSEG), z))
    }
    rows.push(row)
  }
  return gridGeometry(rows, side === -1, (p) => !insideCircleZY(p, { z: axleZ, y: WHEEL_ARCH_CENTER_Y, r }))
}

/** The rolled lip around a wheel arch, plus the dark wheelhouse patch behind it. */
function archLipAndWheelhouse(side: Side, axleZ: number): { lipGeom: THREE.BufferGeometry; wheelhouseGeom: THREE.BufferGeometry } {
  const panelX = sectionHalfWidth(stationAt(axleZ), WHEEL_ARCH_CENTER_Y, false)
  const cos = THREE.MathUtils.clamp((ROCKER_TOP_Y - WHEEL_ARCH_CENTER_Y) / WHEEL_ARCH_RADIUS, -1, 1)
  const halfAngle = Math.acos(cos)
  const lip = new THREE.TorusGeometry(WHEEL_ARCH_RADIUS, ARCH_LIP_TUBE_RADIUS, 10, 28, halfAngle * 2)
  lip.rotateY(Math.PI / 2)
  lip.rotateX(Math.PI / 2 - halfAngle)
  lip.translate(panelX * side, WHEEL_ARCH_CENTER_Y, axleZ)
  const positions = lip.getAttribute('position')
  for (let i = 0; i < positions.count; i++) {
    const skinX = sectionHalfWidth(stationAt(positions.getZ(i)), positions.getY(i), false)
    positions.setX(i, positions.getX(i) + (skinX - panelX) * side)
  }
  lip.computeVertexNormals()

  return { lipGeom: lip, wheelhouseGeom: wheelhouseGeometry(side, axleZ, panelX) }
}

/** The chrome bucket that closes the fender's outer headlight socket (the sealed-beam and lens
 * are built by `carTrim.ts`; this is only the body's socket ring). */
function headlightBucket(materials: CarMaterials, side: Side): THREE.Mesh {
  const r = HEADLIGHT_DIAMETER / 2 + 0.4
  const geo = new THREE.CylinderGeometry(r, r, 2, 20, 1, true)
  geo.rotateX(Math.PI / 2)
  geo.translate(HEADLIGHT_OUTER_X * side, HEADLIGHT_Y, HEADLIGHT_OUTER_Z)
  return mesh(geo, materials.chrome)
}

/** Painted end cap wraps each recessed outer lamp instead of leaving an open fender end. */
function fenderNoseGeometry(side: Side): THREE.BufferGeometry {
  const station = stationAt(NOSE_Z)
  const rows: THREE.Vector3[][] = []
  for (let i = 0; i <= 28; i++) {
    const t = i / 28
    const y = GRILLE_BOTTOM_Y + (station.belt[1] - GRILLE_BOTTOM_Y) * t
    const outer = sectionHalfWidth(station, y, false)
    rows.push(Array.from({ length: 29 }, (_, j) => {
      const u = j / 28
      const x = THREE.MathUtils.lerp(station.crease[0], outer, u)
      const dish = 1.1 * Math.sin(Math.PI * u) * Math.sin(Math.PI * t)
      return new THREE.Vector3(x * side, y, NOSE_Z - 0.08 - dish + noseLean(NOSE_Z, y))
    }))
  }
  return gridGeometry(rows, side === 1, (p) => insideCircleXY(p, {
    x: HEADLIGHT_OUTER_X * side, y: HEADLIGHT_Y, r: HEADLIGHT_DIAMETER / 2 + 0.3,
  }))
}

// -------------------------------------------------------------------------------------------
// Hood, cowl, trunk lid — top surfaces over the crease-to-centre crown.
// -------------------------------------------------------------------------------------------

function buildHood(materials: CarMaterials): PartBuild {
  const ZSEG = 30
  const XSEG = 22
  const zFrom = HOOD_FRONT_Z - PANEL_GAP
  const zTo = HOOD_REAR_Z + PANEL_GAP
  const outerRows = topRows(zFrom, zTo, ZSEG, XSEG, PANEL_GAP)
  const edges = [outerRows[0], outerRows[outerRows.length - 1], outerRows.map((r) => r[0]), outerRows.map((r) => r[r.length - 1])]
  const flanges = edges.map((edge) => loft([edge, dropped(edge, 'y', FLANGE_DEPTH)]))
  const outerMesh = mesh(mergeGeometries([loft(outerRows), ...flanges]), materials.paint)

  const innerRows = topRows(zFrom + 1.5, zTo - 1.5, 12, 10, PANEL_GAP + 1.5).map((row) => dropped(row, 'y', INNER_SKIN_DROP))
  const ribLength = Math.abs(zFrom - zTo) - 6
  const ribs = [-8, 0, 8].map((x) => {
    const geo = new THREE.BoxGeometry(2, 1.4, ribLength)
    geo.translate(x, HOOD_FRONT_Y - INNER_SKIN_DROP - 1.2, (zFrom + zTo) / 2)
    return geo
  })
  const innerMesh = mesh(mergeGeometries([loft(innerRows, true), ...ribs]), materials.satinBlack)

  const g = new THREE.Group()
  g.add(outerMesh, innerMesh, rallyStripes(outerRows, materials))
  g.name = 'hood'
  tagPart(g, 'hood')
  return { id: 'hood', objects: [g] }
}

function buildCowl(materials: CarMaterials): PartBuild {
  const ZSEG = 6
  const XSEG = 12
  const zFront = HOOD_REAR_Z - PANEL_GAP
  const zRear = COWL_REAR_Z + PANEL_GAP
  const halfWidthFront = HOOD_HALF_WIDTH_REAR - PANEL_GAP
  const halfWidthRear = WINDSHIELD_BASE_HALF_WIDTH - PANEL_GAP
  const rows: THREE.Vector3[][] = []
  for (let i = 0; i <= ZSEG; i++) {
    const t = i / ZSEG
    const z = zFront + (zRear - zFront) * t
    const halfWidth = halfWidthFront + (halfWidthRear - halfWidthFront) * t
    rows.push(crownRow(halfWidth, COWL_Y, COWL_Y + 0.4, z, XSEG))
  }
  const g = new THREE.Group()
  g.add(mesh(loft(rows), materials.paint))
  g.name = 'cowl'
  tagPart(g, 'cowl')
  return { id: 'cowl', objects: [g] }
}

/**
 * One closed cross-section of the rear spoiler blade at span position `x`: a cambered,
 * rounded-leading-edge aerofoil loop of 20 points (19 distinct, the first repeated at the end so
 * `loft` closes the skin). `s` runs 0 (leading edge) to 1 (trailing edge) along the chord; the
 * bottom carries only a small share of the thickness so it reads as nearly flat, the top the rest.
 */
function spoilerBladeRow(x: number): THREE.Vector3[] {
  const halfSpan = SPOILER_SPAN / 2
  const droop = SPOILER_TIP_DROOP * (1 - Math.cos((Math.PI / 2) * (x / halfSpan)))
  const underside = DECK_Y + SPOILER_HEIGHT - droop

  const thicknessPeakS = 0.3
  const trailingThickness = 0.18
  const thicknessAt = (s: number): number =>
    s <= thicknessPeakS
      ? SPOILER_THICKNESS * Math.sin((s / thicknessPeakS) * (Math.PI / 2))
      : SPOILER_THICKNESS - (SPOILER_THICKNESS - trailingThickness) * ((s - thicknessPeakS) / (1 - thicknessPeakS))
  const leadingEdgeRound = 0.12
  const thicknessRounded = thicknessAt(leadingEdgeRound)
  const thickness = (s: number): number => {
    if (s > leadingEdgeRound) return thicknessAt(s)
    const u = (leadingEdgeRound - s) / leadingEdgeRound
    return thicknessRounded * Math.sqrt(Math.max(0, 1 - u * u))
  }
  const camberPeakS = 0.35
  const camber = (s: number): number =>
    s <= camberPeakS
      ? SPOILER_CAMBER * Math.sin((s / camberPeakS) * (Math.PI / 2))
      : SPOILER_CAMBER * Math.cos(((s - camberPeakS) / (1 - camberPeakS)) * (Math.PI / 2))
  const zAt = (s: number): number => SPOILER_LEADING_Z - s * SPOILER_CHORD
  const top = (s: number): THREE.Vector3 => new THREE.Vector3(x, underside + camber(s) + thickness(s) * 0.85, zAt(s))
  const bottom = (s: number): THREE.Vector3 => new THREE.Vector3(x, underside + camber(s) - thickness(s) * 0.15, zAt(s))

  const topPoints = Array.from({ length: 10 }, (_, i) => top(i / 9))
  const bottomPoints = Array.from({ length: 9 }, (_, i) => bottom(1 - (i + 1) / 10))
  return [...topPoints, ...bottomPoints, topPoints[0]!.clone()]
}

/** Collapses a closed loop to its centroid (same point count), for a flat `loft` end cap. */
function collapseToCentroid(row: readonly THREE.Vector3[]): THREE.Vector3[] {
  const centroid = row.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(row.length)
  return row.map(() => centroid.clone())
}

/**
 * One swept pedestal from the deck to the blade's underside at span position `x`: a tapering
 * rectangular mast (base 1.3 × 2.6 in xz, top 1 × 2.2), built as a small `loft` with 6 rows along
 * its height, plus a foot pad bonded to the deck under it.
 */
function spoilerStanchion(x: number, topY: number): THREE.BufferGeometry {
  const baseY = DECK_Y - 0.2
  const baseZ = -80
  const topZ = -83.5
  const rowCount = 6
  const rows = Array.from({ length: rowCount }, (_, i) => {
    const t = i / (rowCount - 1)
    const y = baseY + (topY - baseY) * t
    const halfX = 0.65 + (0.5 - 0.65) * t
    const halfZ = 1.3 + (1.1 - 1.3) * t
    const z = baseZ + (topZ - baseZ) * t
    return [
      new THREE.Vector3(x - halfX, y, z - halfZ),
      new THREE.Vector3(x + halfX, y, z - halfZ),
      new THREE.Vector3(x + halfX, y, z + halfZ),
      new THREE.Vector3(x - halfX, y, z + halfZ),
      new THREE.Vector3(x - halfX, y, z - halfZ),
    ]
  })
  const firstRow = rows[0]!
  const lastRow = rows[rowCount - 1]!
  const mast = mergeGeometries([loft(rows), loft([firstRow, collapseToCentroid(firstRow)]), loft([lastRow, collapseToCentroid(lastRow)])])
  const footPad = new THREE.BoxGeometry(2.4, 0.25, 3.6)
  // Flush with the mast's base footprint on its forward edge, extending back for support.
  footPad.translate(x, baseY + 0.125, baseZ + 1.3 - 1.8)
  return mergeGeometries([mast, footPad])
}

/**
 * Film-inspired 1969 Mach 1 pedestal rear spoiler: a cambered aerofoil blade with end plates,
 * carried on two swept stanchions, replacing the old flat shelf wing.
 */
function buildRearSpoiler(materials: CarMaterials): THREE.Group {
  const wing = new THREE.Group()
  wing.name = 'rearSpoiler'

  const halfSpan = SPOILER_SPAN / 2
  const stationCount = 33
  const stations = Array.from({ length: stationCount }, (_, i) => -halfSpan + (i * SPOILER_SPAN) / (stationCount - 1))
  const bladeRows = stations.map((x) => spoilerBladeRow(x))
  const firstRow = bladeRows[0]!
  const lastRow = bladeRows[bladeRows.length - 1]!
  const chordCenterZ = SPOILER_LEADING_Z - SPOILER_CHORD / 2
  const endPlates = [firstRow, lastRow].map((row) => {
    const underside = row.reduce((min, p) => Math.min(min, p.y), Infinity)
    const geo = new THREE.BoxGeometry(0.28, SPOILER_END_PLATE_HEIGHT, 6.4)
    geo.translate(row[0]!.x, underside + SPOILER_END_PLATE_HEIGHT / 2, chordCenterZ)
    return geo
  })
  const blade = mesh(
    mergeGeometries([
      loft(bladeRows, true),
      loft([firstRow, collapseToCentroid(firstRow)]),
      loft([lastRow, collapseToCentroid(lastRow)]),
      ...endPlates,
    ]),
    materials.satinBlack,
  )

  const stanchionTopY = (x: number): number => spoilerBladeRow(x).reduce((min, p) => Math.min(min, p.y), Infinity)
  const stanchions = [-SPOILER_STANCHION_X, SPOILER_STANCHION_X].map((x) => spoilerStanchion(x, stanchionTopY(x)))
  const pedestals = mesh(mergeGeometries(stanchions), materials.satinBlack)

  wing.add(blade, pedestals)
  return wing
}

function buildTrunkLid(materials: CarMaterials): PartBuild {
  const ZSEG = 22
  const XSEG = 22
  const TRUNK_CREASE_INSET = 0.5 // the spec's own inset: x = ±(crease.x − 0.5)
  const zFrom = TRUNK_FRONT_Z - PANEL_GAP
  const zTo = TRUNK_REAR_Z + PANEL_GAP
  const outerRows = topRows(zFrom, zTo, ZSEG, XSEG, TRUNK_CREASE_INSET)
  const frontEdge = outerRows[0]
  const rearEdge = outerRows[outerRows.length - 1]
  const flanges = [frontEdge, rearEdge].map((edge) => loft([edge, dropped(edge, 'y', FLANGE_DEPTH)]))
  const outerMesh = mesh(mergeGeometries([loft(outerRows), ...flanges]), materials.paint)

  const innerRows = topRows(zFrom + 1, zTo - 1, 10, 10, TRUNK_CREASE_INSET + 1).map((row) => dropped(row, 'y', INNER_SKIN_DROP))
  const ribLength = Math.abs(zFrom - zTo) - 4
  const ribs = [-6, 0, 6].map((x) => {
    const geo = new THREE.BoxGeometry(1.6, 1.2, ribLength)
    geo.translate(x, DECK_Y - INNER_SKIN_DROP - 1, (zFrom + zTo) / 2)
    return geo
  })
  const innerMesh = mesh(mergeGeometries([loft(innerRows, true), ...ribs]), materials.satinBlack)

  const g = new THREE.Group()
  g.add(outerMesh, innerMesh, rallyStripes(outerRows, materials))
  // Film-inspired rear wing: mounted to the lid so it opens and explodes with that panel.
  g.add(buildRearSpoiler(materials))
  g.name = 'trunkLid'
  tagPart(g, 'trunkLid')
  return { id: 'trunkLid', objects: [g] }
}

// -------------------------------------------------------------------------------------------
// Roof: the fastback's unbroken line, the A-pillars and the C-pillar/sail panels.
// -------------------------------------------------------------------------------------------

function aPillar(materials: CarMaterials, side: Side): THREE.Mesh {
  const base = new THREE.Vector3(WINDSHIELD_BASE_HALF_WIDTH * side, WINDSHIELD_BASE_Y, WINDSHIELD_BASE_Z)
  const top = new THREE.Vector3(WINDSHIELD_TOP_HALF_WIDTH * side, WINDSHIELD_TOP_Y, WINDSHIELD_TOP_Z)
  const curve = new THREE.CatmullRomCurve3([base, top])
  return mesh(new THREE.TubeGeometry(curve, 8, 1.25, 8, false), materials.paint)
}

/**
 * Half-width of the sail panel a fraction `t` of the way from the belt to the roof edge. It leaves
 * the quarter panel standing nearly upright and leans in as it climbs, so the two read as one skin.
 */
function sailHalfWidth(beltX: number, roofX: number, t: number): number {
  const lean = THREE.MathUtils.lerp(t, t * t, 0.45)
  return beltX + (roofX - beltX) * lean
}

/** Fills from the quarter's belt line up to the roof edge, framing the rear glass. */
function sailPanelGeometry(side: Side): THREE.BufferGeometry {
  const ZSEG = 28
  const YSEG = 14
  const zFrom = DOOR_REAR_Z
  const zTo = REAR_GLASS_BASE_Z
  const rows: THREE.Vector3[][] = []
  for (let i = 0; i <= ZSEG; i++) {
    const z = zFrom + (zTo - zFrom) * (i / ZSEG)
    const s = stationAt(z)
    const gh = greenhouseAt(z)
    const row: THREE.Vector3[] = []
    for (let j = 0; j <= YSEG; j++) {
      const t = j / YSEG
      row.push(new THREE.Vector3(sailHalfWidth(s.belt[0], gh.top[0], t) * side, s.belt[1] + (gh.top[1] - s.belt[1]) * t, z))
    }
    rows.push(row)
  }
  return gridGeometry(rows, side === 1, (p) => {
    const s = stationAt(p.z)
    const gh = greenhouseAt(p.z)
    return p.z < QUARTER_GLASS_FRONT_Z && p.z > QUARTER_GLASS_REAR_Z
      && p.y > s.belt[1] + 0.75 && p.y < Math.min(QUARTER_GLASS_TOP_Y, gh.top[1] - 0.4) - 0.15
  })
}

function dripRailGeometry(rows: readonly (readonly THREE.Vector3[])[]): THREE.BufferGeometry {
  const rightCurve = new THREE.CatmullRomCurve3(rows.map((r) => r[r[0] ? r.length - 1 : 0]))
  const leftCurve = new THREE.CatmullRomCurve3(rows.map((r) => r[0]))
  return mergeGeometries([
    new THREE.TubeGeometry(rightCurve, 24, DRIP_RAIL_WIDTH / 2, 6, false),
    new THREE.TubeGeometry(leftCurve, 24, DRIP_RAIL_WIDTH / 2, 6, false),
  ])
}

function buildRoof(materials: CarMaterials): PartBuild {
  const ZSEG = 30
  const XSEG = 22
  const rows: THREE.Vector3[][] = []
  for (let i = 0; i <= ZSEG; i++) {
    const z = ROOF_FRONT_Z + (ROOF_REAR_Z - ROOF_FRONT_Z) * (i / ZSEG)
    const gh = greenhouseAt(z)
    rows.push(crownRow(gh.top[0], gh.top[1], gh.top[1] + 0.5, z, XSEG))
  }
  const paintGeom = mergeGeometries([loft(rows), sailPanelGeometry(1), sailPanelGeometry(-1)])
  const outerMesh = mesh(paintGeom, materials.paint)
  const dripRailMesh = mesh(dripRailGeometry(rows), materials.chrome)
  const innerRows = rows.map((row) => dropped(row.map((p) => new THREE.Vector3(p.x * 0.96, p.y, p.z)), 'y', INNER_SKIN_DROP))
  const headlinerMesh = mesh(loft(innerRows, true), materials.interiorBlack)

  const g = new THREE.Group()
  g.add(outerMesh, aPillar(materials, 1), aPillar(materials, -1), dripRailMesh, headlinerMesh, rallyStripes(rows, materials))
  g.name = 'roof'
  tagPart(g, 'roof')
  return { id: 'roof', objects: [g] }
}

// -------------------------------------------------------------------------------------------
// Fenders, doors, quarters — the side surfaces, arches and shoulders.
// -------------------------------------------------------------------------------------------

function buildFenderSide(materials: CarMaterials, side: Side, id: PartId): PartBuild {
  const ZSEG = 44
  const YSEG = 28
  const SHOULDER_YSEG = 9
  const zFrom = NOSE_Z - PANEL_GAP
  const zTo = DOOR_FRONT_Z + PANEL_GAP
  const arch = { z: FRONT_AXLE_Z, y: WHEEL_ARCH_CENTER_Y, r: WHEEL_ARCH_RADIUS }

  const sideRows = buildProfileRows(zFrom, zTo, ZSEG, YSEG, side, (s) => s.rockerTop[1], (s) => s.belt[1], false)
  const sideGeom = gridGeometry(sideRows, side === 1, (p) => insideCircleZY(p, arch))
  const shoulderRows = sideRows.map((_, i) => {
    const z = zFrom + (zTo - zFrom) * (i / ZSEG)
    const s = stationAt(z)
    return Array.from({ length: SHOULDER_YSEG + 1 }, (_, j) => {
      const t = j / SHOULDER_YSEG
      const swell = 0.3 * Math.sin(Math.PI * t) * Math.sin(Math.PI * (zFrom - z) / (zFrom - zTo))
      const y = THREE.MathUtils.lerp(s.belt[1], s.crease[1], t) + swell
      return new THREE.Vector3(THREE.MathUtils.lerp(s.belt[0], s.crease[0], t) * side, y, z + noseLean(z, y))
    })
  })
  const shoulderGeom = gridGeometry(shoulderRows, side === 1)

  const rearEdge = sideRows[sideRows.length - 1].concat(shoulderRows[shoulderRows.length - 1].slice(1))
  const rearFlange = loft([rearEdge, dropped(rearEdge, 'z', FLANGE_DEPTH)])

  const { lipGeom, wheelhouseGeom } = archLipAndWheelhouse(side, FRONT_AXLE_Z)
  const paintGeom = mergeGeometries([sideGeom, shoulderGeom, rearFlange, lipGeom, fenderNoseGeometry(side)])

  const g = new THREE.Group()
  g.add(mesh(paintGeom, materials.paint), mesh(wheelhouseGeom, materials.underbody), headlightBucket(materials, side))
  g.add(sideStripe(SIDE_STRIPE_FRONT_Z, zTo, side, materials))
  g.name = id
  tagPart(g, id)
  return { id, objects: [g] }
}

function buildDoorSide(materials: CarMaterials, side: Side, id: PartId): PartBuild {
  const ZSEG = 38
  const YSEG = 27
  const zFrom = DOOR_FRONT_Z - PANEL_GAP
  const zTo = DOOR_REAR_Z + PANEL_GAP
  const rows = buildProfileRows(zFrom, zTo, ZSEG, YSEG, side, (s) => s.rockerTop[1], (s) => s.belt[1], false)
  const outerGeom = gridGeometry(rows, side === 1)

  const frontEdge = rows[0]
  const rearEdge = rows[rows.length - 1]
  const topEdge = rows.map((r) => r[r.length - 1])
  const flanges = [
    loft([frontEdge, dropped(frontEdge, 'z', -FLANGE_DEPTH)]),
    loft([rearEdge, dropped(rearEdge, 'z', FLANGE_DEPTH)]),
    loft([topEdge, dropped(topEdge, 'y', FLANGE_DEPTH)]),
  ]
  const paintGeom = mergeGeometries([outerGeom, ...flanges])

  const innerX = (BODY_HALF_WIDTH - 1.5) * side
  const innerRows = flatRect(innerX, zFrom + 3, zTo - 3, ROCKER_TOP_Y + 2, BELT_Y - 1, 8, 6)
  const innerGeom = gridGeometry(innerRows, side !== 1)
  const armrest = new THREE.BoxGeometry(1.5, 3, 10)
  armrest.translate(innerX - side * 0.8, BELT_Y - 8, (zFrom + zTo) / 2)
  const knob = new THREE.CylinderGeometry(0.6, 0.6, 1.5, 10)
  knob.rotateZ(Math.PI / 2)
  knob.translate(innerX - side * 1, BELT_Y - 4, zFrom - 6)
  const vinylGeom = mergeGeometries([innerGeom, armrest, knob])

  const g = new THREE.Group()
  g.add(mesh(paintGeom, materials.paint), mesh(vinylGeom, materials.vinyl), sideStripe(zFrom, zTo, side, materials))
  g.name = id
  tagPart(g, id)
  return { id, objects: [g] }
}

function buildQuarterSide(materials: CarMaterials, side: Side, id: PartId): PartBuild {
  const ZSEG = 56
  const YSEG = 30
  const DECK_YSEG = 11
  const DECK_ZSEG = 24
  const zFrom = DOOR_REAR_Z - PANEL_GAP
  const zTo = TAIL_Z
  const arch = { z: REAR_AXLE_Z, y: WHEEL_ARCH_CENTER_Y, r: WHEEL_ARCH_RADIUS }

  const sideRows = buildProfileRows(zFrom, zTo, ZSEG, YSEG, side, (s) => s.rockerTop[1], (s) => s.belt[1], false)
  const sideGeom = gridGeometry(sideRows, side === 1, (p) => insideCircleZY(p, arch))
  const deckRows = buildProfileRows(REAR_GLASS_BASE_Z, zTo, DECK_ZSEG, DECK_YSEG, side, (s) => s.belt[1], (s) => s.crease[1], true)
  const deckGeom = gridGeometry(deckRows, side === 1)

  const frontEdge = sideRows[0]
  const frontFlange = loft([frontEdge, dropped(frontEdge, 'z', -FLANGE_DEPTH)])

  const { lipGeom, wheelhouseGeom } = archLipAndWheelhouse(side, REAR_AXLE_Z)
  const paintGeom = mergeGeometries([sideGeom, deckGeom, frontFlange, lipGeom])

  const g = new THREE.Group()
  g.add(mesh(paintGeom, materials.paint), mesh(wheelhouseGeom, materials.underbody), sideStripe(zFrom, SIDE_STRIPE_REAR_Z, side, materials))
  g.name = id
  tagPart(g, id)
  return { id, objects: [g] }
}

const buildFenderLeft = (materials: CarMaterials): PartBuild => buildFenderSide(materials, 1, 'fenderLeft')
const buildFenderRight = (materials: CarMaterials): PartBuild => buildFenderSide(materials, -1, 'fenderRight')
const buildDoorLeft = (materials: CarMaterials): PartBuild => buildDoorSide(materials, 1, 'doorLeft')
const buildDoorRight = (materials: CarMaterials): PartBuild => buildDoorSide(materials, -1, 'doorRight')
const buildQuarterLeft = (materials: CarMaterials): PartBuild => buildQuarterSide(materials, 1, 'quarterLeft')
const buildQuarterRight = (materials: CarMaterials): PartBuild => buildQuarterSide(materials, -1, 'quarterRight')

// -------------------------------------------------------------------------------------------
// Rear panel, front valance, rear valance.
// -------------------------------------------------------------------------------------------

function buildRearPanel(materials: CarMaterials): PartBuild {
  const XSEG = 44
  const YSEG = 18
  const halfWidth = TAIL_PANEL_HALF_WIDTH - 0.3
  const lipWidth = 1.8
  const lipZ = TAIL_Z + 0.3
  const rows: THREE.Vector3[][] = []
  // The face sits `TAIL_PANEL_RECESS` in from the quarter ends and rolls out to a lip at every edge.
  for (let i = 0; i <= YSEG; i++) {
    const y = TAIL_BOTTOM_Y + (TAIL_TOP_Y - TAIL_BOTTOM_Y) * (i / YSEG)
    const row: THREE.Vector3[] = []
    for (let j = 0; j <= XSEG; j++) {
      const x = halfWidth * ((j / XSEG) * 2 - 1)
      const edge = Math.min(halfWidth - Math.abs(x), y - TAIL_BOTTOM_Y, TAIL_TOP_Y - y)
      row.push(new THREE.Vector3(x, y, lipZ + TAIL_PANEL_RECESS * THREE.MathUtils.smoothstep(edge, 0, lipWidth)))
    }
    rows.push(row)
  }
  // The top lip rolls forward under the trunk lid's rear edge, so the deck reads as one rounded edge.
  for (const [rise, forward] of [[0.25, 0.6], [0.4, 1.3], [0.45, 1.9]] as const) {
    rows.push(rows[YSEG].map((p) => new THREE.Vector3(p.x, TAIL_TOP_Y + rise, lipZ + forward)))
  }
  const g = new THREE.Group()
  g.add(mesh(gridGeometry(rows, false), materials.paint))
  g.name = 'rearPanel'
  tagPart(g, 'rearPanel')
  return { id: 'rearPanel', objects: [g] }
}

function buildFrontValance(materials: CarMaterials): PartBuild {
  const XSEG = 24
  const YSEG = 10
  const yLow = VALANCE_BOTTOM_Y + 2.5
  const yHigh = GRILLE_BOTTOM_Y - PANEL_GAP
  const halfWidth = GRILLE_HALF_WIDTH + 8
  const skinZ = (x: number, y: number) => {
    const lower = THREE.MathUtils.clamp((yHigh - y) / (yHigh - yLow), 0, 1)
    return NOSE_Z + PANEL_GAP - 2.4 * (x / halfWidth) ** 2 - 4 * lower ** 2
  }
  const rows: THREE.Vector3[][] = []
  for (let i = 0; i <= YSEG; i++) {
    const y = yLow + (yHigh - yLow) * (i / YSEG)
    const row: THREE.Vector3[] = []
    for (let j = 0; j <= XSEG; j++) {
      const u = (j / XSEG) * 2 - 1
      const lower = 1 - i / YSEG
      const x = (halfWidth - 2 * lower ** 2) * u
      const roundedY = y + 2 * u * u * lower ** 2
      row.push(new THREE.Vector3(x, roundedY, skinZ(x, roundedY)))
    }
    rows.push(row)
  }
  const holeR = TURN_SIGNAL_HOLE_RADIUS
  const geom = gridGeometry(
    rows,
    false,
    (p) =>
      insideCircleXY(p, { x: TURN_SIGNAL_X, y: TURN_SIGNAL_Y, r: holeR }) ||
      insideCircleXY(p, { x: -TURN_SIGNAL_X, y: TURN_SIGNAL_Y, r: holeR }),
  )
  // The turn signals that fill the cut-outs: an amber lens in a thin chrome bezel, over a dark
  // backing so it reads as a lamp instead of a window onto the suspension.
  const signalParts: THREE.BufferGeometry[] = []
  const backingParts: THREE.BufferGeometry[] = []
  const bezelParts: THREE.BufferGeometry[] = []
  for (const side of [1, -1] as const) {
    const x = TURN_SIGNAL_X * side
    const y = TURN_SIGNAL_Y
    const at = new THREE.Vector3(x, y, skinZ(x, y))
    const facing = new THREE.Vector3(skinZ(x - 0.5, y) - skinZ(x + 0.5, y), skinZ(x, y - 0.5) - skinZ(x, y + 0.5), 1).normalize()
    const place = (geometry: THREE.BufferGeometry, proud: number) => geometry
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), facing))
      .translate(at.x + facing.x * proud, at.y + facing.y * proud, at.z + facing.z * proud)
    signalParts.push(place(new THREE.SphereGeometry(4, 24, 8, 0, Math.PI * 2, 0, Math.asin(TURN_SIGNAL_LENS_RADIUS / 4)).rotateX(Math.PI / 2).translate(0, 0, -3.55), 0.15))
    backingParts.push(place(new THREE.CircleGeometry(TURN_SIGNAL_HOLE_RADIUS + 1, 20), -0.6))
    bezelParts.push(place(new THREE.TorusGeometry(TURN_SIGNAL_LENS_RADIUS, TURN_SIGNAL_BEZEL_RADIUS, 8, 32), 0.15))
  }
  const g = new THREE.Group()
  g.add(
    mesh(geom, materials.paint),
    mesh(mergeGeometries(backingParts), materials.satinBlack),
    mesh(mergeGeometries(bezelParts), materials.chrome),
    mesh(mergeGeometries(signalParts), materials.amberLens),
  )
  const chinRows = Array.from({ length: 7 }, (_, i) => {
    const t = i / 6
    return Array.from({ length: 33 }, (_, j) => {
      const u = j / 16 - 1
      return new THREE.Vector3((29.5 + 1.2 * t) * u, 11.6 - 2.3 * t + 0.8 * u * u,
        NOSE_Z - 5.5 + 4.6 * t - 3.4 * u * u)
    })
  })
  const chin = mesh(loft(chinRows), materials.satinBlack)
  chin.name = 'chinSpoiler'
  g.add(chin)
  g.name = 'frontValance'
  tagPart(g, 'frontValance')
  return { id: 'frontValance', objects: [g] }
}

/** How far the rear valance curves forward at `x`, to meet the rounded ends of the quarters. */
export function rearValanceBow(x: number): number {
  return 0.5 * (x / TAIL_PANEL_HALF_WIDTH) ** 2
}

function buildRearValance(materials: CarMaterials): PartBuild {
  const XSEG = 22
  const YSEG = 10
  const yLow = ROCKER_BOTTOM_Y + 0.6
  const yHigh = TAIL_BOTTOM_Y - PANEL_GAP
  const halfWidth = TAIL_PANEL_HALF_WIDTH - 0.3
  const rows: THREE.Vector3[][] = []
  for (let i = 0; i <= YSEG; i++) {
    const y = yLow + (yHigh - yLow) * (i / YSEG)
    const tuck = 2.2 * (1 - i / YSEG) ** 2 // the lower edge rolls under, toward the exhaust
    const row: THREE.Vector3[] = []
    for (let j = 0; j <= XSEG; j++) {
      const u = (j / XSEG) * 2 - 1
      const rise = 3.6 * u ** 6 * (1 - i / YSEG)
      row.push(new THREE.Vector3(halfWidth * u, y + rise, TAIL_Z - PANEL_GAP + rearValanceBow(halfWidth * u) + tuck))
    }
    rows.push(row)
  }
  const holeR = 1.6
  const geom = gridGeometry(
    rows,
    false,
    (p) =>
      insideCircleXY(p, { x: EXHAUST_TIP_X, y: EXHAUST_TIP_Y, r: holeR }) ||
      insideCircleXY(p, { x: -EXHAUST_TIP_X, y: EXHAUST_TIP_Y, r: holeR }),
  )
  const g = new THREE.Group()
  g.add(mesh(geom, materials.paint))
  g.name = 'rearValance'
  tagPart(g, 'rearValance')
  return { id: 'rearValance', objects: [g] }
}

// -------------------------------------------------------------------------------------------
// Glass: windshield, rear glass (both symmetric) and the mirrored door/quarter glass.
// -------------------------------------------------------------------------------------------

function buildWindshield(materials: CarMaterials): PartBuild {
  const ROWSEG = 12
  const COLSEG = 18
  const rows: THREE.Vector3[][] = []
  for (let i = 0; i <= ROWSEG; i++) {
    const t = i / ROWSEG
    const z = WINDSHIELD_BASE_Z + (WINDSHIELD_TOP_Z - WINDSHIELD_BASE_Z) * t
    const y = WINDSHIELD_BASE_Y + (WINDSHIELD_TOP_Y - WINDSHIELD_BASE_Y) * t
    const halfWidth = WINDSHIELD_BASE_HALF_WIDTH + (WINDSHIELD_TOP_HALF_WIDTH - WINDSHIELD_BASE_HALF_WIDTH) * t
    const bulge = 2 * Math.sin(Math.PI * t)
    const row: THREE.Vector3[] = []
    for (let j = 0; j <= COLSEG; j++) {
      const u = (j / COLSEG) * 2 - 1
      row.push(new THREE.Vector3(halfWidth * u, y, z + bulge * (1 - u * u)))
    }
    rows.push(row)
  }
  const g = new THREE.Group()
  g.add(glassMesh(loft(rows), materials.glass), mesh(boundaryMoulding(rows), materials.chrome))
  g.name = 'windshield'
  tagPart(g, 'windshield')
  return { id: 'windshield', objects: [g] }
}

function buildRearGlass(materials: CarMaterials): PartBuild {
  const ROWSEG = 12
  const COLSEG = 18
  const topHalf = ROOF_HALF_WIDTH - 1
  const rows: THREE.Vector3[][] = []
  for (let i = 0; i <= ROWSEG; i++) {
    const t = i / ROWSEG
    const z = ROOF_REAR_Z + (REAR_GLASS_BASE_Z - ROOF_REAR_Z) * t
    const y = 49.3 + (DECK_Y + 0.5 - 49.3) * t
    const halfWidth = topHalf + (REAR_GLASS_BASE_HALF_WIDTH - topHalf) * t
    const row: THREE.Vector3[] = []
    for (let j = 0; j <= COLSEG; j++) {
      row.push(new THREE.Vector3(halfWidth * ((j / COLSEG) * 2 - 1), y, z))
    }
    rows.push(row)
  }
  const g = new THREE.Group()
  g.add(glassMesh(loft(rows), materials.glass), mesh(boundaryMoulding(rows), materials.chrome))
  g.name = 'rearGlass'
  tagPart(g, 'rearGlass')
  return { id: 'rearGlass', objects: [g] }
}

function buildDoorGlassSide(materials: CarMaterials, side: Side): THREE.Group {
  const ROWSEG = 18
  const COLSEG = 10
  const zFrom = DOOR_FRONT_Z + 3
  const zTo = DOOR_REAR_Z + 1
  const rows: THREE.Vector3[][] = []
  for (let i = 0; i <= ROWSEG; i++) {
    const z = zFrom + (zTo - zFrom) * (i / ROWSEG)
    const s = stationAt(z)
    const gh = greenhouseAt(z)
    const yLow = s.belt[1]
    const yHigh = gh.top[1]
    // Tumblehome: the pane leans in from just inside the belt line to just inside the roof edge.
    const xLow = s.belt[0] - 0.4
    const xHigh = gh.top[0] - 0.6
    const row: THREE.Vector3[] = []
    for (let j = 0; j <= COLSEG; j++) {
      const t = j / COLSEG
      row.push(new THREE.Vector3((xLow + (xHigh - xLow) * t) * side, yLow + (yHigh - yLow) * t, z))
    }
    rows.push(row)
  }
  const g = new THREE.Group()
  g.add(glassMesh(loft(rows, side === 1), materials.glass), mesh(boundaryMoulding(rows), materials.chrome))
  g.name = 'doorGlass'
  tagPart(g, 'doorGlass')
  return g
}

function buildQuarterGlassSide(materials: CarMaterials, side: Side): THREE.Group {
  const ROWSEG = 12
  const COLSEG = 8
  const zFrom = QUARTER_GLASS_FRONT_Z
  const zTo = QUARTER_GLASS_REAR_Z
  const rows: THREE.Vector3[][] = []
  for (let i = 0; i <= ROWSEG; i++) {
    const z = zFrom + (zTo - zFrom) * (i / ROWSEG)
    const s = stationAt(z)
    const gh = greenhouseAt(z)
    const yLow = s.belt[1] + 0.6
    const yHigh = Math.min(QUARTER_GLASS_TOP_Y, gh.top[1] - 0.4)
    // Follow the sail's crown, just proud of the open window aperture.
    const row: THREE.Vector3[] = []
    for (let j = 0; j <= COLSEG; j++) {
      const y = yLow + (yHigh - yLow) * (j / COLSEG)
      const tFull = (y - s.belt[1]) / (gh.top[1] - s.belt[1])
      const x = sailHalfWidth(s.belt[0], gh.top[0], tFull) + 0.12
      row.push(new THREE.Vector3(x * side, y, z))
    }
    rows.push(row)
  }
  const g = new THREE.Group()
  g.add(glassMesh(loft(rows, side === 1), materials.glass), mesh(boundaryMoulding(rows), materials.chrome))
  g.name = 'quarterGlass'
  tagPart(g, 'quarterGlass')
  return g
}

const buildDoorGlass = (materials: CarMaterials): PartBuild => ({
  id: 'doorGlass',
  objects: [buildDoorGlassSide(materials, -1), buildDoorGlassSide(materials, 1)],
})

const buildQuarterGlass = (materials: CarMaterials): PartBuild => ({
  id: 'quarterGlass',
  objects: [buildQuarterGlassSide(materials, -1), buildQuarterGlassSide(materials, 1)],
})

// -------------------------------------------------------------------------------------------

/** Builds all 17 body parts: 13 panels plus the windshield, rear glass and mirrored door and
 * quarter glass. Every mesh is tagged with `tagPart` and positioned in car space, rest/closed. */
export function buildBody(materials: CarMaterials): PartBuild[] {
  return [
    buildHood(materials),
    buildRoof(materials),
    buildCowl(materials),
    buildFenderLeft(materials),
    buildFenderRight(materials),
    buildDoorLeft(materials),
    buildDoorRight(materials),
    buildQuarterLeft(materials),
    buildQuarterRight(materials),
    buildTrunkLid(materials),
    buildRearPanel(materials),
    buildFrontValance(materials),
    buildRearValance(materials),
    buildWindshield(materials),
    buildRearGlass(materials),
    buildDoorGlass(materials),
    buildQuarterGlass(materials),
  ]
}
