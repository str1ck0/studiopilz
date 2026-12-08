'use client'

import { useOverlayOpen } from '@/lib/overlay'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Html, useGLTF } from '@react-three/drei'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useTheme } from 'next-themes'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
// the home page's mushroom model
const MODEL_URL = '/models/glass_pilz_v2.glb'
import type { Project } from '@/types'
import type { StudioInfo } from './ForestExperience'
import { urlForImage } from '@/sanity/lib/image'
import { ForestAudio, noteFor, type Hum, type Projector as ProjectorSound } from './audio'
import { matcap } from './matcaps'
import {
  CAVE_END,
  CAVE_START,
  caveWall,
  distanceToTrail,
  growHyphae,
  groundHeight,
  littleMushrooms,
  networkEdges,
  neighboursOf,
  projectMushrooms,
  seeded,
  trail,
  trailPoint,
  treeSpots,
  LAKE,
  viewWeight,
  walkMap,
  type MushroomSpot,
  type Look,
} from './world'

// ---------------------------------------------------------------- palettes

/** just below the ground: warm sandy loam by day, dark rich soil by night */
const PALETTES = {
  light: {
    fog: '#d8c6a8',
    ground: '#a98a64',
    groundDark: '#8a6c4b',
    trail: '#c9ad86',
    rock: '#b89872',
    rockDark: '#8c6c4c',
    loam: '#9f7a55',
    root: '#efe0c4',
    spill: 0.35,
    plinth: '#ddd2bf',
    hemiSky: '#fff4e2',
    hemiGround: '#76664f',
    hemi: 1.3,
    sun: '#fff1dc',
    sunIntensity: 0.45,
    thread: '#b2492c',
    veins: 0.55,
    beam: '#fff1d6',
    beamStrength: 0.5,
    fireflies: '#8f734f',
    fireflyOpacity: 0.45,
  },
  dark: {
    fog: '#100a06',
    ground: '#3b271a',
    groundDark: '#22160d',
    trail: '#5a3f2b',
    rock: '#4d3322',
    rockDark: '#1f140c',
    loam: '#3a2416',
    root: '#a8865f',
    spill: 0.28,
    plinth: '#5c4c40',
    hemiSky: '#8c6c5c',
    hemiGround: '#21160f',
    hemi: 1.35,
    sun: '#ffb38a',
    sunIntensity: 0.35,
    thread: '#e0663f',
    veins: 1,
    beam: '#ffd9a8',
    beamStrength: 1,
    fireflies: '#ffd9a0',
    fireflyOpacity: 1,
  },
}
type Palette = (typeof PALETTES)['light']

// TRY: the same walk above ground, in a forest at dusk (?setting=forest, local preview only)
const FOREST: Record<'light' | 'dark', Partial<Palette> & { skyTop: string; trunk: string; trunkDark: string; moss: string; grassBase: string; grassTip: string; water: string; leaves: string[]; flowers: string[]; wings: string[]; day: boolean }> = {
  light: {
    // golden late-afternoon haze
    fog: '#f0dcb8',
    skyTop: '#f6e8cf',
    ground: '#93905a',
    groundDark: '#7a7644',
    trail: '#cdb48a',
    hemiSky: '#fff3dc',
    hemiGround: '#7d6a45',
    hemi: 1.35,
    sun: '#ffd9a6',
    sunIntensity: 0.9,
    trunk: '#8a7258',
    trunkDark: '#6b5641',
    moss: '#8d8a5a',
    grassBase: '#5f6234',
    grassTip: '#c2bf7a',
    water: '#a9c4bf',
    leaves: ['#a3ab76', '#b8b47c', '#8f9a66', '#c4ad6c'],
    // colours no mushroom wears: white daisies, cornflower, violet, buttercup, magenta
    flowers: ['#ffffff', '#7d93e6', '#a77ad8', '#f5cd2f', '#de5fa9'],
    wings: ['#f3e3c3', '#e9a36a', '#c8d6e8', '#f6d27a'],
    day: true,
  },
  dark: {
    // a warm, deep night rather than black
    fog: '#241a14',
    skyTop: '#16121a',
    ground: '#282b18',
    groundDark: '#1c1e10',
    trail: '#4d3b27',
    hemiSky: '#8a7a92',
    hemiGround: '#1a130c',
    hemi: 1.2,
    sun: '#ffb38a',
    sunIntensity: 0.35,
    trunk: '#3a2d22',
    trunkDark: '#2a2018',
    moss: '#3a3a22',
    grassBase: '#15170c',
    grassTip: '#3d4224',
    water: '#2a3340',
    leaves: ['#2a3020', '#333524', '#262b1c', '#3a3322'],
    flowers: ['#d8d6e4', '#5c6db0', '#7d5ea8', '#c4a838', '#a84a84'],
    wings: ['#e8dcc8', '#d8cdb8'],
    day: false,
  },
}
type ForestLook = (typeof FOREST)['light']

/** the sky at dusk: the fog's colour at the horizon, deepening overhead */
function Sky({ look }: { look: ForestLook }) {
  const geometry = useMemo(() => {
    const g = new THREE.SphereGeometry(120, 24, 16)
    const pos = g.attributes.position
    const col = new Float32Array(pos.count * 3)
    const low = new THREE.Color(look.fog)
    const high = new THREE.Color(look.skyTop)
    const c = new THREE.Color()
    for (let i = 0; i < pos.count; i++) {
      const h = THREE.MathUtils.clamp(pos.getY(i) / 120, 0, 1)
      c.copy(low).lerp(high, Math.pow(h, 0.6))
      col.set([c.r, c.g, c.b], i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    return g
  }, [look])
  useEffect(() => () => geometry.dispose(), [geometry])
  const ref = useRef<THREE.Mesh>(null)
  // it travels with you, always the same distance away
  useFrame(({ camera }) => ref.current?.position.copy(camera.position))
  return (
    <mesh ref={ref} geometry={geometry} renderOrder={-10} frustumCulled={false}>
      <meshBasicMaterial vertexColors side={THREE.BackSide} fog={false} depthWrite={false} />
    </mesh>
  )
}

/**
 * Tall, slender trunks of every thickness, leaning a little, rising out of sight into the haze:
 * a forest felt rather than counted, kept back from the path so the sculptures stay the thing.
 * Moss gathers along the path's edges. Each is drawn in one go.
 */
function Trees({ look, small, spots }: { look: ForestLook; small: boolean; spots: MushroomSpot[] }) {
  const trees = useMemo(() => {
    const r = seeded(17)
    return treeSpots(small ? 150 : 280, spots.map((s) => s.position))
      // back from the path: the near ones are what the eye lands on
      .filter((t) => distanceToTrail(t.x, t.z) > 4.5 + r() * 2 && distanceToRiver(t.x, t.z) > 2.6)
      .map((t) => ({
        ...t,
        radius: 0.14 + Math.pow(r(), 2.2) * 0.55,
        height: 14 + r() * 10,
        leanX: (r() - 0.5) * 0.09,
        leanZ: (r() - 0.5) * 0.09,
        shade: r(),
      }))
  }, [small, spots])
  const moss = useMemo(() => {
    const r = seeded(29)
    const out: { x: number; z: number; s: number; flat: number; rot: number; shade: number }[] = []
    let tries = 0
    while (out.length < (small ? 140 : 260) && tries++ < 6000) {
      const p = trailPoint(r())
      const side = r() < 0.5 ? -1 : 1
      const x = p.x + side * (1.6 + r() * 5)
      const z = p.z + (r() - 0.5) * 3
      if (distanceToTrail(x, z) < 1.4) continue
      if (spots.some((sp) => Math.hypot(sp.position.x - x, sp.position.z - z) < 1.8)) continue
      out.push({ x, z, s: 0.25 + r() * 0.7, flat: 0.25 + r() * 0.25, rot: r() * 6.28, shade: r() })
    }
    return out
  }, [small, spots])
  const parts = useMemo(() => {
    // one unit tall, standing on the origin
    const trunk = new THREE.CylinderGeometry(0.8, 1, 1, small ? 7 : 10, 1, true).translate(0, 0.5, 0)
    // smooth, rounded shapes (an icosahedron's flat facets read as sharp)
    const mound = new THREE.SphereGeometry(1, 12, 8)
    const leaf = new THREE.SphereGeometry(1, small ? 7 : 12, small ? 5 : 8)
    // a branch: one unit long along +y, tapering
    const branch = new THREE.CylinderGeometry(0.5, 1, 1, 5, 1, true).translate(0, 0.5, 0)
    return { trunk, mound, leaf, branch }
  }, [small])
  useEffect(() => () => Object.values(parts).forEach((g) => g.dispose()), [parts])
  const trunkRef = useRef<THREE.InstancedMesh>(null)
  const mossRef = useRef<THREE.InstancedMesh>(null)
  const leafRef = useRef<THREE.InstancedMesh>(null)
  const branchRef = useRef<THREE.InstancedMesh>(null)
  // each crown: a few clusters off the trunk, each on its branch, each cluster billowing out of
  // many smaller soft blobs, lighter on top where the light falls
  const { blobs, branches } = useMemo(() => {
    const r = seeded(41)
    const blobs: { x: number; y: number; z: number; sx: number; sy: number; sz: number; c: number; lift: number }[] = []
    const branches: { from: THREE.Vector3; to: THREE.Vector3; w: number }[] = []
    for (const t of trees) {
      const base = groundHeight(t.x, t.z)
      const n = 2 + Math.floor(r() * 2)
      for (let k = 0; k < n; k++) {
        const h = t.height * (0.5 + r() * 0.45)
        const a = r() * Math.PI * 2
        const reach = 0.8 + r() * 2
        const at = new THREE.Vector3(t.x + t.leanX * h, base + h, t.z + t.leanZ * h)
        const centre = new THREE.Vector3(at.x + Math.cos(a) * reach, at.y + 0.4 + r() * 0.8, at.z + Math.sin(a) * reach)
        branches.push({ from: at.clone().setY(at.y - 0.9), to: centre, w: Math.max(0.05, t.radius * 0.35) })
        const size = 1.1 + r() * 1.4
        const c = Math.floor(r() * 4)
        const m = small ? 5 : 7
        for (let j = 0; j < m; j++) {
          // spread round the cluster's middle, flatter underneath
          const u = r() * Math.PI * 2
          const v = (r() - 0.35) * 1.1
          const d = size * (0.35 + r() * 0.55)
          const b = size * (0.45 + r() * 0.35)
          blobs.push({
            x: centre.x + Math.cos(u) * d,
            y: centre.y + v * size * 0.6,
            z: centre.z + Math.sin(u) * d,
            sx: b * (1 + r() * 0.25),
            sy: b * (0.75 + r() * 0.2),
            sz: b * (1 + r() * 0.25),
            c: r() < 0.75 ? c : Math.floor(r() * 4),
            lift: THREE.MathUtils.clamp(0.5 + v, 0, 1),
          })
        }
      }
    }
    return { blobs, branches }
  }, [trees, small])
  useEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const c = new THREE.Color()
    const dark = new THREE.Color(look.trunkDark)
    trees.forEach((t, i) => {
      q.setFromEuler(e.set(t.leanX, t.rotation, t.leanZ))
      m.compose(new THREE.Vector3(t.x, groundHeight(t.x, t.z) - 0.2, t.z), q, new THREE.Vector3(t.radius, t.height, t.radius))
      trunkRef.current?.setMatrixAt(i, m)
      trunkRef.current?.setColorAt(i, c.set(look.trunk).lerp(dark, t.shade))
    })
    moss.forEach((p, i) => {
      q.setFromEuler(e.set(0, p.rot, 0))
      m.compose(new THREE.Vector3(p.x, groundHeight(p.x, p.z) - p.s * 0.1, p.z), q, new THREE.Vector3(p.s * 1.4, p.s * p.flat, p.s))
      mossRef.current?.setMatrixAt(i, m)
      mossRef.current?.setColorAt(i, c.set(look.moss).offsetHSL(0, 0, (p.shade - 0.5) * 0.08))
    })
    const light = new THREE.Color(look.day ? '#f4e6b8' : '#4a4a36')
    blobs.forEach((k, i) => {
      q.setFromEuler(e.set(0, i * 1.7, 0))
      m.compose(new THREE.Vector3(k.x, k.y, k.z), q, new THREE.Vector3(k.sx, k.sy, k.sz))
      leafRef.current?.setMatrixAt(i, m)
      leafRef.current?.setColorAt(i, c.set(look.leaves[k.c % look.leaves.length]).lerp(light, k.lift * 0.22))
    })
    const up = new THREE.Vector3(0, 1, 0)
    const dir = new THREE.Vector3()
    branches.forEach((b, i) => {
      dir.subVectors(b.to, b.from)
      const len = dir.length()
      q.setFromUnitVectors(up, dir.normalize())
      m.compose(b.from, q, new THREE.Vector3(b.w, len, b.w))
      branchRef.current?.setMatrixAt(i, m)
      branchRef.current?.setColorAt(i, c.set(look.trunk))
    })
    for (const ref of [trunkRef, mossRef, leafRef, branchRef]) {
      if (!ref.current) continue
      ref.current.instanceMatrix.needsUpdate = true
      if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true
    }
  }, [trees, moss, blobs, branches, look])
  return (
    <>
      <instancedMesh ref={trunkRef} args={[parts.trunk, undefined, trees.length]} frustumCulled={false}>
        <meshLambertMaterial />
      </instancedMesh>
      <instancedMesh ref={mossRef} args={[parts.mound, undefined, moss.length]} frustumCulled={false}>
        <meshLambertMaterial />
      </instancedMesh>
      <instancedMesh ref={branchRef} args={[parts.branch, undefined, branches.length]} frustumCulled={false}>
        <meshLambertMaterial />
      </instancedMesh>
      <instancedMesh ref={leafRef} args={[parts.leaf, undefined, blobs.length]} frustumCulled={false}>
        <meshLambertMaterial />
      </instancedMesh>
    </>
  )
}

// ---------------------------------------------------------------- TRY: river, flowers, insects

/** a stream winding beside the path, a few steps off, feeding the pond */
const RIVER = new THREE.CatmullRomCurve3(
  [[9, 12], [10, -4], [6, -18], [7.5, -30], [12, -40], [14, -50], [9.5, -62], [4.5, -74], [7.5, -86], [10.5, -98], [12, -114]].map(
    ([x, z]) => new THREE.Vector3(x, 0, z)
  ),
  false,
  'centripetal'
)
const RIVER_SAMPLES = RIVER.getSpacedPoints(240)
const RIVER_HALF = 1.3
function distanceToRiver(x: number, z: number) {
  let best = Infinity
  for (const p of RIVER_SAMPLES) best = Math.min(best, (p.x - x) ** 2 + (p.z - z) ** 2)
  return Math.sqrt(best)
}

function River({ look, motion }: { look: ForestLook; motion: boolean }) {
  const geometry = useMemo(() => {
    const N = RIVER_SAMPLES.length
    const pos = new Float32Array(N * 2 * 3)
    const uv = new Float32Array(N * 2 * 2)
    const index: number[] = []
    const t = new THREE.Vector3()
    let along = 0
    for (let i = 0; i < N; i++) {
      const p = RIVER_SAMPLES[i]
      RIVER.getTangentAt(i / (N - 1), t)
      if (i > 0) along += p.distanceTo(RIVER_SAMPLES[i - 1])
      // a little wider and narrower as it goes
      const w = RIVER_HALF * (0.8 + 0.35 * Math.sin(i * 0.11))
      for (let side = 0; side < 2; side++) {
        const sx = p.x + -t.z * w * (side ? 1 : -1)
        const sz = p.z + t.x * w * (side ? 1 : -1)
        pos.set([sx, groundHeight(sx, sz) + 0.06, sz], (i * 2 + side) * 3)
        uv.set([side, along / 6], (i * 2 + side) * 2)
      }
      if (i < N - 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    g.setIndex(index)
    return g
  }, [])
  // soft ripples drifting downstream, bright where the light catches them
  const texture = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 64
    c.height = 256
    const x = c.getContext('2d')!
    x.fillStyle = '#ffffff'
    x.fillRect(0, 0, 64, 256)
    const r = seeded(7)
    for (let k = 0; k < 70; k++) {
      x.fillStyle = `rgba(255,255,255,${0.2 + r() * 0.5})`
      x.globalCompositeOperation = 'source-over'
      x.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.0)' : `rgba(0,0,0,${0.05 + r() * 0.08})`
      x.beginPath()
      x.ellipse(8 + r() * 48, r() * 256, 2 + r() * 10, 0.8 + r() * 1.6, 0, 0, Math.PI * 2)
      x.fill()
    }
    for (let k = 0; k < 40; k++) {
      x.fillStyle = `rgba(255,255,255,${0.5 + r() * 0.5})`
      x.beginPath()
      x.ellipse(8 + r() * 48, r() * 256, 1 + r() * 6, 0.5 + r(), 0, 0, Math.PI * 2)
      x.fill()
    }
    const tex = new THREE.CanvasTexture(c)
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    return tex
  }, [])
  useEffect(
    () => () => {
      geometry.dispose()
      texture.dispose()
    },
    [geometry, texture]
  )
  const material = useRef<THREE.MeshBasicMaterial>(null)
  useFrame((_, delta) => {
    if (motion && material.current?.map) material.current.map.offset.y -= delta * 0.12
  })
  return (
    <mesh geometry={geometry}>
      <meshBasicMaterial ref={material} map={texture} color={look.water} transparent opacity={0.92} />
    </mesh>
  )
}

type FlowerKind = 'anemone' | 'primrose' | 'bell' | 'foxglove' | 'forget'

/**
 * Only what grows on a forest floor. Each kind: its share, its colours (none a mushroom wears),
 * its voice and lowest note, how tall it grows, and whether it turns its face to you
 */
const FLOWER_KINDS: Record<FlowerKind, { share: number; colours: string[]; voice: Look; note: number; tall: number; faces: boolean; heart?: string; seed: number }> = {
  anemone: { share: 0.28, colours: ['#ffffff', '#f6e6ef', '#e9e2f6'], voice: 'porcelain', note: 7, tall: 0.8, faces: true, heart: '#f0c23a', seed: 53 },
  primrose: { share: 0.2, colours: ['#f3e39a', '#f7eec4', '#efd77a'], voice: 'pearl', note: 5, tall: 0.55, faces: true, heart: '#e3922a', seed: 61 },
  bell: { share: 0.2, colours: ['#6f86e0', '#9c74d6', '#5c74d8'], voice: 'bronze', note: 3, tall: 1.2, faces: false, seed: 67 },
  foxglove: { share: 0.14, colours: ['#c45a9e', '#d98bc2', '#a8479a'], voice: 'amber', note: 2, tall: 2.4, faces: false, seed: 71 },
  forget: { share: 0.18, colours: ['#8fb7f0', '#a6c4f4', '#7aa6ea'], voice: 'shell', note: 9, tall: 0.7, faces: false, seed: 79 },
}

/**
 * Grass all over the forest floor: tufts of thin blades, darker at the foot, lighter at the tip,
 * thickest by the path where you see it close, swaying in the breeze. All one draw.
 */
function Grass({ look, small, spots, motion }: { look: ForestLook; small: boolean; spots: MushroomSpot[]; motion: boolean }) {
  const tufts = useMemo(() => {
    const r = seeded(97)
    const out: { x: number; z: number; h: number; w: number; rot: number; shade: number }[] = []
    const want = small ? 3200 : 7500
    let tries = 0
    while (out.length < want && tries++ < want * 4) {
      let x: number
      let z: number
      if (r() < 0.75) {
        // by the path, where you see it close
        const p = trailPoint(r())
        const side = r() < 0.5 ? -1 : 1
        x = p.x + side * (0.9 + Math.pow(r(), 1.6) * 14)
        z = p.z + (r() - 0.5) * 3
      } else {
        x = (r() - 0.5) * 84
        z = 14 - r() * 128
      }
      if (distanceToTrail(x, z) < 0.85) continue
      if (distanceToRiver(x, z) < RIVER_HALF + 0.05) continue
      if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r) continue
      if (spots.some((sp) => Math.hypot(sp.position.x - x, sp.position.z - z) < 1.5)) continue
      out.push({ x, z, h: 0.16 + r() * 0.32, w: 0.8 + r() * 0.6, rot: r() * 6.28, shade: r() })
    }
    return out
  }, [small, spots])
  const geometry = useMemo(() => {
    // one tuft: a few blades, each a thin tapering triangle, leaning out a little
    const r = seeded(5)
    const pos: number[] = []
    const t: number[] = []
    const blades = small ? 5 : 7
    for (let k = 0; k < blades; k++) {
      const a = r() * Math.PI * 2
      const off = r() * 0.08
      const bx = Math.cos(a) * off
      const bz = Math.sin(a) * off
      const lean = 0.15 + r() * 0.35
      const tx = bx + Math.cos(a) * lean * 0.5
      const tz = bz + Math.sin(a) * lean * 0.5
      const h = 0.7 + r() * 0.3
      const w = 0.018 + r() * 0.012
      const px = -Math.sin(a) * w
      const pz = Math.cos(a) * w
      pos.push(bx - px, 0, bz - pz, bx + px, 0, bz + pz, tx, h, tz)
      t.push(0, 0, 1)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    const base = new THREE.Color(look.grassBase)
    const tip = new THREE.Color(look.grassTip)
    const col: number[] = []
    for (const v of t) {
      const c = base.clone().lerp(tip, v)
      col.push(c.r, c.g, c.b)
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    g.computeVertexNormals()
    return g
  }, [look, small])
  useEffect(() => () => geometry.dispose(), [geometry])
  const ref = useRef<THREE.InstancedMesh>(null)
  useEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const c = new THREE.Color()
    const up = new THREE.Vector3(0, 1, 0)
    tufts.forEach((t, i) => {
      q.setFromAxisAngle(up, t.rot)
      m.compose(new THREE.Vector3(t.x, groundHeight(t.x, t.z) - 0.02, t.z), q, new THREE.Vector3(t.w, t.h, t.w))
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, c.setScalar(0.85 + t.shade * 0.3))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [tufts])
  // the breeze: each tuft's tips sway, a wave passing across the meadow
  const time = useRef({ value: 0 })
  const onBeforeCompile = useMemo(
    () => (shader: THREE.WebGLProgramParametersWithUniforms) => {
      shader.uniforms.uTime = time.current
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float wave = sin(uTime * 1.5 + (instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.22));
          transformed.x += wave * 0.12 * position.y;
          transformed.z += wave * 0.07 * position.y;`
        )
    },
    []
  )
  useFrame(({ clock }) => {
    if (motion) time.current.value = clock.elapsedTime
  })
  return (
    <instancedMesh ref={ref} args={[geometry, undefined, tufts.length]} frustumCulled={false}>
      <meshLambertMaterial vertexColors side={THREE.DoubleSide} onBeforeCompile={onBeforeCompile} />
    </instancedMesh>
  )
}

/** a bell's shape, turned on a lathe: closed at the top, flaring to a rim, hanging open-side down */
function bellGeometry(round = 14) {
  const profile = [
    [0.0, 0.0],
    [0.28, -0.04],
    [0.42, -0.25],
    [0.46, -0.55],
    [0.56, -0.8],
    [0.7, -0.88],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  return new THREE.LatheGeometry(profile, round)
}

/** meadow flowers of one kind, along the path and the riverbanks, each part drawn in one go */
function Flowers({
  kind,
  look,
  small,
  spots,
  audio,
  panOf,
  motion,
}: {
  kind: FlowerKind
  look: ForestLook
  small: boolean
  spots: MushroomSpot[]
  audio: ForestAudio
  panOf: (p: THREE.Vector3) => number
  motion: boolean
}) {
  const sort = FLOWER_KINDS[kind]
  const colours = useMemo(() => sort.colours.map((c) => (look.day ? c : '#' + new THREE.Color(c).multiplyScalar(0.62).getHexString())), [sort, look])
  const flowers = useMemo(() => {
    const r = seeded(sort.seed)
    const out: { x: number; z: number; face: number; h: number; s: number; c: number }[] = []
    let tries = 0
    const want = Math.round((small ? 300 : 600) * sort.share)
    while (out.length < want && tries++ < want * 20) {
      // in little drifts: a centre, then a few around it
      const byRiver = r() < 0.4
      const p = byRiver ? RIVER.getPointAt(r()) : trailPoint(r())
      const side = r() < 0.5 ? -1 : 1
      const cx = p.x + side * (byRiver ? RIVER_HALF + 0.4 + r() * 1.5 : 1.4 + r() * 4)
      const cz = p.z + (r() - 0.5) * 2
      const c = Math.floor(r() * colours.length)
      for (let k = 0; k < 4 + r() * 6; k++) {
        const x = cx + (r() - 0.5) * 1.4
        const z = cz + (r() - 0.5) * 1.4
        if (distanceToTrail(x, z) < 1.1 || distanceToRiver(x, z) < RIVER_HALF + 0.15) continue
        if (spots.some((sp) => Math.hypot(sp.position.x - x, sp.position.z - z) < 1.6)) continue
        // turned to face the path (or the water), so you see the flower's face, not its edge
        const face = Math.atan2(p.x - x, p.z - z) + (r() - 0.5) * 0.8
        out.push({ x, z, face, h: (0.18 + r() * 0.3) * sort.tall, s: 0.05 + r() * 0.05, c: r() < 0.8 ? c : Math.floor(r() * colours.length) })
      }
    }
    return out
  }, [small, spots, colours, sort])
  const parts = useMemo(
    () => ({
      stem: new THREE.CylinderGeometry(0.008, 0.012, 1, 4).translate(0, 0.5, 0),
      head:
        kind === 'anemone'
          ? // six pointed-oval petals round a golden middle: a wood anemone's star
            mergeGeometries(
              Array.from({ length: 6 }, (_, k) =>
                new THREE.CircleGeometry(1, 12)
                  .scale(0.28, 0.5, 1)
                  .translate(0, 0.58, 0)
                  .rotateX(-Math.PI / 2 + 0.2)
                  .rotateY((k / 6) * Math.PI * 2)
              )
            )!
          : kind === 'primrose'
            ? // five broad, rounded petals, flat open
              mergeGeometries(
                Array.from({ length: 5 }, (_, k) =>
                  new THREE.CircleGeometry(1, 14)
                    .scale(0.44, 0.48, 1)
                    .translate(0, 0.5, 0)
                    .rotateX(-Math.PI / 2 + 0.12)
                    .rotateY((k / 5) * Math.PI * 2)
                )
              )!
            : kind === 'bell'
              ? // two or three bells hanging from an arching tip
                mergeGeometries([
                  bellGeometry(small ? 8 : 14).translate(0.55, -0.1, 0),
                  bellGeometry(small ? 8 : 14).scale(0.8, 0.8, 0.8).translate(-0.15, -0.55, 0.35),
                  bellGeometry(small ? 8 : 14).scale(0.65, 0.65, 0.65).translate(0.1, -1.0, -0.3),
                ])!
              : kind === 'foxglove'
                ? // bells all down one side of a tall stem, nodding outward, smaller toward the top
                  mergeGeometries(
                    Array.from({ length: 8 }, (_, k): THREE.BufferGeometry =>
                      bellGeometry(small ? 8 : 14)
                        .scale(0.55 - k * 0.04, 0.8 - k * 0.05, 0.55 - k * 0.04)
                        .rotateZ(-1.15)
                        .rotateY((k % 3) * 0.5 - 0.5)
                        .translate(0.12, -2.6 + k * 0.36, 0)
                    ).concat([new THREE.SphereGeometry(0.1, 8, 6).translate(0, 0.35, 0)])
                  )!
                : // forget-me-nots: a little cluster of tiny five-petalled flowers
                  mergeGeometries(
                    Array.from({ length: 7 }, (_, j) => {
                      const a = j * 2.4
                      const d = j === 0 ? 0 : 0.45
                      return mergeGeometries(
                        Array.from({ length: 5 }, (_, k) =>
                          new THREE.CircleGeometry(1, 8)
                            .scale(0.13, 0.13, 1)
                            .translate(0, 0.12, 0)
                            .rotateX(-Math.PI / 2 + 0.3)
                            .rotateY((k / 5) * Math.PI * 2)
                        )
                      )!.translate(Math.cos(a) * d, -d * 0.3, Math.sin(a) * d)
                    })
                  )!,
      heart: new THREE.SphereGeometry(1, 10, 6).scale(0.2, 0.12, 0.2),
      // a leaf partway up the stem: one unit long, reaching out along +y
      leaf: new THREE.CircleGeometry(1, 10).scale(0.32, 0.5, 1).translate(0, 0.5, 0),
    }),
    [kind, small]
  )
  // what a tap finds: a box hugging the flower as drawn (its bells too, wherever they hang),
  // a touch more generous than the petals for a fingertip, and nothing out in the air
  const hit = useMemo(() => {
    parts.head.computeBoundingBox()
    const box = parts.head.boundingBox!
    const size = box.getSize(new THREE.Vector3()).multiplyScalar(1.15)
    const mid = box.getCenter(new THREE.Vector3())
    return new THREE.BoxGeometry(Math.max(size.x, 0.4), Math.max(size.y, 0.4), Math.max(size.z, 0.4)).translate(mid.x, mid.y, mid.z)
  }, [parts])
  useEffect(() => () => Object.values(parts).forEach((g) => g.dispose()), [parts])
  useEffect(() => () => hit.dispose(), [hit])
  const stemRef = useRef<THREE.InstancedMesh>(null)
  const headRef = useRef<THREE.InstancedMesh>(null)
  const hitRef = useRef<THREE.InstancedMesh>(null)
  const heartRef = useRef<THREE.InstancedMesh>(null)
  const leafRef = useRef<THREE.InstancedMesh>(null)
  // flowers springing after a tap: index → when
  const bouncing = useRef(new Map<number, number>())
  const clock = useThree((st) => st.clock)
  const tmp = useMemo(
    () => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), s: new THREE.Vector3() }),
    []
  )
  /** one flower, standing still or mid-bounce (k: how far through the spring, signed) */
  const place = (i: number, k: number, lean: number) => {
    const f = flowers[i]
    const { m, q, q2, e, p, s } = tmp
    const y = groundHeight(f.x, f.z)
    const h = f.h * (1 + 0.3 * k)
    const yaw = i * 2.39
    q.setFromEuler(e.set(lean, 0, lean * 0.6))
    m.compose(p.set(f.x, y, f.z), q, s.set(1, h, 1))
    stemRef.current?.setMatrixAt(i, m)
    // the leaf, a third of the way up, reaching out to one side
    q2.setFromEuler(e.set(lean, yaw, 0.95, 'YXZ'))
    m.compose(p.set(f.x, y + h * 0.3, f.z), q2, s.setScalar(h * 0.4))
    leafRef.current?.setMatrixAt(i, m)
    p.set(f.x + Math.sin(lean * 0.6) * h * -1, y + h * Math.cos(lean), f.z + Math.sin(lean) * h)
    // a daisy tips its face toward where it's turned; the others stand up, the bells hang
    q2.setFromEuler(e.set((sort.faces ? 0.95 : 0) + lean, f.face, lean * 0.6, 'YXZ'))
    const size = f.s * (kind === 'anemone' ? 1.5 : kind === 'primrose' ? 1.3 : kind === 'foxglove' ? 1.2 : 1.5) * (1 + 0.35 * Math.abs(k))
    m.compose(p, q2, s.setScalar(size))
    headRef.current?.setMatrixAt(i, m)
    heartRef.current?.setMatrixAt(i, m)
    hitRef.current?.setMatrixAt(i, m)
  }
  useEffect(() => {
    const c = new THREE.Color()
    flowers.forEach((f, i) => {
      place(i, 0, 0)
      headRef.current?.setColorAt(i, c.set(colours[f.c]))
      if (sort.heart) heartRef.current?.setColorAt(i, c.set(sort.heart).multiplyScalar(look.day ? 1 : 0.65))
    })
    for (const ref of [stemRef, headRef, heartRef, leafRef, hitRef]) {
      if (!ref.current) continue
      ref.current.instanceMatrix.needsUpdate = true
      if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flowers, colours])
  useFrame(({ clock }) => {
    if (!bouncing.current.size) return
    const now = clock.elapsedTime
    bouncing.current.forEach((at, i) => {
      const t = now - at
      if (t > 1.4 || !motion) {
        place(i, 0, 0)
        bouncing.current.delete(i)
      } else {
        const k = Math.exp(-3.2 * t) * Math.sin(t * 19)
        place(i, k, Math.exp(-2.5 * t) * Math.sin(t * 11 + 1) * 0.35)
      }
    })
    for (const ref of [stemRef, headRef, heartRef, leafRef, hitRef]) if (ref.current) ref.current.instanceMatrix.needsUpdate = true
  })
  const tap = (e: ThreeEvent<MouseEvent>) => {
    const i = e.instanceId
    if (i === undefined) return
    e.stopPropagation()
    audio.wake()
    const f = flowers[i]
    // each kind its own voice, its pitch by colour: a drift of one colour sings the same note
    audio.play(sort.voice, noteFor(sort.note + ((f.c * 2) % 7)), { pan: panOf(new THREE.Vector3(f.x, 0, f.z)), gain: 0.35 })
    bouncing.current.set(i, clock.elapsedTime)
  }
  return (
    <>
      <instancedMesh ref={stemRef} args={[parts.stem, undefined, flowers.length]} frustumCulled={false}>
        <meshLambertMaterial color={look.moss} />
      </instancedMesh>
      <instancedMesh ref={leafRef} args={[parts.leaf, undefined, flowers.length]} frustumCulled={false}>
        <meshLambertMaterial color={look.moss} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={hitRef} args={[hit, undefined, flowers.length]} frustumCulled={false} onClick={tap} onUpdate={wholeForest}>
        <meshBasicMaterial colorWrite={false} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={headRef} args={[parts.head, undefined, flowers.length]} frustumCulled={false}>
        {sort.faces || kind === 'forget' ? (
          <meshBasicMaterial side={THREE.DoubleSide} toneMapped={false} />
        ) : (
          // the rounder kinds take a little light, so they read as shapes
          <meshLambertMaterial side={THREE.DoubleSide} />
        )}
      </instancedMesh>
      {sort.heart && (
        <instancedMesh ref={heartRef} args={[parts.heart, undefined, flowers.length]} frustumCulled={false}>
          <meshLambertMaterial />
        </instancedMesh>
      )}
    </>
  )
}

/**
 * Butterflies fluttering about by day (pale moths at night), and bees buzzing from flower to
 * flower: a few dozen tiny shapes, moved each frame.
 */
function Insects({
  look,
  small,
  motion,
  audio,
  panOf,
}: {
  look: ForestLook
  small: boolean
  motion: boolean
  audio: ForestAudio
  panOf: (p: THREE.Vector3) => number
}) {
  const flyers = useMemo(() => {
    const r = seeded(77)
    const n = look.day ? (small ? 16 : 28) : small ? 8 : 14
    return Array.from({ length: n }, () => {
      const p = trailPoint(r())
      const side = r() < 0.5 ? -1 : 1
      return {
        cx: p.x + side * (1 + r() * 4),
        cz: p.z + (r() - 0.5) * 4,
        rx: 0.8 + r() * 2.2,
        rz: 0.8 + r() * 2.2,
        a: 0.25 + r() * 0.35,
        b: 0.2 + r() * 0.3,
        ph: r() * 100,
        h: 0.5 + r() * 1.3,
        flap: (look.day ? 9 : 6) + r() * 5,
        size: (look.day ? 0.09 : 0.07) + r() * 0.05,
        c: Math.floor(r() * look.wings.length),
      }
    })
  }, [look, small])
  const bees = useMemo(() => {
    if (!look.day) return []
    const r = seeded(88)
    return Array.from({ length: small ? 18 : 34 }, () => {
      const p = trailPoint(r())
      const side = r() < 0.5 ? -1 : 1
      return { cx: p.x + side * (1.5 + r() * 3), cz: p.z + (r() - 0.5) * 3, ph: r() * 100, sp: 1.5 + r() * 1.5, h: 0.3 + r() * 0.5 }
    })
  }, [look, small])
  const parts = useMemo(() => {
    // one wing, reaching out along +x from the body
    // one wing, reaching out along +x from the body: a rounded forewing and a smaller hindwing
    const wing = mergeGeometries([
      new THREE.CircleGeometry(1, 16).scale(0.6, 0.42, 1).translate(0.58, 0.22, 0).rotateX(-Math.PI / 2),
      new THREE.CircleGeometry(1, 14).scale(0.42, 0.34, 1).translate(0.42, -0.3, 0).rotateX(-Math.PI / 2),
    ])!
    // a bee: a plump body in yellow and black bands, a dark head
    const bee = new THREE.SphereGeometry(1, 14, 10).scale(0.6, 0.62, 1)
    {
      const pos = bee.attributes.position
      const col = new Float32Array(pos.count * 3)
      const gold = new THREE.Color('#f0b638')
      const black = new THREE.Color('#2a1f14')
      for (let v = 0; v < pos.count; v++) {
        const z = pos.getZ(v)
        const c = z > 0.62 ? black : Math.sin((z + 1) * Math.PI * 2.2) > 0.2 ? black : gold
        col.set([c.r, c.g, c.b], v * 3)
      }
      bee.setAttribute('color', new THREE.BufferAttribute(col, 3))
      bee.scale(0.026, 0.026, 0.042)
    }
    // its wings: small, see-through, beating fast
    const beeWing = new THREE.CircleGeometry(1, 12).scale(0.9, 0.45, 1).translate(0.85, 0, 0).rotateX(-Math.PI / 2)
    // an invisible target that travels with each butterfly: they're small and never still
    const hit = new THREE.IcosahedronGeometry(1, 0)
    return { wing, bee, beeWing, hit }
  }, [])
  useEffect(() => () => Object.values(parts).forEach((g) => g.dispose()), [parts])
  const left = useRef<THREE.InstancedMesh>(null)
  const right = useRef<THREE.InstancedMesh>(null)
  const beeRef = useRef<THREE.InstancedMesh>(null)
  const beeLeft = useRef<THREE.InstancedMesh>(null)
  const beeRight = useRef<THREE.InstancedMesh>(null)
  // butterflies startled by a tap: index → when
  const startled = useRef(new Map<number, number>())
  const clock = useThree((st) => st.clock)
  // where each one is now (for the sound's direction)
  const where = useMemo(() => flyers.map(() => new THREE.Vector3()), [flyers])
  const tmp = useMemo(
    () => ({ m: new THREE.Matrix4(), w: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), s: new THREE.Vector3(), one: new THREE.Vector3(1, 1, 1) }),
    []
  )
  useEffect(() => {
    const c = new THREE.Color()
    flyers.forEach((f, i) => {
      c.set(look.wings[f.c])
      left.current?.setColorAt(i, c)
      right.current?.setColorAt(i, c)
    })
    for (const ref of [left, right]) if (ref.current?.instanceColor) ref.current.instanceColor.needsUpdate = true
  }, [flyers, look])
  useFrame(({ clock, camera }) => {
    const t = motion ? clock.elapsedTime : 0
    const { m, w, q, e, p, s, one } = tmp
    flyers.forEach((f, i) => {
      // startled: off up and away, flapping hard, then drifting back down
      const since = startled.current.has(i) ? clock.elapsedTime - startled.current.get(i)! : 99
      if (since > 4) startled.current.delete(i)
      const fright = since < 4 ? Math.sin(Math.min(since / 4, 1) * Math.PI) : 0
      const u = t * f.a + f.ph + fright * 1.5
      const reach = 1 + fright * 1.2
      p.set(f.cx + Math.sin(u) * f.rx * reach, 0, f.cz + Math.cos(u * 1.3 * (f.b / f.a)) * f.rz * reach)
      // only the ones near you need moving: the rest are lost in the haze anyway
      const near = Math.abs(p.z - camera.position.z) < 30
      p.y = groundHeight(p.x, p.z) + f.h + Math.sin(u * 3.1) * 0.25 + fright * 2.2
      where[i].copy(p)
      const dx = Math.cos(u) * f.rx
      const dz = -Math.sin(u * 1.3 * (f.b / f.a)) * f.rz
      const flap = motion && near ? Math.sin(t * f.flap * (1 + fright * 1.5) + f.ph) * 0.9 + 0.2 : 0.4
      s.setScalar(f.size)
      for (const [ref, dir] of [[left, -1], [right, 1]] as const) {
        q.setFromEuler(e.set(0, Math.atan2(dx, dz) + Math.PI / 2, 0))
        m.compose(p, q, s)
        w.makeRotationZ(flap * dir).multiply(new THREE.Matrix4().makeScale(dir, 1, 1))
        m.multiply(w)
        ref.current?.setMatrixAt(i, m)
      }
    })
    bees.forEach((b, i) => {
      const u = t * b.sp + b.ph
      p.set(b.cx + Math.sin(u) * 0.6 + Math.sin(u * 7.3) * 0.05, 0, b.cz + Math.sin(u * 1.7) * 0.5 + Math.cos(u * 6.1) * 0.05)
      p.y = groundHeight(p.x, p.z) + b.h + Math.sin(u * 2.3) * 0.12
      // facing the way it's going
      q.setFromEuler(e.set(0, Math.atan2(Math.cos(u), Math.cos(u * 1.7) * 0.85), 0))
      m.compose(p, q, one)
      beeRef.current?.setMatrixAt(i, m)
      const beat = motion ? Math.sin(t * 60 + b.ph) * 0.6 + 0.5 : 0.5
      for (const [ref, dir] of [[beeLeft, -1], [beeRight, 1]] as const) {
        m.compose(p.setY(p.y + 0.02), q, s.setScalar(0.035))
        w.makeRotationZ(beat * dir).multiply(new THREE.Matrix4().makeScale(dir, 1, 1))
        m.multiply(w)
        ref.current?.setMatrixAt(i, m)
        p.setY(p.y - 0.02)
      }
    })
    for (const ref of [left, right, beeRef, beeLeft, beeRight]) if (ref.current) ref.current.instanceMatrix.needsUpdate = true
  })
  const tap = (e: ThreeEvent<MouseEvent>) => {
    const i = e.instanceId
    if (i === undefined) return
    e.stopPropagation()
    audio.wake()
    // a quick, airy flutter: two high notes, close together
    const pan = panOf(where[i])
    const n = 9 + (i % 5)
    audio.play('opal', noteFor(n), { pan, gain: 0.28 })
    audio.play('opal', noteFor(n + 2), { pan, gain: 0.22, delay: 0.09 })
    if (motion) startled.current.set(i, clock.elapsedTime)
  }
  return (
    <>
      <instancedMesh ref={left} args={[parts.wing, undefined, flyers.length]} frustumCulled={false} onClick={tap} onUpdate={wholeForest}>
        <meshBasicMaterial side={THREE.DoubleSide} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={right} args={[parts.wing, undefined, flyers.length]} frustumCulled={false} onClick={tap} onUpdate={wholeForest}>
        <meshBasicMaterial side={THREE.DoubleSide} toneMapped={false} />
      </instancedMesh>
      {bees.length > 0 && (
        <>
          <instancedMesh ref={beeRef} args={[parts.bee, undefined, bees.length]} frustumCulled={false}>
            <meshLambertMaterial vertexColors />
          </instancedMesh>
          <instancedMesh ref={beeLeft} args={[parts.beeWing, undefined, bees.length]} frustumCulled={false}>
            <meshBasicMaterial color="#ffffff" transparent opacity={0.55} side={THREE.DoubleSide} depthWrite={false} />
          </instancedMesh>
          <instancedMesh ref={beeRight} args={[parts.beeWing, undefined, bees.length]} frustumCulled={false}>
            <meshBasicMaterial color="#ffffff" transparent opacity={0.55} side={THREE.DoubleSide} depthWrite={false} />
          </instancedMesh>
        </>
      )}
    </>
  )
}

/**
 * Taps are only checked against things inside this: worked out once, before anything was
 * placed, it covered just the middle of the forest (and nothing that moves): so make it all of it.
 */
const FOREST_BOUNDS = new THREE.Sphere(new THREE.Vector3(0, 0, -50), 200)
function wholeForest(mesh: THREE.InstancedMesh) {
  mesh.boundingSphere = FOREST_BOUNDS
}

/** the lake, still, holding the sky's colour */
function Lake({ look }: { look: ForestLook }) {
  return (
    <mesh position={[LAKE.x, LAKE.level + 0.02, LAKE.z]} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[LAKE.r, 40]} />
      <meshBasicMaterial color={look.water} />
    </mesh>
  )
}

const FOG_NEAR = 7
const FOG_FAR = 44
// how fast a tap travels through the network (units per second)
const PULSE_SPEED = 7
const MAX_PULSES = 6

// ---------------------------------------------------------------- the mushroom model

/** the home page's mushroom, as one geometry standing on the origin, one unit tall */
function useMushroomGeometry() {
  const { scene } = useGLTF(MODEL_URL)
  return useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    scene.updateMatrixWorld(true)
    scene.traverse((child) => {
      const mesh = child as THREE.Mesh
      if (mesh.isMesh) {
        const g = mesh.geometry.clone()
        g.applyMatrix4(mesh.matrixWorld)
        for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name)
        parts.push(g)
      }
    })
    const merged = mergeGeometries(parts) ?? parts[0]
    merged.computeBoundingBox()
    const box = merged.boundingBox!
    const c = box.getCenter(new THREE.Vector3())
    const k = 1 / (box.max.y - box.min.y)
    merged.translate(-c.x, -box.min.y, -c.z)
    merged.scale(k, k, k)
    merged.computeVertexNormals()
    return merged
  }, [scene])
}

// ---------------------------------------------------------------- the floor

function Ground({ palette, small }: { palette: Palette; small: boolean }) {
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(130, 160, small ? 70 : 100, small ? 90 : 130)
    g.rotateX(-Math.PI / 2)
    g.translate(0, 0, -45)
    const pos = g.attributes.position
    const colors = new Float32Array(pos.count * 3)
    const ground = new THREE.Color(palette.ground)
    const dark = new THREE.Color(palette.groundDark)
    const path = new THREE.Color(palette.trail)
    const c = new THREE.Color()
    const r = seeded(5)
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      pos.setY(i, groundHeight(x, z))
      // earth in patches, the trail worn lighter
      c.copy(ground).lerp(dark, 0.5 + 0.5 * Math.sin(x * 0.31 + z * 0.17) * Math.cos(z * 0.23 - x * 0.11))
      c.multiplyScalar(0.94 + r() * 0.12)
      const d = distanceToTrail(x, z)
      c.lerp(path, 1 - THREE.MathUtils.smoothstep(d, 0.5, 1.5))
      colors.set([c.r, c.g, c.b], i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    g.computeVertexNormals()
    return g
  }, [palette, small])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh geometry={geometry}>
      <meshLambertMaterial vertexColors />
    </mesh>
  )
}

// ---------------------------------------------------------------- the cave


/** the earth all round: a hollow just below the ground, wider by each sculpture and at the end */
function Cave({ palette, small, spots }: { palette: Palette; small: boolean; spots: MushroomSpot[] }) {
  const geometry = useMemo(() => {
    const N = small ? 220 : 340
    const M = small ? 26 : 38
    const rock = new THREE.Color(palette.rock)
    const dark = new THREE.Color(palette.rockDark)
    const loam = new THREE.Color(palette.loam)
    const spill = new THREE.Color(palette.beam)
    const c = new THREE.Color()
    const pos = new Float32Array((N + 1) * (M + 1) * 3)
    const col = new Float32Array((N + 1) * (M + 1) * 3)
    const v = new THREE.Vector3()
    for (let i = 0; i <= N; i++) {
      const u = CAVE_START + ((CAVE_END - CAVE_START) * i) / N
      for (let j = 0; j <= M; j++) {
        // from below the floor on one side, over the top, to below the floor on the other
        const a = -0.45 + ((Math.PI + 0.9) * j) / M
        caveWall(u, a, spots, 1, v)
        const k = (i * (M + 1) + j) * 3
        pos.set([v.x, v.y, v.z], k)
        // layers of earth, wavering a little, flecked with small stones, darker overhead
        // (the light is painted in, so the soil needs no lighting worked out)
        const layer = 0.5 + 0.5 * Math.sin(v.y * 5.2 + Math.sin(u * 47) * 0.9 + Math.sin(u * 13 + a) * 0.5)
        const fleck = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453
        const stone = fleck - Math.floor(fleck)
        c.copy(rock).lerp(loam, layer * 0.65)
        c.lerp(dark, 0.1 + 0.3 * THREE.MathUtils.smoothstep(Math.sin(a), 0.3, 1))
        if (stone > 0.93) c.lerp(dark, 0.35)
        else if (stone < 0.05) c.offsetHSL(0, -0.05, 0.08)
        // the light falling on each sculpture spills onto the rock around it
        let lit = 0
        for (const s of spots) {
          const d = Math.hypot(v.x - s.position.x, v.y - s.position.y - 1, v.z - s.position.z)
          lit += Math.exp(-((d / 3.6) ** 2))
        }
        c.lerp(spill, Math.min(lit, 1) * palette.spill)
        col.set([c.r, c.g, c.b], k)
      }
    }
    const index: number[] = []
    for (let i = 0; i < N; i++)
      for (let j = 0; j < M; j++) {
        const a = i * (M + 1) + j
        const b = a + M + 1
        index.push(a, b, a + 1, b, b + 1, a + 1)
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.setIndex(index)
    g.computeVertexNormals()
    return g
  }, [palette, small, spots])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh geometry={geometry}>
      <meshBasicMaterial vertexColors side={THREE.DoubleSide} />
    </mesh>
  )
}

/** roots hanging through the ceiling from the ground just above: pale, a little tangled */
function Roots({ palette, small, spots }: { palette: Palette; small: boolean; spots: MushroomSpot[] }) {
  const geometry = useMemo(() => {
    const r = seeded(91)
    const pos: number[] = []
    const a0 = new THREE.Vector3()
    const strand = (from: THREE.Vector3, len: number, depth: number) => {
      let prev = from.clone()
      const steps = 7
      const sway = r() * 100
      for (let st = 1; st <= steps; st++) {
        const q = prev.clone()
        q.y -= len / steps
        q.x += Math.sin(sway + st * 1.3) * 0.05 + (r() - 0.5) * 0.05
        q.z += Math.cos(sway + st * 1.1) * 0.05 + (r() - 0.5) * 0.05
        pos.push(prev.x, prev.y, prev.z, q.x, q.y, q.z)
        // now and then a finer root branches off
        if (depth < 1 && st > 1 && st < steps - 1 && r() < 0.25) strand(q, len * (0.3 + r() * 0.3), depth + 1)
        prev = q
      }
    }
    const n = small ? 90 : 170
    for (let k = 0; k < n; k++) {
      const u = CAVE_START + 0.04 + r() * (CAVE_END - CAVE_START - 0.08)
      const a = Math.PI / 2 + (r() - 0.5) * 1.6
      caveWall(u, a, spots, 0.99, a0)
      // short over the path, so they never hang in your face; longer off to the sides
      strand(a0, (0.25 + r() * 0.9) * (0.6 + Math.abs(a - Math.PI / 2)), 0)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    return g
  }, [small, spots])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <lineSegments geometry={geometry} frustumCulled={false}>
      <lineBasicMaterial color={palette.root} transparent opacity={0.8} />
    </lineSegments>
  )
}

/** the mycelium, as on the home page: fine wandering threads, glowing nodes, signals running */
function Hyphae({ small, spots, dark, floorOnly = false }: { small: boolean; spots: MushroomSpot[]; dark: boolean; floorOnly?: boolean }) {
  const network = useMemo(() => {
    const n = growHyphae(spots, small)
    if (!floorOnly) return n
    // in the open there are no walls: only the threads along the ground stay
    const low = (a: Float32Array, i: number) => a[i * 3 + 1] - groundHeight(a[i * 3], a[i * 3 + 2]) < 0.3
    const keep: number[] = []
    for (let v = 0; v < n.positions.length / 3; v += 2) if (low(n.positions, v) && low(n.positions, v + 1)) keep.push(v, v + 1)
    const pick = (a: Float32Array, size: number, idx: number[]) => {
      const out = new Float32Array(idx.length * size)
      idx.forEach((v, k) => out.set(a.subarray(v * size, v * size + size), k * size))
      return out
    }
    const nodes: number[] = []
    for (let v = 0; v < n.nodePositions.length / 3; v++) if (low(n.nodePositions, v)) nodes.push(v)
    return {
      ...n,
      positions: pick(n.positions, 3, keep),
      births: pick(n.births, 1, keep),
      depths: pick(n.depths, 1, keep),
      nodePositions: pick(n.nodePositions, 3, nodes),
      nodeBirths: pick(n.nodeBirths, 1, nodes),
      nodeDepths: pick(n.nodeDepths, 1, nodes),
    }
  }, [spots, small, floorOnly])
  const lines = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(network.positions, 3))
    g.setAttribute('aBirth', new THREE.BufferAttribute(network.births, 1))
    g.setAttribute('aDepth', new THREE.BufferAttribute(network.depths, 1))
    return g
  }, [network])
  const points = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(network.nodePositions, 3))
    g.setAttribute('aBirth', new THREE.BufferAttribute(network.nodeBirths, 1))
    g.setAttribute('aDepth', new THREE.BufferAttribute(network.nodeDepths, 1))
    return g
  }, [network])
  useEffect(
    () => () => {
      lines.dispose()
      points.dispose()
    },
    [lines, points]
  )
  const gl = useThree((st) => st.gl)
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uColor: { value: new THREE.Color() },
      uHot: { value: new THREE.Color() },
      uOpacity: { value: 0.35 },
      uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
      uSize: { value: 7 },
    }),
    [gl]
  )
  // (the lines and the nodes share one set of uniforms: set through the lines' material)
  const material = useRef<THREE.ShaderMaterial>(null)
  useFrame((st) => {
    const u = material.current?.uniforms
    if (!u) return
    u.uTime.value = st.clock.elapsedTime
    // the home page's colours: cream threads with warm signals by night, dark ones by day
    u.uColor.value.set(dark ? '#f2e7d5' : '#2a1d14')
    u.uHot.value.set(dark ? '#ffb36b' : '#9a4a12')
    u.uOpacity.value = dark ? 0.3 : 0.4
  })
  const shared = /* glsl */ `
    uniform float uTime; uniform vec3 uColor; uniform vec3 uHot; uniform float uOpacity;
    varying float vBirth; varying float vDepth; varying float vFog;
    vec2 shade() {
      // signals pulsing outward along the network, as at home
      float sig = pow(0.5 + 0.5 * sin(vBirth * 55.0 - uTime * 1.8), 28.0);
      sig += pow(0.5 + 0.5 * sin(vBirth * 23.0 - uTime * 0.9 + 1.7), 40.0) * 0.7;
      float heat = clamp(sig * 0.8, 0.0, 1.0);
      float base = uOpacity * mix(1.0, 0.35, vDepth);
      return vec2(clamp(base + heat * 0.9, 0.0, 1.0) * (1.0 - vFog), heat);
    }
  `
  const vertexHead = /* glsl */ `
    attribute float aBirth; attribute float aDepth;
    varying float vBirth; varying float vDepth; varying float vFog;
  `
  const fogOf = `float vDepthZ = -mv.z; vFog = smoothstep(${FOG_NEAR.toFixed(1)}, ${FOG_FAR.toFixed(1)}, vDepthZ);`
  const blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending
  return (
    <>
      <lineSegments geometry={lines} frustumCulled={false}>
        <shaderMaterial
          ref={material}
          key={`l-${blending}`}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          blending={blending}
          vertexShader={`${vertexHead}
            void main() {
              vBirth = aBirth; vDepth = aDepth;
              vec4 mv = modelViewMatrix * vec4(position, 1.0);
              ${fogOf}
              gl_Position = projectionMatrix * mv;
            }`}
          fragmentShader={`${shared}
            void main() { vec2 s = shade(); gl_FragColor = vec4(mix(uColor, uHot, s.y), s.x); }`}
        />
      </lineSegments>
      <points geometry={points} frustumCulled={false}>
        <shaderMaterial
          key={`p-${blending}`}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          blending={blending}
          vertexShader={`${vertexHead}
            uniform float uPixelRatio; uniform float uSize;
            void main() {
              vBirth = aBirth; vDepth = aDepth;
              vec4 mv = modelViewMatrix * vec4(position, 1.0);
              ${fogOf}
              gl_PointSize = uSize * uPixelRatio * (1.0 - aDepth * 0.5) * (8.0 / -mv.z);
              gl_Position = projectionMatrix * mv;
            }`}
          fragmentShader={`${shared}
            void main() {
              vec2 s = shade();
              float d = length(gl_PointCoord - 0.5);
              float disk = smoothstep(0.5, 0.0, d);
              disk *= disk;
              gl_FragColor = vec4(mix(uColor, uHot, s.y), disk * (0.15 + s.y * 0.85) * s.x);
            }`}
        />
      </points>
    </>
  )
}

/** a stone plinth under each sculpture, and a soft shaft of light falling on it from above */
function Plinths({ palette, spots }: { palette: Palette; spots: MushroomSpot[] }) {
  const shaft = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.12, 1, 1, 24, 1, true)
    g.translate(0, -0.5, 0)
    return g
  }, [])
  useEffect(() => () => shaft.dispose(), [shaft])
  const uniforms = useMemo(() => ({ uColor: { value: new THREE.Color() }, uStrength: { value: 1 } }), [])
  useEffect(() => {
    uniforms.uColor.value.set(palette.beam)
  }, [palette, uniforms])
  const material = useRef<THREE.ShaderMaterial>(null)
  useFrame(() => {
    if (material.current) material.current.uniforms.uStrength.value = palette.beamStrength
  })
  return (
    <>
      {spots.map((s, i) => {
        const r = s.height * 0.5
        const top = s.position.y
        const ceiling = top + 4.2
        return (
          <group key={i}>
            <mesh position={[s.position.x, top - 0.3, s.position.z]}>
              <cylinderGeometry args={[r, r * 1.04, 0.6, 32]} />
              <meshLambertMaterial color={palette.plinth} />
            </mesh>
            <mesh geometry={shaft} position={[s.position.x, ceiling, s.position.z]} scale={[r * 1.15, ceiling - top, r * 1.15]} renderOrder={2}>
              <shaderMaterial
                ref={i === 0 ? material : undefined}
                uniforms={uniforms}
                transparent
                depthWrite={false}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
                vertexShader={`varying float vY; void main(){ vY = -position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`}
                fragmentShader={`
                  uniform vec3 uColor; uniform float uStrength; varying float vY;
                  void main(){
                    // faint up in the dark, gathering toward the plinth
                    float a = 0.05 + 0.1 * vY * vY;
                    gl_FragColor = vec4(uColor * a * uStrength, 1.0);
                  }`}
              />
            </mesh>
          </group>
        )
      })}
    </>
  )
}

// ---------------------------------------------------------------- the network

const threadVertex = /* glsl */ `
  attribute float aT;
  attribute float aLen;
  attribute float aA;
  attribute float aB;
  attribute float aW;
  varying float vDist0;
  varying float vA;
  varying float vB;
  varying float vT;
  varying float vLen;
  varying float vW;
  varying float vDepth;
  void main() {
    vA = aA; vB = aB; vT = aT; vLen = aLen; vW = aW;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`

const threadFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uBase;
  uniform float uSrc[${MAX_PULSES}];
  uniform float uStart[${MAX_PULSES}];
  varying float vA;
  varying float vB;
  varying float vT;
  varying float vLen;
  varying float vW;
  varying float vDepth;
  void main() {
    float glow = uBase;
    for (int k = 0; k < ${MAX_PULSES}; k++) {
      float age = uTime - uStart[k];
      if (age < 0.0 || age > 6.0) continue;
      float d = -1.0;
      if (abs(vA - uSrc[k]) < 0.5) d = vT * vLen;
      else if (abs(vB - uSrc[k]) < 0.5) d = (1.0 - vT) * vLen;
      if (d < 0.0) continue;
      float front = age * ${PULSE_SPEED.toFixed(1)};
      float band = exp(-pow((d - front) / 0.9, 2.0));
      // a fading trail behind the front
      float wake = step(d, front) * exp(-(front - d) * 0.35) * 0.35;
      glow += (band * 1.6 + wake) * (1.0 - smoothstep(3.0, 6.0, age));
    }
    float fade = 1.0 - smoothstep(${(FOG_NEAR + 4).toFixed(1)}, ${(FOG_FAR - 4).toFixed(1)}, vDepth);
    gl_FragColor = vec4(uColor * glow, 1.0) * vW * fade;
  }
`

function threadGeometry(spots: MushroomSpot[], edges: [number, number][]) {
  const r = seeded(13)
  const pos: number[] = []
  const t: number[] = []
  const len: number[] = []
  const A: number[] = []
  const B: number[] = []
  const W: number[] = []
  const lift = 0.05
  const seg = (p: THREE.Vector3, q: THREE.Vector3, t0: number, t1: number, L: number, a: number, b: number, w: number) => {
    pos.push(p.x, p.y, p.z, q.x, q.y, q.z)
    t.push(t0, t1)
    len.push(L, L)
    A.push(a, a)
    B.push(b, b)
    W.push(w, w)
  }
  const onGround = (x: number, z: number) => new THREE.Vector3(x, groundHeight(x, z) + lift, z)

  for (const [a, b] of edges) {
    const pa = spots[a].position
    const pb = spots[b].position
    const L = Math.hypot(pb.x - pa.x, pb.z - pa.z)
    const n = Math.max(16, Math.round(L * 2))
    const nx = -(pb.z - pa.z) / L
    const nz = (pb.x - pa.x) / L
    const amp = Math.min(1.6, L * 0.07)
    const ph = r() * 6.28
    const k = 2 + r() * 2
    const at = (u: number) => {
      const off = Math.sin(u * Math.PI * k + ph) * amp * Math.sin(u * Math.PI)
      const x = pa.x + (pb.x - pa.x) * u + nx * off
      const z = pa.z + (pb.z - pa.z) * u + nz * off
      return onGround(x, z)
    }
    let prev = at(0)
    for (let i = 1; i <= n; i++) {
      const u = i / n
      const p = at(u)
      seg(prev, p, (i - 1) / n, u, L, a, b, 1)
      // now and then a branch strays off and fades out
      if (r() < 0.12) {
        const dir = r() < 0.5 ? 1 : -1
        let bp = p
        const bl = 0.8 + r() * 1.6
        for (let j = 1; j <= 5; j++) {
          const s = (j / 5) * bl
          const q = onGround(p.x + nx * dir * s + (r() - 0.5) * 0.3, p.z + nz * dir * s + (r() - 0.5) * 0.3)
          seg(bp, q, u, u, L, a, b, 0.55 * (1 - j / 6))
          bp = q
        }
      }
      prev = p
    }
  }
  // roots spreading out from every mushroom: a tap ripples out along them first
  spots.forEach((s, i) => {
    for (let k = 0; k < 7; k++) {
      const ang = (k / 7) * Math.PI * 2 + r()
      const L = 1.4 + r() * 2
      let prev = onGround(s.position.x, s.position.z)
      for (let j = 1; j <= 7; j++) {
        const u = j / 7
        const bend = Math.sin(u * 3 + k) * 0.4
        const q = onGround(s.position.x + Math.cos(ang + bend) * L * u, s.position.z + Math.sin(ang + bend) * L * u)
        seg(prev, q, (j - 1) / 7, u, L, i, -10, 0.7 * (1 - u * 0.6))
        prev = q
      }
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aT', new THREE.Float32BufferAttribute(t, 1))
  g.setAttribute('aLen', new THREE.Float32BufferAttribute(len, 1))
  g.setAttribute('aA', new THREE.Float32BufferAttribute(A, 1))
  g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 1))
  g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 1))
  return g
}

type Pulses = { src: number[]; start: number[]; next: number }

function Network({
  spots,
  edges,
  pulses,
  palette,
}: {
  spots: MushroomSpot[]
  edges: [number, number][]
  pulses: RefObject<Pulses>
  palette: Palette
}) {
  const geometry = useMemo(() => threadGeometry(spots, edges), [spots, edges])
  useEffect(() => () => geometry.dispose(), [geometry])
  const uniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color() },
      uTime: { value: 0 },
      uBase: { value: 0.22 },
      uSrc: { value: new Array(MAX_PULSES).fill(-99) },
      uStart: { value: new Array(MAX_PULSES).fill(-99) },
    }),
    []
  )
  useEffect(() => {
    uniforms.uColor.value.set(palette.thread)
  }, [palette, uniforms])
  const material = useRef<THREE.ShaderMaterial>(null)
  useFrame((s) => {
    const u = material.current?.uniforms
    if (!u) return
    u.uTime.value = s.clock.elapsedTime
    u.uSrc.value = pulses.current.src
    u.uStart.value = pulses.current.start
  })
  return (
    <lineSegments geometry={geometry} frustumCulled={false}>
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        vertexShader={threadVertex}
        fragmentShader={threadFragment}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </lineSegments>
  )
}

// ---------------------------------------------------------------- fireflies and spores

function Fireflies({ palette, small }: { palette: Palette; small: boolean }) {
  const count = small ? 110 : 220
  const geometry = useMemo(() => {
    const r = seeded(21)
    const pos = new Float32Array(count * 3)
    const seed = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const p = trail.getPointAt(r())
      // dust hanging in the air of the cave
      const x = p.x + (r() - 0.5) * 7
      const z = p.z + (r() - 0.5) * 7
      pos.set([x, groundHeight(x, z) + 0.3 + r() * 3, z], i * 3)
      seed[i] = r() * 100
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    return g
  }, [count])
  useEffect(() => () => geometry.dispose(), [geometry])
  const gl = useThree((s) => s.gl)
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uColor: { value: new THREE.Color() },
      uOpacity: { value: 1 },
      uPixel: { value: gl.getPixelRatio() },
    }),
    [gl]
  )
  const material = useRef<THREE.ShaderMaterial>(null)
  useEffect(() => {
    const u = material.current?.uniforms
    if (!u) return
    u.uColor.value.set(palette.fireflies)
    u.uOpacity.value = palette.fireflyOpacity
  }, [palette])
  useFrame((s) => {
    if (material.current) material.current.uniforms.uTime.value = s.clock.elapsedTime
  })
  return (
    <points geometry={geometry} frustumCulled={false}>
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={palette.fireflyOpacity < 1 ? THREE.NormalBlending : THREE.AdditiveBlending}
        vertexShader={`
          uniform float uTime; uniform float uPixel;
          attribute float aSeed;
          varying float vA;
          void main(){
            vec3 p = position;
            p.x += sin(uTime * 0.4 + aSeed) * 0.6;
            p.y += sin(uTime * 0.6 + aSeed * 1.7) * 0.35;
            p.z += cos(uTime * 0.35 + aSeed * 0.8) * 0.6;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            vA = (0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (0.8 + fract(aSeed) * 1.5) + aSeed), 3.0))
               * (1.0 - smoothstep(${FOG_FAR - 18}.0, ${FOG_FAR}.0, -mv.z));
            gl_PointSize = 14.0 * uPixel / -mv.z * 4.0;
            gl_Position = projectionMatrix * mv;
          }`}
        fragmentShader={`
          uniform vec3 uColor; uniform float uOpacity;
          varying float vA;
          void main(){
            float d = length(gl_PointCoord - 0.5);
            float a = smoothstep(0.5, 0.0, d);
            gl_FragColor = vec4(uColor, a * a * vA * uOpacity);
          }`}
      />
    </points>
  )
}

const SPORES = 260

/** little puffs of spores when a mushroom is tapped */
function useSpores() {
  return useMemo(() => {
    const pos = new Float32Array(SPORES * 3).fill(-999)
    const vel = new Float32Array(SPORES * 3)
    const life = new Float32Array(SPORES)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const cursor = { next: 0 }
    return {
      geometry: g,
      puff(at: THREE.Vector3, size: number, n = 36) {
        for (let k = 0; k < n; k++) {
          const i = cursor.next
          cursor.next = (cursor.next + 1) % SPORES
          const a = Math.random() * Math.PI * 2
          const s = (0.4 + Math.random() * 0.9) * size
          pos.set([at.x + Math.cos(a) * 0.3 * size, at.y, at.z + Math.sin(a) * 0.3 * size], i * 3)
          vel.set([Math.cos(a) * s, 0.6 + Math.random() * 1.2, Math.sin(a) * s], i * 3)
          life[i] = 1.4 + Math.random() * 0.8
        }
      },
      step(dt: number) {
        let any = false
        for (let i = 0; i < SPORES; i++) {
          if (life[i] <= 0) continue
          any = true
          life[i] -= dt
          if (life[i] <= 0) {
            pos[i * 3 + 1] = -999
            continue
          }
          vel[i * 3] *= 1 - dt * 1.4
          vel[i * 3 + 1] = vel[i * 3 + 1] * (1 - dt * 1.4) - dt * 0.25
          vel[i * 3 + 2] *= 1 - dt * 1.4
          pos[i * 3] += vel[i * 3] * dt
          pos[i * 3 + 1] += vel[i * 3 + 1] * dt
          pos[i * 3 + 2] += vel[i * 3 + 2] * dt
        }
        if (any) g.attributes.position.needsUpdate = true
      },
    }
  }, [])
}

// ---------------------------------------------------------------- the mushrooms

type Life = {
  squash: number
  vel: number
  glow: number
  /** pulled sideways (b) and stretched (s), with their speeds and where the hand wants them */
  b: number
  vb: number
  s: number
  vs: number
  tb: number
  ts: number
  held: boolean
}

/** a mushroom's springiness and glow, made when first needed */
function lifeOf(lives: RefObject<Life[]>, i: number) {
  return (lives.current[i] ??= { squash: 0, vel: 0, glow: 0, b: 0, vb: 0, s: 0, vs: 0, tb: 0, ts: 0, held: false })
}

/** how far a mushroom can be pulled: sideways (in its heights) and stretched */
const MAX_PULL = 0.6
const MIN_STRETCH = -0.35
const MAX_STRETCH = 0.6

// the model bent and stretched like the home page's mushroom: the base stays put, the cap
// swings furthest, and it thins as it stretches
const BEND_VERTEX = /* glsl */ `#include <begin_vertex>
  float bendK = clamp(position.y, 0.0, 1.0);
  bendK *= bendK;
  transformed.xz *= inversesqrt(max(uStretch, 0.3));
  transformed.y *= uStretch;
  transformed.xz += uBend * bendK;
  transformed.y -= dot(uBend, uBend) * 0.35 * bendK;`

// where the projector's picture lands: worked out in the world, so the picture stays put
// while the mushroom wobbles under it, as with real projection mapping
const PROJECT_VERTEX = /* glsl */ `#include <project_vertex>
  vec4 projWorld = modelMatrix * vec4(transformed, 1.0);
  vProj = uProjM * projWorld;
  vFacing = dot(normalize(mat3(modelMatrix) * objectNormal), normalize(uProjPos - projWorld.xyz));`

const PROJECT_FRAGMENT = /* glsl */ `
  if (uProjAmount > 0.001 && vProj.w > 0.0) {
    vec2 puv = vProj.xy / vProj.w * 0.5 + 0.5;
    float frame = smoothstep(0.0, 0.03, puv.x) * smoothstep(1.0, 0.97, puv.x)
                * smoothstep(0.0, 0.03, puv.y) * smoothstep(1.0, 0.97, puv.y);
    // the picture fills the beam (cropped, never squashed), so it covers the whole mushroom
    vec3 picture = texture2D(uProjMap, clamp(0.5 + (puv - 0.5) * uProjScale, 0.0, 1.0)).rgb;
    float lit = frame * smoothstep(0.0, 0.3, vFacing) * uProjAmount;
    // the light lands on the surface: what was there dims, the picture glows over it
    outgoingLight = mix(outgoingLight, outgoingLight * 0.12 + picture * 1.35, lit);
  }
  #include <opaque_fragment>`

/** what the projector is showing, and where from: shared with the mushroom it lands on */
type Projection = { i: number; amount: number; matrix: THREE.Matrix4; from: THREE.Vector3; map: THREE.Texture | null; scale: THREE.Vector2 }

function ProjectMushroom({
  spot,
  geometry,
  dark,
  small,
  lives,
  index,
  hovered,
  title,
  projection,
  onGrab,
  onHover,
}: {
  spot: MushroomSpot
  geometry: THREE.BufferGeometry
  dark: boolean
  small: boolean
  lives: RefObject<Life[]>
  index: number
  hovered: boolean
  title: string
  projection: RefObject<Projection>
  onGrab: (e: ThreeEvent<PointerEvent>) => void
  onHover: (on: boolean) => void
}) {
  const inner = useRef<THREE.Group>(null)
  const material = useRef<THREE.MeshMatcapMaterial>(null)
  const map = useMemo(() => matcap(spot.look, dark, small ? 128 : 256), [spot.look, dark, small])
  const base = spot.tint
  const bend = useRef({
    uniforms: {
      uBend: { value: new THREE.Vector2() },
      uStretch: { value: 1 },
      uProjM: { value: new THREE.Matrix4() },
      uProjPos: { value: new THREE.Vector3() },
      uProjMap: { value: null as THREE.Texture | null },
      uProjAmount: { value: 0 },
      uProjScale: { value: new THREE.Vector2(1, 1) },
    },
    right: new THREE.Vector3(),
    q: new THREE.Quaternion(),
  })
  const onBeforeCompile = (shader: THREE.WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, bend.current.uniforms)
    shader.vertexShader =
      'uniform vec2 uBend;\nuniform float uStretch;\nuniform mat4 uProjM;\nuniform vec3 uProjPos;\nvarying vec4 vProj;\nvarying float vFacing;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', BEND_VERTEX).replace('#include <project_vertex>', PROJECT_VERTEX)
    shader.fragmentShader =
      'uniform sampler2D uProjMap;\nuniform float uProjAmount;\nuniform vec2 uProjScale;\nvarying vec4 vProj;\nvarying float vFacing;\n' +
      shader.fragmentShader.replace('#include <opaque_fragment>', PROJECT_FRAGMENT)
  }

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const life = lifeOf(lives, index)
    // a springy squash after a tap
    life.vel += (-life.squash * 140 - life.vel * 7) * dt
    life.squash += life.vel * dt
    life.glow = Math.max(0, life.glow - dt * (life.held ? 0 : 1.1))
    // pulled: it follows the hand closely; let go, it springs back and wobbles
    const k = life.held ? 140 : 55
    const d = life.held ? 16 : 3.2
    const tb = life.held ? life.tb : 0
    const ts = life.held ? life.ts : 0
    life.vb += (k * (tb - life.b) - d * life.vb) * dt
    life.vs += (k * 1.3 * (ts - life.s) - d * 1.4 * life.vs) * dt
    life.b = THREE.MathUtils.clamp(life.b + life.vb * dt, -MAX_PULL * 1.3, MAX_PULL * 1.3)
    life.s = THREE.MathUtils.clamp(life.s + life.vs * dt, MIN_STRETCH * 1.3, MAX_STRETCH * 1.3)
    const g = inner.current
    if (g) {
      const lift = hovered || life.held ? 1.04 : 1
      g.scale.set(spot.girth * (1 - life.squash * 0.6) * lift, 1 + life.squash, spot.girth * (1 - life.squash * 0.6) * lift)
      // pulled toward the screen's side, whichever way the mushroom happens to face
      const b = bend.current
      g.getWorldQuaternion(b.q).invert()
      b.right.set(1, 0, 0).applyQuaternion(state.camera.quaternion).applyQuaternion(b.q)
      const len = Math.hypot(b.right.x, b.right.z) || 1
      b.uniforms.uBend.value.set((b.right.x / len) * life.b, (b.right.z / len) * life.b)
      b.uniforms.uStretch.value = 1 + life.s
      // the projector's picture, when it's this one it's pointed at
      const p = projection.current
      const on = p.i === index && p.map ? p.amount : 0
      b.uniforms.uProjAmount.value = on
      if (on > 0) {
        b.uniforms.uProjM.value.copy(p.matrix)
        b.uniforms.uProjPos.value.copy(p.from)
        b.uniforms.uProjMap.value = p.map
        b.uniforms.uProjScale.value.copy(p.scale)
      }
    }
    if (material.current) material.current.color.copy(base).multiplyScalar(1 + life.glow * 0.9 + (hovered ? 0.12 : 0))
  })

  return (
    <group position={spot.position} rotation={spot.lean} scale={spot.height}>
      <group ref={inner}>
        {/* taken hold of by touching the sculpture itself: a click beside it stays quiet */}
        <mesh
          geometry={geometry}
          onPointerDown={onGrab}
          onPointerOver={(e) => {
            if (e.pointerType !== 'mouse') return
            e.stopPropagation()
            onHover(true)
          }}
          onPointerOut={() => onHover(false)}
        >
          <meshMatcapMaterial ref={material} matcap={map} color={base} onBeforeCompile={onBeforeCompile} />
        </mesh>
      </group>
      {hovered && (
        <Html position={[0, 1.25, 0]} center style={{ pointerEvents: 'none' }}>
          <span className="whitespace-nowrap rounded-full bg-[var(--background)] px-3 py-1 font-mono text-xs tracking-wide text-foreground shadow">
            {title}
          </span>
        </Html>
      )}
    </group>
  )
}

function LittleMushrooms({
  spots,
  geometry,
  dark,
  small,
  audio,
  motion,
  panOf,
}: {
  spots: MushroomSpot[]
  geometry: THREE.BufferGeometry
  dark: boolean
  small: boolean
  audio: ForestAudio
  motion: boolean
  panOf: (p: THREE.Vector3) => number
}) {
  const little = useMemo(() => littleMushrooms(spots, small ? 30 : 60), [spots, small])
  const groups = useMemo(
    () => (['pearl', 'clay'] as const).map((look) => ({ look, items: little.filter((m) => m.look === look) })),
    [little]
  )
  const refs = [useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null)]
  // a simple can for each, so a tap is cheap to test
  // a touch wider than the mushroom itself: a fingertip can find it, a click beside it doesn't
  // the ones wobbling after a tap
  const wobbling = useRef<{ k: number; i: number; at: number }[]>([])
  const tmp = useRef({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), s: new THREE.Vector3() })

  const place = (k: number, i: number, squash: number) => {
    const it = groups[k].items[i]
    const { m, q, e, s } = tmp.current
    q.setFromEuler(e.set(0, it.rotation, 0))
    s.set(it.scale * (1 - squash * 0.6), it.scale * (1 + squash), it.scale * (1 - squash * 0.6))
    refs[k].current?.setMatrixAt(i, m.compose(it.position, q, s))
  }

  useEffect(() => {
    groups.forEach((group, k) => {
      const mesh = refs[k].current
      if (!mesh) return
      group.items.forEach((_, i) => place(k, i, 0))
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups])

  const clock = useThree((s) => s.clock)
  useFrame(() => {
    if (!wobbling.current.length) return
    const now = clock.elapsedTime
    const touched = new Set<number>()
    wobbling.current = wobbling.current.filter((w) => {
      const t = now - w.at
      const done = t > 1.2
      place(w.k, w.i, done ? 0 : -0.45 * Math.exp(-5 * t) * Math.cos(17 * t))
      touched.add(w.k)
      return !done
    })
    touched.forEach((k) => {
      const mesh = refs[k].current
      if (mesh) mesh.instanceMatrix.needsUpdate = true
    })
  })

  const tap = (k: number) => (e: ThreeEvent<MouseEvent>) => {
    const i = e.instanceId
    if (i === undefined) return
    e.stopPropagation()
    audio.wake()
    const it = groups[k].items[i]
    // a little tune too: higher than the big ones, by where they stand
    audio.pluck(groups[k].look, noteFor(5 + ((i * 3 + k * 2) % 7)), panOf(it.position))
    if (motion) wobbling.current.push({ k, i, at: clock.elapsedTime })
  }

  return (
    <>
      {groups.map((group, k) => (
        <group key={group.look}>
          {/* the tap lands on the mushroom itself: a click beside it stays quiet */}
          <instancedMesh ref={refs[k]} args={[geometry, undefined, group.items.length]} onClick={tap(k)}>
            <meshMatcapMaterial matcap={matcap(group.look, dark, small ? 128 : 256)} color={dark ? '#cfc6bd' : '#ffffff'} />
          </instancedMesh>
        </group>
      ))}
    </>
  )
}

// ---------------------------------------------------------------- markers and spore prints

/** the site's fonts, by the names the page loaded them under */
function fontOf(variable: string, fallback: string) {
  const v = getComputedStyle(document.body).getPropertyValue(variable).trim()
  return v ? `${v}, ${fallback}` : fallback
}

/** a plant label's face: the number, and the project's name, wrapped to fit */
function labelTexture(number: string, title: string, dark: boolean) {
  const W = 512
  const H = 256
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  const draw = () => {
    ctx.fillStyle = dark ? '#d9ccb8' : '#efe6d6'
    ctx.fillRect(0, 0, W, H)
    // a thin inset line, like a printed label
    ctx.strokeStyle = 'rgba(40,30,20,0.35)'
    ctx.lineWidth = 3
    ctx.strokeRect(14, 14, W - 28, H - 28)
    ctx.fillStyle = '#2a2018'
    ctx.font = `44px ${fontOf('--font-share-tech-mono', 'monospace')}`
    ctx.textBaseline = 'top'
    ctx.fillText(number, 40, 38)
    // the name: as big as fits, on up to two lines
    const sans = fontOf('--font-inter', 'sans-serif')
    const words = title.split(/\s+/)
    let size = 64
    let lines: string[] = []
    for (; size >= 30; size -= 4) {
      ctx.font = `600 ${size}px ${sans}`
      lines = []
      let line = ''
      for (const w of words) {
        const next = line ? `${line} ${w}` : w
        if (ctx.measureText(next).width > W - 80 && line) {
          lines.push(line)
          line = w
        } else line = next
      }
      lines.push(line)
      if (lines.length <= 2 && lines.every((l) => ctx.measureText(l).width <= W - 80)) break
    }
    lines.slice(0, 2).forEach((l, k) => ctx.fillText(l, 40, H - 40 - size * 1.05 * (Math.min(lines.length, 2) - k)))
    texture.needsUpdate = true
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  draw()
  // drawn again once the fonts have arrived
  document.fonts?.ready.then(draw)
  return texture
}

/**
 * A little label on a stake beside each project's mushroom, like in a botanical garden:
 * its number and its name. It stands at the trail's edge, facing whoever walks up.
 */
function Marker({ spot, number, title, dark }: { spot: MushroomSpot; number: string; title: string; dark: boolean }) {
  const texture = useMemo(() => labelTexture(number, title, dark), [number, title, dark])
  useEffect(() => () => texture.dispose(), [texture])
  const place = useMemo(() => {
    const p = trailPoint(Math.max(spot.at - 0.006, 0))
    const t = trail.getTangentAt(spot.at)
    // to the mushroom's side of the trail, just past the path's edge
    const side = Math.sign((spot.position.x - p.x) * -t.z + (spot.position.z - p.z) * t.x) || 1
    const x = p.x - t.z * side * 1.35
    const z = p.z + t.x * side * 1.35
    // it faces back down the trail, turned a little toward the middle
    const face = Math.atan2(-t.x + t.z * side * 0.6, -t.z - t.x * side * 0.6)
    return { position: new THREE.Vector3(x, groundHeight(x, z), z), face }
  }, [spot])
  return (
    <group position={place.position} rotation-y={place.face}>
      <mesh position-y={0.36}>
        <boxGeometry args={[0.04, 0.72, 0.04]} />
        <meshLambertMaterial color={dark ? '#4a3a2c' : '#6b5440'} />
      </mesh>
      {/* the label, leaning back to be read from standing height */}
      <group position-y={0.78} rotation-x={-0.5}>
        <mesh position-z={-0.012}>
          <boxGeometry args={[0.84, 0.44, 0.02]} />
          <meshLambertMaterial color={dark ? '#3a2e24' : '#5c4838'} />
        </mesh>
        <mesh>
          <planeGeometry args={[0.8, 0.4]} />
          <meshBasicMaterial map={texture} color={dark ? '#b8ab9c' : '#ffffff'} toneMapped={false} />
        </mesh>
      </group>
    </group>
  )
}

const printVertex = /* glsl */ `
  varying vec2 vUv;
  varying float vDepth;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`

const printFragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uReady;
  uniform float uNear;
  uniform float uGlow;
  uniform float uDark;
  uniform vec3 uFog;
  varying vec2 vUv;
  varying float vDepth;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    vec2 p = vUv - 0.5;
    float r = length(p) * 2.0;
    float ang = atan(p.y, p.x);
    // the gills' print: fine lines fanning out from the stem
    float gills = 0.72 + 0.28 * pow(abs(sin(ang * 70.0 + r * 1.5)), 0.6);
    // dust of spores, thicker toward the middle
    float dust = step(0.82 - 0.25 * (1.0 - r), hash(floor(vUv * 220.0)));
    vec3 img = texture2D(uMap, vUv).rgb;
    vec3 c = img * gills;
    c = mix(c, c * 1.25 + 0.06, dust * 0.5);
    // glowing in the dusk, brighter when it's just been played
    c *= 1.0 + uDark * (0.25 + uGlow * 0.9) + (1.0 - uDark) * uGlow * 0.25;
    float edge = smoothstep(1.0, 0.62, r) * smoothstep(0.06, 0.2, r);
    float a = edge * uReady * (0.3 + 0.5 * uNear + 0.25 * uGlow);
    vec4 col = vec4(c, a);
    col.rgb = mix(col.rgb, uFog, smoothstep(${FOG_NEAR.toFixed(1)}, ${FOG_FAR.toFixed(1)}, vDepth));
    gl_FragColor = col;
    #include <colorspace_fragment>
  }
`

/**
 * A spore print under each project's mushroom: real mushrooms drop a print of their gills
 * on the ground, and these print the project's picture, so the work itself is there in the
 * forest, clearer as you walk up, and glowing when the mushroom is played.
 */
function SporePrint({
  spot,
  image,
  lives,
  index,
  palette,
  dark,
  small,
}: {
  spot: MushroomSpot
  image: Project['mainImage']
  lives: RefObject<Life[]>
  index: number
  palette: Palette
  dark: boolean
  small: boolean
}) {
  const geometry = useMemo(() => {
    // on top of the plinth
    const R = spot.height * 0.5 * 0.97
    const g = new THREE.RingGeometry(0.001, R, 40, 4)
    g.rotateX(-Math.PI / 2)
    g.translate(spot.position.x, spot.position.y + 0.008, spot.position.z)
    return g
  }, [spot])
  useEffect(() => () => geometry.dispose(), [geometry])
  const uniforms = useMemo(
    () => ({
      uMap: { value: null as THREE.Texture | null },
      uReady: { value: 0 },
      uNear: { value: 0 },
      uGlow: { value: 0 },
      uDark: { value: 0 },
      uFog: { value: new THREE.Color() },
    }),
    []
  )
  const ready = useRef(0)
  const material = useRef<THREE.ShaderMaterial>(null)
  // the picture, once it has arrived
  const map = useRef<THREE.Texture | null>(null)
  useEffect(() => {
    uniforms.uFog.value.set(palette.fog)
  }, [palette, uniforms])
  useEffect(() => {
    if (!image) return
    const size = small ? 192 : 320
    const url = urlForImage(image)?.width(size).height(size).fit('crop').url()
    if (!url) return
    let gone = false
    let tex: THREE.Texture | null = null
    new THREE.TextureLoader().load(url, (t) => {
      if (gone) return t.dispose()
      t.colorSpace = THREE.SRGBColorSpace
      tex = t
      map.current = t
      ready.current = 0.001
    })
    return () => {
      gone = true
      tex?.dispose()
      map.current = null
      ready.current = 0
    }
  }, [image, small])
  useFrame(({ camera }, delta) => {
    const u = material.current?.uniforms
    if (!u) return
    u.uMap.value = map.current
    u.uDark.value = dark ? 1 : 0
    // fades in once the picture has arrived
    if (ready.current > 0 && ready.current < 1) ready.current = Math.min(1, ready.current + delta * 0.8)
    u.uReady.value = ready.current
    const d = camera.position.distanceTo(spot.position)
    u.uNear.value = 1 - THREE.MathUtils.smoothstep(d, 5, 14)
    u.uGlow.value = lives.current[index]?.glow ?? 0
  })
  return (
    <mesh geometry={geometry} renderOrder={1}>
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        vertexShader={printVertex}
        fragmentShader={printFragment}
        transparent
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-2}
      />
    </mesh>
  )
}

// ---------------------------------------------------------------- the projector

// the beam's shape, wide enough for the widest cap
const BEAM_ASPECT = 1.25
const aspectOf = (t: THREE.Texture | null) => {
  const img = t?.image as { width?: number; height?: number; videoWidth?: number; videoHeight?: number } | undefined
  const w = img?.videoWidth || img?.width
  const h = img?.videoHeight || img?.height
  return w && h ? w / h : 1
}

const tmpBeam = new THREE.Vector3()
const tmpBeam2 = new THREE.Vector3()

/** points the projection (shared with the mushrooms) at what it's showing now */
const aim = (p: Projection, next: Partial<Projection>) => Object.assign(p, next)

// how long each picture shows, in seconds
const SLIDE_SECONDS = 3.4

/**
 * A little film projector that comes up beside a mushroom when it's played, and projects
 * the project onto it: its film if it has one, or else a slideshow of its pictures. It
 * stands off to one side, so it doesn't block the view, and keeps playing until another
 * mushroom is played.
 */
function Projector({
  spots,
  projects,
  selected,
  projection,
  audio,
  dark,
  small,
  motion,
  panOf,
}: {
  spots: MushroomSpot[]
  projects: Project[]
  selected: number | null
  projection: RefObject<Projection>
  audio: ForestAudio
  dark: boolean
  small: boolean
  motion: boolean
  panOf: (p: THREE.Vector3) => number
}) {
  const group = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  const reels = [useRef<THREE.Mesh>(null), useRef<THREE.Mesh>(null)]
  const beam = useRef<THREE.Mesh>(null)
  const beamMaterial = useRef<THREE.ShaderMaterial>(null)
  const beamUniforms = useMemo(() => ({ uAmount: { value: 0 }, uColor: { value: new THREE.Color() } }), [])
  const state = useRef({
    shown: -1,
    since: 0,
    rise: 0,
    slide: 0,
    slideAt: 0,
    blink: 0,
    lens: new THREE.Vector3(),
    target: new THREE.Vector3(),
    cam: new THREE.PerspectiveCamera(30, 1, 0.1, 60),
    sound: null as ProjectorSound | null,
    // the pictures, loaded one ahead as the slideshow goes, and let go of when it moves on
    // (eight projects' worth held at once would be too much for a phone's memory)
    slideUrls: [] as string[],
    slides: [] as (THREE.Texture | undefined)[],
    video: null as HTMLVideoElement | null,
    videoTexture: null as THREE.VideoTexture | null,
  })

  // what it shows: the film if there is one, or else the pictures
  const start = (i: number) => {
    const st = state.current
    const project = projects[i]
    const size = small ? 640 : 1024
    const images = [project.mainImage, ...(project.slides ?? [])].filter(
      (img, k, all) => img?.asset?._ref && all.findIndex((o) => o?.asset?._ref === img.asset._ref) === k
    )
    st.slideUrls = images.map((img) => urlForImage(img).width(size).height(size).url())
    st.slides = []
    loadSlide(0)
    loadSlide(1)
    st.slide = 0
    st.slideAt = 0
    const src = project.coverVideo?.url
    if (src && motion) {
      const v = document.createElement('video')
      v.crossOrigin = 'anonymous'
      v.muted = true
      v.loop = true
      v.playsInline = true
      v.src = src
      v.play().catch(() => {})
      st.video = v
      const vt = new THREE.VideoTexture(v)
      vt.colorSpace = THREE.SRGBColorSpace
      st.videoTexture = vt
    }
  }
  const loadSlide = (k: number) => {
    const st = state.current
    const url = st.slideUrls[k]
    if (!url || st.slides[k]) return
    const t = new THREE.TextureLoader().load(url)
    t.colorSpace = THREE.SRGBColorSpace
    st.slides[k] = t
  }
  const stop = () => {
    const st = state.current
    st.slides.forEach((t) => t?.dispose())
    st.slides = []
    st.slideUrls = []
    st.sound?.end()
    st.sound = null
    st.video?.pause()
    st.video?.removeAttribute('src')
    st.video = null
    st.videoTexture?.dispose()
    st.videoTexture = null
  }
  useEffect(() => () => stop(), [])

  /** set up in front of mushroom i, between it and where you're standing */
  const place = (i: number, camera: THREE.Camera) => {
    const st = state.current
    const s = spots[i]
    const m = s.position
    st.target.set(m.x, m.y + s.height * 0.55, m.z)
    let dx = camera.position.x - m.x
    let dz = camera.position.z - m.z
    const dist = Math.hypot(dx, dz) || 1
    dx /= dist
    dz /= dist
    // from the front, the side you see: only a touch off the line you're looking along, so it
    // doesn't stand right in the way. From further round, the picture lands on the mushroom's
    // side and you see it cut off down the middle
    const side = i % 2 === 0 ? 1 : -1
    const back = THREE.MathUtils.clamp(dist * 0.5, 2.0, 3.0)
    const x = m.x + dx * back - dz * side * 0.35
    const z = m.z + dz * back + dx * side * 0.35
    const y = groundHeight(x, z)
    group.current?.position.set(x, y, z)
    st.lens.set(x, y + 0.82, z)
    // aims at the mushroom
    group.current?.rotation.set(0, Math.atan2(st.target.x - x, st.target.z - z), 0)
    if (body.current) {
      const flat = Math.hypot(st.target.x - x, st.target.z - z)
      body.current.rotation.x = -Math.atan2(st.target.y - st.lens.y, flat)
    }
  }

  useFrame(({ camera, clock }, delta) => {
    const st = state.current
    const P = projection.current
    const now = clock.elapsedTime
    const dt = Math.min(delta, 0.05)

    // a new mushroom played: pack up, and set up there
    if (selected !== null && selected !== st.shown) {
      if (st.shown >= 0) stop()
      st.shown = selected
      st.since = now
      st.rise = 0
      place(selected, camera)
      start(selected)
      st.sound = audio.projector(panOf(spots[selected].position))
    }
    if (selected === null && st.shown >= 0 && st.sound) {
      st.sound.end()
      st.sound = null
    }

    const on = selected !== null && selected === st.shown
    st.rise = THREE.MathUtils.clamp(st.rise + (on ? dt * 2.6 : -dt * 3), 0, 1)
    if (!on && st.rise === 0 && st.shown >= 0) {
      stop()
      st.shown = -1
    }
    const g = group.current
    if (g) {
      g.visible = st.rise > 0
      // it springs up out of the ground
      const k = st.rise < 1 ? 1 - Math.pow(1 - st.rise, 3) * Math.cos(st.rise * 5) : 1
      g.scale.setScalar(Math.max(k, 0.001))
    }
    if (st.shown < 0) {
      aim(P, { i: -1, amount: 0 })
      return
    }

    // the slides change now and then; the film plays straight through
    const video = st.video && st.video.readyState >= 2 ? st.videoTexture : null
    if (!video && st.slideUrls.length > 1 && now - st.since > 1) {
      if (!st.slideAt) st.slideAt = now
      if (now - st.slideAt > SLIDE_SECONDS) {
        st.slideAt = now
        st.slide = (st.slide + 1) % st.slideUrls.length
        loadSlide((st.slide + 1) % st.slideUrls.length)
        st.blink = 1
        st.sound?.slide()
      }
    }
    st.blink = Math.max(0, st.blink - dt * 5)
    const map = video ?? st.slides[st.slide] ?? null

    // the lamp warms up with a flicker, and blinks as a slide drops in
    const warm = THREE.MathUtils.clamp((now - st.since - 0.3) / 0.6, 0, 1)
    const flicker = motion && warm < 1 ? 0.75 + 0.25 * Math.sin(now * 61) * Math.sin(now * 23) : 1
    const amount = (on ? warm : st.rise) * flicker * (1 - st.blink * 0.85)

    // the projector's view: just wide enough for the mushroom
    const cam = st.cam
    const len = st.lens.distanceTo(st.target)
    const s = spots[st.shown]
    cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan((s.height * 0.62) / len))
    // always as wide as the cap, whatever the picture's shape: a tall picture made a narrow
    // beam that left the cap's edges bare. The picture is cropped to fill it instead
    cam.aspect = BEAM_ASPECT
    const pictureAspect = aspectOf(map)
    if (pictureAspect > BEAM_ASPECT) P.scale.set(BEAM_ASPECT / pictureAspect, 1)
    else P.scale.set(1, pictureAspect / BEAM_ASPECT)
    cam.updateProjectionMatrix()
    cam.position.copy(st.lens)
    cam.lookAt(st.target)
    cam.updateMatrixWorld()
    P.matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    P.from.copy(st.lens)
    aim(P, { map, i: st.shown, amount })

    // the beam, from the lens to the mushroom
    const b = beam.current
    if (b) {
      b.position.copy(st.lens)
      b.lookAt(st.target)
      const half = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * len
      b.scale.set(half * cam.aspect, half, len)
      b.visible = amount > 0.01
    }
    // standing in the beam (or right by it), it would wash over the whole view: it fades
    const axis = tmpBeam.subVectors(st.target, st.lens)
    const along = THREE.MathUtils.clamp(tmpBeam2.subVectors(camera.position, st.lens).dot(axis) / (len * len), 0, 1)
    const nearest = tmpBeam2.copy(st.lens).addScaledVector(axis, along)
    const radius = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * len * along * Math.max(cam.aspect, 1)
    const clear = THREE.MathUtils.smoothstep(camera.position.distanceTo(nearest) - radius, 0.3, 2)
    if (beamMaterial.current) beamMaterial.current.uniforms.uAmount.value = amount * clear
    // the reels turn
    if (motion && on) reels.forEach((r, k) => r.current && (r.current.rotation.x -= dt * (k ? 2.2 : 3)))
  })

  useEffect(() => {
    beamUniforms.uColor.value.set(dark ? '#ffe2b8' : '#fff4dc')
  }, [dark, beamUniforms])
  const beamGeometry = useMemo(() => {
    // a cone from the lens (z = 0) out to the picture (z = 1)
    const g = new THREE.CylinderGeometry(1, 0.04, 1, 24, 1, true)
    g.translate(0, 0.5, 0)
    g.rotateX(Math.PI / 2)
    return g
  }, [])
  useEffect(() => () => beamGeometry.dispose(), [beamGeometry])

  const shell = dark ? '#cbbda3' : '#e2d5bd'
  const metal = dark ? '#3a332c' : '#4a4038'
  return (
    <>
      <group ref={group} visible={false}>
        {/* the tripod */}
        {[0, 1, 2].map((k) => (
          <mesh key={k} position={[Math.sin((k / 3) * Math.PI * 2) * 0.14, 0.3, Math.cos((k / 3) * Math.PI * 2) * 0.14]} rotation={[Math.cos((k / 3) * Math.PI * 2) * -0.3, 0, Math.sin((k / 3) * Math.PI * 2) * 0.3]}>
            <cylinderGeometry args={[0.012, 0.016, 0.64, 5]} />
            <meshLambertMaterial color={metal} />
          </mesh>
        ))}
        <group ref={body} position-y={0.82}>
          {/* the body, the lens, and two reels on top */}
          <mesh position-z={-0.1}>
            <boxGeometry args={[0.24, 0.2, 0.32]} />
            <meshLambertMaterial color={shell} />
          </mesh>
          <mesh position-z={0.1} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.05, 0.06, 0.12, 14]} />
            <meshLambertMaterial color={metal} />
          </mesh>
          <mesh position-z={0.165} rotation-x={Math.PI / 2}>
            <circleGeometry args={[0.042, 16]} />
            <meshBasicMaterial color={dark ? '#fff0cf' : '#fffaf0'} toneMapped={false} />
          </mesh>
          {[-0.2, 0.02].map((z, k) => (
            <mesh key={k} ref={reels[k]} position={[0, 0.2, z]} rotation-z={Math.PI / 2}>
              <cylinderGeometry args={[0.11 - k * 0.02, 0.11 - k * 0.02, 0.03, 16]} />
              <meshLambertMaterial color={metal} />
            </mesh>
          ))}
        </group>
      </group>
      <mesh ref={beam} geometry={beamGeometry} visible={false} renderOrder={2} frustumCulled={false}>
        <shaderMaterial
          ref={beamMaterial}
          uniforms={beamUniforms}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          vertexShader={`varying float vAlong; void main(){ vAlong = position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`}
          fragmentShader={`
            uniform float uAmount; uniform vec3 uColor; varying float vAlong;
            void main(){
              // brightest at the lens, thinning out toward the picture
              float a = uAmount * 0.16 * (1.0 - vAlong * 0.75);
              gl_FragColor = vec4(uColor * a, 1.0);
            }`}
        />
      </mesh>
    </>
  )
}

// ---------------------------------------------------------------- the studio, at the end

/** the studio's page, as a projected slide: warm light with the words in it */
function studioSlide(studio: StudioInfo, portrait: boolean) {
  const W = portrait ? 1000 : 1600
  const H = portrait ? 1300 : 1000
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  const draw = () => {
    ctx.clearRect(0, 0, W, H)
    // the light: brightest in the middle, softening to the edges
    const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.62)
    g.addColorStop(0, 'rgba(255,240,214,1)')
    g.addColorStop(0.75, 'rgba(240,214,176,0.95)')
    g.addColorStop(1, 'rgba(220,186,140,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    const sans = fontOf('--font-inter', 'sans-serif')
    const mono = fontOf('--font-share-tech-mono', 'monospace')
    const pad = portrait ? 90 : 120
    const maxW = W - pad * 2
    ctx.fillStyle = '#2a1d14'
    ctx.textBaseline = 'top'
    let y = pad
    ctx.font = `${portrait ? 40 : 38}px ${mono}`
    ctx.globalAlpha = 0.75
    ctx.fillText('Thanks for taking a walk with us.', pad, y)
    ctx.globalAlpha = 1
    y += 66
    ctx.font = `600 ${portrait ? 130 : 150}px ${sans}`
    ctx.fillText('Studio Pilz', pad - 6, y)
    y += portrait ? 170 : 190
    // the philosophy, a few lines of it
    const size = portrait ? 42 : 40
    ctx.font = `${size}px ${sans}`
    const words = studio.blurb.split(/\s+/).filter(Boolean)
    const lines: string[] = []
    let line = ''
    for (const w of words) {
      const next = line ? `${line} ${w}` : w
      if (ctx.measureText(next).width > maxW && line) {
        lines.push(line)
        line = w
        if (lines.length === (portrait ? 6 : 4)) break
      } else line = next
    }
    if (lines.length < (portrait ? 6 : 4) && line) lines.push(line)
    else if (lines.length) lines[lines.length - 1] += ' …'
    lines.forEach((l) => {
      ctx.fillText(l, pad, y)
      y += size * 1.35
    })
    y += 40
    // the team
    ctx.font = `${portrait ? 34 : 32}px ${mono}`
    const team = studio.team.slice(0, 6)
    const label = (m: { name: string; role?: string }) => `${m.name}${m.role ? ` · ${m.role}` : ''}`
    // side by side if they fit, else one under the other
    const cols = !portrait && team.every((m) => ctx.measureText(label(m)).width < maxW / 2 - 40) ? 2 : 1
    team.forEach((m, k) => {
      const x = pad + (k % cols) * (maxW / cols)
      const ty = y + Math.floor(k / cols) * 50
      ctx.fillText(label(m), x, ty)
    })
    // at the bottom: how to reach us, and the way through
    ctx.font = `${portrait ? 36 : 34}px ${mono}`
    ctx.fillText(studio.email, pad, H - pad - 34)
    ctx.textAlign = 'right'
    ctx.fillText('Meet the studio →', W - pad, H - pad - 34)
    ctx.textAlign = 'left'
    texture.needsUpdate = true
  }
  draw()
  document.fonts?.ready.then(draw)
  return { texture, aspect: W / H }
}

/**
 * The last chamber: a projector at the end of the walk lights up the far wall with the
 * studio, who we are and how to reach us. Tapping the picture goes to the studio's page.
 */
function StudioWall({ studio, dark, motion }: { studio: StudioInfo; dark: boolean; motion: boolean }) {
  const size = useThree((st) => st.size)
  const portrait = size.width < size.height
  const slide = useMemo(() => studioSlide(studio, portrait), [studio, portrait])
  useEffect(() => () => slide.texture.dispose(), [slide])
  const place = useMemo(() => {
    const end = trailPoint(1)
    const t = trail.getTangentAt(1)
    const side = new THREE.Vector3(-t.z, 0, t.x).normalize()
    const ground = groundHeight(end.x, end.z)
    const center = end.clone().addScaledVector(t, 2.4).setY(ground + 1.75)
    // as wide as the view allows from where the walk stops
    const width = portrait ? 3.4 : 5.4
    const height = width / slide.aspect
    const lens = end.clone().addScaledVector(t, -0.6).addScaledVector(side, 1.4)
    lens.y = groundHeight(lens.x, lens.z) + 0.82
    return { center, face: Math.atan2(-t.x, -t.z), width, height, lens, ground: groundHeight(lens.x, lens.z) }
  }, [portrait, slide.aspect])
  const plane = useRef<THREE.MeshBasicMaterial>(null)
  const beam = useRef<THREE.Mesh>(null)
  const beamMaterial = useRef<THREE.ShaderMaterial>(null)
  const beamUniforms = useMemo(() => ({ uAmount: { value: 0 }, uColor: { value: new THREE.Color() } }), [])
  useEffect(() => {
    beamUniforms.uColor.value.set(dark ? '#ffe2b8' : '#fff4dc')
  }, [dark, beamUniforms])
  const beamGeometry = useMemo(() => {
    const g = new THREE.CylinderGeometry(1, 0.04, 1, 4, 1, true)
    g.rotateY(Math.PI / 4)
    g.translate(0, 0.5, 0)
    g.rotateX(Math.PI / 2)
    return g
  }, [])
  useEffect(() => () => beamGeometry.dispose(), [beamGeometry])
  const state = useRef({ amount: 0, since: -1 })

  useFrame(({ clock }, delta) => {
    const st = state.current
    // always on, so it's there to be seen down the walk (it flickers on as the space appears)
    if (st.since < 0) st.since = clock.elapsedTime
    const warm = st.since < 0 ? 0 : THREE.MathUtils.clamp((clock.elapsedTime - st.since - 0.4) / 0.8, 0, 1)
    const flicker = motion && warm > 0 && warm < 1 ? 0.7 + 0.3 * Math.sin(clock.elapsedTime * 57) * Math.sin(clock.elapsedTime * 21) : 1
    st.amount = THREE.MathUtils.damp(st.amount, warm * flicker, 10, delta)
    if (plane.current) plane.current.opacity = st.amount * (dark ? 0.95 : 0.9)
    const b = beam.current
    if (b) {
      b.position.copy(place.lens)
      b.lookAt(place.center)
      const len = place.lens.distanceTo(place.center)
      b.scale.set(place.width * 0.72, place.height * 0.72, len)
      b.visible = st.amount > 0.01
    }
    if (beamMaterial.current) beamMaterial.current.uniforms.uAmount.value = st.amount
  })

  const shell = dark ? '#cbbda3' : '#e2d5bd'
  const metal = dark ? '#3a332c' : '#4a4038'
  const aim = Math.atan2(place.center.x - place.lens.x, place.center.z - place.lens.z)
  const tilt = -Math.atan2(place.center.y - place.lens.y, Math.hypot(place.center.x - place.lens.x, place.center.z - place.lens.z))
  return (
    <>
      <mesh
        position={place.center}
        rotation-y={place.face}
        // a link only once you've arrived at it, never from down the walk
        onClick={(e) => {
          if (e.camera.position.distanceTo(place.center) > 14) return
          // and only if nothing tappable stands in front of it
          if (e.intersections[0] && e.intersections[0].distance < e.distance - 0.01) return
          e.stopPropagation()
          document.body.style.cursor = ''
          window.location.assign('/about')
        }}
        // it's a link: the cursor says so
        onPointerOver={(e) => {
          if (e.camera.position.distanceTo(place.center) > 14) return
          e.stopPropagation()
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          document.body.style.cursor = ''
        }}
      >
        <planeGeometry args={[place.width, place.height]} />
        <meshBasicMaterial ref={plane} map={slide.texture} transparent opacity={0} depthWrite={false} toneMapped={false} fog={false} />
      </mesh>
      <group position={[place.lens.x, place.ground, place.lens.z]} rotation-y={aim}>
        {[0, 1, 2].map((k) => (
          <mesh key={k} position={[Math.sin((k / 3) * Math.PI * 2) * 0.14, 0.3, Math.cos((k / 3) * Math.PI * 2) * 0.14]} rotation={[Math.cos((k / 3) * Math.PI * 2) * -0.3, 0, Math.sin((k / 3) * Math.PI * 2) * 0.3]}>
            <cylinderGeometry args={[0.012, 0.016, 0.64, 5]} />
            <meshLambertMaterial color={metal} />
          </mesh>
        ))}
        <group position-y={0.82} rotation-x={tilt}>
          <mesh position-z={-0.1}>
            <boxGeometry args={[0.24, 0.2, 0.32]} />
            <meshLambertMaterial color={shell} />
          </mesh>
          <mesh position-z={0.1} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.05, 0.06, 0.12, 14]} />
            <meshLambertMaterial color={metal} />
          </mesh>
          {[-0.2, 0.02].map((z, k) => (
            <mesh key={k} position={[0, 0.2, z]} rotation-z={Math.PI / 2}>
              <cylinderGeometry args={[0.11 - k * 0.02, 0.11 - k * 0.02, 0.03, 16]} />
              <meshLambertMaterial color={metal} />
            </mesh>
          ))}
        </group>
      </group>
      <mesh ref={beam} geometry={beamGeometry} visible={false} renderOrder={2} frustumCulled={false}>
        <shaderMaterial
          ref={beamMaterial}
          uniforms={beamUniforms}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          vertexShader={`varying float vAlong; void main(){ vAlong = position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`}
          fragmentShader={`
            uniform float uAmount; uniform vec3 uColor; varying float vAlong;
            void main(){ gl_FragColor = vec4(uColor * uAmount * 0.1 * (1.0 - vAlong * 0.7), 1.0); }`}
        />
      </mesh>
    </>
  )
}

// ---------------------------------------------------------------- the walk

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

function Walker({
  walkRef,
  audio,
  motion,
  spots,
  holding,
}: {
  walkRef: RefObject<number>
  audio: ForestAudio
  motion: boolean
  spots: MushroomSpot[]
  /** a mushroom's being pulled: a drag is for that, not for looking around */
  holding: () => boolean
}) {
  // where the camera is along the walk: it eases after the scroll
  const u = useRef<number | null>(null)
  const pointer = useRef({ x: 0, y: 0 })
  const tmpRef = useRef({ pos: new THREE.Vector3(), look: new THREE.Vector3(), aim: new THREE.Vector3() })
  const size = useThree((s) => s.size)
  const gl = useThree((s) => s.gl)
  // turning toward the mushroom you're passing, and looking around by dragging sideways
  const turn = useRef({ focus: 0, drag: 0, dragging: false, x: 0, id: -1, lastDrag: 0, back: 0, lo: 0, hi: 0, side: 0, target: -1 })
  const toTrail = useMemo(() => walkMap(spots), [spots])
  const tmpSide = useRef(new THREE.Vector3())
  const holdingRef = useRef(holding)
  useEffect(() => {
    holdingRef.current = holding
  })

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      pointer.current = { x: (e.clientX / window.innerWidth) * 2 - 1, y: (e.clientY / window.innerHeight) * 2 - 1 }
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [])

  // on a touch screen: a sideways swipe looks around (an up-and-down one still walks)
  useEffect(() => {
    const el = gl.domElement
    const t = turn.current
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' || t.id !== -1) return
      t.id = e.pointerId
      t.x = e.clientX
      t.dragging = false
    }
    const move = (e: PointerEvent) => {
      if (e.pointerId !== t.id) return
      if (holdingRef.current()) {
        t.id = -1
        return
      }
      const dx = e.clientX - t.x
      t.x = e.clientX
      t.dragging = true
      // only as far as it takes to bring the nearby mushroom to the middle, and no further
      t.drag = THREE.MathUtils.clamp(t.drag + (dx / window.innerWidth) * 1.9, t.lo - t.focus, t.hi - t.focus)
      t.lastDrag = performance.now()
    }
    const up = (e: PointerEvent) => {
      if (e.pointerId !== t.id) return
      t.id = -1
      t.dragging = false
    }
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [gl])

  useFrame((state, delta) => {
    const camera = state.camera as THREE.PerspectiveCamera
    const portrait = size.width < size.height
    // wider on an upright phone, so the trail's sides stay in view
    const fov = portrait ? 68 : 55
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    const target = walkRef.current ?? 0
    const before = u.current
    const walked = before === null ? target : THREE.MathUtils.damp(before, target, motion ? 4 : 30, delta)
    u.current = walked
    // walking backwards: the view straightens up the trail (and stays so for a moment after)
    const t = turn.current
    // walking back on purpose (not just the ease settling)
    const backwards = before !== null && target < walked - 0.002
    t.back = backwards ? 1 : Math.max(0, t.back - delta * 0.8)
    const tmp = tmpRef.current
    const at = toTrail(walked)
    trailPoint(at, tmp.pos)
    trailPoint(Math.min(at + 0.04, 1), tmp.look)
    // a gentle sway in the step
    const step = motion ? Math.sin(at * 260) * 0.025 : 0
    tmp.pos.y += 1.55 + step
    // level: the sculptures, not the floor, in the middle of the view
    tmp.look.y += 1.62
    // turn toward the mushroom being passed, so it's never just out of view
    let best = -1
    let weight = 0
    // the one close enough to look at by dragging (a little further out than the turn reaches)
    let reach = -1
    let reachD = Infinity
    spots.forEach((s, i) => {
      const d = s.at - at
      const w = viewWeight(at, s.at)
      if (w > weight) {
        weight = w
        best = i
      }
      if (d > -0.04 && d < 0.15 && Math.abs(d) < reachD) {
        reachD = Math.abs(d)
        reach = i
      }
    })
    // by a mushroom, step over to the far side of the path, to see it from a little further off
    const forwardDir = tmpSide.current.subVectors(tmp.look, tmp.pos).setY(0).normalize()
    let sideWant = 0
    if (best >= 0) {
      const m = spots[best].position
      const across = (m.x - tmp.pos.x) * -forwardDir.z + (m.z - tmp.pos.z) * forwardDir.x
      sideWant = -Math.sign(across) * 0.75 * weight * (1 - t.back)
    }
    t.side = THREE.MathUtils.damp(t.side, sideWant, motion ? 2 : 20, delta)
    tmp.pos.x += -forwardDir.z * t.side
    tmp.pos.z += forwardDir.x * t.side
    tmp.look.x += -forwardDir.z * t.side
    tmp.look.z += forwardDir.x * t.side
    const dir = tmp.aim.subVectors(tmp.look, tmp.pos)

    const forward = Math.atan2(dir.x, dir.z)
    const rawAngle = (i: number) => {
      const m = spots[i].position
      return wrapAngle(Math.atan2(m.x - tmp.pos.x, m.z - tmp.pos.z) - forward)
    }
    const angleTo = (i: number) => THREE.MathUtils.clamp(rawAngle(i), -1.1, 1.1)
    // the view looks at one thing at a time, never at a point in between (that's only empty
    // cave): the next mushroom ahead, held until you've passed it, then the one after. With
    // none left ahead (or walking back), straight up the trail.
    const aheadOf = (i: number) => spots[i].at - at
    if (t.target >= 0) {
      const d = aheadOf(t.target)
      const passed = Math.abs(rawAngle(t.target)) > 0.95 || d < -0.03
      if (passed || d > 0.16 || t.back > 0.5) t.target = -1
    }
    if (t.target < 0 && t.back < 0.5) {
      let next = -1
      spots.forEach((s, i) => {
        const d = s.at - at
        if (d > -0.01 && d < 0.14 && Math.abs(rawAngle(i)) < 0.85 && (next < 0 || d < aheadOf(next))) next = i
      })
      t.target = next
    }
    // all the way on an upright phone (its view is narrow); partly on a wide screen
    const want = t.target >= 0 ? angleTo(t.target) * (portrait ? 0.95 : 0.5) : 0
    // eased, and never whipping round
    const next = THREE.MathUtils.damp(t.focus, want, motion ? 2 : 20, delta)
    const maxStep = (motion ? 0.9 : 6) * delta
    t.focus += THREE.MathUtils.clamp(next - t.focus, -maxStep, maxStep)
    // a drag can turn between straight up the trail and the mushroom being looked at, no
    // further (the one the view is turning to, or else the closest)
    const looking = t.target >= 0 ? t.target : reach
    const full = looking >= 0 && t.back < 0.5 ? angleTo(looking) : 0
    // the turn toward the mushroom is always allowed: only the drag is held in
    t.lo = Math.min(0, full, t.focus)
    t.hi = Math.max(0, full, t.focus)
    // walking back, or after a while, a look around drifts back
    const settle = t.back > 0 ? 4 : !t.dragging && performance.now() - t.lastDrag > 1800 ? 1.2 : 0
    if (settle) t.drag = THREE.MathUtils.damp(t.drag, 0, settle, delta)
    // eased into its range rather than snapped, so the view never jumps
    const held = THREE.MathUtils.clamp(t.drag, t.lo - t.focus, t.hi - t.focus)
    t.drag = t.dragging ? held : THREE.MathUtils.damp(t.drag, held, 6, delta)

    // a look around with the cursor, or by dragging, on top of the turn toward the mushroom
    dir.applyAxisAngle(THREE.Object3D.DEFAULT_UP, t.focus + t.drag - pointer.current.x * 0.35)
    dir.y -= pointer.current.y * 0.8
    // arriving, you look down at the threads at your feet, then up into the gallery
    dir.y -= (1 - THREE.MathUtils.smoothstep(walked, 0, 0.035)) * 0.18 * Math.hypot(dir.x, dir.z)
    camera.position.copy(tmp.pos)
    camera.lookAt(tmp.pos.x + dir.x, tmp.pos.y + dir.y, tmp.pos.z + dir.z)
    const len = Math.hypot(dir.x, dir.z) || 1
    audio.listen(tmp.pos.x, tmp.pos.y, tmp.pos.z, dir.x / len, dir.z / len)
  })
  return null
}

// ---------------------------------------------------------------- the forest

function Forest({
  projects,
  walkRef,
  audio,
  small,
  motion,
  selected,
  studio,
  onTap,
  forest = false,
}: {
  projects: Project[]
  walkRef: RefObject<number>
  audio: ForestAudio
  small: boolean
  motion: boolean
  selected: number | null
  studio: StudioInfo
  onTap: (i: number) => void
  forest?: boolean
}) {
  const { resolvedTheme } = useTheme()
  const dark = resolvedTheme !== 'light'
  const look = FOREST[dark ? 'dark' : 'light']
  const palette = useMemo(() => (forest ? { ...PALETTES[dark ? 'dark' : 'light'], ...look } : PALETTES[dark ? 'dark' : 'light']), [forest, dark, look])
  const geometry = useMushroomGeometry()
  const spots = useMemo(() => projectMushrooms(projects.length), [projects.length])
  const edges = useMemo(() => networkEdges(spots), [spots])
  // each mushroom's springiness and glow, changed by taps and answers
  const lives = useRef<Life[]>([])
  const pulses = useRef<Pulses>({ src: new Array(MAX_PULSES).fill(-99), start: new Array(MAX_PULSES).fill(-99), next: 0 })
  // neighbours' answers, waiting for the pulse to reach them
  const answers = useRef<{ at: number; i: number }[]>([])
  const spores = useSpores()
  const projection = useRef<Projection>({ i: -1, amount: 0, matrix: new THREE.Matrix4(), from: new THREE.Vector3(), map: null, scale: new THREE.Vector2(1, 1) })
  const [hovered, setHovered] = useState<number | null>(null)
  const clock = useThree((s) => s.clock)
  const camera = useThree((s) => s.camera)

  useEffect(() => {
    document.body.style.cursor = hovered === null ? '' : 'pointer'
  }, [hovered])
  useEffect(() => () => void (document.body.style.cursor = ''), [])

  const panOf = (p: THREE.Vector3) => THREE.MathUtils.clamp(p.clone().project(camera).x, -1, 1) * 0.8

  /** a mushroom sings (tapped, or let go after a pull), and the network carries it on */
  const strike = (i: number, note: number) => {
    const s = spots[i]
    audio.play(s.look, noteFor(note), { pan: panOf(s.position) })
    const life = lifeOf(lives, i)
    life.vel -= motion ? 5.5 : 1.5
    life.glow = 1
    spores.puff(s.position.clone().setY(s.position.y + s.height * 0.85), s.height)
    // the tap runs out through the network, and the neighbours answer when it arrives
    const now = clock.elapsedTime
    const P = pulses.current
    P.src[P.next] = i
    P.start[P.next] = now
    P.next = (P.next + 1) % MAX_PULSES
    for (const j of neighboursOf(edges, i)) {
      const d = Math.hypot(spots[j].position.x - s.position.x, spots[j].position.z - s.position.z)
      answers.current.push({ at: now + d / PULSE_SPEED, i: j })
    }
    onTap(i)
  }

  // touching a mushroom: a quick tap sings; holding on and pulling bends and stretches it,
  // and it sings while held, higher as it stretches. On a touch screen a quick swipe still
  // walks: it only takes hold after a moment's press
  const drag = useRef<{
    i: number
    id: number
    x0: number
    y0: number
    mouse: boolean
    held: boolean
    moved: boolean
    hum: Hum | null
    timer: number
  } | null>(null)

  const take = () => {
    const d = drag.current
    if (!d || d.held) return
    d.held = true
    const s = spots[d.i]
    const life = lifeOf(lives, d.i)
    life.held = true
    life.glow = Math.max(life.glow, 0.5)
    d.hum = audio.hum(s.look, noteFor(d.i), panOf(s.position))
    d.hum?.set(0, 0)
  }

  const grab = (i: number) => (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    if (drag.current) return
    // the sound starts inside the touch, as browsers require
    audio.wake()
    const mouse = e.pointerType === 'mouse'
    drag.current = {
      i,
      id: e.pointerId,
      x0: e.nativeEvent.clientX,
      y0: e.nativeEvent.clientY,
      mouse,
      held: false,
      moved: false,
      hum: null,
      timer: 0,
    }
    if (mouse) take()
    else drag.current.timer = window.setTimeout(take, 220)
  }

  const handlers = useRef<{ move: (e: PointerEvent) => void; up: (e: PointerEvent) => void; cancel: () => void }>({
    move: () => {},
    up: () => {},
    cancel: () => {},
  })
  useEffect(() => {
    handlers.current = {
      move: (e) => {
        const d = drag.current
        if (!d || e.pointerId !== d.id) return
        const dx = e.clientX - d.x0
        const dy = e.clientY - d.y0
        if (Math.hypot(dx, dy) > 10) d.moved = true
        // a swipe before it took hold: that's walking, not pulling
        if (!d.held) {
          if (d.moved) handlers.current.cancel()
          return
        }
        const life = lifeOf(lives, d.i)
        const h = window.innerHeight
        life.tb = THREE.MathUtils.clamp(dx / (h * 0.22), -1, 1) * MAX_PULL
        life.ts = THREE.MathUtils.clamp(-dy / (h * 0.3), MIN_STRETCH, MAX_STRETCH)
        d.hum?.set(Math.min(Math.hypot(life.tb / MAX_PULL, life.ts * 2), 1), life.ts)
      },
      up: (e) => {
        const d = drag.current
        if (!d || e.pointerId !== d.id) return
        window.clearTimeout(d.timer)
        drag.current = null
        audio.wake()
        d.hum?.end()
        const life = lifeOf(lives, d.i)
        life.held = false
        if (!d.moved) {
          strike(d.i, d.i)
          return
        }
        // let go: it springs back, singing the note it was stretched to
        strike(d.i, d.i + Math.round(life.ts * 5))
        life.vb += life.b * 4
      },
      cancel: () => {
        const d = drag.current
        if (!d) return
        window.clearTimeout(d.timer)
        drag.current = null
        d.hum?.end()
        lifeOf(lives, d.i).held = false
      },
    }
  })
  useEffect(() => {
    const move = (e: PointerEvent) => handlers.current.move(e)
    const up = (e: PointerEvent) => handlers.current.up(e)
    const cancel = () => handlers.current.cancel()
    // while a mushroom is held, the finger pulls it instead of scrolling the page
    const touchmove = (e: TouchEvent) => {
      if (drag.current?.held) e.preventDefault()
    }
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('touchmove', touchmove, { passive: false })
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('touchmove', touchmove)
      cancel()
    }
  }, [])

  useFrame((_, delta) => {
    spores.step(Math.min(delta, 0.05))
    const now = clock.elapsedTime
    if (!answers.current.length) return
    answers.current = answers.current.filter((a) => {
      if (a.at > now) return true
      const s = spots[a.i]
      audio.play(s.look, noteFor(a.i), { pan: panOf(s.position), gain: 0.4 })
      const life = lifeOf(lives, a.i)
      life.glow = Math.max(life.glow, 0.6)
      life.vel -= motion ? 2 : 0.5
      return false
    })
  })

  return (
    <>
      <color key={`bg-${palette.fog}`} attach="background" args={[palette.fog]} />
      <fog key={palette.fog} attach="fog" args={[palette.fog, FOG_NEAR, FOG_FAR]} />
      <hemisphereLight args={[palette.hemiSky, palette.hemiGround, palette.hemi]} />
      <directionalLight position={[-30, 18, 10]} color={palette.sun} intensity={palette.sunIntensity} />
      <Ground palette={palette} small={small} />
      {forest ? (
        <>
          <Sky look={look} />
          <Trees look={look} small={small} spots={spots} />
          <Lake look={look} />
          <River look={look} motion={motion} />
          <Grass look={look} small={small} spots={spots} motion={motion} />
          {(['anemone', 'primrose', 'bell', 'foxglove', 'forget'] as const).map((kind) => (
            <Flowers key={kind} kind={kind} look={look} small={small} spots={spots} audio={audio} panOf={panOf} motion={motion} />
          ))}
          <Insects look={look} small={small} motion={motion} audio={audio} panOf={panOf} />
        </>
      ) : (
        <>
          <Cave palette={palette} small={small} spots={spots} />
          <Roots palette={palette} small={small} spots={spots} />
        </>
      )}
      <Hyphae small={small} spots={spots} dark={dark} floorOnly={forest} />
      <Plinths palette={palette} spots={spots} />
      <Network spots={spots} edges={edges} pulses={pulses} palette={palette} />
      {spots.map((s, i) => (
        <SporePrint
          key={`print-${i}`}
          spot={s}
          image={projects[i]?.mainImage}
          lives={lives}
          index={i}
          palette={palette}
          dark={dark}
          small={small}
        />
      ))}
      {spots.map((s, i) => (
        <Marker
          key={`marker-${i}`}
          spot={s}
          number={String(i + 1).padStart(2, '0')}
          title={projects[i]?.title ?? ''}
          dark={dark}
        />
      ))}
      {spots.map((s, i) => (
        <ProjectMushroom
          key={i}
          spot={s}
          geometry={geometry}
          dark={dark}
          small={small}
          lives={lives}
          index={i}
          hovered={hovered === i}
          title={projects[i]?.title ?? ''}
          projection={projection}
          onGrab={grab(i)}
          onHover={(on) => setHovered((h) => (on ? i : h === i ? null : h))}
        />
      ))}
      <LittleMushrooms spots={spots} geometry={geometry} dark={dark} small={small} audio={audio} motion={motion} panOf={panOf} />
      <points geometry={spores.geometry} frustumCulled={false}>
        <pointsMaterial size={0.06} color={dark ? '#ffe9c9' : '#8a7354'} transparent opacity={0.85} depthWrite={false} />
      </points>
      <Projector
        spots={spots}
        projects={projects}
        selected={selected}
        projection={projection}
        audio={audio}
        dark={dark}
        small={small}
        motion={motion}
        panOf={panOf}
      />
      <StudioWall studio={studio} dark={dark} motion={motion} />
      <Fireflies palette={palette} small={small} />
      <Walker walkRef={walkRef} audio={audio} motion={motion} spots={spots} holding={() => drag.current?.held ?? false} />
    </>
  )
}

/**
 * A walk through a forest where every mushroom is one of our projects. Scrolling walks the
 * trail; tapping a mushroom makes it sing in its own voice, and the tap runs through the
 * threads under the ground to its neighbours, which answer.
 */
export default function ForestScene({
  projects,
  walkRef,
  audio,
  selected,
  studio,
  onTap,
}: {
  projects: Project[]
  studio: StudioInfo
  /** how far along the trail (0 → 1) */
  walkRef: RefObject<number>
  audio: ForestAudio
  /** the mushroom the projector is pointed at */
  selected: number | null
  onTap: (i: number) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(true)
  // TRY: ?setting=forest shows the walk above ground instead of in the cave
  const [forest] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('setting') === 'forest')
  const covered = useOverlayOpen()
  const [small] = useState(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches)
  const [motion] = useState(
    () => typeof window === 'undefined' || !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [])

  return (
    <div ref={ref} className="absolute inset-0 touch-pan-y select-none [-webkit-touch-callout:none]">
      <Canvas
        // nothing drawn while it's off screen, or covered by a project's sheet
        frameloop={visible && !covered ? 'always' : 'never'}
        dpr={[1, small ? 1.5 : 2]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        camera={{ position: [0, 1.6, 6], fov: 60, near: 0.1, far: 140 }}
        // only what's within reach answers a tap: nothing far off in the fog, behind the trees
        raycaster={{ far: 20 }}
      >
        <Forest
          projects={projects}
          walkRef={walkRef}
          audio={audio}
          small={small}
          motion={motion}
          selected={selected}
          studio={studio}
          onTap={onTap}
          forest={forest}
        />
      </Canvas>
    </div>
  )
}

useGLTF.preload(MODEL_URL)
