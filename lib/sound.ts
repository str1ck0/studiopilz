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

/** call from inside a tap or key press: makes sure sound can play */
export function wakeAudio() {
  const c = audioContext()
  if (c.state !== 'running') void c.resume()
  return c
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
  // switched on last time: the first tap anywhere brings the sound back
  if (on) {
    const events = ['pointerup', 'touchend', 'keydown'] as const
    const go = () => {
      if (on) wakeAudio()
      events.forEach((e) => window.removeEventListener(e, go, true))
    }
    events.forEach((e) => window.addEventListener(e, go, true))
  }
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
