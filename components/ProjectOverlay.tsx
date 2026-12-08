'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { setOverlayOpen } from '@/lib/overlay'

/**
 * A sheet over the page that holds a project. Closing it (×, Escape, a tap on the dimmed edge,
 * or the phone's back gesture) goes back, to the page underneath exactly where it was.
 */
export default function ProjectOverlay({ title, children }: { title: string; children: React.ReactNode }) {
  const router = useRouter()
  const sheet = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  // only in the browser: the sheet is placed on <body>
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  )
  const [shown, setShown] = useState(false)

  useEffect(() => {
    setOverlayOpen(true)
    const id = requestAnimationFrame(() => setShown(true))
    // the page underneath holds still while the sheet scrolls
    const root = document.documentElement
    const before = root.style.overflow
    root.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && router.back()
    window.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(id)
      setOverlayOpen(false)
      root.style.overflow = before
      window.removeEventListener('keydown', onKey)
    }
  }, [router])

  useEffect(() => {
    if (shown) closeRef.current?.focus({ preventScroll: true })
  }, [shown])

  if (!mounted) return null
  // on <body>: the page's own wrappers move as they animate, which would drag a fixed sheet along
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className={`fixed inset-0 z-[100] transition-opacity duration-500 ${shown ? 'opacity-100' : 'opacity-0'}`}
    >
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        onClick={() => router.back()}
        className="absolute inset-0 h-full w-full cursor-default bg-black/55 md:backdrop-blur-sm"
      />
      <div
        ref={sheet}
        className={`absolute inset-x-0 bottom-0 top-[max(1.5rem,env(safe-area-inset-top))] overflow-y-auto overscroll-contain rounded-t-3xl bg-[var(--background)] text-foreground shadow-2xl transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] md:inset-x-8 md:top-8 md:bottom-8 md:rounded-3xl ${
          shown ? 'translate-y-0' : 'translate-y-8'
        }`}
      >
        <div className="sticky top-0 z-10 flex justify-end px-3 pt-3 md:px-5 md:pt-5">
          <button
            ref={closeRef}
            type="button"
            onClick={() => router.back()}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--background)] px-4 font-mono text-xs tracking-wide shadow-md outline-none focus-visible:ring-2 focus-visible:ring-glow"
          >
            Close <span aria-hidden>×</span>
          </button>
        </div>
        <article className="mx-auto max-w-5xl overflow-hidden px-6 pb-[calc(4rem+env(safe-area-inset-bottom))]">
          {children}
        </article>
      </div>
    </div>,
    document.body
  )
}
