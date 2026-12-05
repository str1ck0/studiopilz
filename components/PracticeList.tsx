'use client'

import { useEffect, useId, useRef, useState } from 'react'

export type Offering = { title: string; description: string }

// the practice areas behind our offerings, each with a few words on what's in it
const PRACTICE = [
  {
    title: 'Creative Code',
    tags: 'touchdesigner, python, p5.js, three.js, osc',
    description: 'Generative visuals and custom software. TouchDesigner ties the sources and tools together, with our own scripts filling the gaps.',
  },
  {
    title: 'CRT Signal Chains',
    tags: 'salvaged tvs, video synthesis, live feeds',
    description: 'Salvaged televisions, rewired into something new. We run live feeds and synthesized video through analog hardware.',
  },
  {
    title: 'Audio-Reactive',
    tags: 'sound, sensors, light, environment',
    description: 'Work that listens. Sound, movement, heat and light become inputs that shape what you see.',
  },
  {
    title: 'AI Systems',
    tags: 'whisper, ollama, image & video generation',
    description: 'Local language models, speech recognition and generated images, built into works that respond to the people in front of them.',
  },
  {
    title: '3D & Fabrication',
    tags: 'blender, cad, 3d printing',
    description: 'Modeled, printed and assembled by us. Custom housings, physical interfaces and parts for hardware that no longer has any.',
  },
]

const OFFERING_TAGS = ['site-specific, interactive, live av', 'websites, web apps, experiences', 'identity, art direction, print']

// where each row sits across the full width: pushed left, right or in between.
// Rows are aligned rather than offset, so a long one can never run off screen.
const PLACEMENT: { justify: 'flex-start' | 'center' | 'flex-end'; nudge: string }[] = [
  { justify: 'flex-start', nudge: '0%' },
  { justify: 'flex-end', nudge: '6%' },
  { justify: 'center', nudge: '0%' },
  { justify: 'flex-start', nudge: '12%' },
  { justify: 'flex-end', nudge: '0%' },
  { justify: 'flex-start', nudge: '4%' },
  { justify: 'center', nudge: '10%' },
  { justify: 'flex-end', nudge: '14%' },
]

// on touch screens, how far a row sits off to its side until it is reached (less than the page gutter)
const SLIDE_PX = 18
// how a row fills: quick under a mouse, slower when scrolling lights it
const HOVER_FILL = { wipe: '260ms steps(5)', stripes: '420ms' }
const SCROLL_FILL = { wipe: '700ms steps(12)', stripes: '1000ms' }
// after a tap, how far the page scrolls before scrolling picks the lit row again
const HOLD_PX = 32

/**
 * What we do, as big mono rows spread across the page. A lit row fills in through a
 * flash of stripes: the one under the mouse, or, where nothing hovers, the one crossing
 * the middle of the screen. Pressing a row unfolds a few sentences about it.
 */
export default function PracticeList({ offerings }: { offerings: Offering[] }) {
  const id = useId()
  const listRef = useRef<HTMLUListElement>(null)
  const lastPointer = useRef('mouse')
  const heldAt = useRef<number | null>(null)
  const [active, setActive] = useState<number | null>(null)
  // rows open and close on their own: closing one above would pull the page from under the reader
  const [open, setOpen] = useState<number[]>([])
  // touch screens only: the row scrolling has reached. -1 is before the list, rows.length after it
  const [reached, setReached] = useState<number | null>(null)

  const rows = [...offerings.map((o, i) => ({ ...o, tags: OFFERING_TAGS[i] ?? '' })), ...PRACTICE]

  useEffect(() => {
    const noHover = window.matchMedia('(hover: none)')
    let frame = 0

    const update = () => {
      frame = 0
      const list = listRef.current
      if (!list) return
      if (!noHover.matches) {
        setReached(null)
        return
      }
      const y = window.scrollY
      if (heldAt.current !== null && Math.abs(y - heldAt.current) < HOLD_PX) return
      heldAt.current = null

      const items = Array.from(list.children, (li) => li.getBoundingClientRect())
      if (!items.length) return
      // the line rests mid-screen, but on tall screens the first rows start out above that:
      // there it begins at the first row and moves down to the middle as scrolling starts
      const middle = window.innerHeight / 2
      const first = Math.min(middle, items[0].top + y + items[0].height / 2)
      const line = first + (middle - first) * Math.min(1, Math.max(0, y) / (window.innerHeight / 4))

      if (line < items[0].top) setReached(-1)
      else if (line > items[items.length - 1].bottom) setReached(items.length)
      // the last row starting above the line, so the gaps between rows never go dark
      else setReached(items.filter((r) => r.top <= line).length - 1)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }

    schedule()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    noHover.addEventListener('change', schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      noHover.removeEventListener('change', schedule)
    }
  }, [])

  const press = (i: number) => {
    setOpen((prev) => (prev.includes(i) ? prev.filter((k) => k !== i) : [...prev, i]))
    if (reached !== null) {
      heldAt.current = window.scrollY
      setReached(i)
    } else if (lastPointer.current !== 'mouse') {
      setActive(i)
    }
  }

  return (
    <ul
      ref={listRef}
      className="flex flex-col gap-2 md:gap-3"
      onPointerDownCapture={(e) => {
        lastPointer.current = e.pointerType
      }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
    >
      {rows.map((row, i) => {
        const on = reached === null ? active === i : reached === i
        const isOpen = open.includes(i)
        const place = PLACEMENT[i % PLACEMENT.length]
        const tagsFirst = place.justify === 'flex-end'
        // rows already passed empty out to the right, so scrolling back up fills them from there
        const passed = reached !== null && i < reached
        const waiting = reached !== null && i > reached
        const slide = waiting ? (tagsFirst ? SLIDE_PX : -SLIDE_PX) : 0
        const fill = reached === null ? HOVER_FILL : SCROLL_FILL
        // phones and tablets: tags always sit under the title, so every row is the same height.
        // wide screens: tags sit beside the title, on alternating sides.
        const layout = `flex-col items-start gap-x-5 gap-y-1 px-3 py-1.5 lg:flex-row lg:items-baseline md:px-5 md:py-2 ${
          tagsFirst ? 'lg:flex-row-reverse lg:justify-end' : ''
        }`
        const words = (
          <>
            <span className="relative whitespace-nowrap font-mono text-[min(7.4vw,6rem)] uppercase leading-none tracking-tight lg:text-[min(6.2vw,6rem)]">
              {row.title}
            </span>
            {/* one line of tags everywhere, so the rows stay the same height */}
            <span className="relative flex w-full items-baseline justify-between gap-1.5 whitespace-nowrap font-mono text-[min(2.5vw,11px)] uppercase leading-snug tracking-wider sm:gap-3 lg:w-auto">
              <span className="opacity-60">{row.tags}</span>
              <span aria-hidden className="text-xs leading-none sm:text-sm">{isOpen ? '–' : '+'}</span>
            </span>
          </>
        )
        return (
          <li
            key={row.title}
            className="flex flex-col transition-transform duration-900 ease-out motion-reduce:transform-none! motion-reduce:transition-none"
            style={{
              alignItems: place.justify,
              paddingLeft: place.justify === 'flex-start' ? place.nudge : undefined,
              paddingRight: place.justify === 'flex-end' ? place.nudge : undefined,
              transform: slide ? `translateX(${slide}px)` : undefined,
            }}
          >
            <button
              type="button"
              aria-label={`${row.title}: ${row.tags}`}
              aria-expanded={isOpen}
              aria-controls={`${id}-${i}`}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setActive(i)}
              onFocus={(e) => e.currentTarget.matches(':focus-visible') && setActive(i)}
              onBlur={() => setActive(null)}
              onClick={() => press(i)}
              // solid (not see-through), so the spores drifting behind the page stay behind it
              className={`relative inline-flex max-w-full cursor-pointer touch-manipulation overflow-hidden bg-[color-mix(in_srgb,var(--foreground)_5%,var(--background))] text-left text-foreground ${layout}`}
            >
              {words}
              {/* the fill: the same words in reverse, wiped in in steps, so each letter turns
                  as the edge passes it. stripes flash across as it goes */}
              <span
                aria-hidden
                className={`absolute inset-0 flex bg-foreground text-background motion-reduce:transition-none! ${layout}`}
                style={{
                  clipPath: on ? 'inset(0 0 0 0)' : passed ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)',
                  transition: `clip-path ${fill.wipe}`,
                }}
              >
                {on && (
                  <span
                    className="absolute inset-0 bg-[repeating-linear-gradient(to_bottom,var(--background)_0px,var(--background)_2px,transparent_2px,transparent_6px)] motion-safe:animate-[row-stripes_420ms_steps(4)_forwards] motion-reduce:hidden"
                    style={{ animationDuration: fill.stripes }}
                  />
                )}
                {words}
              </span>
            </button>

            <div
              id={`${id}-${i}`}
              className={`grid w-full max-w-[34rem] transition-[grid-template-rows,visibility] duration-300 ease-out motion-reduce:transition-none ${
                isOpen ? 'visible grid-rows-[1fr]' : 'invisible grid-rows-[0fr]'
              }`}
            >
              <div className="min-h-0 overflow-hidden">
                <p className="bg-[color-mix(in_srgb,var(--foreground)_5%,var(--background))] px-3 py-3 text-base leading-relaxed text-foreground md:px-5 md:py-4">
                  {row.description}
                </p>
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
