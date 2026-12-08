import { Synth } from '@/lib/synth'
import type { Look } from './world'

export { noteFor } from '@/lib/synth'

/**
 * The forest's sound: a voice for each mushroom's look, every note from one pentatonic
 * scale so any taps make a tune, and, once sound is switched on, the cave itself: a low rumble,
 * drips of water, and
 * now and then stone knocking far off.
 */

/** a mushroom being pulled: it sings while you hold it, its pitch rising as it stretches */
export type Hum = { set: (pull: number, stretch: number) => void; end: () => void }

/** the projector's sound while it runs */
export type Projector = { slide: () => void; end: () => void }

export class ForestAudio extends Synth {
  private water: PannerNode | null = null

  // ------------------------------------------------------------ the voices

  /** a mushroom sings: its look decides the instrument */
  play(look: Look, freq: number, { pan = 0, gain = 1, delay = 0 } = {}) {
    // scheduled even while the context is still waking: it plays the moment it's up
    const ctx = this.ctx
    if (!ctx) return
    const t = ctx.currentTime + 0.01 + delay
    switch (look) {
      case 'chrome': {
        // a metal bell: a frequency-modulated tone with bright, inharmonic partials
        const out = this.out(pan, 0.32 * gain, 1.1)
        const carrier = ctx.createOscillator()
        carrier.frequency.value = freq * 2
        const mod = ctx.createOscillator()
        mod.frequency.value = freq * 2 * 3.5
        const depth = ctx.createGain()
        depth.gain.setValueAtTime(freq * 4, t)
        depth.gain.exponentialRampToValueAtTime(freq * 0.2, t + 1.6)
        mod.connect(depth).connect(carrier.frequency)
        const env = ctx.createGain()
        env.gain.setValueAtTime(0, t)
        env.gain.linearRampToValueAtTime(0.6, t + 0.003)
        env.gain.exponentialRampToValueAtTime(0.0001, t + 3)
        carrier.connect(env).connect(out)
        carrier.start(t)
        mod.start(t)
        carrier.stop(t + 3.1)
        mod.stop(t + 3.1)
        this.tone('sine', freq * 2 * 2.76, out, t, 0.002, 0.18, 0.9)
        this.tone('sine', freq * 2 * 5.4, out, t, 0.002, 0.08, 0.4)
        // a slow shimmer
        this.tone('sine', freq * 2 * 1.003, out, t, 0.01, 0.2, 2.6)
        break
      }
      case 'amber': {
        // a wooden marimba bar: warm, round, quick to fade, with a soft knock
        const out = this.out(pan, 0.5 * gain, 0.6)
        this.tone('sine', freq * 2, out, t, 0.002, 0.7, 0.9)
        this.tone('sine', freq * 2 * 3.93, out, t, 0.001, 0.12, 0.18)
        this.tone('sine', freq * 2 * 9.2, out, t, 0.001, 0.03, 0.05)
        this.noiseBurst(out, t, 'lowpass', 900, 0.7, 0.3, 0.035)
        break
      }
      case 'porcelain': {
        // a teacup flicked with a fingernail: a high, pure ping
        const out = this.out(pan, 0.32 * gain, 0.9)
        this.tone('sine', freq * 4, out, t, 0.001, 0.55, 1.3)
        this.tone('sine', freq * 4 * 2.71, out, t, 0.001, 0.16, 0.5)
        this.tone('sine', freq * 4 * 5.15, out, t, 0.001, 0.06, 0.18)
        this.noiseBurst(out, t, 'highpass', 5000, 0.7, 0.12, 0.012)
        break
      }
      case 'opal': {
        // a soft swell of glass: a chord that blooms and drifts away
        const out = this.out(pan, 0.3 * gain, 1.6)
        this.tone('sine', freq * 2, out, t, 0.12, 0.5, 2.6)
        this.tone('sine', freq * 2 * 1.004, out, t, 0.14, 0.35, 2.4)
        this.tone('sine', freq * 3, out, t + 0.05, 0.16, 0.2, 2.2)
        this.tone('sine', freq * 4 * 1.25, out, t + 0.1, 0.2, 0.08, 2)
        break
      }
      case 'bronze': {
        // a small temple bell: low, with a long hum after it
        const out = this.out(pan, 0.4 * gain, 1.2)
        const o = this.tone('sine', freq, out, t, 0.003, 0.55, 4)
        o.frequency.setValueAtTime(freq * 1.008, t)
        o.frequency.exponentialRampToValueAtTime(freq, t + 0.6)
        this.tone('sine', freq * 1.004, out, t, 0.003, 0.3, 3.6)
        this.tone('sine', freq * 2.0, out, t, 0.002, 0.22, 2.2)
        this.tone('sine', freq * 2.76, out, t, 0.002, 0.14, 1.4)
        this.tone('sine', freq * 5.4, out, t, 0.001, 0.05, 0.5)
        break
      }
      case 'velvet': {
        // a felt piano: a soft, muffled note
        const out = this.out(pan, 0.5 * gain, 0.8)
        const lp = ctx.createBiquadFilter()
        lp.type = 'lowpass'
        lp.Q.value = 0.5
        lp.frequency.setValueAtTime(freq * 8, t)
        lp.frequency.exponentialRampToValueAtTime(freq * 2, t + 0.6)
        lp.connect(out)
        this.tone('triangle', freq * 2, lp, t, 0.004, 0.6, 1.4)
        this.tone('triangle', freq * 4 * 1.002, lp, t, 0.004, 0.15, 0.9)
        this.noiseBurst(out, t, 'lowpass', 500, 0.7, 0.12, 0.05, 0.004)
        break
      }
      case 'pearl': {
        // a music box: a clear tone with a tiny metal tink on top
        const out = this.out(pan, 0.4 * gain, 0.9)
        this.tone('sine', freq * 4, out, t, 0.002, 0.5, 1.5)
        this.tone('sine', freq * 8, out, t, 0.002, 0.14, 0.6)
        this.tone('sine', freq * 16, out, t, 0.001, 0.05, 0.15)
        this.tone('triangle', freq * 4 * 3.01, out, t, 0.001, 0.04, 0.3)
        break
      }
      case 'clay': {
        // an ocarina: a round, breathy note with a little vibrato
        const out = this.out(pan, 0.42 * gain, 0.7)
        const o = ctx.createOscillator()
        o.type = 'sine'
        o.frequency.value = freq * 2
        const vib = ctx.createOscillator()
        vib.frequency.value = 5.2
        const vibDepth = ctx.createGain()
        vibDepth.gain.setValueAtTime(0, t)
        vibDepth.gain.linearRampToValueAtTime(freq * 0.012, t + 0.35)
        vib.connect(vibDepth).connect(o.frequency)
        const env = ctx.createGain()
        env.gain.setValueAtTime(0, t)
        env.gain.linearRampToValueAtTime(0.6, t + 0.07)
        env.gain.setValueAtTime(0.6, t + 0.45)
        env.gain.exponentialRampToValueAtTime(0.0001, t + 1.2)
        o.connect(env).connect(out)
        o.start(t)
        vib.start(t)
        o.stop(t + 1.25)
        vib.stop(t + 1.25)
        this.tone('sine', freq * 4, out, t, 0.07, 0.06, 1)
        // the breath
        this.noiseBurst(out, t, 'bandpass', freq * 2, 8, 0.25, 0.9, 0.06)
        break
      }
      case 'shell': {
        // wind-chime harp notes, a fifth apart, over a soft sea whoosh
        const out = this.out(pan, 0.36 * gain, 1.3)
        const lp = ctx.createBiquadFilter()
        lp.type = 'lowpass'
        lp.frequency.value = freq * 10
        lp.connect(out)
        this.tone('triangle', freq * 2, lp, t, 0.003, 0.5, 2)
        this.tone('triangle', freq * 3, lp, t + 0.09, 0.003, 0.32, 1.8)
        this.tone('triangle', freq * 4, lp, t + 0.18, 0.003, 0.22, 1.6)
        const sea = this.noiseBurst(out, t, 'bandpass', 400, 0.8, 0.12, 1.6, 0.5)
        sea.frequency.setValueAtTime(400, t)
        sea.frequency.exponentialRampToValueAtTime(1400, t + 1.2)
        break
      }
    }
  }

  /** pulling a mushroom: a held note in its look's colour that follows the stretch */
  hum(look: Look, freq: number, pan: number): Hum | null {
    const ctx = this.ctx
    if (!ctx) return null
    const t = ctx.currentTime
    const out = this.out(pan, 0.0001, 0.8)
    const nodes: AudioScheduledSourceNode[] = []
    const oscs: { o: OscillatorNode; k: number }[] = []
    const voice = (type: OscillatorType, k: number, level: number, to: AudioNode = out) => {
      const o = ctx.createOscillator()
      o.type = type
      o.frequency.value = freq * k
      const g = ctx.createGain()
      g.gain.value = level
      o.connect(g).connect(to)
      o.start(t)
      nodes.push(o)
      oscs.push({ o, k })
    }
    switch (look) {
      case 'chrome':
        // a singing bowl: two tones a hair apart, beating
        voice('sine', 2, 0.5)
        voice('sine', 2.006, 0.4)
        voice('sine', 2 * 2.76, 0.06)
        break
      case 'amber':
        // a bowed wooden bar
        voice('sine', 2, 0.55)
        voice('sine', 4, 0.08)
        break
      case 'porcelain':
        // a wet finger round a teacup
        voice('sine', 4, 0.45)
        voice('sine', 4.008, 0.3)
        break
      case 'opal':
        // a held glass chord
        voice('sine', 2, 0.4)
        voice('sine', 2.005, 0.3)
        voice('sine', 3, 0.18)
        break
      case 'bronze':
        voice('sine', 1, 0.6)
        voice('sine', 1.004, 0.45)
        voice('sine', 2.76, 0.05)
        break
      case 'velvet': {
        const lp = ctx.createBiquadFilter()
        lp.type = 'lowpass'
        lp.frequency.value = freq * 4
        lp.connect(out)
        voice('triangle', 2, 0.6, lp)
        voice('sine', 1, 0.25)
        break
      }
      case 'pearl':
        // a glass harmonica
        voice('sine', 4, 0.5)
        voice('sine', 8, 0.08)
        break
      case 'clay': {
        voice('sine', 2, 0.6)
        const breath = this.noiseLoop('bandpass', freq * 2, 6, 0.18, out, nodes)
        breath.filter.frequency.value = freq * 2
        break
      }
      case 'shell': {
        voice('triangle', 2, 0.35)
        voice('triangle', 3, 0.2)
        // the sea in it
        this.noiseLoop('bandpass', 700, 0.7, 0.25, out, nodes)
        break
      }
    }
    // a slow vibrato, like a held voice
    const vib = ctx.createOscillator()
    vib.frequency.value = 4.6
    const depth = ctx.createGain()
    // in cents, so every partial wavers together
    depth.gain.value = 14
    vib.connect(depth)
    for (const { o } of oscs) depth.connect(o.detune)
    vib.start(t)
    nodes.push(vib)
    let done = false
    return {
      set: (pull, stretch) => {
        if (done) return
        const now = ctx.currentTime
        // louder the further it's pulled; higher the taller it's stretched
        out.gain.setTargetAtTime(Math.min(0.05 + pull * 0.28, 0.32), now, 0.06)
        const k = Math.pow(2, (stretch * 7) / 12)
        for (const { o, k: m } of oscs) o.frequency.setTargetAtTime(freq * m * k, now, 0.05)
      },
      end: () => {
        if (done) return
        done = true
        const now = ctx.currentTime
        out.gain.cancelScheduledValues(now)
        out.gain.setTargetAtTime(0, now, 0.05)
        nodes.forEach((n) => n.stop(now + 0.4))
      },
    }
  }

  /**
   * The projector: a switch clunks on, the fan whirrs and the film flutters quietly while
   * it runs, a slide changes with a ka-chunk, and it winds down when it's switched off.
   */
  projector(pan: number): Projector | null {
    const ctx = this.ctx
    if (!ctx) return null
    const t = ctx.currentTime + 0.01
    const out = this.out(pan, 1, 0.35)
    // the switch
    this.noiseBurst(out, t, 'bandpass', 1800, 2, 0.35, 0.03)
    this.noiseBurst(out, t + 0.05, 'lowpass', 300, 1, 0.4, 0.06)
    const nodes: AudioScheduledSourceNode[] = []
    const run = ctx.createGain()
    run.gain.setValueAtTime(0, t)
    run.gain.linearRampToValueAtTime(1, t + 0.6)
    run.connect(out)
    // the fan
    const fan = this.noiseLoop('bandpass', 220, 1.4, 0.05, run, nodes)
    fan.filter.frequency.setValueAtTime(90, t)
    fan.filter.frequency.exponentialRampToValueAtTime(220, t + 0.7)
    // the film's flutter: a soft fast tick
    const flutter = this.noiseLoop('bandpass', 3200, 3, 0.012, run, nodes)
    this.lfo(18, 0.012, flutter.gain.gain, nodes)
    let done = false
    return {
      slide: () => {
        if (done) return
        const now = ctx.currentTime + 0.005
        this.noiseBurst(out, now, 'bandpass', 1400, 2.5, 0.3, 0.025)
        this.noiseBurst(out, now + 0.11, 'bandpass', 900, 2, 0.32, 0.04)
        this.noiseBurst(out, now + 0.12, 'lowpass', 250, 1, 0.25, 0.05)
      },
      end: () => {
        if (done) return
        done = true
        const now = ctx.currentTime
        this.noiseBurst(out, now + 0.005, 'bandpass', 1600, 2, 0.25, 0.03)
        fan.filter.frequency.setTargetAtTime(70, now, 0.25)
        run.gain.setTargetAtTime(0, now, 0.25)
        nodes.forEach((n) => n.stop(now + 1.6))
      },
    }
  }

  /** a little mushroom, tapped: a tiny high pluck */
  pluck(look: 'pearl' | 'clay', freq: number, pan: number) {
    const ctx = this.ctx
    if (!ctx) return
    const t = ctx.currentTime + 0.01
    const out = this.out(pan, 0.3, 0.9)
    if (look === 'pearl') {
      this.tone('sine', freq * 8, out, t, 0.001, 0.35, 0.5)
      this.tone('sine', freq * 16, out, t, 0.001, 0.06, 0.12)
    } else {
      const o = this.tone('sine', freq * 4, out, t, 0.002, 0.5, 0.25)
      o.frequency.setValueAtTime(freq * 4 * 1.08, t)
      o.frequency.exponentialRampToValueAtTime(freq * 4, t + 0.04)
      this.noiseBurst(out, t, 'bandpass', 1800, 2, 0.15, 0.02)
    }
  }

  // ------------------------------------------------------------ the forest

  /** TRY: above ground (?setting=forest): birds, a breeze and the river instead of the cave */
  outdoors = false

  setAmbient(on: boolean, lake: { x: number; y: number; z: number }) {
    if (!on) {
      this.ambience?.stop()
      this.ambience = null
      this.water = null
      return
    }
    if (this.ambience) return
    const ctx = this.ready()
    const nodes: AudioScheduledSourceNode[] = []
    const timers: number[] = []
    const { bus, stop } = this.fadingBus(nodes, timers)
    if (this.outdoors) {
      this.outside(bus, lake, nodes, timers)
      this.ambience = { stop }
      return
    }

    // the cave's own hum: a low rumble from deep in the rock, and the air moving through
    const rumble = this.noiseLoop('lowpass', 130, 0.7, 0.3, bus, nodes)
    this.lfo(0.04, 0.1, rumble.gain.gain, nodes)
    const air = this.noiseLoop('bandpass', 420, 1.1, 0.035, bus, nodes)
    this.lfo(0.09, 0.02, air.gain.gain, nodes)

    // water somewhere off the path, heard from where it is
    const panner = ctx.createPanner()
    panner.panningModel = 'equalpower'
    panner.distanceModel = 'inverse'
    panner.refDistance = 5
    panner.rolloffFactor = 1.2
    // (older Safari has only the old setter)
    if (panner.positionX) {
      panner.positionX.value = lake.x
      panner.positionY.value = lake.y
      panner.positionZ.value = lake.z
    } else panner.setPosition(lake.x, lake.y, lake.z)
    panner.connect(bus)
    this.water = panner
    this.noiseLoop('bandpass', 900, 0.8, 0.05, panner, nodes)

    // drips: a bright plink with a long echo, some by the pool, some anywhere
    const drip = (to: AudioNode) => {
      const t = ctx.currentTime + 0.02
      const f = 900 + Math.random() * 1400
      const o = this.tone('sine', f, to, t, 0.001, 0.35, 0.18)
      o.frequency.setValueAtTime(f * 1.6, t)
      o.frequency.exponentialRampToValueAtTime(f, t + 0.03)
    }
    const near = () => {
      const g = ctx.createGain()
      g.gain.value = 0.5
      g.connect(panner)
      drip(g)
      timers.push(window.setTimeout(near, 900 + Math.random() * 2600))
    }
    const far = () => {
      drip(this.out(Math.random() * 1.6 - 0.8, 0.12, 2.6))
      timers.push(window.setTimeout(far, 1800 + Math.random() * 4200))
    }
    timers.push(window.setTimeout(near, 600))
    timers.push(window.setTimeout(far, 1400))

    // and now and then, far off, stone knocking on stone
    const knock = () => {
      const t = ctx.currentTime + 0.02
      const out = this.out(Math.random() * 1.4 - 0.7, 0.4, 2)
      this.noiseBurst(out, t, 'lowpass', 220, 1, 0.6, 0.12)
      this.noiseBurst(out, t + 0.18 + Math.random() * 0.1, 'lowpass', 260, 1, 0.3, 0.1)
      timers.push(window.setTimeout(knock, 9000 + Math.random() * 12000))
    }
    timers.push(window.setTimeout(knock, 5000))

    this.ambience = { stop }
  }

  /** the forest by day: a soft breeze through the leaves, the river, and birds calling about */
  private outside(bus: AudioNode, lake: { x: number; y: number; z: number }, nodes: AudioScheduledSourceNode[], timers: number[]) {
    const ctx = this.ctx!
    // the breeze: airy noise that swells and settles
    const breeze = this.noiseLoop('bandpass', 1300, 0.5, 0.05, bus, nodes)
    this.lfo(0.07, 0.035, breeze.gain.gain, nodes)
    const low = this.noiseLoop('lowpass', 260, 0.7, 0.05, bus, nodes)
    this.lfo(0.05, 0.03, low.gain.gain, nodes)

    // the river and the pond, babbling from where they are
    const panner = ctx.createPanner()
    panner.panningModel = 'equalpower'
    panner.distanceModel = 'inverse'
    panner.refDistance = 6
    panner.rolloffFactor = 1
    if (panner.positionX) {
      panner.positionX.value = lake.x
      panner.positionY.value = lake.y
      panner.positionZ.value = lake.z
    } else panner.setPosition(lake.x, lake.y, lake.z)
    panner.connect(bus)
    this.water = panner
    const babble = this.noiseLoop('bandpass', 1100, 1.4, 0.07, panner, nodes)
    this.lfo(0.9, 0.025, babble.gain.gain, nodes)
    this.noiseLoop('bandpass', 2400, 2, 0.025, panner, nodes)

    // birds: a few kinds, each with its own little phrase, from here and there
    const songs: ((out: AudioNode, t: number) => void)[] = [
      // a quick rising chirp, two or three times
      (out, t) => {
        const n = 2 + Math.floor(Math.random() * 2)
        const f = 2600 + Math.random() * 900
        for (let k = 0; k < n; k++) {
          const at = t + k * 0.13
          const o = this.tone('sine', f, out, at, 0.005, 0.12, 0.08)
          o.frequency.setValueAtTime(f * 0.8, at)
          o.frequency.exponentialRampToValueAtTime(f * 1.25, at + 0.07)
        }
      },
      // a falling whistle, like a wood pigeon's sigh, soft and low
      (out, t) => {
        const f = 1400 + Math.random() * 400
        const o = this.tone('sine', f, out, t, 0.04, 0.09, 0.6)
        o.frequency.setValueAtTime(f, t)
        o.frequency.exponentialRampToValueAtTime(f * 0.7, t + 0.55)
      },
      // a trill
      (out, t) => {
        const f = 3200 + Math.random() * 800
        for (let k = 0; k < 7; k++) this.tone('sine', f * (k % 2 ? 1.08 : 1), out, t + k * 0.045, 0.003, 0.06, 0.04)
      },
    ]
    const bird = () => {
      const t = ctx.currentTime + 0.02
      const song = songs[Math.floor(Math.random() * songs.length)]
      song(this.out(Math.random() * 1.6 - 0.8, 0.35 + Math.random() * 0.3, 1.8), t)
      timers.push(window.setTimeout(bird, 1800 + Math.random() * 4800))
    }
    timers.push(window.setTimeout(bird, 900))
  }

  /** where the listener stands and faces, so the lake sounds from the right place */
  listen(x: number, y: number, z: number, fx: number, fz: number) {
    const ctx = this.ctx
    if (!ctx || !this.water) return
    const l = ctx.listener
    if (l.positionX) {
      l.positionX.value = x
      l.positionY.value = y
      l.positionZ.value = z
      l.forwardX.value = fx
      l.forwardY.value = 0
      l.forwardZ.value = fz
      l.upX.value = 0
      l.upY.value = 1
      l.upZ.value = 0
    } else {
      // older Safari
      l.setPosition(x, y, z)
      l.setOrientation(fx, 0, fz, 0, 1, 0)
    }
  }

  dispose() {
    this.water = null
    super.dispose()
  }
}
