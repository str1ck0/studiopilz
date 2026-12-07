import * as THREE from 'three'
import type { Look } from './world'

/**
 * The mushrooms' looks, as matcaps: a picture of one ball in each material. A surface takes
 * its colour from the spot on the ball that faces the same way, so the mushrooms look like
 * chrome or amber without any lighting being worked out at all, which is what keeps a
 * forest of them smooth on a phone. The balls are painted here, in our palette, so there's
 * nothing to download.
 */

type Rgb = [number, number, number]

const hex = (h: string): Rgb => {
  const c = new THREE.Color(h)
  return [c.r, c.g, c.b]
}
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const scale = (a: Rgb, k: number): Rgb => [a[0] * k, a[1] * k, a[2] * k]
const add = (a: Rgb, b: Rgb): Rgb => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1)
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}

// the light: low and warm from the upper left, as at dusk
const L = new THREE.Vector3(-0.45, 0.55, 0.7).normalize()

// the sky the chrome reflects: a misty morning by day, dusk by night
const SKIES = {
  light: { top: hex('#c9cdd0'), mid: hex('#e9e1d4'), horizon: hex('#fff6e8'), ground: hex('#5b5a3e') },
  dark: { top: hex('#2b2f57'), mid: hex('#8b6b8a'), horizon: hex('#f2c29a'), ground: hex('#2a2a1f') },
}
let SKY = SKIES.dark

/** a rainbow sheen, for pearl and shell (a thin film's colours, roughly) */
function sheen(t: number): Rgb {
  return [0.5 + 0.5 * Math.cos(6.28 * (t + 0.0)), 0.5 + 0.5 * Math.cos(6.28 * (t + 0.33)), 0.5 + 0.5 * Math.cos(6.28 * (t + 0.67))]
}

/** the colour of the ball at normal (x, y, z), facing the viewer along +z */
const SHADERS: Record<Look, (x: number, y: number, z: number) => Rgb> = {
  chrome(x, y, z) {
    // a mirror: what's seen is the sky and ground, reflected
    const ry = 2 * z * y // reflected direction's height (view along -z)
    let c: Rgb
    if (ry > 0) c = mix(mix(SKY.horizon, SKY.mid, smooth(0, 0.35, ry)), SKY.top, smooth(0.35, 1, ry))
    else c = mix(scale(SKY.horizon, 0.5), SKY.ground, smooth(0, 0.25, -ry))
    // a bright sun on the horizon, and a hard glint
    const spec = Math.pow(clamp01(x * L.x + y * L.y + z * L.z), 90)
    c = add(c, scale([1, 0.92, 0.85], spec * 1.4))
    // chrome is brightest at its rim
    return mix(c, add(c, [0.15, 0.12, 0.1]), Math.pow(1 - z, 3))
  },
  amber(x, y, z) {
    // warm see-through honey: it glows from inside, deepest at the rim, light caught within
    const deep = hex('#7a3408')
    const honey = hex('#d9861f')
    const glow = hex('#ffd27a')
    const d = x * L.x + y * L.y + z * L.z
    // light passing through: brightest on the side away from the light, near the middle
    const through = clamp01(-d * 0.5 + 0.55) * smooth(0.1, 0.9, z)
    let c = mix(deep, honey, smooth(0.0, 0.8, z))
    c = mix(c, glow, through * 0.55)
    // a few specks caught inside
    const speck = Math.sin(x * 37 + 1.3) * Math.sin(y * 41 - 0.7) * Math.sin((x + y) * 23)
    c = mix(c, hex('#4a1e06'), smooth(0.86, 0.95, speck) * 0.6)
    const spec = Math.pow(clamp01(d), 80)
    return add(c, scale([1, 0.95, 0.85], spec * 1.2))
  },
  porcelain(x, y, z) {
    // a glossy white glaze, cool in the shade, with a fine crackle
    const white = hex('#f6f1e8')
    const shade = hex('#b9b8b8')
    const d = x * L.x + y * L.y + z * L.z
    let c = mix(shade, white, clamp01(d * 0.6 + 0.5))
    const u = Math.atan2(y, x) * 5
    const v = Math.acos(z) * 14
    const crack = Math.abs(Math.sin(u * 3.1 + Math.sin(v * 1.7) * 2)) * Math.abs(Math.sin(v * 2.3 + Math.sin(u * 1.3) * 2))
    c = scale(c, 1 - smooth(0.0, 0.04, 0.04 - crack) * 0.18)
    // the glaze: a sharp window of light, and a soft second one
    const spec = Math.pow(clamp01(d), 160) * 1.6 + Math.pow(clamp01(d), 12) * 0.12
    return add(c, scale([1, 1, 1], spec))
  },
  opal(x, y, z) {
    // milky, with patches of colour that change as you walk past
    const milk = hex('#efe9e4')
    const shade = hex('#bdb3b5')
    const d = x * L.x + y * L.y + z * L.z
    let c = mix(shade, milk, clamp01(d * 0.5 + 0.55))
    const n =
      Math.sin(x * 5.1 + y * 2.3) + Math.sin(y * 6.7 - z * 3.1 + 1.2) + Math.sin((x - y) * 4.3 + z * 5.5 + 2.1)
    const fire = smooth(0.6, 1.8, n)
    c = mix(c, sheen(n * 0.35 + z * 0.6), fire * 0.55)
    c = mix(c, milk, Math.pow(1 - z, 2) * 0.25)
    const spec = Math.pow(clamp01(d), 70)
    return add(c, scale([1, 1, 1], spec * 0.8))
  },
  bronze(x, y, z) {
    // warm metal: the sky and ground reflected, darkened and gilded
    const ry = 2 * z * y
    const gold = hex('#c8915a')
    const dark = hex('#3b2414')
    let c: Rgb = ry > 0 ? mix(gold, hex('#f0cfa0'), smooth(0, 0.8, ry)) : mix(scale(gold, 0.7), dark, smooth(0, 0.35, -ry))
    // tinted by the sky a little
    c = mix(c, [c[0] * SKY.mid[0] * 1.6, c[1] * SKY.mid[1] * 1.6, c[2] * SKY.mid[2] * 1.6], 0.25)
    const d = x * L.x + y * L.y + z * L.z
    const spec = Math.pow(clamp01(d), 50)
    c = add(c, scale([1, 0.85, 0.65], spec * 1.1))
    // rubbed brighter where it bulges toward you
    return scale(c, 0.8 + 0.25 * z)
  },
  velvet(x, y, z) {
    // soft and fuzzy: dark where it faces you, the pile catching light at its edges
    const core = hex('#5a2c28')
    const mid = hex('#8e4b3f')
    const rim = hex('#e9b9a2')
    const d = x * L.x + y * L.y + z * L.z
    let c = mix(core, mid, clamp01(d * 0.5 + 0.5))
    c = mix(c, rim, Math.pow(1 - z, 2.4) * 0.85)
    // the pile: a faint fuzz
    const fuzz = (Math.sin(x * 613 + y * 271) * Math.sin(y * 419 - x * 157) * 0.5 + 0.5) * 0.05
    return add(c, [fuzz, fuzz * 0.9, fuzz * 0.8])
  },
  pearl(x, y, z) {
    const base = hex('#efe7dc')
    const shade = hex('#b9aea6')
    const diffuse = clamp01((x * L.x + y * L.y + z * L.z) * 0.55 + 0.45)
    let c = mix(shade, base, diffuse)
    // a soft rainbow where the surface turns away
    const t = Math.pow(1 - z, 1.4)
    c = mix(c, mix(c, sheen(z * 1.3 + 0.1), 0.35), smooth(0.05, 0.6, t))
    const spec = Math.pow(clamp01(x * L.x + y * L.y + z * L.z), 60)
    return add(c, scale([1, 1, 1], spec * 0.9))
  },
  clay(x, y, z) {
    const dark = hex('#7b4a33')
    const base = hex('#c98d68')
    const light = hex('#e6bf9e')
    const d = x * L.x + y * L.y + z * L.z
    const diffuse = clamp01(d * 0.65 + 0.35)
    let c = diffuse < 0.6 ? mix(dark, base, diffuse / 0.6) : mix(base, light, (diffuse - 0.6) / 0.4)
    // matte, with a little grit
    const grit = (Math.sin(x * 431 + y * 197) * Math.sin(y * 311 - x * 89) * 0.5 + 0.5) * 0.06
    c = add(c, [grit - 0.03, grit - 0.03, grit - 0.03])
    // darker where it turns away
    return scale(c, 0.75 + 0.25 * smooth(0, 0.5, z))
  },
  shell(x, y, z) {
    const base = hex('#f0c6b6')
    const deep = hex('#b0766c')
    const diffuse = clamp01((x * L.x + y * L.y + z * L.z) * 0.6 + 0.4)
    let c = mix(deep, base, diffuse)
    // a pearly rim, shifting from violet to teal
    const rim = Math.pow(1 - z, 1.8)
    c = mix(c, sheen(0.62 + rim * 0.5), rim * 0.55)
    // fine growth rings around the ball
    c = scale(c, 0.94 + 0.06 * Math.sin(Math.acos(z) * 38))
    const spec = Math.pow(clamp01(x * L.x + y * L.y + z * L.z), 70)
    return add(c, scale([1, 0.97, 0.95], spec * 1.1))
  },
}

const cache = new Map<string, THREE.Texture>()

export function matcap(look: Look, dark: boolean, size = 256) {
  // only the metals change with the sky
  const key = `${look}@${size}${look === 'chrome' || look === 'bronze' ? (dark ? ':dark' : ':light') : ''}`
  const known = cache.get(key)
  if (known) return known
  SKY = dark ? SKIES.dark : SKIES.light
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(size, size)
  const shade = SHADERS[look]
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      // a little past the ball's edge, so its rim colour reaches the texture's edge
      const x = ((i + 0.5) / size) * 2 - 1
      const y = 1 - ((j + 0.5) / size) * 2
      const rr = Math.min(x * x + y * y, 0.999)
      const k = rr > 0.999 ? 1 / Math.sqrt(x * x + y * y) : 1
      const nx = x * k
      const ny = y * k
      const nz = Math.sqrt(1 - Math.min(nx * nx + ny * ny, 0.999))
      const [r, g, b] = shade(nx, ny, nz)
      const o = (j * size + i) * 4
      img.data[o] = clamp01(r) * 255
      img.data[o + 1] = clamp01(g) * 255
      img.data[o + 2] = clamp01(b) * 255
      img.data[o + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  cache.set(key, texture)
  return texture
}
