import * as THREE from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { TURNTABLE_RADIUS, WHEEL_CENTERS } from '../car/dimensions.ts'

/**
 * The studio the car stands in: a seamless backdrop, a dark polished floor with a flush
 * turntable, one shadow-casting key light and a painted light tent that the paint, chrome and
 * glass reflect. There is nothing in the room that can turn into a hard rectangle behind the
 * controls; the bright softboxes exist only in the reflections, as they do in a car photograph.
 */
export interface Showroom {
  group: THREE.Group
  /** Put the car in here; the engine turns this group. */
  turntable: THREE.Group
  /** Renders the light tent into a filtered environment map. The caller disposes the target. */
  captureEnvironment(renderer: THREE.WebGLRenderer, size: number): THREE.WebGLRenderTarget
  /** Mirror size in pixels, or 0 for a plain floor. */
  setReflections(size: number): void
  setShadowMapSize(size: number): void
  /** 1 with the car on its wheels, 0 when it has been pulled apart. */
  setContactShadow(strength: number): void
  /** Call once before each rendered frame. */
  beginFrame(): void
  dispose(): void
}

// -------------------------------------------------------------------------------------------
// Look
// -------------------------------------------------------------------------------------------

const FLOOR_RADIUS = 1500
const FLOOR_COLOR = 0x191a1d
const TURNTABLE_COLOR = 0x101113
const RING_COLOR = 0xffb068
const RING_INTENSITY = 1.5
const TICK_COLOR = 0x6c7076
const TICK_COUNT = 72
const REFLECTION_RADIUS = 460
const KEY_COLOR = 0xfff3e4
const KEY_INTENSITY = 1.5
const KEY_POSITION: readonly [number, number, number] = [-150, 330, 130]
const RIM_COLOR = 0xbfd4ff
const RIM_INTENSITY = 0.85
const RIM_POSITION: readonly [number, number, number] = [210, 120, -260]
/** Half the side of the square the key's shadow covers: the car, pulled apart. */
const SHADOW_HALF_EXTENT = 170

const FULL_SPHERE_VERTEX = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vDirection = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

/** What a visitor sees behind the car: a paper roll lit from below the horizon, fading up to dark. */
const BACKDROP_FRAGMENT = /* glsl */ `
  varying vec3 vDirection;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    vec3 d = normalize(vDirection);
    float up = max(d.y, 0.0);
    vec3 horizon = vec3(0.092, 0.097, 0.109);
    vec3 zenith = vec3(0.006, 0.0065, 0.008);
    vec3 color = mix(horizon, zenith, 1.0 - exp(-up * 6.5));
    vec3 ground = vec3(0.03, 0.0315, 0.035);
    color = mix(color, ground, smoothstep(0.0, -0.1, d.y));
    color += (hash(gl_FragCoord.xy) - 0.5) / 420.0;
    gl_FragColor = vec4(max(color, 0.0), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/**
 * What the car sees: a long overhead softbox, a wide strip light down each side and a bright
 * horizon over a dark floor. The horizon draws the line along the doors, the ceiling panel draws
 * the highlight over the hood and roof. Values are linear radiance.
 */
const LIGHT_TENT_FRAGMENT = /* glsl */ `
  varying vec3 vDirection;
  float box(vec2 p, vec2 halfSize, float soft) {
    vec2 q = smoothstep(halfSize + soft, halfSize - soft, abs(p));
    return q.x * q.y;
  }
  void main() {
    vec3 d = normalize(vDirection);
    float azimuth = atan(d.x, d.z);
    float up = d.y;
    vec3 color = mix(vec3(0.055, 0.057, 0.062), vec3(0.17, 0.175, 0.185), smoothstep(-0.65, -0.02, up));
    // The lit paper roll at the horizon, brighter on two sides so highlights travel as the car turns.
    float sides = 0.62 + 0.38 * cos(azimuth * 2.0 - 0.7);
    float band = smoothstep(-0.012, 0.03, up) * exp(-max(up, 0.0) * 5.2);
    color = mix(color, vec3(0.04, 0.042, 0.048), smoothstep(0.0, 0.03, up));
    color += vec3(1.02, 1.05, 1.12) * band * sides * 1.25;
    if (up > 0.02) {
      vec2 ceiling = d.xz / up;
      // A pair of overhead panels with a dark slot between, so a level hood shows its colour and
      // two long highlights rather than one white sheet.
      float overhead = box(ceiling, vec2(0.66, 1.25), 0.14) * mix(0.1, 1.0, smoothstep(0.1, 0.36, abs(ceiling.x)));
      color += vec3(4.6, 4.5, 4.35) * overhead * (0.72 + 0.28 * exp(-dot(ceiling, ceiling)));
      // Two long strips lower down, one warm and one cool.
      color += vec3(3.4, 3.0, 2.55) * box(ceiling - vec2(-2.15, 0.2), vec2(0.26, 2.2), 0.12);
      color += vec3(2.3, 2.7, 3.3) * box(ceiling - vec2(2.3, -0.2), vec2(0.24, 2.2), 0.12);
    }
    gl_FragColor = vec4(color, 1.0);
  }
`

/** A soft dark pool under the car body with a tighter patch at each tyre. */
const CONTACT_FRAGMENT = /* glsl */ `
  varying vec2 vPlane;
  uniform float strength;
  uniform vec2 tyres[4];
  void main() {
    vec2 q = abs(vPlane) - vec2(25.0, 80.0);
    float edge = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
    float body = 0.86 * (1.0 - smoothstep(-16.0, 20.0, edge));
    float contact = 0.0;
    for (int i = 0; i < 4; i++) {
      vec2 p = (vPlane - tyres[i]) / vec2(6.5, 7.5);
      contact = max(contact, exp(-dot(p, p) * 0.9));
    }
    gl_FragColor = vec4(0.0, 0.0, 0.0, strength * max(body, contact * 0.96));
  }
`

const REFLECTION_SHADER = {
  name: 'StudioFloorReflection',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec3 vWorld;
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    varying vec4 vUv;
    varying vec3 vWorld;
    void main() {
      vec2 uv = vUv.xy / vUv.w;
      // A polished floor is not a mirror: spread the samples and read a smaller mip.
      vec2 spread = vec2(0.0024, 0.0042);
      vec3 sum = texture2D(tDiffuse, uv, 1.0).rgb * 2.0;
      sum += texture2D(tDiffuse, uv + spread * vec2(1.0, 0.5), 1.6).rgb;
      sum += texture2D(tDiffuse, uv + spread * vec2(-1.0, 0.5), 1.6).rgb;
      sum += texture2D(tDiffuse, uv + spread * vec2(0.6, -1.0), 1.6).rgb;
      sum += texture2D(tDiffuse, uv + spread * vec2(-0.6, -1.0), 1.6).rgb;
      vec3 reflection = min(sum / 6.0, vec3(3.0));
      float cosine = normalize(cameraPosition - vWorld).y;
      float fresnel = 0.13 + 0.62 * pow(1.0 - clamp(cosine, 0.0, 1.0), 3.0);
      float fade = 1.0 - smoothstep(${(REFLECTION_RADIUS * 0.4).toFixed(1)}, ${(REFLECTION_RADIUS * 0.98).toFixed(1)}, length(vWorld.xz));
      gl_FragColor = vec4(reflection, fresnel * fade);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
}

function fadeTexture(): THREE.DataTexture {
  const size = 256
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const radius = Math.hypot(x - size / 2 + 0.5, y - size / 2 + 0.5) / (size / 2)
      const value = Math.round(255 * (1 - THREE.MathUtils.smoothstep(radius, 0.16, 0.92)))
      data.set([value, value, value, 255], (y * size + x) * 4)
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

function flat(geometry: THREE.BufferGeometry, y: number): THREE.BufferGeometry {
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(0, y, 0)
  return geometry
}

export function createShowroom(): Showroom {
  const group = new THREE.Group()
  group.name = 'studio'
  const turntable = new THREE.Group()
  turntable.name = 'turntable'
  const disposables: { dispose(): void }[] = []
  const own = <T extends { dispose(): void }>(item: T): T => {
    disposables.push(item)
    return item
  }

  const backdrop = new THREE.Mesh(
    own(new THREE.SphereGeometry(FLOOR_RADIUS * 1.6, 48, 32)),
    own(new THREE.ShaderMaterial({
      vertexShader: FULL_SPHERE_VERTEX,
      fragmentShader: BACKDROP_FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      toneMapped: true,
    })),
  )
  backdrop.renderOrder = -10
  group.add(backdrop)

  const floor = new THREE.Mesh(
    own(flat(new THREE.CircleGeometry(FLOOR_RADIUS, 96), 0)),
    own(new THREE.MeshPhysicalMaterial({
      color: FLOOR_COLOR,
      roughness: 0.8,
      metalness: 0,
      // The mirror layer supplies the shine; without this each lamp leaves a pale smear.
      specularIntensity: 0,
      alphaMap: own(fadeTexture()),
      transparent: true,
      depthWrite: false,
    })),
  )
  floor.receiveShadow = true
  floor.renderOrder = -9
  group.add(floor)

  // The turntable is flush with the floor, so the car's reflection is unbroken across its edge.
  const disc = new THREE.Mesh(
    own(flat(new THREE.CircleGeometry(TURNTABLE_RADIUS, 128), 0.02)),
    own(new THREE.MeshPhysicalMaterial({
      color: TURNTABLE_COLOR, roughness: 0.8, metalness: 0, specularIntensity: 0,
      transparent: true, depthWrite: false,
    })),
  )
  disc.receiveShadow = true
  disc.renderOrder = -8
  turntable.add(disc)

  const contactMaterial = own(new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      varying vec2 vPlane;
      void main() {
        vPlane = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: CONTACT_FRAGMENT,
    uniforms: {
      strength: { value: 1 },
      tyres: { value: Object.values(WHEEL_CENTERS).map(([x, , z]) => new THREE.Vector2(x, z)) },
    },
    transparent: true,
    depthWrite: false,
  }))
  const contact = new THREE.Mesh(own(flat(new THREE.PlaneGeometry(100, 215), 0.04)), contactMaterial)
  contact.renderOrder = -7
  turntable.add(contact)

  const tickGeometries: THREE.BufferGeometry[] = []
  for (let i = 0; i < TICK_COUNT; i++) {
    const long = i % 6 === 0
    const tick = flat(new THREE.PlaneGeometry(long ? 0.45 : 0.28, long ? 4 : 2), 0.09)
    tick.translate(0, 0, TURNTABLE_RADIUS - 3 - (long ? 2 : 1))
    tick.rotateY((i / TICK_COUNT) * Math.PI * 2)
    tickGeometries.push(tick)
  }
  const ticks = new THREE.Mesh(
    own(mergeGeometries(tickGeometries)),
    own(new THREE.MeshBasicMaterial({ color: TICK_COLOR, transparent: true, opacity: 0.55, depthWrite: false })),
  )
  tickGeometries.forEach((geometry) => geometry.dispose())
  ticks.renderOrder = -5
  turntable.add(ticks)

  const ring = new THREE.Mesh(
    own(flat(new THREE.RingGeometry(TURNTABLE_RADIUS - 0.35, TURNTABLE_RADIUS + 0.35, 160), 0.1)),
    own(new THREE.MeshBasicMaterial({
      color: new THREE.Color(RING_COLOR).multiplyScalar(RING_INTENSITY), transparent: true, depthWrite: false,
    })),
  )
  ring.renderOrder = -5
  group.add(ring, turntable)

  // --- Lights: the tent does most of the work, so two lights are enough ------------------------

  const key = new THREE.DirectionalLight(KEY_COLOR, KEY_INTENSITY)
  key.position.set(...KEY_POSITION)
  key.target.position.set(0, 10, 0)
  key.castShadow = true
  key.shadow.camera.left = -SHADOW_HALF_EXTENT
  key.shadow.camera.right = SHADOW_HALF_EXTENT
  key.shadow.camera.top = SHADOW_HALF_EXTENT
  key.shadow.camera.bottom = -SHADOW_HALF_EXTENT
  key.shadow.camera.near = 100
  key.shadow.camera.far = 700
  key.shadow.bias = -0.0006
  key.shadow.normalBias = 0.7
  key.shadow.radius = 5
  key.shadow.intensity = 0.8
  const rim = new THREE.DirectionalLight(RIM_COLOR, RIM_INTENSITY)
  rim.position.set(...RIM_POSITION)
  group.add(key, key.target, rim)

  // --- Floor reflection --------------------------------------------------------------------------

  let reflector: Reflector | null = null
  let reflectorGeometry: THREE.BufferGeometry | null = null
  let reflectionDrawn = false

  function removeReflector(): void {
    if (!reflector) return
    group.remove(reflector)
    reflector.dispose()
    reflectorGeometry?.dispose()
    reflector = null
    reflectorGeometry = null
  }

  function setReflections(size: number): void {
    removeReflector()
    if (size <= 0) return
    reflectorGeometry = new THREE.CircleGeometry(REFLECTION_RADIUS, 64)
    reflector = new Reflector(reflectorGeometry, {
      textureWidth: size,
      textureHeight: size,
      multisample: 0,
      clipBias: 0.02,
      shader: REFLECTION_SHADER,
    })
    const texture = reflector.getRenderTarget().texture
    texture.generateMipmaps = true
    texture.minFilter = THREE.LinearMipmapLinearFilter
    const material = reflector.material as THREE.ShaderMaterial
    material.transparent = true
    material.depthWrite = false
    reflector.rotation.x = -Math.PI / 2
    reflector.position.y = 0.06
    reflector.renderOrder = -6
    // Later passes draw the scene again (ambient occlusion); one mirror render a frame is enough.
    const draw = reflector.onBeforeRender
    reflector.onBeforeRender = function (this: THREE.Object3D, ...args) {
      if (reflectionDrawn) return
      reflectionDrawn = true
      draw.apply(this, args)
    }
    group.add(reflector)
  }

  return {
    group,
    turntable,
    captureEnvironment(renderer, size) {
      const generator = new THREE.PMREMGenerator(renderer)
      const scene = new THREE.Scene()
      const geometry = new THREE.SphereGeometry(100, 64, 48)
      const material = new THREE.ShaderMaterial({
        vertexShader: FULL_SPHERE_VERTEX,
        fragmentShader: LIGHT_TENT_FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
      })
      scene.add(new THREE.Mesh(geometry, material))
      const target = generator.fromScene(scene, 0, 0.1, 200, { size })
      geometry.dispose()
      material.dispose()
      generator.dispose()
      return target
    },
    setReflections,
    setShadowMapSize(size) {
      if (key.shadow.mapSize.width === size) return
      key.shadow.mapSize.set(size, size)
      key.shadow.map?.dispose()
      key.shadow.map = null
    },
    setContactShadow(strength) {
      contactMaterial.uniforms.strength!.value = THREE.MathUtils.clamp(strength, 0, 1)
    },
    beginFrame() {
      reflectionDrawn = false
    },
    dispose() {
      removeReflector()
      key.dispose()
      rim.dispose()
      disposables.forEach((item) => item.dispose())
    },
  }
}
