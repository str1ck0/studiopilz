import * as THREE from 'three'

/**
 * The forest's layout: the trail, the lie of the land, the lake, and where every tree and
 * mushroom stands. Everything is seeded, so the forest is the same on every visit.
 */

// ---------------------------------------------------------------- randomness

export function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ---------------------------------------------------------------- the trail

// a winding path into the forest, past the lake
const TRAIL_POINTS: [number, number][] = [
  [0, 6],
  [1.5, -6],
  [-3.5, -18],
  [-2, -30],
  [4, -40],
  [5.5, -52],
  [1, -63],
  [-4, -74],
  [-1, -86],
  [2, -96],
]

// a pool somewhere off the path (heard dripping, not seen)
export const LAKE = { x: 15, z: -45, r: 7.5, level: -0.32 }

/** each sculpture stands on a low stone plinth this tall */
export const PLINTH = 0.22

/** the height of the ground at a point */
export function groundHeight(x: number, z: number) {
  return 0.45 * Math.sin(x * 0.07 + 0.4) * Math.cos(z * 0.05) + 0.2 * Math.sin(x * 0.13 + z * 0.11)
}

export const trail = new THREE.CatmullRomCurve3(
  TRAIL_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)),
  false,
  'centripetal'
)
trail.arcLengthDivisions = 400

// the trail, sampled finely, for distance checks
const TRAIL_SAMPLES = trail.getSpacedPoints(300)

/** how far a point is from the middle of the trail */
export function distanceToTrail(x: number, z: number) {
  let best = Infinity
  for (const p of TRAIL_SAMPLES) {
    const d = (p.x - x) ** 2 + (p.z - z) ** 2
    if (d < best) best = d
  }
  return Math.sqrt(best)
}

/** a point on the trail at walk position u (0 → 1), on the ground */
export function trailPoint(u: number, out = new THREE.Vector3()) {
  trail.getPointAt(THREE.MathUtils.clamp(u, 0, 1), out)
  out.y = groundHeight(out.x, out.z)
  return out
}

// ---------------------------------------------------------------- the mushrooms

// in the order they stand along the trail, pale and coloured taking turns (clay comes last:
// the little ones are clay too)
export const LOOKS = ['amber', 'porcelain', 'velvet', 'opal', 'bronze', 'pearl', 'shell', 'chrome', 'clay'] as const
export type Look = (typeof LOOKS)[number]

export type MushroomSpot = {
  /** which project it stands for */
  index: number
  look: Look
  /** a colour that tints its look, so repeats of a look differ */
  tint: THREE.Color
  position: THREE.Vector3
  /** overall height, and how squat or slender it is */
  height: number
  girth: number
  lean: THREE.Euler
  /** where along the walk it stands (0 → 1) */
  at: number
}

// repeats of a look come in a different colour and shape
const TINTS: Record<Look, string[]> = {
  chrome: ['#ffffff', '#ffd9c2'],
  amber: ['#ffffff', '#ffd0a8'],
  porcelain: ['#ffffff', '#e4e8f2'],
  opal: ['#ffffff', '#ffe6f0'],
  bronze: ['#ffffff', '#e8d2c0'],
  velvet: ['#ffffff', '#d9b8a8'],
  pearl: ['#ffffff', '#ffe3ef'],
  clay: ['#ffffff', '#e8c9b0'],
  shell: ['#ffffff', '#ffd6cc'],
}

/** one mushroom per project, alternating sides of the trail */
export function projectMushrooms(count: number): MushroomSpot[] {
  const r = seeded(7)
  const spots: MushroomSpot[] = []
  for (let i = 0; i < count; i++) {
    const at = count === 1 ? 0.3 : 0.1 + (i / (count - 1)) * 0.8
    const p = trail.getPointAt(at)
    const tangent = trail.getTangentAt(at)
    const side = i % 2 === 0 ? 1 : -1
    const off = 2.1 + r() * 0.7
    const x = p.x + -tangent.z * off * side
    const z = p.z + tangent.x * off * side
    const look = LOOKS[i % LOOKS.length]
    const round = Math.floor(i / LOOKS.length)
    spots.push({
      index: i,
      look,
      tint: new THREE.Color(TINTS[look][round % TINTS[look].length]),
      position: new THREE.Vector3(x, groundHeight(x, z) + PLINTH, z),
      height: 2.1 + r() * 0.7 + (round % 2) * 0.3,
      girth: 0.85 + r() * 0.35 - (round % 2) * 0.15,
      lean: new THREE.Euler((r() - 0.5) * 0.25, r() * Math.PI * 2, (r() - 0.5) * 0.25),
      at,
    })
  }
  return spots
}

/** small mushrooms that keep the bigger ones company, and a few scattered along the way */
export function littleMushrooms(spots: MushroomSpot[], scattered: number) {
  const r = seeded(11)
  const out: { position: THREE.Vector3; scale: number; rotation: number; look: 'pearl' | 'clay' }[] = []
  const add = (x: number, z: number, scale: number) => {
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 0.5) return
    out.push({
      position: new THREE.Vector3(x, groundHeight(x, z), z),
      scale,
      rotation: r() * Math.PI * 2,
      look: r() < 0.5 ? 'pearl' : 'clay',
    })
  }
  for (const s of spots) {
    const n = 2 + Math.floor(r() * 3)
    for (let k = 0; k < n; k++) {
      const a = r() * Math.PI * 2
      // around the foot of its plinth
      const d = s.height * 0.5 + 0.25 + r() * 0.7
      add(s.position.x + Math.cos(a) * d, s.position.z + Math.sin(a) * d, 0.22 + r() * 0.25)
    }
  }
  for (let k = 0; k < scattered; k++) {
    const at = r()
    const p = trail.getPointAt(at)
    const t = trail.getTangentAt(at)
    const off = (1.6 + r() * 2.6) * (r() < 0.5 ? -1 : 1)
    add(p.x - t.z * off, p.z + t.x * off, 0.15 + r() * 0.3)
  }
  return out
}

// ---------------------------------------------------------------- the cave

/** where the cave starts and ends, in walk position (it runs a little past both ends of the trail) */
export const CAVE_START = -0.04
export const CAVE_END = 1.045
/** where the last chamber opens up, for the studio */
export const CHAMBER = 0.9

const TRAIL_LENGTH = trail.getLength()

/**
 * The cave's cross-section at walk position u: its middle, which way is sideways, and how
 * wide and tall it is there. It bulges out by each sculpture into a niche, opens into a
 * chamber at the end, and closes off behind you and past the end.
 */
export function caveAt(u: number, spots: { at: number }[]) {
  const uc = Math.min(Math.max(u, 0), 1)
  const center = trail.getPointAt(uc)
  const tangent = trail.getTangentAt(uc)
  if (u !== uc) center.addScaledVector(tangent, (u - uc) * TRAIL_LENGTH)
  center.y = groundHeight(center.x, center.z)
  const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize()
  let width = 5.4 + 0.5 * Math.sin(u * 37) + 0.3 * Math.sin(u * 91 + 2)
  let height = 3.1 + 0.3 * Math.sin(u * 23 + 1)
  for (const s of spots) width += 1.3 * Math.exp(-(((u - s.at) / 0.028) ** 2))
  const chamber = THREE.MathUtils.smoothstep(u, CHAMBER, CHAMBER + 0.06)
  width += 3.2 * chamber
  height += 1.4 * chamber
  // closed off at both ends
  const close = THREE.MathUtils.smoothstep(u, CAVE_START, CAVE_START + 0.03) * (1 - THREE.MathUtils.smoothstep(u, CAVE_END - 0.035, CAVE_END))
  const k = Math.sqrt(close)
  return { center, tangent, side, width: width * k, height: height * k, open: close }
}

/** a point on the cave's wall: `a` goes round the cross-section (0 one side, π/2 the top, π the other side) */
export function caveWall(u: number, a: number, spots: { at: number }[], inset = 1, out = new THREE.Vector3()) {
  const c = caveAt(u, spots)
  const wobble = 1 + 0.09 * Math.sin(a * 5 + u * 60) * Math.cos(a * 3 - u * 41) + 0.04 * Math.sin(a * 13 + u * 170)
  const sin = Math.sin(a)
  // the walls drop steeply below the floor, so they meet it rather than curving under
  // a low, flattish roof of earth, the ground just above it
  const y = (sin < 0 ? sin * 1.6 : Math.pow(sin, 0.55)) * c.height * wobble * inset
  const x = Math.cos(a) * c.width * wobble * inset
  return out.copy(c.center).addScaledVector(c.side, x).setY(c.center.y + 0.9 + y)
}

// ---------------------------------------------------------------- the walk

/** where along the walk the camera stands to see a mushroom best: a little before it */
export const VIEW_BEFORE = 0.03
// how far on either side of that spot the view stays turned to it
export const VIEW_WIDTH = 0.032

/** how much the view turns to the mushroom standing at `spotAt`, from walk position `at` */
export function viewWeight(at: number, spotAt: number) {
  const x = (at - (spotAt - VIEW_BEFORE)) / VIEW_WIDTH
  return Math.exp(-x * x)
}

/**
 * Scrolling to the walk: the walk slows down by each mushroom, so you linger where it's in
 * view rather than rushing past it. Returns, for scroll progress p (0 → 1), how far along the
 * trail the camera is (0 → 0.97: it stops a little short of the end).
 */
export function walkMap(spots: MushroomSpot[]) {
  const N = 1200
  const cum = new Float32Array(N + 1)
  for (let i = 1; i <= N; i++) {
    const u = (i / N) * 0.97
    let density = 1
    for (const s of spots) density += 2.2 * viewWeight(u, s.at)
    cum[i] = cum[i - 1] + density
  }
  const total = cum[N]
  return (p: number) => {
    const target = Math.min(Math.max(p, 0), 1) * total
    let lo = 0
    let hi = N
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (cum[mid] < target) lo = mid
      else hi = mid
    }
    const span = cum[hi] - cum[lo] || 1
    return ((lo + (target - cum[lo]) / span) / N) * 0.97
  }
}

// ---------------------------------------------------------------- the trees

export function treeSpots(count: number, keepClear: THREE.Vector3[]) {
  const r = seeded(3)
  const out: { x: number; z: number; scale: number; rotation: number; kind: 0 | 1 }[] = []
  let tries = 0
  while (out.length < count && tries < count * 30) {
    tries++
    const x = (r() - 0.5) * 84
    const z = 14 - r() * 124
    if (distanceToTrail(x, z) < 3.4) continue
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 2) continue
    if (keepClear.some((p) => Math.hypot(p.x - x, p.z - z) < 2.2)) continue
    out.push({ x, z, scale: 0.8 + r() * 0.9, rotation: r() * Math.PI * 2, kind: r() < 0.65 ? 0 : 1 })
  }
  return out
}

// ---------------------------------------------------------------- the network

/**
 * The threads under the forest floor that link the mushrooms: each to the next along the
 * trail, and to its nearest other neighbour, so a tap can travel and be answered.
 */
export function networkEdges(spots: MushroomSpot[]) {
  const edges: [number, number][] = []
  const has = (a: number, b: number) => edges.some(([x, y]) => (x === a && y === b) || (x === b && y === a))
  for (let i = 0; i < spots.length - 1; i++) edges.push([i, i + 1])
  for (let i = 0; i < spots.length; i++) {
    let best = -1
    let bestD = Infinity
    for (let j = 0; j < spots.length; j++) {
      if (j === i || Math.abs(j - i) === 1) continue
      const d = spots[i].position.distanceTo(spots[j].position)
      if (d < bestD) {
        bestD = d
        best = j
      }
    }
    if (best >= 0 && bestD < 26 && !has(i, best)) edges.push([i, best])
  }
  return edges
}

export function neighboursOf(edges: [number, number][], i: number) {
  return edges.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : []))
}

// ---------------------------------------------------------------- the mycelium

/**
 * The network, grown the way the home page grows its own: many tips wandering in short
 * steps and branching now and then, out from under every sculpture's plinth and from where
 * you arrive, across the floor and on up the walls. Every vertex carries its path length
 * from where it started (its "birth"), which the shader runs signals along, as at home.
 *
 * It grows in the space unrolled flat: `u` along the walk, `s` across it in metres, the
 * floor in the middle and each wall carrying on from its edge.
 */
export function growHyphae(spots: MushroomSpot[], small: boolean) {
  const r = seeded(73)
  const STEP = 0.13
  const MAX_DEPTH = 5
  const maxSegments = small ? 7000 : 13000
  const pos: number[] = []
  const births: number[] = []
  const depths: number[] = []
  const nodes: number[] = []
  const nodeBirths: number[] = []
  const nodeDepths: number[] = []
  const out = new THREE.Vector3()

  // a point of the unrolled space, in the world
  const place = (u: number, s: number, into: THREE.Vector3) => {
    const c = caveAt(u, spots)
    const floor = c.width * 0.93
    if (Math.abs(s) <= floor) {
      const x = c.center.x + c.side.x * s
      const z = c.center.z + c.side.z * s
      return into.set(x, groundHeight(x, z) + 0.025, z)
    }
    // up the wall, from where it meets the floor
    const h = Math.max(c.height, 0.5)
    const start = -Math.asin(Math.min(0.9 / (1.6 * h), 1))
    const a = Math.min(start + (Math.abs(s) - floor) / h, Math.PI / 2)
    return caveWall(u, s > 0 ? a : Math.PI - a, spots, 0.985, into)
  }
  // how far across the space reaches here (floor plus both walls up to the roof)
  const reachAt = (u: number) => {
    const c = caveAt(u, spots)
    return c.width * 0.93 + c.height * 1.5
  }

  type Tip = { u: number; s: number; du: number; ds: number; birth: number; depth: number; life: number }
  const queue: Tip[] = []
  const sprout = (u: number, s: number, birth: number, arms: number, life: [number, number]) => {
    for (let k = 0; k < arms; k++) {
      const a = (k / arms) * Math.PI * 2 + (r() - 0.5) * 0.5
      queue.push({ u, s, du: Math.cos(a), ds: Math.sin(a), birth, depth: 0, life: life[0] + Math.floor(r() * (life[1] - life[0])) })
    }
  }
  // under every plinth: the network the sculpture grows from
  for (const sp of spots) {
    const c = caveAt(sp.at, spots)
    const s = (sp.position.x - c.center.x) * c.side.x + (sp.position.z - c.center.z) * c.side.z
    sprout(sp.at, s, r() * 0.4, small ? 7 : 10, [90, 170])
  }
  // where you arrive, and here and there along the way
  sprout(0.005, 0, 0, small ? 6 : 9, [110, 190])
  for (let k = 0; k < (small ? 6 : 12); k++) sprout(0.04 + r() * 0.92, (r() - 0.5) * 6, r() * 2, 3, [60, 120])

  let head = 0
  let count = 0
  while (head < queue.length && count < maxSegments) {
    const tip = queue[head++]
    let { u, s, du, ds, birth } = tip
    const depthN = tip.depth / MAX_DEPTH
    place(u, s, out)
    let px = out.x
    let py = out.y
    let pz = out.z
    for (let st = 0; st < tip.life && count < maxSegments; st++) {
      // wander, as at home
      const jitter = 0.55 - depthN * 0.15
      du += (r() - 0.5) * jitter
      ds += (r() - 0.5) * jitter
      // keep inside the space, and off the very ends
      const reach = reachAt(u)
      if (Math.abs(s) > reach * 0.92) ds -= Math.sign(s) * 0.4
      if (u < 0.0) du += 0.3
      if (u > 1.0) du -= 0.3
      const l = Math.hypot(du, ds) || 1
      du /= l
      ds /= l
      u += (du * STEP) / TRAIL_LENGTH
      s += ds * STEP
      place(u, s, out)
      // a wall step can be long where the wall curves: such a step just ends the thread
      if (Math.hypot(out.x - px, out.y - py, out.z - pz) > STEP * 4) break
      pos.push(px, py, pz, out.x, out.y, out.z)
      births.push(birth, birth + STEP)
      depths.push(depthN, depthN)
      count++
      birth += STEP
      if (r() < 0.3) {
        nodes.push(out.x, out.y, out.z)
        nodeBirths.push(birth)
        nodeDepths.push(depthN)
      }
      px = out.x
      py = out.y
      pz = out.z
      // branch
      if (tip.depth < MAX_DEPTH && r() < 0.07 * (1 - depthN * 0.6)) {
        const a = Math.atan2(ds, du) + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.9)
        queue.push({ u, s, du: Math.cos(a), ds: Math.sin(a), birth, depth: tip.depth + 1, life: Math.floor(tip.life * (0.4 + r() * 0.4)) })
      }
    }
  }
  return {
    positions: new Float32Array(pos),
    births: new Float32Array(births),
    depths: new Float32Array(depths),
    nodePositions: new Float32Array(nodes),
    nodeBirths: new Float32Array(nodeBirths),
    nodeDepths: new Float32Array(nodeDepths),
  }
}
