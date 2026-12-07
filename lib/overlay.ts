'use client'

import { useSyncExternalStore } from 'react'

/**
 * Whether a project is open over the page. The 3D scenes underneath are fully covered then,
 * so they stop drawing (their sound plays on): a phone only draws the sheet.
 */
let open = 0
const listeners = new Set<() => void>()

export function setOverlayOpen(next: boolean) {
  open = Math.max(0, open + (next ? 1 : -1))
  listeners.forEach((l) => l())
}

export function useOverlayOpen() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    () => open > 0,
    () => false
  )
}
