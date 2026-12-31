/**
 * The showroom's renderer, camera and clock. Everything created here (geometries, materials,
 * textures, render targets, DOM listeners) is disposed by `dispose()`. The camera's arithmetic
 * lives in `cameraMath.ts`, the studio in `showroom.ts` and the car in `carAssembly.ts`.
 */

import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

import type { CameraPreset, HingedPartId, PaintId, PartId, Vec3 } from '../car/types.ts'
import { HINGED_PARTS } from '../car/types.ts'
import { PART_IDS, partById } from '../car/parts.ts'
import { paintById } from '../car/paints.ts'
import { partEmphasisFor, type PartEmphasis } from './partEmphasis.ts'
import { approach, clamp01 } from '../car/explode.ts'
import {
  HEADLIGHT_OUTER_X,
  HEADLIGHT_OUTER_Z,
  HEADLIGHT_Y,
  TAILLIGHT_CENTER_X,
  TAILLIGHT_Y,
  TAILLIGHT_Z,
  TURNTABLE_HEIGHT,
} from '../car/dimensions.ts'
import type { EngineApi, EngineEvents, EngineSnapshot, ViewInsets } from './engineApi.ts'
import { createCarAssembly } from './carAssembly.ts'
import { createShowroom } from './showroom.ts'
import { fovForAspect, isWholeCarView, moveSeconds, partPose, poseBetween, presetPose, type CameraPose, type ViewFrame } from './cameraMath.ts'
import { CATCH_FLARE_SECONDS, STARTER_CRANK_SECONDS } from '../engineSound.ts'

// -------------------------------------------------------------------------------------------
// Rendering cost
// -------------------------------------------------------------------------------------------

/**
 * Best first. The engine starts at a step the device can likely hold and only ever steps down,
 * when frames stay slow, so it never flip-flops mid-session. Without `post` the scene is drawn
 * straight to the canvas, whose own multisampling is far cheaper on a phone.
 */
const QUALITY_STEPS: readonly {
  pixelRatio: number
  post: boolean
  shadowMapSize: number
  reflectionSize: number
}[] = [
  { pixelRatio: 2, post: true, shadowMapSize: 2048, reflectionSize: 1024 },
  { pixelRatio: 2, post: false, shadowMapSize: 2048, reflectionSize: 768 },
  { pixelRatio: 1.5, post: false, shadowMapSize: 1024, reflectionSize: 512 },
  { pixelRatio: 1, post: false, shadowMapSize: 1024, reflectionSize: 0 },
]
/** Touch screens are dense and their GPUs are usually weaker, so they start one step down. */
const TOUCH_START_QUALITY = 1
const SLOW_FRAME_SECONDS = 1 / 42
const SLOW_FRAMES_TO_STEP_DOWN = 60
/** Frames to ignore right after a step change, so the settling frame itself is not counted. */
const QUALITY_SETTLE_FRAMES = 45
/** Frames slower than this are treated as a stall, not real simulated time. */
const MAX_FRAME_SECONDS = 1 / 20
/** How far the lowest part hangs above the floor when the car is fully exploded, inches. */
const EXPLODE_FLOOR_CLEARANCE = 4
/** A still scene is drawn for this many more frames, then left alone until something moves. */
const IDLE_FRAMES = 4

const EXPOSURE = 1.08
const COMPOSER_MSAA_SAMPLES = 4
const BLOOM_STRENGTH = 0.11
const BLOOM_RADIUS = 0.55
const BLOOM_THRESHOLD = 1.6
const AO_BLEND_INTENSITY = 0.7
/** Sampling radius in inches: enough for panel gaps, the cabin and the engine bay. */
const AO_RADIUS = 7

// -------------------------------------------------------------------------------------------
// Camera and motion
// -------------------------------------------------------------------------------------------

const CAMERA_NEAR = 4
const CAMERA_FAR = 6000
const CONTROLS_MIN_DISTANCE = 26
/** Zooming out stops this far beyond the showcase's own distance. */
const ZOOM_OUT_ALLOWANCE = 1.35
/** Never lets the camera dip under the floor. */
const CONTROLS_MAX_POLAR_ANGLE = 1.55
const CONTROLS_MIN_POLAR_ANGLE = 0.06
const DEFAULT_FOCUS_DIRECTION: Vec3 = [-0.66, 0.4, 0.64]
/** Rate (per second) at which the picture slides when a panel opens or closes. */
const INSET_APPROACH_RATE = 9
/** Re-fits this soon after the page opens snap rather than glide. */
const BOOT_SNAP_MS = 1200

const TURNTABLE_SPIN_RATE = 0.14
const TURNTABLE_APPROACH_RATE = 3.5
const EXPLODE_APPROACH_RATE = 6
const HINGE_APPROACH_RATE = 5
/** With reduced motion, changes land almost at once. */
const REDUCED_MOTION_RATE = 60

const PICK_MAX_DRAG_PX = 7
const PICK_MAX_DURATION_MS = 450

// -------------------------------------------------------------------------------------------
// Highlights and lamps
// -------------------------------------------------------------------------------------------

type HighlightKind = 'hover' | 'selected'
const HIGHLIGHT_CONFIG: Record<HighlightKind, { color: number; intensity: number }> = {
  hover: { color: 0xff8a3c, intensity: 0.1 },
  selected: { color: 0xff9a4d, intensity: 0.12 },
}
/** While a part is selected, every other part is drawn this faint so the selection stands out. */
const GHOST_OPACITY = 0.07
/** Ghosts keep only this much of their reflections, or chrome would sparkle through the shell. */
const GHOST_REFLECTION = 0.25
const GHOST_MIN_ROUGHNESS = 0.55

const HEADLIGHT_COLOR = 0xfff0d2
const HEADLIGHT_INTENSITY = 5200
const HEADLIGHT_ANGLE = 0.4
const HEADLIGHT_PENUMBRA = 0.85
const HEADLIGHT_DECAY = 1.5
/** How far ahead of the lamp the aim target sits. */
const HEADLIGHT_THROW = 220
const TAILLIGHT_COLOR = 0xff2a2a
const TAILLIGHT_INTENSITY = 900
const TAILLIGHT_REACH = 90

/** Engine-bay shake (1 = the running rattle) while cranking, at the catch, and dying on shutdown. */
const ENGINE_SHAKE_CRANK = 0.55
const ENGINE_SHAKE_CATCH = 2.6
const ENGINE_SHAKE_SETTLE_FRACTION = 0.4
const ENGINE_SHAKE_STOP = 1.8
const ENGINE_SHAKE_STOP_SECONDS = 0.9

/**
 * A light's glint in chrome is thousands of times brighter than the paint beside it, and the bloom
 * would spread that over half the picture. Capping it leaves a glint that still reads as white.
 */
const HIGHLIGHT_LIMIT_SHADER = {
  name: 'HighlightLimit',
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { gl_FragColor = min(texture2D(tDiffuse, vUv), vec4(3.0)); }',
}

const Y_AXIS = new THREE.Vector3(0, 1, 0)

export function createEngine(canvas: HTMLCanvasElement, events: EngineEvents): EngineApi {
  // --- Renderer / scene ------------------------------------------------------------------------

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  const requestedQuality = new URLSearchParams(window.location.search).get('quality')
  const qualityPinned = requestedQuality === 'high' || requestedQuality === 'low'
  const touchDevice = window.matchMedia('(pointer: coarse)').matches
  let qualityStep =
    requestedQuality === 'high' ? 0
    : requestedQuality === 'low' ? QUALITY_STEPS.length - 1
    : touchDevice ? TOUCH_START_QUALITY
    : 0
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = EXPOSURE
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap

  const scene = new THREE.Scene()
  const showroom = createShowroom()
  const environmentTarget = showroom.captureEnvironment(renderer, touchDevice ? 256 : 512)
  scene.environment = environmentTarget.texture
  scene.add(showroom.group)

  const assembly = createCarAssembly()
  assembly.group.position.set(0, TURNTABLE_HEIGHT, 0)
  // Set on each material, not just the scene: `envMapIntensity` only applies to a material's own map.
  assembly.group.traverse((object) => {
    if (object instanceof THREE.Mesh && object.material instanceof THREE.MeshStandardMaterial) object.material.envMap = environmentTarget.texture
  })
  showroom.turntable.add(assembly.group)

  // --- Camera and controls ---------------------------------------------------------------------

  const camera = new THREE.PerspectiveCamera(30, 1, CAMERA_NEAR, CAMERA_FAR)
  const controls = new OrbitControls(camera, canvas)
  controls.enableDamping = true
  controls.dampingFactor = 0.07
  controls.enablePan = false
  controls.minDistance = CONTROLS_MIN_DISTANCE
  controls.maxPolarAngle = CONTROLS_MAX_POLAR_ANGLE
  controls.minPolarAngle = CONTROLS_MIN_POLAR_ANGLE
  controls.rotateSpeed = 0.6
  controls.zoomSpeed = 0.9
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }

  // --- Post-processing --------------------------------------------------------------------------

  // Multisampled, or the edges would alias; half floats keep the lamps' brightness for the bloom.
  let composer: EffectComposer | null = null
  function ensureComposer(): EffectComposer {
    if (composer) return composer
    const target = new THREE.WebGLRenderTarget(1, 1, { samples: COMPOSER_MSAA_SAMPLES, type: THREE.HalfFloatType })
    composer = new EffectComposer(renderer, target)
    const occlusion = new GTAOPass(scene, camera, 1, 1)
    occlusion.updateGtaoMaterial({
      radius: AO_RADIUS, distanceExponent: 1, thickness: 1, scale: 1, samples: 16, distanceFallOff: 1, screenSpaceRadius: false,
    })
    occlusion.blendIntensity = AO_BLEND_INTENSITY
    composer.addPass(new RenderPass(scene, camera))
    composer.addPass(occlusion)
    composer.addPass(new ShaderPass(HIGHLIGHT_LIMIT_SHADER))
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), BLOOM_STRENGTH, BLOOM_RADIUS, BLOOM_THRESHOLD))
    composer.addPass(new OutputPass())
    return composer
  }
  function disposeComposer(): void {
    if (!composer) return
    composer.passes.forEach((pass) => pass.dispose())
    composer.dispose()
    composer = null
  }

  // --- Lamps: parented to the car, not to any part, so they never explode ----------------------

  const headlamps = [-1, 1].map((side) => {
    const lamp = new THREE.SpotLight(HEADLIGHT_COLOR, HEADLIGHT_INTENSITY, 0, HEADLIGHT_ANGLE, HEADLIGHT_PENUMBRA, HEADLIGHT_DECAY)
    lamp.position.set(side * HEADLIGHT_OUTER_X, HEADLIGHT_Y, HEADLIGHT_OUTER_Z + 3)
    lamp.target.position.set(side * (HEADLIGHT_OUTER_X + 6), HEADLIGHT_Y * 0.2, HEADLIGHT_OUTER_Z + HEADLIGHT_THROW)
    assembly.group.add(lamp, lamp.target)
    return lamp
  })
  const tailLamp = new THREE.PointLight(TAILLIGHT_COLOR, TAILLIGHT_INTENSITY, TAILLIGHT_REACH, 2)
  tailLamp.position.set(0, TAILLIGHT_Y / 2, TAILLIGHT_Z - 2 * TAILLIGHT_CENTER_X)
  assembly.group.add(tailLamp)
  // Lamps stay in the scene and dim to nothing: hiding one would recompile every lit material.
  const setLampIntensity = (on: boolean): void => {
    for (const lamp of headlamps) lamp.intensity = on ? HEADLIGHT_INTENSITY : 0
    tailLamp.intensity = on ? TAILLIGHT_INTENSITY : 0
  }
  setLampIntensity(false)

  // --- Emphasis: highlight and ghost variants cached per (material, kind), never mutating the
  // shared car materials. Which variant a part wears follows `partEmphasisFor`.

  const variantCache = new Map<string, { source: THREE.Material; kind: NonNullable<PartEmphasis>; variant: THREE.MeshStandardMaterial }>()
  const originalMaterials = new WeakMap<THREE.Mesh, THREE.Material | THREE.Material[]>()

  /** Softens a ghost's reflections so it reads as a faint shell rather than a sparkle. */
  function dullGhost(variant: THREE.MeshStandardMaterial, source: THREE.MeshStandardMaterial): void {
    variant.envMapIntensity = source.envMapIntensity * GHOST_REFLECTION
    variant.roughness = Math.max(source.roughness, GHOST_MIN_ROUGHNESS)
    if (variant instanceof THREE.MeshPhysicalMaterial) variant.clearcoat = 0
  }

  function variantOf(material: THREE.Material, kind: NonNullable<PartEmphasis>): THREE.Material {
    const key = `${material.uuid}:${kind}`
    const cached = variantCache.get(key)
    if (cached) return cached.variant
    const variant = material.clone() as THREE.MeshStandardMaterial
    if (kind === 'ghost') {
      variant.transparent = true
      variant.blending = THREE.NormalBlending
      variant.opacity = Math.min(material.opacity, GHOST_OPACITY)
      variant.depthWrite = false
      variant.emissiveIntensity = 0
      dullGhost(variant, material as THREE.MeshStandardMaterial)
    } else {
      // `clone` leaves shader extensions behind, and the paint's flake is one.
      variant.onBeforeCompile = material.onBeforeCompile
      variant.customProgramCacheKey = material.customProgramCacheKey
      const config = HIGHLIGHT_CONFIG[kind]
      variant.emissive.set(config.color)
      variant.emissiveIntensity = config.intensity
      variant.emissiveMap = null
    }
    variantCache.set(key, { source: material, kind, variant })
    return variant
  }

  function refreshPartEmphasis(id: PartId): void {
    const kind = partEmphasisFor(id, selectedId, hoveredId)
    assembly.forEachMesh(id, (mesh) => {
      let original = originalMaterials.get(mesh)
      if (!original) {
        original = mesh.material
        originalMaterials.set(mesh, original)
      }
      if (kind === null) mesh.material = original
      else mesh.material = Array.isArray(original) ? original.map((entry) => variantOf(entry, kind)) : variantOf(original, kind)
    })
    invalidate()
  }

  /** The paint changed on the shared material; the variants cloned from it follow. */
  function refreshPaintVariants(): void {
    const paint = assembly.materials.paint
    for (const { source, kind, variant } of variantCache.values()) {
      if (source !== paint) continue
      variant.color.copy(paint.color)
      variant.metalness = paint.metalness
      variant.roughness = paint.roughness
      if (kind === 'ghost') dullGhost(variant, paint)
    }
  }

  // --- State -------------------------------------------------------------------------------------

  let explodeCurrent = 0
  let explodeTarget = 0
  /** The space the parts fill when fully exploded, in car space. */
  const explodedBounds = new THREE.Box3()
  {
    // Measured before the turntable has turned, while world space is still car space.
    const partBounds = new THREE.Box3()
    assembly.setExplode(1)
    for (const id of PART_IDS) explodedBounds.union(assembly.partBounds(id, partBounds))
    assembly.setExplode(0)
  }
  /** The chassis drops as it comes apart, so the car rises to keep its lowest part off the floor. */
  const explodeLift = Math.max(0, EXPLODE_FLOOR_CLEARANCE - explodedBounds.min.y)
  explodedBounds.translate(new THREE.Vector3(0, explodeLift, 0))
  const openTargets: Record<HingedPartId, number> = { hood: 0, doorLeft: 0, doorRight: 0, trunkLid: 0 }
  const openCurrent: Record<HingedPartId, number> = { hood: 0, doorLeft: 0, doorRight: 0, trunkLid: 0 }
  let headlightsOn = false
  let engineRunning = false
  /** When the engine last started or stopped; far enough back that nothing shakes at first. */
  let engineToggledAt = -ENGINE_SHAKE_STOP_SECONDS
  let throttle = 0
  let throttleTarget = 0
  let turntableOn = true
  let spinRate = 0
  let reducedMotion = false
  let paused = false
  let selectedId: PartId | null = null
  let hoveredId: PartId | null = null
  let elapsedTime = 0
  let readyFired = false
  let framesToDraw = IDLE_FRAMES
  const createdAt = performance.now()

  function invalidate(): void {
    framesToDraw = IDLE_FRAMES
  }

  // --- Camera ------------------------------------------------------------------------------------

  let insetTarget: ViewInsets = { left: 0, top: 0, right: 0, bottom: 0 }
  const insets: ViewInsets = { left: 0, top: 0, right: 0, bottom: 0 }

  let view: CameraPreset | 'custom' | 'part' = 'showcase'
  let lastPreset: CameraPreset = 'showcase'
  /** The car keeps turning while the visitor looks round it, unless they came from a fixed view. */
  let customKeepsTurning = true

  interface CameraMove {
    from: CameraPose
    /** In car space unless `world`, so the shot stays aimed while the turntable coasts to rest. */
    to: CameraPose
    world: boolean
    elapsed: number
    seconds: number
    announce: CameraPreset | 'part'
  }
  let move: CameraMove | null = null
  let cameraPlaced = false
  const poseScratch: CameraPose = { eye: new THREE.Vector3(), target: new THREE.Vector3() }
  const goalScratch: CameraPose = { eye: new THREE.Vector3(), target: new THREE.Vector3() }

  function viewFrame(): ViewFrame {
    const width = canvas.clientWidth || 1
    const height = canvas.clientHeight || 1
    return { width, height, insets: insetTarget, fovDegrees: fovForAspect(width / height) }
  }

  function carToWorld(pose: CameraPose, out: CameraPose): CameraPose {
    const angle = showroom.turntable.rotation.y
    out.eye.copy(pose.eye).applyAxisAngle(Y_AXIS, angle)
    out.target.copy(pose.target).applyAxisAngle(Y_AXIS, angle)
    out.fovDegrees = pose.fovDegrees
    return out
  }

  function placeCamera(pose: CameraPose): void {
    const fov = pose.fovDegrees ?? fovForAspect(camera.aspect)
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    camera.position.copy(pose.eye)
    controls.target.copy(pose.target)
    camera.lookAt(pose.target)
  }

  function beginMove(to: CameraPose, world: boolean, announce: CameraPreset | 'part'): void {
    const from = { eye: camera.position.clone(), target: controls.target.clone(), fovDegrees: camera.fov }
    const goal = world ? to : carToWorld(to, { eye: new THREE.Vector3(), target: new THREE.Vector3() })
    const snap = !cameraPlaced || reducedMotion
    cameraPlaced = true
    controls.enabled = false
    move = { from, to, world, elapsed: 0, seconds: snap ? 0 : moveSeconds(from, goal), announce }
    if (snap) updateMove(0)
    invalidate()
  }

  // OrbitControls re-derives the camera from its own state on every update, so a move drives the
  // camera by hand and hands it back at the end.
  function updateMove(dt: number): void {
    if (!move) return
    move.elapsed += dt
    const progress = move.seconds === 0 ? 1 : clamp01(move.elapsed / move.seconds)
    const goal = move.world ? move.to : carToWorld(move.to, goalScratch)
    goal.fovDegrees ??= fovForAspect(camera.aspect)
    placeCamera(poseBetween(move.from, goal, progress, poseScratch))
    if (progress < 1) return
    const { announce } = move
    move = null
    releaseControls()
    events.onCamera(announce)
  }

  function releaseControls(): void {
    controls.enabled = true
    const showcase = presetPose('showcase', viewFrame(), explodeTarget > 0 ? explodedBounds : null)
    controls.maxDistance = Math.max(
      showcase.eye.distanceTo(showcase.target) * ZOOM_OUT_ALLOWANCE,
      camera.position.distanceTo(controls.target),
    )
    controls.update()
  }

  function applyPreset(preset: CameraPreset): void {
    view = preset
    lastPreset = preset
    const pose = presetPose(preset, viewFrame(), explodeTarget > 0 ? explodedBounds : null)
    // The showcase starts from the car's front three-quarter wherever the turntable has got to,
    // then stands still while the car turns.
    if (preset === 'showcase') beginMove(carToWorld(pose, { eye: new THREE.Vector3(), target: new THREE.Vector3() }), true, preset)
    else beginMove(pose, false, preset)
  }

  const boxScratch = new THREE.Box3()
  const partBoxScratch = new THREE.Box3()
  const toCarSpace = new THREE.Matrix4()

  function applyPartView(id: PartId): void {
    view = 'part'
    // The box is measured on the turntable, so its size does not depend on the angle.
    assembly.group.updateWorldMatrix(true, true)
    toCarSpace.copy(showroom.turntable.matrixWorld).invert()
    boxScratch.makeEmpty()
    assembly.forEachMesh(id, (mesh) => {
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
      partBoxScratch.copy(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrixWorld).applyMatrix4(toCarSpace)
      boxScratch.union(partBoxScratch)
    })
    const direction = new THREE.Vector3(...(partById(id).focus?.direction ?? DEFAULT_FOCUS_DIRECTION)).normalize()
    beginMove(partPose(boxScratch, direction, viewFrame()), false, 'part')
  }

  function focusPart(id: PartId | null): void {
    if (id === null) applyPreset(lastPreset)
    else applyPartView(id)
  }

  /** The free space changed, so a fitted view has to be measured again. */
  function refit(): void {
    if (view === 'custom') return
    if (performance.now() - createdAt < BOOT_SNAP_MS) {
      cameraPlaced = false
      Object.assign(insets, insetTarget)
    }
    if (view === 'part') {
      if (selectedId) applyPartView(selectedId)
    } else if (view === 'showcase' && cameraPlaced) {
      // Keep looking from the same side; only the distance has to change.
      const pose = presetPose('showcase', viewFrame(), explodeTarget > 0 ? explodedBounds : null)
      const offset = pose.eye.clone().sub(pose.target)
      const current = camera.position.clone().sub(controls.target)
      const heading = Math.atan2(current.x, current.z) - Math.atan2(offset.x, offset.z)
      offset.applyAxisAngle(Y_AXIS, heading)
      beginMove({ eye: offset.add(pose.target), target: pose.target }, true, 'showcase')
    } else {
      applyPreset(view)
    }
  }

  function takeControl(): void {
    if (view === 'custom') return
    customKeepsTurning = view === 'showcase'
    view = 'custom'
    events.onCamera('custom')
  }

  /** A drag or a scroll during a camera move takes over from wherever the camera has got to. */
  function interruptMove(): void {
    if (!move) return
    move = null
    releaseControls()
    takeControl()
  }
  // Capture phase, so the controls are live again before OrbitControls sees the same event.
  canvas.addEventListener('pointerdown', interruptMove, { capture: true })
  canvas.addEventListener('wheel', interruptMove, { capture: true, passive: true })
  // Only a drag or a zoom takes over. A plain click starts a gesture too, but moves nothing.
  let gesturing = false
  controls.addEventListener('start', () => { gesturing = true })
  controls.addEventListener('change', () => { if (gesturing) takeControl() })
  controls.addEventListener('end', () => { gesturing = false })

  function applyViewOffset(): void {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (width === 0 || height === 0) return
    camera.setViewOffset(width, height, (insets.right - insets.left) / 2, (insets.bottom - insets.top) / 2, width, height)
  }

  function updateInsets(rate: number, dt: number): boolean {
    let moving = false
    for (const side of ['left', 'top', 'right', 'bottom'] as const) {
      if (insets[side] === insetTarget[side]) continue
      insets[side] = approach(insets[side], insetTarget[side], rate, dt, 0.2)
      moving = true
    }
    if (moving) applyViewOffset()
    return moving
  }

  function setViewInsets(next: ViewInsets): void {
    const clean = (value: number): number => (Number.isFinite(value) && value > 0 ? value : 0)
    const cleaned = { left: clean(next.left), top: clean(next.top), right: clean(next.right), bottom: clean(next.bottom) }
    const changed = (['left', 'top', 'right', 'bottom'] as const).some((side) => Math.abs(cleaned[side] - insetTarget[side]) > 0.5)
    if (!changed) return
    insetTarget = cleaned
    refit()
    applyViewOffset()
    invalidate()
  }

  // --- The car -----------------------------------------------------------------------------------

  function setPaint(id: PaintId): void {
    assembly.materials.setPaint(paintById(id))
    refreshPaintVariants()
    invalidate()
  }

  function setExplode(amount: number): void {
    const clamped = clamp01(amount)
    if (explodeTarget === 0 && clamped > 0) events.onSound('explode', clamped)
    else if (explodeTarget !== 0 && clamped === 0) events.onSound('assemble', 1)
    const wasExploded = explodeTarget > 0
    explodeTarget = clamped
    // Step back once when the parts start to fly and forward once when they are home again, so the
    // camera is not chasing the slider.
    if (wasExploded !== clamped > 0) {
      if (view === 'custom') releaseControls()
      else if (view !== 'part' && isWholeCarView(view)) refit()
    }
    invalidate()
  }

  function setOpen(part: HingedPartId, open: boolean): void {
    const target = open ? 1 : 0
    if (openTargets[part] !== target) events.onSound(open ? 'latchOpen' : 'latchClose', 1)
    openTargets[part] = target
    invalidate()
  }

  function setSelected(id: PartId | null): void {
    if (id === selectedId) return
    selectedId = id
    // Selecting ghosts the rest of the car and deselecting restores it, so every part is redressed.
    for (const part of PART_IDS) refreshPartEmphasis(part)
  }

  function setHeadlights(on: boolean): void {
    if (on === headlightsOn) return
    headlightsOn = on
    assembly.materials.setLights(on)
    setLampIntensity(on)
    events.onSound(on ? 'lightsOn' : 'lightsOff', 1)
    invalidate()
  }

  /**
   * How hard the engine bay shakes `sinceToggle` seconds after the last start or stop, in step
   * with the sound: a lurch while the starter cranks, a heavy shudder as it catches and flares,
   * settling to the running rattle; on shutdown a dying shudder that fades out.
   */
  function engineShakeAmount(sinceToggle: number): number {
    if (engineRunning) {
      if (sinceToggle < STARTER_CRANK_SECONDS) return ENGINE_SHAKE_CRANK
      const sinceCatch = sinceToggle - STARTER_CRANK_SECONDS
      return 1 + throttle * 0.9 + (ENGINE_SHAKE_CATCH - 1) * Math.exp(-sinceCatch / (CATCH_FLARE_SECONDS * ENGINE_SHAKE_SETTLE_FRACTION))
    }
    if (sinceToggle >= ENGINE_SHAKE_STOP_SECONDS) return 0
    return ENGINE_SHAKE_STOP * (1 - sinceToggle / ENGINE_SHAKE_STOP_SECONDS)
  }

  function setEngineRunning(on: boolean): void {
    if (on === engineRunning) return
    engineRunning = on
    engineToggledAt = elapsedTime
    if (!on) throttleTarget = 0
    events.onSound(on ? 'starter' : 'engineStop', 1)
    invalidate()
  }

  // --- Hover and pick: at most one raycast per rendered frame ------------------------------------

  const raycaster = new THREE.Raycaster()
  const ndcScratch = new THREE.Vector2()

  function partAt(clientX: number, clientY: number): PartId | null {
    const rect = canvas.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return null
    ndcScratch.set(((clientX - rect.left) / rect.width) * 2 - 1, 1 - ((clientY - rect.top) / rect.height) * 2)
    raycaster.setFromCamera(ndcScratch, camera)
    const hit = raycaster.intersectObject(assembly.group, true)[0]
    return hit ? assembly.partIdAt(hit.object) : null
  }

  function updateHover(id: PartId | null): void {
    if (id === hoveredId) return
    const previous = hoveredId
    hoveredId = id
    if (previous !== null) refreshPartEmphasis(previous)
    if (hoveredId !== null) refreshPartEmphasis(hoveredId)
    canvas.style.cursor = hoveredId ? 'pointer' : ''
    events.onHover(hoveredId)
  }

  let hoverPoint: { x: number; y: number } | null = null
  let press: { x: number; y: number; time: number; part: PartId | null; pointerId: number } | null = null
  let pointersDown = 0

  function handlePointerMove(event: PointerEvent): void {
    // A finger has no hover, and while a button is held the visitor is turning the car.
    if (event.pointerType === 'touch' || event.buttons !== 0) return
    hoverPoint = { x: event.clientX, y: event.clientY }
  }

  function handlePointerDown(event: PointerEvent): void {
    pointersDown++
    // A second finger is a pinch, never a pick.
    press = pointersDown > 1 || event.button !== 0
      ? null
      : { x: event.clientX, y: event.clientY, time: performance.now(), part: partAt(event.clientX, event.clientY), pointerId: event.pointerId }
  }

  function handlePointerUp(event: PointerEvent): void {
    pointersDown = Math.max(0, pointersDown - 1)
    const down = press
    press = null
    if (!down || down.pointerId !== event.pointerId) return
    if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > PICK_MAX_DRAG_PX) return
    if (performance.now() - down.time > PICK_MAX_DURATION_MS) return
    events.onPick(down.part)
  }

  function handlePointerCancel(): void {
    pointersDown = Math.max(0, pointersDown - 1)
    press = null
  }

  function handlePointerLeave(): void {
    hoverPoint = null
    updateHover(null)
  }

  canvas.addEventListener('pointermove', handlePointerMove)
  canvas.addEventListener('pointerdown', handlePointerDown)
  canvas.addEventListener('pointerup', handlePointerUp)
  canvas.addEventListener('pointercancel', handlePointerCancel)
  canvas.addEventListener('pointerleave', handlePointerLeave)

  // --- Size and quality --------------------------------------------------------------------------

  let canvasWidth = 0
  let canvasHeight = 0

  function handleResize(): void {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (width === 0 || height === 0) return
    const changed = width !== canvasWidth || height !== canvasHeight
    canvasWidth = width
    canvasHeight = height
    renderer.setSize(width, height, false)
    composer?.setSize(width, height)
    camera.aspect = width / height
    camera.fov = fovForAspect(camera.aspect)
    applyViewOffset()
    if (changed) refit()
    invalidate()
  }

  function applyQualityStep(): void {
    const step = QUALITY_STEPS[qualityStep]!
    const pixelRatio = Math.min(window.devicePixelRatio, step.pixelRatio)
    renderer.setPixelRatio(pixelRatio)
    if (step.post) ensureComposer().setPixelRatio(pixelRatio)
    else disposeComposer()
    showroom.setReflections(step.reflectionSize)
    showroom.setShadowMapSize(step.shadowMapSize)
    canvas.dataset.quality = String(qualityStep)
    handleResize()
  }
  applyQualityStep()
  const resizeObserver = new ResizeObserver(handleResize)
  resizeObserver.observe(canvas)

  let smoothedFrameSeconds = 0
  let slowFrames = 0
  let settleFrames = QUALITY_SETTLE_FRAMES

  function watchFrameRate(frameSeconds: number): void {
    if (qualityPinned || qualityStep >= QUALITY_STEPS.length - 1) return
    if (settleFrames > 0) {
      settleFrames--
      smoothedFrameSeconds = frameSeconds
      return
    }
    smoothedFrameSeconds += (Math.min(frameSeconds, 0.25) - smoothedFrameSeconds) * 0.1
    slowFrames = smoothedFrameSeconds > SLOW_FRAME_SECONDS ? slowFrames + 1 : 0
    if (slowFrames < SLOW_FRAMES_TO_STEP_DOWN) return
    qualityStep++
    slowFrames = 0
    settleFrames = QUALITY_SETTLE_FRAMES
    applyQualityStep()
  }

  // --- Main loop -----------------------------------------------------------------------------

  let rafId = 0
  let lastFrameTime = -1
  const lastCameraMatrix = new THREE.Matrix4()

  /** Moves everything on by `dt` seconds and reports whether anything is still in motion. */
  function step(dt: number): boolean {
    elapsedTime += dt
    let moving = updateInsets(reducedMotion ? REDUCED_MOTION_RATE : INSET_APPROACH_RATE, dt)

    if (explodeCurrent !== explodeTarget) {
      explodeCurrent = approach(explodeCurrent, explodeTarget, reducedMotion ? REDUCED_MOTION_RATE : EXPLODE_APPROACH_RATE, dt)
      moving = true
    }
    assembly.setExplode(explodeCurrent)
    assembly.group.position.y = TURNTABLE_HEIGHT + explodeLift * explodeCurrent
    showroom.setContactShadow(1 - explodeCurrent)

    for (const part of HINGED_PARTS) {
      if (openCurrent[part] === openTargets[part]) continue
      openCurrent[part] = approach(openCurrent[part], openTargets[part], reducedMotion ? REDUCED_MOTION_RATE : HINGE_APPROACH_RATE, dt)
      assembly.setOpenness(part, openCurrent[part])
      moving = true
    }

    throttle = approach(throttle, throttleTarget, 8, dt)
    const shake = engineShakeAmount(elapsedTime - engineToggledAt)
    assembly.setEngineShake(reducedMotion ? 0 : shake, elapsedTime)
    if (shake > 0 && !reducedMotion) moving = true

    const turning = turntableOn && (view === 'showcase' || (view === 'custom' && customKeepsTurning))
    spinRate = approach(spinRate, turning ? TURNTABLE_SPIN_RATE : 0, TURNTABLE_APPROACH_RATE, dt, 1e-3)
    if (spinRate !== 0) {
      showroom.turntable.rotation.y = (showroom.turntable.rotation.y + spinRate * dt) % (Math.PI * 2)
      moving = true
    }

    if (move) {
      updateMove(dt)
      moving = true
    } else {
      controls.update()
    }
    return moving
  }

  function animate(now: number): void {
    rafId = requestAnimationFrame(animate)
    const frameSeconds = lastFrameTime < 0 ? 1 / 60 : (now - lastFrameTime) / 1000
    lastFrameTime = now
    if (paused) return

    if (hoverPoint) {
      const point = hoverPoint
      hoverPoint = null
      updateHover(partAt(point.x, point.y))
    }

    const moving = step(Math.min(MAX_FRAME_SECONDS, frameSeconds))
    camera.updateMatrixWorld()
    if (moving || !lastCameraMatrix.equals(camera.matrixWorld)) invalidate()
    lastCameraMatrix.copy(camera.matrixWorld)
    // Nothing moved: leave the last picture up and let the device cool down.
    if (framesToDraw <= 0) {
      settleFrames = Math.max(settleFrames, 5)
      return
    }
    framesToDraw--
    watchFrameRate(frameSeconds)

    showroom.beginFrame()
    if (composer) composer.render()
    else renderer.render(scene, camera)

    if (!readyFired) {
      readyFired = true
      events.onReady()
    }
  }
  rafId = requestAnimationFrame(animate)

  // --- Public API --------------------------------------------------------------------------------

  return {
    setPaint,
    setExplode,
    setOpen,
    setCameraPreset: applyPreset,
    focusPart,
    setSelected,
    setTurntable(on) {
      turntableOn = on
      if (on && view === 'custom') customKeepsTurning = true
    },
    setHeadlights,
    setEngineRunning,
    setThrottle(amount) {
      throttleTarget = engineRunning ? clamp01(amount) : 0
    },
    setReducedMotion(on) {
      reducedMotion = on
      controls.enableDamping = !on
    },
    setViewInsets,
    setPaused(next) {
      paused = next
      lastFrameTime = -1
      invalidate()
    },
    getSnapshot(): EngineSnapshot {
      return {
        explode: explodeCurrent,
        open: {
          hood: openTargets.hood > 0.5,
          doorLeft: openTargets.doorLeft > 0.5,
          doorRight: openTargets.doorRight > 0.5,
          trunkLid: openTargets.trunkLid > 0.5,
        },
        headlights: headlightsOn,
        engineRunning,
        turntable: turntableOn,
        view,
        moving: move !== null,
        quality: qualityStep,
      }
    },
    dispose(): void {
      cancelAnimationFrame(rafId)
      resizeObserver.disconnect()
      canvas.removeEventListener('pointerdown', interruptMove, { capture: true })
      canvas.removeEventListener('wheel', interruptMove, { capture: true })
      canvas.removeEventListener('pointermove', handlePointerMove)
      canvas.removeEventListener('pointerdown', handlePointerDown)
      canvas.removeEventListener('pointerup', handlePointerUp)
      canvas.removeEventListener('pointercancel', handlePointerCancel)
      canvas.removeEventListener('pointerleave', handlePointerLeave)
      canvas.style.cursor = ''
      controls.dispose()
      for (const { variant } of variantCache.values()) variant.dispose()
      variantCache.clear()
      assembly.dispose()
      showroom.dispose()
      headlamps.forEach((lamp) => lamp.dispose())
      tailLamp.dispose()
      disposeComposer()
      environmentTarget.dispose()
      renderer.dispose()
    },
  }
}
