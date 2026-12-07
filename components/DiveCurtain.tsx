'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { registerCurtain, setCurtain } from '@/lib/dive'

/**
 * The warm light inside the glass mushroom, between the home page's network and the walk
 * below it (see lib/dive): the home page's scroll raises and clears it. Anywhere else it
 * never shows.
 */
export default function DiveCurtain() {
  const ref = useRef<HTMLDivElement>(null)
  const path = usePathname()
  useEffect(() => {
    registerCurtain(ref.current)
    return () => registerCurtain(null)
  }, [])
  // left the home page partway through the light (a link, the back button): it's gone
  useEffect(() => {
    if (path !== '/') setCurtain(0)
  }, [path])
  return (
    <div
      ref={ref}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-[80] opacity-0"
      style={{
        background:
          'radial-gradient(circle at 50% 50%, var(--dive-core) 0%, var(--dive-mid) var(--bloom, 40%), var(--dive-edge) 100%)',
      }}
    />
  )
}
