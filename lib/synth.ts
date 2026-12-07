import { audioContext, wakeAudio } from './sound'

/**
 * The building blocks every sound on the site is made from: tones, filtered noise, and a
 * shared room (a reverb) so everything sits in the same space. All made in the browser,
 * so there's nothing to download.
 *
 * Each page's sound (home, forest) is one of these, with its own output that it can fade
 * and let go of; they all share the one audio context from lib/sound.
 */

const PENTATONIC = [0, 2, 4, 7, 9]
const ROOT = 196 // G3

/** the i-th note of the scale, rising (negative goes down) */
export function noteFor(i: number) {
  const octave = Math.floor(i / PENTATONIC.length)
  const step = PENTATONIC[((i % PENTATONIC.length) + PENTATONIC.length) % PENTATONIC.length]
  return ROOT * Math.pow(2, octave + step / 12)
}

export type Ambience = { stop: () => void }

export class Synth {
  ctx: AudioContext | null = null
  protected master!: GainNode
  protected dry!: GainNode
  protected wet!: GainNode
  protected noise!: AudioBuffer
  protected ambience: Ambience | null = null

  /** builds this page's output on the shared context (suspended until a tap wakes it) */
  protected ready() {
    if (this.ctx) return this.ctx
    const ctx = audioContext()
    this.ctx = ctx
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -14
    comp.ratio.value = 4
    comp.connect(ctx.destination)
    this.master = ctx.createGain()
    this.master.gain.value = 0.8
    this.master.connect(comp)
    this.dry = ctx.createGain()
    this.dry.connect(this.master)
    const reverb = ctx.createConvolver()
    reverb.buffer = this.impulse(3.2)
    this.wet = ctx.createGain()
    this.wet.gain.value = 0.55
    this.wet.connect(reverb).connect(this.master)
    this.noise = this.makeNoise(4)
    return ctx
  }

  /** call from inside a tap: makes sure sound can play */
  wake() {
    this.ready()
    return wakeAudio()
  }

  // ------------------------------------------------------------ building blocks

  private impulse(seconds: number) {
    const ctx = this.ctx!
    const len = Math.floor(ctx.sampleRate * seconds)
    const buf = ctx.createBuffer(2, len, ctx.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch)
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6)
    }
    return buf
  }

  private makeNoise(seconds: number) {
    const ctx = this.ctx!
    const len = Math.floor(ctx.sampleRate * seconds)
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = buf.getChannelData(0)
    // pinkish: softer than white noise
    let b0 = 0,
      b1 = 0,
      b2 = 0
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1
      b0 = 0.997 * b0 + w * 0.029
      b1 = 0.985 * b1 + w * 0.032
      b2 = 0.95 * b2 + w * 0.048
      d[i] = (b0 + b1 + b2 + w * 0.02) * 2.2
    }
    return buf
  }

  /** an output for one sound: panned, and sent to both the room and the reverb */
  protected out(pan: number, gain: number, wet = 1) {
    const ctx = this.ctx!
    const g = ctx.createGain()
    g.gain.value = gain
    const p = ctx.createStereoPanner()
    p.pan.value = Math.max(-1, Math.min(1, pan))
    g.connect(p)
    p.connect(this.dry)
    const send = ctx.createGain()
    send.gain.value = wet
    p.connect(send).connect(this.wet)
    return g
  }

  protected tone(type: OscillatorType, freq: number, to: AudioNode, t: number, a: number, peak: number, decay: number) {
    const ctx = this.ctx!
    const o = ctx.createOscillator()
    o.type = type
    o.frequency.value = freq
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(peak, t + a)
    env.gain.exponentialRampToValueAtTime(0.0001, t + a + decay)
    o.connect(env).connect(to)
    o.start(t)
    o.stop(t + a + decay + 0.05)
    return o
  }

  protected noiseBurst(
    to: AudioNode,
    t: number,
    filter: BiquadFilterType,
    f: number,
    q: number,
    peak: number,
    decay: number,
    attack = 0.002
  ) {
    const ctx = this.ctx!
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    src.loop = true
    const bq = ctx.createBiquadFilter()
    bq.type = filter
    bq.frequency.value = f
    bq.Q.value = q
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(peak, t + attack)
    env.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
    src.connect(bq).connect(env).connect(to)
    src.start(t, Math.random() * 3)
    src.stop(t + attack + decay + 0.05)
    return bq
  }

  /** endless filtered noise, for wind, water and air */
  protected noiseLoop(filter: BiquadFilterType, f: number, q: number, gain: number, to: AudioNode, keep: AudioScheduledSourceNode[]) {
    const ctx = this.ctx!
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    src.loop = true
    const bq = ctx.createBiquadFilter()
    bq.type = filter
    bq.frequency.value = f
    bq.Q.value = q
    const g = ctx.createGain()
    g.gain.value = gain
    src.connect(bq).connect(g).connect(to)
    src.start(0, Math.random() * 3)
    keep.push(src)
    return { gain: g, filter: bq }
  }

  /** a slow wobble on a setting */
  protected lfo(rate: number, depth: number, target: AudioParam, keep: AudioScheduledSourceNode[]) {
    const ctx = this.ctx!
    const o = ctx.createOscillator()
    o.frequency.value = rate
    const g = ctx.createGain()
    g.gain.value = depth
    o.connect(g).connect(target)
    o.start()
    keep.push(o)
  }

  /** a bus for background sound that fades in, and a way to fade it out and let it go */
  protected fadingBus(keep: AudioScheduledSourceNode[], timers: number[], seconds = 3) {
    const ctx = this.ctx!
    const bus = ctx.createGain()
    bus.gain.setValueAtTime(0, ctx.currentTime)
    bus.gain.linearRampToValueAtTime(1, ctx.currentTime + seconds)
    bus.connect(this.master)
    const stop = () => {
      timers.forEach((t) => window.clearTimeout(t))
      const now = ctx.currentTime
      bus.gain.cancelScheduledValues(now)
      bus.gain.setValueAtTime(bus.gain.value, now)
      bus.gain.linearRampToValueAtTime(0, now + 0.8)
      window.setTimeout(() => {
        keep.forEach((n) => {
          try {
            n.stop()
          } catch {}
        })
        bus.disconnect()
      }, 900)
    }
    return { bus, stop }
  }

  /** stop everything and let go of this page's output (the shared context stays) */
  dispose() {
    this.ambience?.stop()
    this.ambience = null
    if (this.ctx) {
      const m = this.master
      m.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05)
      window.setTimeout(() => m.disconnect(), 400)
    }
    this.ctx = null
  }
}
