'use client'

import { useEffect, useRef, useState } from 'react'

export type Offering = { title: string; tags: string }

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

/**
 * What we do, as big mono rows spread across the page, each with a few tags. A lit row
 * fills in through a flash of stripes: the one under the mouse, or, where nothing hovers,
 * the one crossing the middle of the screen.
 */
export default function PracticeList({ offerings }: { offerings: Offering[] }) {
  const listRef = useRef<HTMLUListElement>(null)
  const [active, setActive] = useState<number | null>(null)
  // touch screens only: the row scrolling has reached. -1 is before the list, rows.length after it
  const [reached, setReached] = useState<number | null>(null)

  const rows = offerings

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

  return (
    <ul
      ref={listRef}
      // sized by its own width, not the screen's, so it fits whatever column it sits in
      className="@container flex flex-col gap-2 md:gap-3"
      onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
    >
      {rows.map((row, i) => {
        const on = reached === null ? active === i : reached === i
        const place = PLACEMENT[i % PLACEMENT.length]
        const tagsFirst = place.justify === 'flex-end'
        // rows already passed empty out to the right, so scrolling back up fills them from there
        const passed = reached !== null && i < reached
        const waiting = reached !== null && i > reached
        const slide = waiting ? (tagsFirst ? SLIDE_PX : -SLIDE_PX) : 0
        const fill = reached === null ? HOVER_FILL : SCROLL_FILL
        // narrow columns: tags always sit under the title, so every row is the same height.
        // wide ones: tags sit beside the title, on alternating sides.
        const layout = `flex-col items-start gap-x-5 gap-y-1 px-3 py-1.5 @5xl:flex-row @5xl:items-baseline md:px-5 md:py-2 ${
          tagsFirst ? '@5xl:flex-row-reverse @5xl:justify-end' : ''
        }`
        const words = (
          <>
            <span className="relative whitespace-nowrap font-mono text-[min(8.5cqw,6rem)] uppercase leading-none tracking-tight @5xl:text-[min(6.5cqw,6rem)]">
              {row.title}
            </span>
            {/* one line of tags everywhere, so the rows stay the same height */}
            <span className="relative whitespace-nowrap font-mono text-[clamp(10px,2.8cqw,11px)] uppercase leading-snug tracking-wider opacity-60">
              {row.tags}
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
            <div
              onPointerEnter={(e) => e.pointerType === 'mouse' && setActive(i)}
              // solid (not see-through), so the spores drifting behind the page stay behind it
              className={`relative inline-flex max-w-full overflow-hidden bg-[color-mix(in_srgb,var(--foreground)_5%,var(--background))] text-left text-foreground ${layout}`}
            >
              {words}
              {/* the fill: the same words in reverse, wiped in in steps, so each letter turns
                  as the edge passes it. stripes flash across as it goes */}
              <span
                aria-hidden
                className={`[text-shadow:none] absolute inset-0 flex bg-foreground text-background motion-reduce:transition-none! ${layout}`}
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
            </div>
          </li>
        )
      })}
    </ul>
  )
}
