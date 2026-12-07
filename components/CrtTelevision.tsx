'use client'

import { Canvas, useFrame } from '@react-three/fiber'
import { Environment, Lightformer, RoundedBox } from '@react-three/drei'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'
import { urlForImage } from '@/sanity/lib/image'
import type { Project } from '@/types'
import { CRT } from './crtDims'

// ---------------------------------------------------------------- the set's proportions
// modelled on our Telefunken: a wide cabinet with a raised rim, the tube in a dark rubber
// surround on the left, and a control panel on the right (grille, programme buttons, a
// badge flap, knobs), a short telescopic antenna and a stand

const { W, H, D, SW, SH } = CRT
const RIM = 0.3 // the cabinet's raised rim, all round
// the raised frame around the tube
const LW = 3.55
const LH = H - RIM * 2 - 0.04
const LX = -W / 2 + RIM + 0.02 + LW / 2
// the control panel
const PW = 1.3
const PX = W / 2 - RIM - 0.02 - PW / 2
const FRONT = D / 2
// how long the static lasts when the channel changes (seconds)
const STATIC_S = 0.34

const COLORS = {
  body: '#e3d3b6', // beige plastic
  relief: '#d6c4a4', // the same plastic in shadow: grille slots, the stand
  rubber: '#2a221d', // the tube's surround
  button: '#1c1a18',
  ink: '#3b342e', // printed labels
  chrome: '#b9b6b0',
}

// ---------------------------------------------------------------- shapes

function roundedRect(w: number, h: number, r: number) {
  const s = new THREE.Shape()
  const x = -w / 2
  const y = -h / 2
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y)
  s.quadraticCurveTo(x + w, y, x + w, y + r)
  s.lineTo(x + w, y + h - r)
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  s.lineTo(x + r, y + h)
  s.quadraticCurveTo(x, y + h, x, y + h - r)
  s.lineTo(x, y + r)
  s.quadraticCurveTo(x, y, x + r, y)
  return s
}

/** a rounded frame: a rounded rectangle with a rounded hole, given some depth */
function frame(
  outer: [number, number, number],
  inner: [number, number, number],
  depth: number,
  bevel = 0.02,
  segments = 3
) {
  const shape = roundedRect(...outer)
  shape.holes.push(roundedRect(...inner))
  return new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: segments,
    curveSegments: 12,
  })
}

/** the tube's face bulges forward, most in the middle */
function screenGeometry(bulge: number) {
  const g = new THREE.PlaneGeometry(SW, SH, 32, 24)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i) / (SW / 2)
    const ny = pos.getY(i) / (SH / 2)
    pos.setZ(i, bulge * (1 - nx * nx * 0.6) * (1 - ny * ny * 0.6))
  }
  g.computeVertexNormals()
  return g
}

// ---------------------------------------------------------------- the picture tube

const screenVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const screenFragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec4 uCrop;       // scale.xy, offset.xy: covers the tube with any picture
  uniform float uHasMap;
  uniform sampler2D uOverlay; // the channel number and station mark
  uniform float uTime;
  uniform float uChange;    // seconds since the channel changed
  uniform float uLines;     // scanlines that fit at this size without shimmering
  uniform float uMotion;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

  void main() {
    // the picture bows outward with the glass
    vec2 c = vUv - 0.5;
    c *= 1.0 + dot(c, c) * 0.18;
    vec2 uv = c + 0.5;

    // changing channel: the picture rolls, tears sideways and drowns in snow
    float s = clamp(1.0 - uChange / ${STATIC_S.toFixed(2)}, 0.0, 1.0) * uMotion;
    vec2 p = uv;
    p.y = fract(p.y + s * s * 0.3);
    p.x += sin(p.y * 38.0 + uTime * 40.0) * 0.006 * s;
    vec2 t = clamp(p, 0.0, 1.0) * uCrop.xy + uCrop.zw;
    float ab = 0.0012 + s * 0.012;
    vec3 col = vec3(
      texture2D(uMap, t + vec2(ab, 0.0)).r,
      texture2D(uMap, t).g,
      texture2D(uMap, t - vec2(ab, 0.0)).b
    ) * uHasMap;

    // the overlay sits on the glass, curving with it
    vec4 o = texture2D(uOverlay, clamp(uv, 0.0, 1.0));
    col = mix(col, o.rgb, o.a);

    // a faint bar forever drifting down, as on every old set
    float bar = smoothstep(0.12, 0.0, abs(fract(uv.y + uTime * 0.07 * uMotion) - 0.5));
    col += 0.03 * bar;

    float snow = hash(floor(uv * vec2(200.0, 160.0)) + fract(uTime * 7.0) * 91.0);
    col = mix(col, vec3(snow), max(s * 0.92, (1.0 - uHasMap) * 0.85));

    col *= 0.82 + 0.18 * sin(uv.y * uLines * 6.2831);

    // darker toward the curved edges
    float v = smoothstep(0.8, 0.2, length(c * vec2(1.0, 1.1)));
    col *= mix(0.5, 1.06, v);
    gl_FragColor = vec4(col, 1.0);
  }
`

type Picture = { texture: THREE.Texture; video?: HTMLVideoElement }

/** pictures for each channel, fetched once and kept */
function usePictures() {
  const cache = useRef(new Map<string, Picture>())
  useEffect(() => {
    const map = cache.current
    return () => {
      map.forEach((p) => {
        p.texture.dispose()
        if (p.video) {
          p.video.pause()
          p.video.removeAttribute('src')
          p.video.load()
        }
      })
      map.clear()
    }
  }, [])
  return (project: Project, small: boolean): Picture => {
    const known = cache.current.get(project._id)
    if (known) return known
    const w = small ? 720 : 1280
    const url = urlForImage(project.mainImage).width(w).height(Math.round(w / (SW / SH))).fit('crop').url()
    const texture = new THREE.TextureLoader().load(url)
    texture.minFilter = THREE.LinearFilter
    texture.generateMipmaps = false
    const picture: Picture = { texture }
    cache.current.set(project._id, picture)
    return picture
  }
}

function videoFor(picture: Picture, src: string) {
  if (picture.video) return picture.video
  const v = document.createElement('video')
  v.crossOrigin = 'anonymous'
  v.muted = true
  v.loop = true
  v.playsInline = true
  v.preload = 'auto'
  v.src = src
  picture.video = v
  return v
}

// ---------------------------------------------------------------- the overlay

type Fonts = { sans: string; mono: string }

function readFonts(): Fonts {
  const probe = document.createElement('span')
  probe.className = 'font-mono'
  document.body.appendChild(probe)
  const mono = getComputedStyle(probe).fontFamily
  probe.remove()
  return { sans: getComputedStyle(document.body).fontFamily, mono }
}

const pad = (n: number) => String(n).padStart(2, '0')

/** what's drawn over the picture: the channel number for a moment after each change, and a station mark */
function drawOverlay(
  ctx: CanvasRenderingContext2D,
  o: {
    fonts: Fonts
    index: number
    osd: boolean
  }
) {
  const { width: cw, height: ch } = ctx.canvas
  ctx.clearRect(0, 0, cw, ch)
  // the glass curves the edges away: keep everything inside
  const mx = cw * 0.1
  ctx.textBaseline = 'alphabetic'
  ctx.shadowColor = 'rgba(0,0,0,0.6)'
  ctx.shadowBlur = ch * 0.012

  if (o.osd) {
    ctx.font = `${ch * 0.075}px ${o.fonts.mono}`
    ctx.fillStyle = 'rgba(220,255,230,0.95)'
    ctx.fillText(`CH ${pad(o.index + 1)}`, mx, ch * 0.17)
  }
  // the station mark, top right
  ctx.font = `${ch * 0.032}px ${o.fonts.mono}`
  ctx.textAlign = 'right'
  ctx.fillStyle = 'rgba(255,255,255,0.55)'
  ctx.fillText('Studio Pilz', cw - mx, ch * 0.15)
  ctx.textAlign = 'left'
}

function Screen({
  projects,
  current,
  small,
  motion,
}: {
  projects: Project[]
  current: number
  small: boolean
  motion: boolean
}) {
  const geometry = useMemo(() => screenGeometry(0.12), [])
  const pictures = usePictures()
  const overlay = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = small ? 900 : 1400
    canvas.height = Math.round(canvas.width / (SW / SH))
    const texture = new THREE.CanvasTexture(canvas)
    texture.minFilter = THREE.LinearFilter
    texture.generateMipmaps = false
    return { canvas, ctx: canvas.getContext('2d')!, texture }
  }, [small])
  const fonts = useMemo(() => readFonts(), [])
  const uniforms = useMemo(
    () => ({
      uMap: { value: null as THREE.Texture | null },
      uCrop: { value: new THREE.Vector4(1, 1, 0, 0) },
      uHasMap: { value: 0 },
      uOverlay: { value: overlay.texture },
      uTime: { value: 0 },
      uChange: { value: 10 },
      uLines: { value: 120 },
      uMotion: { value: motion ? 1 : 0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  )
  const changedAt = useRef(-10)
  const videoActive = useRef<HTMLVideoElement | null>(null)
  // what the overlay last showed, so it's only redrawn when something changes
  const drawn = useRef('')

  useEffect(
    () => () => {
      geometry.dispose()
      overlay.texture.dispose()
    },
    [geometry, overlay]
  )

  // a new channel: static, then the new picture
  useEffect(() => {
    const project = projects[current]
    if (!project) return
    changedAt.current = performance.now() / 1000
    const picture = pictures(project, small)
    // neighbours load in the background so the next change is instant
    for (const j of [current - 1, current + 1]) if (projects[j]) pictures(projects[j], small)

    videoActive.current?.pause()
    videoActive.current = null
    uniforms.uMap.value = picture.texture
    const src = project.coverVideo?.url
    if (!src || !motion) return
    const video = videoFor(picture, src)
    video.play().catch(() => {})
    videoActive.current = video
    // the still holds the screen until the video has a frame to show
    const vt = new THREE.VideoTexture(video)
    vt.minFilter = THREE.LinearFilter
    const swap = () => {
      if (videoActive.current === video) uniforms.uMap.value = vt
    }
    if (video.readyState >= 2) swap()
    else video.addEventListener('loadeddata', swap, { once: true })
    return () => {
      video.removeEventListener('loadeddata', swap)
      video.pause()
      vt.dispose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, projects, small, motion])

  useFrame((state) => {
    const now = performance.now() / 1000
    const since = now - changedAt.current
    uniforms.uTime.value = state.clock.elapsedTime
    uniforms.uChange.value = since
    // scanlines about three device pixels apart, whatever the size
    uniforms.uLines.value = Math.max(70, (state.size.height * 0.55) / 3)

    const map = uniforms.uMap.value
    const img = map?.image as { width?: number; height?: number; videoWidth?: number; videoHeight?: number } | undefined
    const iw = img?.videoWidth || img?.width || 0
    const ih = img?.videoHeight || img?.height || 0
    uniforms.uHasMap.value = iw && ih ? 1 : 0
    if (iw && ih) {
      // cover: crop whichever way the picture overflows the tube
      const a = iw / ih / (SW / SH)
      const sx = a > 1 ? 1 / a : 1
      const sy = a > 1 ? 1 : a
      uniforms.uCrop.value.set(sx, sy, (1 - sx) / 2, (1 - sy) / 2)
    }

    // the channel number shows for a moment after each change
    const osd = since < 1.8
    const key = `${current}|${osd}`
    if (key === drawn.current) return
    drawn.current = key
    drawOverlay(overlay.ctx, { fonts, index: current, osd })
    overlay.texture.needsUpdate = true
  })

  return (
    <mesh geometry={geometry} position={[LX, 0, FRONT - 0.02]}>
      <shaderMaterial uniforms={uniforms} vertexShader={screenVertex} fragmentShader={screenFragment} />
    </mesh>
  )
}

// ---------------------------------------------------------------- the control panel

// the panel's layout, measured down from its top edge
const PANEL = {
  grille: [0.22, 1.5] as const,
  numbers: 1.66,
  buttons: 1.84,
  flap: [2.04, 2.56] as const,
  icons: 2.72,
  knobs: 2.93,
}
const BUTTON_XS = [-0.5, -0.3, -0.1, 0.1, 0.3, 0.5]
const KNOB_XS = [-0.48, -0.24, 0, 0.24, 0.48]
const py = (fromTop: number) => LH / 2 - fromTop

/** the printing on the panel: programme numbers, the badge, the little control icons */
function PanelPrint({ fonts }: { fonts: Fonts }) {
  const texture = useMemo(() => {
    const scale = 400 // px per unit
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(PW * scale)
    canvas.height = Math.round(LH * scale)
    const ctx = canvas.getContext('2d')!
    const X = (x: number) => (x + PW / 2) * scale
    const Y = (fromTop: number) => fromTop * scale
    // the speaker grille: slots cut across the top, each with a lit lower lip
    const [g0, g1] = PANEL.grille
    const slots = 15
    for (let i = 0; i < slots; i++) {
      const y = Y(g0 + ((g1 - g0) * (i + 0.5)) / slots)
      const h = 0.026 * scale
      ctx.fillStyle = 'rgba(70,52,30,0.5)'
      ctx.fillRect(X(-PW * 0.42), y - h / 2, PW * 0.84 * scale, h)
      ctx.fillStyle = 'rgba(255,250,240,0.45)'
      ctx.fillRect(X(-PW * 0.42), y + h / 2, PW * 0.84 * scale, 0.006 * scale)
    }
    ctx.fillStyle = COLORS.ink
    ctx.strokeStyle = COLORS.ink
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `600 ${0.075 * scale}px ${fonts.sans}`
    ;['1', '2', '3', '4', '5', 'AV'].forEach((label, i) => ctx.fillText(label, X(BUTTON_XS[i]), Y(PANEL.numbers)))
    // the badge on the flap
    ctx.font = `700 ${0.085 * scale}px ${fonts.sans}`
    ctx.letterSpacing = `${0.012 * scale}px`
    ctx.fillText('STUDIO PILZ', X(0), Y((PANEL.flap[0] + PANEL.flap[1]) / 2))
    ctx.letterSpacing = '0px'
    // icons: volume, brightness, contrast, headphones, power
    const iy = Y(PANEL.icons)
    const r = 0.032 * scale
    ctx.lineWidth = 0.009 * scale
    const [vol, sun, con, phones, power] = KNOB_XS.map(X)
    ctx.beginPath()
    ctx.moveTo(vol - r * 1.3, iy + r * 0.8)
    ctx.lineTo(vol + r * 1.3, iy + r * 0.8)
    ctx.lineTo(vol + r * 1.3, iy - r * 0.8)
    ctx.closePath()
    ctx.fill()
    ctx.beginPath()
    ctx.arc(sun, iy, r * 0.5, 0, Math.PI * 2)
    ctx.fill()
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2
      ctx.beginPath()
      ctx.moveTo(sun + Math.cos(a) * r * 0.8, iy + Math.sin(a) * r * 0.8)
      ctx.lineTo(sun + Math.cos(a) * r * 1.2, iy + Math.sin(a) * r * 1.2)
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.arc(con, iy, r, 0, Math.PI * 2)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(con, iy, r, -Math.PI / 2, Math.PI / 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(phones, iy + r * 0.3, r, Math.PI, 0)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(power, iy, r, -Math.PI * 0.3, Math.PI * 1.3)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(power, iy - r * 1.2)
    ctx.lineTo(power, iy)
    ctx.stroke()
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return t
  }, [fonts])
  useEffect(() => () => texture.dispose(), [texture])
  return (
    // just in front of the flap, so the badge printed on it shows
    <mesh position={[PX, 0, FRONT + 0.046]}>
      <planeGeometry args={[PW, LH]} />
      <meshStandardMaterial map={texture} transparent depthWrite={false} roughness={0.6} />
    </mesh>
  )
}

function ControlPanel({ turn }: { turn: RefObject<number> }) {
  const fonts = useMemo(() => readFonts(), [])
  const outline = useMemo(() => frame([PW, LH, 0.12], [PW - 0.07, LH - 0.07, 0.09], 0.02, 0.012, 2), [])
  const knob = useRef<THREE.Mesh>(null)
  useFrame(() => {
    if (knob.current) knob.current.rotation.y = turn.current ?? 0
  })
  useEffect(() => () => outline.dispose(), [outline])
  return (
    <group>
      <mesh geometry={outline} position={[PX, 0, FRONT]}>
        <meshStandardMaterial color={COLORS.body} roughness={0.5} />
      </mesh>
      {/* programme buttons */}
      {BUTTON_XS.map((x) => (
        <RoundedBox key={x} args={[0.13, 0.12, 0.1]} radius={0.02} smoothness={2} position={[PX + x, py(PANEL.buttons), FRONT + 0.03]}>
          <meshStandardMaterial color={COLORS.button} roughness={0.35} />
        </RoundedBox>
      ))}
      {/* the flap that hides the fine tuning */}
      <RoundedBox
        args={[PW * 0.88, PANEL.flap[1] - PANEL.flap[0], 0.06]}
        radius={0.025}
        smoothness={3}
        position={[PX, py((PANEL.flap[0] + PANEL.flap[1]) / 2), FRONT + 0.01]}
      >
        <meshStandardMaterial color={COLORS.body} roughness={0.45} />
      </RoundedBox>
      {/* volume, brightness, contrast knobs, the headphone socket, the power button */}
      {KNOB_XS.slice(0, 3).map((x, i) => (
        <mesh key={x} ref={i === 0 ? knob : undefined} rotation-x={Math.PI / 2} position={[PX + x, py(PANEL.knobs), FRONT + 0.05]}>
          <cylinderGeometry args={[0.065, 0.07, 0.1, 24]} />
          <meshStandardMaterial color={COLORS.button} roughness={0.35} />
        </mesh>
      ))}
      <mesh position={[PX + KNOB_XS[3], py(PANEL.knobs), FRONT + 0.012]}>
        <torusGeometry args={[0.04, 0.016, 8, 20]} />
        <meshStandardMaterial color={COLORS.button} roughness={0.4} />
      </mesh>
      <mesh rotation-x={Math.PI / 2} position={[PX + KNOB_XS[4], py(PANEL.knobs), FRONT + 0.06]}>
        <cylinderGeometry args={[0.09, 0.095, 0.12, 28]} />
        <meshStandardMaterial color={COLORS.button} roughness={0.3} />
      </mesh>
      <PanelPrint fonts={fonts} />
    </group>
  )
}

// ---------------------------------------------------------------- the set

function Television({
  projects,
  current,
  pushRef,
  small,
  motion,
}: {
  projects: Project[]
  current: number
  pushRef: RefObject<number>
  small: boolean
  motion: boolean
}) {
  const group = useRef<THREE.Group>(null)
  const pointer = useRef({ x: 0, y: 0 })
  // the volume knob turns a notch with each channel
  const turn = useRef(0)

  const geometry = useMemo(
    () => ({
      // the raised rim around the whole front
      rim: frame([W - 0.02, H - 0.02, 0.3], [W - RIM * 2 + 0.06, H - RIM * 2 + 0.06, 0.12], 0.1, 0.03),
      // the frame around the tube
      surround: frame([LW, LH, 0.12], [SW + 0.2, SH + 0.2, 0.62], 0.02, 0.012, 2),
      // the tube's rubber gasket
      gasket: frame([SW + 0.2, SH + 0.2, 0.62], [SW - 0.04, SH - 0.04, 0.5], 0.07, 0.035),
    }),
    []
  )
  useEffect(() => () => Object.values(geometry).forEach((g) => g.dispose()), [geometry])

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      pointer.current = { x: (e.clientX / window.innerWidth) * 2 - 1, y: (e.clientY / window.innerHeight) * 2 - 1 }
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [])

  useFrame((state, delta) => {
    const g = group.current
    if (!g) return
    const t = state.clock.elapsedTime
    const k = 1 - Math.exp(-delta * 3)
    // almost straight on, so the screen reads; it leans a touch toward the cursor
    const yaw = -0.1 + pointer.current.x * 0.08 + (motion ? Math.sin(t * 0.4) * 0.02 : 0)
    const pitch = 0.03 + pointer.current.y * 0.04 + (motion ? Math.sin(t * 0.33) * 0.008 : 0)
    g.rotation.y += (yaw - g.rotation.y) * k
    g.rotation.x += (pitch - g.rotation.x) * k
    turn.current += (current * 0.7 - turn.current) * (1 - Math.exp(-delta * 8))

    // frame the whole set in whatever box it's given, easing in a touch through a channel
    const camera = state.camera as THREE.PerspectiveCamera
    const aspect = state.size.width / state.size.height
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    const tall = H + CRT.ABOVE + CRT.BELOW
    const fit = Math.max((tall * CRT.MARGIN) / 2 / tan, (W * CRT.MARGIN) / 2 / (tan * aspect)) + D / 2
    const z = fit / (pushRef.current ?? 1)
    camera.position.z += (z - camera.position.z) * k
    const cy = (CRT.ABOVE - CRT.BELOW) / 2
    camera.position.y = cy
    camera.lookAt(0, cy, 0)
  })

  return (
    <group ref={group}>
      {/* the cabinet and its raised rim */}
      <RoundedBox args={[W, H, D]} radius={0.3} smoothness={small ? 3 : 5}>
        <meshStandardMaterial color={COLORS.body} roughness={0.5} />
      </RoundedBox>
      <mesh geometry={geometry.rim} position={[0, 0, FRONT - 0.02]}>
        <meshStandardMaterial color={COLORS.body} roughness={0.45} />
      </mesh>

      {/* the tube, in its surround */}
      <mesh geometry={geometry.surround} position={[LX, 0, FRONT]}>
        <meshStandardMaterial color={COLORS.body} roughness={0.5} />
      </mesh>
      <mesh geometry={geometry.gasket} position={[LX, 0, FRONT - 0.02]}>
        <meshStandardMaterial color={COLORS.rubber} roughness={0.7} />
      </mesh>
      <Screen projects={projects} current={current} small={small} motion={motion} />

      <ControlPanel turn={turn} />

      {/* the telescopic antenna, pushed most of the way in */}
      <group position={[W / 2 - 0.95, H / 2 - 0.05, -0.4]}>
        <mesh position-y={0.28}>
          <cylinderGeometry args={[0.05, 0.05, 0.5, 16]} />
          <meshStandardMaterial color={COLORS.chrome} metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh position-y={0.6}>
          <cylinderGeometry args={[0.032, 0.032, 0.2, 12]} />
          <meshStandardMaterial color={COLORS.chrome} metalness={0.9} roughness={0.2} />
        </mesh>
      </group>

      {/* the stand */}
      <mesh position={[0, -H / 2 - CRT.BELOW / 2 + 0.02, 0.1]}>
        <boxGeometry args={[W * 0.8, CRT.BELOW, D * 0.8]} />
        <meshStandardMaterial color={COLORS.relief} roughness={0.6} />
      </mesh>

      {/* a soft shadow beneath */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -H / 2 - CRT.BELOW + 0.02, 0]}>
        <planeGeometry args={[W * 1.6, D * 2]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          vertexShader={`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`}
          fragmentShader={`varying vec2 vUv; void main(){ vec2 c = (vUv - 0.5) * vec2(1.0, 1.3); float a = smoothstep(0.5, 0.0, length(c)); gl_FragColor = vec4(0.0, 0.0, 0.0, a * a * 0.35); }`}
        />
      </mesh>
    </group>
  )
}

/**
 * Our projects playing on our Telefunken, modelled in 3D. Changing channel brings static
 * and a roll of the picture; a project with a cover video plays it on the tube.
 */
export default function CrtTelevision({
  projects,
  current,
  pushRef,
}: {
  projects: Project[]
  current: number
  /** 1 → ~1.03 as a channel is scrolled through: the camera eases in */
  pushRef: RefObject<number>
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(true)
  const [small] = useState(() => typeof window !== 'undefined' && window.innerWidth < 768)
  const [motion] = useState(
    () => typeof window === 'undefined' || !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )

  // nothing to draw while it's off screen
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [])

  return (
    <div ref={ref} className="absolute inset-0">
      <Canvas
        frameloop={visible ? 'always' : 'never'}
        dpr={[1, small ? 1.5 : 2]}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        camera={{ position: [0, 0.16, 20], fov: 24, near: 0.1, far: 80 }}
        style={{ background: 'transparent' }}
      >
        <Environment resolution={small ? 64 : 128}>
          <Lightformer form="rect" intensity={2.6} position={[0, 5, 3]} scale={[10, 2, 1]} />
          <Lightformer form="rect" intensity={1.6} position={[-6, 1, 3]} rotation-y={Math.PI / 3} scale={[3, 6, 1]} />
          <Lightformer form="rect" intensity={1} position={[6, 2, 1]} rotation-y={-Math.PI / 3} scale={[3, 6, 1]} />
        </Environment>
        <ambientLight intensity={0.3} />
        <directionalLight position={[-4, 6, 7]} intensity={1.3} />
        <Television
          projects={projects}
          current={current}
          pushRef={pushRef}
          small={small}
          motion={motion}
        />
      </Canvas>
    </div>
  )
}
