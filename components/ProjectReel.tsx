'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import type { Project } from '@/types'

// three.js only loads in the browser, once the reel is reached
const CrtTelevision = dynamic(() => import('./CrtTelevision'), { ssr: false })

// odd glyphs the title passes through while the channel tunes in (as on the studio page)
const GLYPHS = '◐◑◒◓□■○●△▽◇⊓⊔⊏⊐↯∞ʘɸƎИʁʕ⌐¬ʎ'
// how much page scroll each channel gets, in small-viewport heights
const PER = 70
const pad = (n: number) => String(n).padStart(2, '0')
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Our projects as channels on our old Telefunken, the way our installations work: a 3D
 * set filling the screen that stays put while you scroll, the project's name and details
 * printed underneath. Every so far it changes channel with a burst of
 * static and a roll of the picture, and the name tunes in from glyphs. A dial with a
 * needle shows where you are, and its marks jump straight to a channel.
 */
export default function ProjectReel({ projects }: { projects: Project[] }) {
  const shown = projects.filter((p) => p.mainImage)
  const n = shown.length
  const sectionRef = useRef<HTMLElement>(null)
  const needleRef = useRef<HTMLDivElement>(null)
  // within a channel the camera slowly comes closer to the set
  const pushRef = useRef(1)
  const [current, setCurrent] = useState(0)

  // scroll position → channel, needle and a slow push-in on the picture
  useEffect(() => {
    const section = sectionRef.current
    if (!section || !n) return
    let raf = 0
    const update = () => {
      raf = 0
      const span = Math.max(section.offsetHeight - window.innerHeight, 1)
      const p = Math.min(Math.max(-section.getBoundingClientRect().top / span, 0), 0.99999)
      const i = Math.floor(p * n)
      if (needleRef.current) needleRef.current.style.left = `${(p * 100).toFixed(3)}%`
      pushRef.current = 1 + (p * n - i) * 0.03
      setCurrent(i)
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [n])

  /** scroll so this channel is in the middle of its stretch */
  const tune = (i: number) => {
    const section = sectionRef.current
    if (!section) return
    const span = section.offsetHeight - window.innerHeight
    window.scrollTo({
      top: section.getBoundingClientRect().top + window.scrollY + ((i + 0.5) / n) * span,
      behavior: reducedMotion() ? 'auto' : 'smooth',
    })
  }

  if (!n) {
    return (
      <div className="py-24 text-center">
        <p className="font-mono text-sm lowercase tracking-wide opacity-50">no projects yet</p>
      </div>
    )
  }

  const project = shown[current]
  const meta = [project.category?.replace('-', ' '), project.year].filter(Boolean).join(' · ')

  return (
    <section ref={sectionRef} aria-label="Projects" className="relative" style={{ height: `calc(${n * PER}svh + 100svh)` }}>
      {/* the set fills the stage; the dial runs underneath */}
      <div className="sticky top-0 flex h-[100svh] flex-col overflow-hidden px-4 pb-4 pt-20 portrait:max-md:justify-center md:px-12 md:pb-8 [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:items-center [@media(max-height:500px)]:gap-6 [@media(max-height:500px)]:pt-16">
        <Link
          href={`/work/${project.slug}`}
          aria-label={`${project.title}, view project`}
          className="relative mx-auto block min-h-0 w-full max-w-[1600px] flex-1 [@media(max-height:500px)]:h-full rounded-3xl outline-none focus-visible:ring-2 focus-visible:ring-glow portrait:max-md:aspect-[6/5] portrait:max-md:flex-none"
        >
          <div className="absolute inset-0">
            <CrtTelevision projects={shown} current={current} pushRef={pushRef} />
          </div>
        </Link>

        {/* on short screens (a phone on its side) the words sit beside the set, not under it */}
        <div className="flex w-full flex-col [@media(max-height:500px)]:w-[42%] [@media(max-height:500px)]:shrink-0">
        {/* what's on, printed under the set */}
        {(
          <Link href={`/work/${project.slug}`} className="group mx-auto mt-4 block w-full max-w-3xl outline-none">
            <h3
              className="line-clamp-2 break-words font-semibold lowercase tracking-[-0.05em] transition-colors duration-200 group-hover:text-glow group-focus-visible:text-glow"
              style={{ fontSize: 'clamp(1.75rem, 7vw, 3rem)', lineHeight: 0.95, paddingBottom: '0.12em' }}
            >
              <TunedTitle text={project.title} />
            </h3>
            <p className="mt-2 flex flex-wrap gap-x-3 font-mono text-xs lowercase tracking-wide opacity-60">
              <span>{meta}</span>
              <span className="inline-block transition-transform duration-200 group-hover:translate-x-1 group-focus-visible:translate-x-1">
                view project →
              </span>
            </p>
          </Link>
        )}

        {/* the dial */}
        <div className="relative mx-auto mt-3 w-full max-w-3xl">
          <div className="mb-1 flex justify-between font-mono text-[0.65rem] lowercase tracking-wide opacity-50">
            <span>{pad(1)}</span>
            <span>scroll to tune</span>
            <span>{pad(n)}</span>
          </div>
          <div className="relative flex h-11 items-stretch">
            <div aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-foreground/20" />
            {shown.map((p, i) => (
              <button
                key={p._id}
                type="button"
                onClick={() => tune(i)}
                aria-label={`channel ${i + 1}: ${p.title}`}
                aria-current={i === current ? 'true' : undefined}
                className="group relative flex-1 outline-none"
              >
                <span
                  aria-hidden
                  className={`absolute left-1/2 top-1/2 w-px -translate-x-1/2 -translate-y-1/2 transition-all duration-300 group-hover:h-5 group-hover:bg-glow group-focus-visible:h-5 group-focus-visible:bg-glow ${
                    i === current ? 'h-5 bg-foreground' : 'h-2.5 bg-foreground/40'
                  }`}
                />
              </button>
            ))}
            <div
              ref={needleRef}
              aria-hidden
              className="pointer-events-none absolute top-1/2 h-8 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-glow"
              style={{ left: 0, boxShadow: '0 0 8px var(--glow)' }}
            />
          </div>
        </div>
        </div>
      </div>
    </section>
  )
}

/** the name comes in as glyphs and settles into letters, left to right */
function TunedTitle({ text }: { text: string }) {
  const [shown, setShown] = useState(text)

  useEffect(() => {
    const start = performance.now()
    // with reduced motion it simply settles on the next frame
    const len = reducedMotion() ? 0 : 380 + text.length * 18
    let raf = 0
    const step = (now: number) => {
      const t = len ? Math.min((now - start) / len, 1) : 1
      const done = Math.floor(t * text.length)
      setShown(
        text
          .split('')
          .map((c, i) => (i < done || c === ' ' ? c : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]))
          .join(''),
      )
      if (t < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [text])

  return (
    <>
      <span aria-hidden>{shown}</span>
      <span className="sr-only">{text}</span>
    </>
  )
}
