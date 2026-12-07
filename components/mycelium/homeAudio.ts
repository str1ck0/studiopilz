import { Synth, noteFor } from '@/lib/synth'

/**
 * The home page's sound. Two kinds:
 *
 * Touching the glass mushroom always sounds, since it's a deliberate act: a tap rings it
 * like a wine glass (each tap the next note of the scale, so tapping plays a little tune),
 * holding the cap makes it sing like a wet finger on a glass rim, rising as it's stretched,
 * and letting go twangs it, wobbling as it springs back.
 *
 * Once sound is switched on there's also the network itself: a low hum from underground
 * that grows muffled as you dive into the threads and opens up as you pull back out, a
 * crackle of tiny sparks while the threads unravel, current running through the threads as
 * you scroll (a soft electric hum, and pulses that zip from one side to the other), a whoosh when a fast scroll spins the
 * mushroom, a soft blip when it hops on its own, and a swell as you glide into it.
 */

/** what the mushroom is doing this frame */
export type HomeFrame = {
  /** where along the journey (in screen heights) */
  u: number
  dt: number
  /** how fast the threads are unravelling (growth per second) */
  growth: number
  /** how fast it spins (radians per second) */
  spin: number
  dragging: boolean
  /** how far the cap is pulled sideways, and stretched (0 = at rest) */
  bend: number
  stretch: number
  /** 0 → 1 over the glide into the mushroom */
  door: number
  /** it just hopped on its own */
  hop: boolean
}

type Live = {
  /** the current in the threads: a soft hum that rises with the scroll */
  current: GainNode
  currentTone: BiquadFilterNode
  drone: BiquadFilterNode
  shimmer: GainNode
  whoosh: { gain: GainNode; filter: BiquadFilterNode }
  bus: GainNode
}

const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1)
const smooth = (t: number) => t * t * (3 - 2 * t)

export class HomeAudio extends Synth {
  private step = 0
  private hum: { out: GainNode; oscs: { o: OscillatorNode; k: number }[]; base: number } | null = null
  private live: Live | null = null
  private sparks = 0
  private arrived = false
  private releasedAt = 0
  private lastU: number | null = null
  private speed = 0
  private zips = 0

  // ------------------------------------------------------------ touching the glass

  /** the next note of the tune */
  private nextNote() {
    // wanders up and down the scale, mostly in steps
    this.step += Math.random() < 0.7 ? 1 : Math.random() < 0.5 ? 2 : -1
    if (this.step > 9) this.step = 3
    if (this.step < 0) this.step = 2
    return noteFor(this.step + 5)
  }

  /** a glass ringing: partials like a struck wine glass */
  private ring(freq: number, gain: number, t: number) {
    const out = this.out((Math.random() - 0.5) * 0.4, gain, 1.2)
    this.tone('sine', freq, out, t, 0.002, 0.55, 2.6)
    this.tone('sine', freq * 1.003, out, t, 0.002, 0.2, 2.2)
    this.tone('sine', freq * 2.32, out, t, 0.001, 0.22, 1.1)
    this.tone('sine', freq * 4.25, out, t, 0.001, 0.08, 0.45)
    this.tone('sine', freq * 6.63, out, t, 0.001, 0.03, 0.18)
  }

  /** a tap: it rings, and puffs its spores */
  chime() {
    // a pull just ended in a twang: that's this click
    if (performance.now() - this.releasedAt < 250) return
    const ctx = this.wake()
    const t = ctx.currentTime + 0.01
    this.ring(this.nextNote() * 2, 0.32, t)
    const out = this.out(0, 0.12, 0.4)
    this.noiseBurst(out, t + 0.02, 'highpass', 3500, 0.7, 0.5, 0.18, 0.01)
  }

  /** the cap is taken hold of: the glass starts to sing (silent until it's pulled) */
  grab() {
    const ctx = this.wake()
    this.hum?.out.gain.setTargetAtTime(0, ctx.currentTime, 0.03)
    const t = ctx.currentTime
    const base = noteFor(this.step + 5) * 2
    const out = this.out(0, 0, 0.9)
    out.gain.value = 0
    const oscs: { o: OscillatorNode; k: number }[] = []
    for (const [k, level] of [
      [1, 0.5],
      [1.004, 0.35],
      [2.32, 0.05],
    ] as const) {
      const o = ctx.createOscillator()
      o.frequency.value = base * k
      const g = ctx.createGain()
      g.gain.value = level
      o.connect(g).connect(out)
      o.start(t)
      oscs.push({ o, k })
    }
    this.hum = { out, oscs, base }
  }

  private endHum(fade = 0.06) {
    const h = this.hum
    if (!h || !this.ctx) return
    const now = this.ctx.currentTime
    h.out.gain.cancelScheduledValues(now)
    h.out.gain.setTargetAtTime(0, now, fade)
    h.oscs.forEach(({ o }) => o.stop(now + fade * 8))
    this.hum = null
  }

  /** let go after a pull: it twangs back and forth as it springs home */
  release(pull: number, stretch: number) {
    const ctx = this.ctx
    if (!ctx) return
    this.releasedAt = performance.now()
    this.endHum()
    const t = ctx.currentTime + 0.01
    // the note it was stretched to
    const step = this.step + 5 + Math.round(stretch * 6)
    const f = noteFor(step) * 2
    const amount = Math.min(pull + Math.abs(stretch), 1.5)
    const out = this.out(0, 0.3 * Math.min(0.4 + amount, 1), 1)
    const o = ctx.createOscillator()
    o.type = 'sine'
    const n = 96
    const curve = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      const s = (i / (n - 1)) * 1.4
      curve[i] = f * (1 + 0.09 * amount * Math.exp(-3.5 * s) * Math.cos(15 * s))
    }
    o.frequency.setValueCurveAtTime(curve, t, 1.4)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(0.5, t + 0.005)
    env.gain.exponentialRampToValueAtTime(0.0001, t + 1.5)
    o.connect(env).connect(out)
    o.start(t)
    o.stop(t + 1.55)
    this.ring(f, 0.18, t)
  }

  /** let go without pulling (a tap): the hum just stops; the tap itself rings */
  letGo() {
    this.endHum(0.02)
  }

  // ------------------------------------------------------------ the network

  setAmbient(on: boolean) {
    if (!on) {
      this.ambience?.stop()
      this.ambience = null
      this.live = null
      return
    }
    if (this.ambience) return
    const ctx = this.ready()
    const nodes: AudioScheduledSourceNode[] = []
    const timers: number[] = []
    const { bus, stop } = this.fadingBus(nodes, timers, 4)

    // the hum underground: G and D, low and slow, through a filter the dive closes
    const drone = ctx.createBiquadFilter()
    drone.type = 'lowpass'
    drone.frequency.value = 900
    drone.Q.value = 0.7
    drone.connect(bus)
    const voices: [number, number][] = [
      [noteFor(-5), 0.13],
      [noteFor(-2), 0.07],
      [noteFor(0) * 1.002, 0.05],
      [noteFor(3), 0.02],
    ]
    voices.forEach(([f, level], k) => {
      const o = ctx.createOscillator()
      o.type = k === 1 ? 'triangle' : 'sine'
      o.frequency.value = f
      const g = ctx.createGain()
      g.gain.value = level
      o.connect(g).connect(drone)
      o.start()
      nodes.push(o)
      // each breathes at its own pace
      this.lfo(0.05 + k * 0.031, level * 0.45, g.gain, nodes)
    })
    // soil: a little dark air
    this.noiseLoop('lowpass', 260, 0.5, 0.05, drone, nodes)

    // the glide in: a high shimmer that swells as you near the glass
    const shimmer = ctx.createGain()
    shimmer.gain.value = 0
    const shimmerOut = this.out(0, 1, 1.5)
    shimmer.connect(shimmerOut)
    for (const [k, level] of [
      [4, 0.05],
      [6, 0.03],
      [8.01, 0.02],
    ] as const) {
      const o = ctx.createOscillator()
      o.frequency.value = noteFor(0) * k
      const g = ctx.createGain()
      g.gain.value = level
      o.connect(g).connect(shimmer)
      o.start()
      nodes.push(o)
    }

    // the whoosh of a fast spin
    const whoosh = this.noiseLoop('bandpass', 500, 1.2, 0, bus, nodes)

    // the current in the threads: airy noise and a faint fifth, trembling like a live wire,
    // silent until you scroll
    const current = ctx.createGain()
    current.gain.value = 0
    const currentOut = this.out(0, 1, 0.9)
    current.connect(currentOut)
    const tremble = ctx.createGain()
    tremble.gain.value = 0.6
    tremble.connect(current)
    const buzz = ctx.createOscillator()
    buzz.frequency.value = 38
    const depth = ctx.createGain()
    depth.gain.value = 0.4
    buzz.connect(depth).connect(tremble.gain)
    buzz.start()
    nodes.push(buzz)
    const air = this.noiseLoop('bandpass', 2600, 1.6, 0.5, tremble, nodes)
    for (const [f, level] of [
      [noteFor(10), 0.05],
      [noteFor(12) * 1.003, 0.03],
    ] as const) {
      const o = ctx.createOscillator()
      o.frequency.value = f
      const g = ctx.createGain()
      g.gain.value = level
      o.connect(g).connect(tremble)
      o.start()
      nodes.push(o)
    }

    this.live = { current, currentTone: air.filter, drone, shimmer, whoosh, bus }
    this.ambience = { stop }
  }

  /** a spark as a thread unravels: a tiny crackle, now and then a glint of a note */
  private spark() {
    const ctx = this.ctx!
    const t = ctx.currentTime + 0.005 + Math.random() * 0.03
    const out = this.out(Math.random() * 1.6 - 0.8, 1, 0.7)
    if (Math.random() < 0.12) {
      this.tone('sine', noteFor(10 + Math.floor(Math.random() * 6)), out, t, 0.002, 0.025, 0.5)
    } else {
      this.noiseBurst(out, t, 'bandpass', 2500 + Math.random() * 4500, 6, 0.05 + Math.random() * 0.04, 0.012)
    }
  }

  /** a pulse of current along a thread: a soft rising zip that travels across */
  private zip() {
    const ctx = this.ctx!
    const t = ctx.currentTime + 0.01 + Math.random() * 0.04
    const len = 0.16 + Math.random() * 0.14
    const from = Math.random() < 0.5 ? -0.8 : 0.8
    const pan = ctx.createStereoPanner()
    pan.pan.setValueAtTime(from, t)
    pan.pan.linearRampToValueAtTime(-from * 0.6, t + len)
    const g = ctx.createGain()
    g.gain.value = 0.035
    pan.connect(g)
    g.connect(this.dry)
    const send = ctx.createGain()
    send.gain.value = 1.4
    g.connect(send).connect(this.wet)
    const f = noteFor(9 + Math.floor(Math.random() * 5))
    const o = this.tone('sine', f, pan, t, 0.01, 0.5, len)
    o.frequency.setValueAtTime(f, t)
    o.frequency.exponentialRampToValueAtTime(f * 2, t + len)
    // and its fizz, a little behind
    this.noiseBurst(pan, t + 0.02, 'bandpass', 4200 + Math.random() * 2000, 3, 0.12, len * 0.8, 0.02)
  }

  /** called every frame by the mushroom */
  frame(f: HomeFrame) {
    const ctx = this.ctx
    if (!ctx || ctx.state !== 'running') return
    const now = ctx.currentTime

    // the glass singing while it's held
    if (this.hum) {
      const pull = Math.min(f.bend / 1.2 + Math.abs(f.stretch) * 1.6, 1)
      this.hum.out.gain.setTargetAtTime(f.dragging ? 0.03 + pull * 0.22 : 0, now, 0.05)
      const k = Math.pow(2, (f.stretch * 8) / 12)
      for (const { o, k: m } of this.hum.oscs) o.frequency.setTargetAtTime(this.hum.base * m * k, now, 0.04)
    }

    const live = this.live
    if (!live) return

    // how fast you're scrolling through the network (screen heights a second, eased)
    const du = this.lastU === null ? 0 : Math.abs(f.u - this.lastU)
    this.lastU = f.u
    const rate = f.dt > 0 ? Math.min(du / f.dt, 4) : 0
    this.speed += (rate - this.speed) * Math.min(f.dt * 4, 1)

    // current runs through the threads as you scroll, gentle, and hushed inside the glass
    const quiet = 1 - f.door
    const flow = Math.min(this.speed / 1.2, 1) * quiet
    live.current.gain.setTargetAtTime(flow * 0.05, now, 0.2)
    live.currentTone.frequency.setTargetAtTime(1800 + flow * 2600, now, 0.2)
    this.zips += flow * 2.2 * f.dt
    if (this.zips >= 1) {
      this.zips = 0
      if (Math.random() < 0.85) this.zip()
    }

    // muffled down in the threads, open again as you pull back out
    const dive = smooth(clamp01((f.u - 1.3) / 0.9)) * (1 - smooth(clamp01((f.u - 2.4) / 0.7)))
    live.drone.frequency.setTargetAtTime(1100 - dive * 820 + f.door * 1500, now, 0.25)

    // sparks while the threads unravel
    this.sparks += Math.min(f.growth * 30, 22) * f.dt
    let n = 0
    while (this.sparks >= 1 && n < 3) {
      this.sparks -= 1
      n++
      this.spark()
    }
    if (this.sparks > 3) this.sparks = 0

    // a fast spin whooshes
    const spin = Math.max(Math.abs(f.spin) - 1.5, 0)
    live.whoosh.gain.gain.setTargetAtTime(Math.min(spin / 14, 1) * 0.18, now, 0.12)
    live.whoosh.filter.frequency.setTargetAtTime(300 + Math.abs(f.spin) * 90, now, 0.12)

    // a little blip when it hops on its own
    if (f.hop) {
      const out = this.out((Math.random() - 0.5) * 0.3, 0.12, 0.8)
      const o = this.tone('sine', noteFor(this.step + 7), out, now + 0.01, 0.004, 0.5, 0.25)
      o.frequency.setValueAtTime(noteFor(this.step + 5), now + 0.01)
      o.frequency.exponentialRampToValueAtTime(noteFor(this.step + 8), now + 0.12)
    }

    // the glide in: the shimmer swells, and arriving rings a chord
    live.shimmer.gain.setTargetAtTime(smooth(f.door), now, 0.15)
    if (f.door > 0.97 && !this.arrived) {
      this.arrived = true
      const t = now + 0.02
      ;[0, 2, 4, 5].forEach((s, k) => this.ring(noteFor(5 + s) * 2, 0.16, t + k * 0.07))
    }
    if (f.door < 0.5) this.arrived = false
  }

  dispose() {
    this.endHum(0.02)
    this.live = null
    super.dispose()
  }
}
