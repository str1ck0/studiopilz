'use client'

import { useEffect, useSyncExternalStore } from 'react'

/**
 * The site's one sound switch, and its one audio context.
 *
 * Off by default. When it's off, touching a mushroom still makes its sound (that's a
 * deliberate act), but nothing plays on its own. When it's on, pages with sound add their
 * background: the underground hum at home, the forest's wind and water.
 *
 * Browsers only let sound start inside a tap or a key press, so the context is woken there:
 * by the switch itself, by a touch on a mushroom, or, for someone who switched sound on on
 * an earlier visit, by their first tap anywhere.
 */

const KEY = 'sound'

let ctx: AudioContext | null = null

/** the shared audio context, made when first needed (it starts suspended outside a tap) */
export function audioContext() {
  if (!ctx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    ctx = new Ctx()
  }
  return ctx
}

let unlocked = false

/** call from inside a tap or key press: makes sure sound can play */
export function wakeAudio() {
  // iPhones: play as media, like a video does, so the silent switch doesn't mute it
  // (Safari 16.4+; elsewhere this does nothing)
  try {
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession
    if (session && session.type !== 'playback') session.type = 'playback'
  } catch {}
  const c = audioContext()
  if (c.state !== 'running') void c.resume()
  // some iPhones only let sound out once something has actually played inside a tap:
  // a single silent sample does it
  if (!unlocked) {
    try {
      const blip = c.createBufferSource()
      blip.buffer = c.createBuffer(1, 1, c.sampleRate)
      blip.connect(c.destination)
      blip.start(0)
      unlocked = true
    } catch {}
  }
  return c
}

/**
 * iPhones only let a page start sound on a finished tap (a touch's end, a click), not when a
 * finger first lands: pressing a mushroom alone never got the sound going. So the first real
 * tap anywhere on a page with sound unlocks it, and a page coming back from the background
 * (the phone locked, another app) picks its sound up again.
 */
function listenForUnlock() {
  if (typeof window === 'undefined') return
  const events = ['touchend', 'click', 'keydown'] as const
  const go = () => {
    if (!pages) return
    wakeAudio()
    if (ctx?.state === 'running') events.forEach((e) => window.removeEventListener(e, go, true))
  }
  events.forEach((e) => window.addEventListener(e, go, true))
  const back = () => {
    if (document.visibilityState === 'visible' && ctx && ctx.state !== 'running' && unlocked) void ctx.resume()
  }
  document.addEventListener('visibilitychange', back)
  window.addEventListener('pageshow', back)
}

// ------------------------------------------------------------ the switch

let on = false
let loaded = false
// how many things on the page make sound: the switch only shows when there's something to hear
let pages = 0
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

function load() {
  if (loaded || typeof window === 'undefined') return
  loaded = true
  try {
    on = localStorage.getItem(KEY) === 'on'
  } catch {}
  // the first tap anywhere unlocks sound (and brings it back, for someone who switched it on
  // last time)
  listenForUnlock()
}

export function setSoundOn(next: boolean) {
  load()
  on = next
  try {
    localStorage.setItem(KEY, next ? 'on' : 'off')
  } catch {}
  if (next) wakeAudio()
  notify()
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

/** whether the background sound is on */
export function useSoundOn() {
  return useSyncExternalStore(
    subscribe,
    () => {
      load()
      return on
    },
    () => false
  )
}

/** whether anything on this page makes sound (for the switch in the header) */
export function useHasSound() {
  return useSyncExternalStore(
    subscribe,
    () => pages > 0,
    () => false
  )
}

/** a component with sound calls this, so the header shows the switch */
export function useMakesSound() {
  useEffect(() => {
    pages++
    notify()
    return () => {
      pages--
      notify()
    }
  }, [])
}
