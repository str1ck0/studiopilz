'use client'

import { categoryLabel } from '@/lib/text'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Project } from '@/types'
import { setSoundOn, useMakesSound, useSoundOn } from '@/lib/sound'
import { ForestAudio, noteFor } from './audio'
import { CHAMBER, LAKE, VIEW_BEFORE, groundHeight, projectMushrooms, walkMap } from './world'

// three.js only loads in the browser
const ForestScene = dynamic(() => import('./ForestScene'), { ssr: false })

// how long the walk is, in screen heights of scrolling
const WALK_SCREENS = 9
const HINT_KEY = 'forest-tapped'

// how far ahead (in walk) a mushroom comes into view, and how soon after passing it's gone
const NEAR_AHEAD = 0.085
const NEAR_BEHIND = 0.012

/**
 * The forest: scroll to walk the trail. Walking up to a mushroom shows which project it is,
 * at the bottom of the screen; tapping one plays it (and its neighbours answer). Everyone
 * met is counted, so it's clear there's a set to find. Everything stays reachable without
 * the forest: the list of projects is one tap away.
 */
/** the studio, projected on the end wall */
export type StudioInfo = { blurb: string; team: { name: string; role?: string }[]; email: string }

/** where the walk is on the page (the home page's light hands over to it) */
export const WALK_SELECTOR = 'section[data-walk]'


export default function ForestExperience({
  projects,
  studio,
  afterDive = false,
}: {
  projects: Project[]
  studio: StudioInfo
  /**
   * on the home page, under the glass mushroom's light: the walk waits, hidden, in the
   * screen the dive ends on (no screen of scrolling for it to slide in), and appears where
   * the light is fullest
   */
  afterDive?: boolean
}) {
  const sectionRef = useRef<HTMLElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const walkRef = useRef(0)
  const [audio] = useState(() => {
    const a = new ForestAudio()
    // TRY: ?setting=forest is above ground, and sounds it
    a.outdoors = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('setting') === 'forest'
    return a
  })
  const [selected, setSelected] = useState<number | null>(null)
  // where each project's mushroom stands along the walk
  const spots = useMemo(() => projectMushrooms(projects.length), [projects.length])
  const toTrail = useMemo(() => walkMap(spots), [spots])
  // where to stop for each mushroom (its best view) and for the studio at the end, as scroll
  // progress: on a touch screen a flick comes to rest there rather than sailing past
  const stops = useMemo(() => {
    const progressAt = (trail: number) => {
      let lo = 0
      let hi = 1
      for (let k = 0; k < 30; k++) {
        const mid = (lo + hi) / 2
        if (toTrail(mid) < trail) lo = mid
        else hi = mid
      }
      return (lo + hi) / 2
    }
    return [...spots.map((s) => progressAt(s.at - VIEW_BEFORE)), 1]
  }, [spots, toTrail])
  // the one you're walking up to, and every one you've met
  const [near, setNear] = useState<number | null>(null)
  const foundRef = useRef<Set<number>>(new Set())
  const [found, setFound] = useState(0)
  const [justFound, setJustFound] = useState(false)
  // the caption follows whatever happened last: a mushroom played, or a new one walked up to
  const [focus, setFocus] = useState<number | null>(null)
  const lastNear = useRef<number | null>(null)
  // the projector keeps playing as you walk on; its caption stays while it's still close by
  const selectedRef = useRef<number | null>(null)
  const [selectedClose, setSelectedClose] = useState(false)
  // the site's sound switch: on, the forest itself is heard too
  const sound = useSoundOn()
  useMakesSound()
  const [listOpen, setListOpen] = useState(false)
  const [walk, setWalk] = useState<'start' | 'early' | 'on'>('start')
  // in the last chamber, where the studio is
  const [atEnd, setAtEnd] = useState(false)
  const [tapped, setTapped] = useState(true)

  // meeting a mushroom, by walking up to it or playing it, counts it as found
  const meetRef = useRef((i: number | null) => {
    const seen = foundRef.current
    if (i === null || seen.has(i)) return
    seen.add(i)
    setFound(seen.size)
    setJustFound(true)
    // all of them: the forest plays a little rising run
    if (seen.size === projects.length && projects.length > 1) {
      ;(['pearl', 'porcelain', 'opal', 'pearl', 'porcelain'] as const).forEach((look, k) =>
        audio.play(look, noteFor(5 + k * 2), { delay: 0.35 + k * 0.14, gain: 0.5 })
      )
    }
  })

  useEffect(() => {
    const section = sectionRef.current
    if (!section) return
    let raf = 0
    let first = true
    const update = () => {
      raf = 0
      if (first) {
        first = false
        setTapped(localStorage.getItem(HINT_KEY) === '1')
      }
      // after the dive, until its stage is in place, the walk stays hidden behind the light
      if (stageRef.current && afterDive)
        stageRef.current.style.visibility = section.getBoundingClientRect().top > 1 ? 'hidden' : ''
      // measured against the stage, not the window: on a phone the window grows and shrinks
      // as the address bar slides away mid-scroll, which made the walk jump
      const span = Math.max(section.offsetHeight - (stageRef.current?.offsetHeight || window.innerHeight), 1)
      const p = Math.min(Math.max(-section.getBoundingClientRect().top / span, 0), 1)
      walkRef.current = p
      setWalk(p < 0.015 ? 'start' : p < 0.3 ? 'early' : 'on')
      const at = toTrail(p)
      setAtEnd(at > CHAMBER + 0.035)
      const sel = selectedRef.current
      setSelectedClose(sel !== null && Math.abs(spots[sel].at - at) < 0.15)
      let best: number | null = null
      let bestD = Infinity
      spots.forEach((s, i) => {
        const d = s.at - at
        if (d < -NEAR_BEHIND || d > NEAR_AHEAD) return
        if (Math.abs(d) < bestD) {
          bestD = Math.abs(d)
          best = i
        }
      })
      setNear(best)
      if (best !== null && best !== lastNear.current) setFocus(best)
      lastNear.current = best
      meetRef.current(best)
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    raf = requestAnimationFrame(update)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [spots, toTrail, afterDive])

  useEffect(() => {
    if (!justFound) return
    const t = window.setTimeout(() => setJustFound(false), 900)
    return () => window.clearTimeout(t)
  }, [justFound])

  useEffect(() => () => audio.dispose(), [audio])
  // the scene loads once you're getting close (on the home page, during the dive), and is
  // heard and coloured for only while it's on screen
  const [loaded, setLoaded] = useState(false)
  const [onScreen, setOnScreen] = useState(false)
  // whether the walk fills the whole screen: only then does the page take on its colour, so on
  // the home page the colour never changes where you can see it during the dive
  const [covers, setCovers] = useState(false)
  useEffect(() => {
    const el = sectionRef.current
    if (!el) return
    const soon = new IntersectionObserver(([e]) => e.isIntersecting && setLoaded(true), { rootMargin: '300% 0px' })
    const here = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting))
    const top = new IntersectionObserver(([e]) => setCovers(e.isIntersecting), { rootMargin: '0px 0px -99% 0px' })
    soon.observe(el)
    here.observe(el)
    top.observe(el)
    return () => {
      soon.disconnect()
      here.disconnect()
      top.disconnect()
    }
  }, [])
  useEffect(() => {
    const root = document.documentElement
    if (covers) root.dataset.walk = 'on'
    else delete root.dataset.walk
    return () => {
      delete root.dataset.walk
    }
  }, [covers])
  useEffect(() => {
    audio.setAmbient(sound && onScreen, { x: LAKE.x, y: groundHeight(LAKE.x, LAKE.z), z: LAKE.z })
  }, [audio, sound, onScreen])

  useEffect(() => {
    if (!listOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setListOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [listOpen])

  const onTap = (i: number) => {
    // the projector moves here, and stays until another mushroom is played
    selectedRef.current = i
    setSelected(i)
    setSelectedClose(true)
    setFocus(i)
    meetRef.current(i)
    if (!tapped) {
      setTapped(true)
      localStorage.setItem(HINT_KEY, '1')
    }
  }

  // switched on inside the tap, as browsers require
  const toggleSound = () => setSoundOn(!sound)

  // the one just played or walked up to; with nothing near, the one still being projected
  const shown = atEnd ? null : near !== null ? (focus ?? near) : selectedClose ? selected : null
  const project = shown === null ? null : projects[shown]
  // kept while the caption fades out, so it doesn't empty first
  const [lastShown, setLastShown] = useState<number | null>(null)
  if (shown !== null && shown !== lastShown) setLastShown(shown)
  const captioned = shown ?? lastShown
  const captionProject = captioned === null ? null : projects[captioned]
  const button =
    'pointer-events-auto inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--background)] px-4 font-mono text-xs tracking-wide text-foreground shadow-sm outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-glow'

  return (
    <section
      ref={sectionRef}
      data-walk
      aria-label="The forest"
      className="relative z-10"
      style={{ height: `${WALK_SCREENS * 100}svh`, marginTop: afterDive ? '-100svh' : undefined }}
    >
      <h2 className="sr-only">Our projects, as sculptures under the ground</h2>
      {/* resting places for a flick on a touch screen (see .walk-stop) */}
      {stops.map((p, i) => (
        <div
          key={i}
          aria-hidden
          className="walk-stop pointer-events-none absolute inset-x-0 h-px"
          // the distance the walk scrolls is the section less the stage
          style={{ top: `calc(${p} * (${WALK_SCREENS * 100}svh - 100lvh))` }}
        />
      ))}
      {/* the full height of the screen, so the scene still fills it once Safari's bars shrink
          away (a shorter stage left the page showing beneath, like a second footer). What
          sits at the bottom rises by --bar, the height the bars take while they're showing */}
      <div
        ref={stageRef}
        className="sticky top-0 h-[100lvh] overflow-hidden"
        style={{ ['--bar' as string]: 'max(0px, calc(100lvh - 100dvh))' }}
      >
        {loaded && <ForestScene
          projects={projects}
          walkRef={walkRef}
          audio={audio}
          selected={selected}
          studio={studio}
          onTap={onTap}
        />}

        {/* the end of the walk: the studio */}
        <div
          className={`pointer-events-none absolute inset-x-4 bottom-[calc(var(--bar)+4.25rem+env(safe-area-inset-bottom))] flex justify-center transition-all duration-700 [@media(max-height:500px)]:bottom-[calc(var(--bar)+1rem+env(safe-area-inset-bottom))] ${
            atEnd ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
          }`}
          aria-hidden={!atEnd}
        >
          <div
            className={`w-full max-w-md rounded-2xl bg-[var(--background)] px-5 py-4 text-foreground shadow-lg [@media(max-height:500px)]:max-w-sm [@media(max-height:500px)]:py-2 ${
              atEnd ? 'pointer-events-auto' : ''
            }`}
          >
            <p className="font-mono text-[0.65rem] tracking-wide opacity-60">Thanks for taking a walk with us.</p>
            <p className="mt-1 text-xl font-semibold leading-tight tracking-[-0.04em] sm:text-2xl [@media(max-height:500px)]:text-lg">
              Studio Pilz
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 font-mono text-xs tracking-wide">
              <Link
                href="/about"
                // always on the page (just hidden until the end): fetching the studio page ahead
                // would cost every visitor its photos
                prefetch={false}
                tabIndex={atEnd ? 0 : -1}
                className="inline-flex min-h-11 items-center outline-none hover:text-glow focus-visible:text-glow"
              >
                Meet the studio →
              </Link>
              <a
                href={`mailto:${studio.email}`}
                tabIndex={atEnd ? 0 : -1}
                className="inline-flex min-h-11 items-center opacity-70 outline-none hover:text-glow hover:opacity-100 focus-visible:text-glow"
              >
                {studio.email}
              </a>
            </div>
          </div>
        </div>

        {/* quiet hints, only until they're needed no more */}
        <p
          aria-hidden
          className={`pointer-events-none absolute inset-x-0 top-[22%] text-center font-mono text-xs uppercase tracking-[0.3em] text-foreground transition-opacity duration-700 ${
            walk === 'start' ? 'opacity-70' : 'opacity-0'
          }`}
        >
          Scroll to walk
        </p>
        <p
          aria-hidden
          className={`pointer-events-none absolute inset-x-0 top-[22%] text-center font-mono text-xs uppercase tracking-[0.3em] text-foreground transition-opacity duration-700 ${
            walk === 'early' && !tapped && selected === null ? 'opacity-70' : 'opacity-0'
          }`}
        >
          Tap a mushroom
        </p>

        {/* how many you've met */}
        <p
          aria-live="polite"
          className={`pointer-events-none absolute right-4 top-[calc(4.75rem+env(safe-area-inset-top))] rounded-full bg-[var(--background)] px-3 py-1.5 font-mono text-xs tracking-wide text-foreground shadow-sm transition-transform duration-300 md:right-12 ${
            justFound ? 'scale-110' : 'scale-100'
          }`}
        >
          <span className={found === projects.length ? 'text-glow' : ''}>
            {found} / {projects.length}
          </span>{' '}
          found
        </p>

        {/* the project you're walking up to, like a caption */}
        <div
          className={`pointer-events-none absolute inset-x-4 bottom-[calc(var(--bar)+4.25rem+env(safe-area-inset-bottom))] flex justify-center transition-all duration-500 [@media(max-height:500px)]:bottom-[calc(var(--bar)+1rem+env(safe-area-inset-bottom))] ${
            project ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
          }`}
          aria-live="polite"
        >
          {captionProject && captioned !== null && (
            <Link
              href={`/work/${captionProject.slug}`}
              // opens over the walk (app/@modal): the walk stays put, its sound plays on
              scroll={false}
              tabIndex={project ? 0 : -1}
              aria-hidden={!project}
              className={`group w-full max-w-md rounded-2xl bg-[var(--background)] px-5 py-4 text-foreground [@media(max-height:500px)]:max-w-sm [@media(max-height:500px)]:py-2 shadow-lg outline-none focus-visible:ring-2 focus-visible:ring-glow ${
                project ? 'pointer-events-auto' : ''
              }`}
            >
              <span className="flex items-baseline justify-between gap-4 font-mono text-[0.65rem] tracking-wide opacity-60">
                <span>
                  {String(captioned + 1).padStart(2, '0')} / {String(projects.length).padStart(2, '0')}
                </span>
                <span>{[categoryLabel(captionProject.category), captionProject.year].filter(Boolean).join(' · ')}</span>
              </span>
              <span className="mt-1 flex items-end justify-between gap-4">
                <span className="break-words text-xl font-semibold leading-tight tracking-[-0.04em] sm:text-2xl [@media(max-height:500px)]:text-lg">
                  {captionProject.title}
                </span>
                <span className="shrink-0 pb-0.5 font-mono text-xs tracking-wide group-hover:text-glow">
                  View project →
                </span>
              </span>
            </Link>
          )}
        </div>

        {/* sound, and the plain list */}
        <div className="pointer-events-none absolute inset-x-4 bottom-[calc(var(--bar)+1rem+env(safe-area-inset-bottom))] flex justify-between md:inset-x-12">
          <button type="button" onClick={toggleSound} aria-pressed={sound} className={button}>
            <span aria-hidden className="flex h-3 items-end gap-[2px]">
              {[0.5, 1, 0.7].map((h, k) => (
                <span
                  key={k}
                  className={`w-[2px] rounded-full bg-current ${sound ? 'animate-pulse' : 'opacity-40'}`}
                  style={{ height: `${sound ? h * 100 : 30}%`, animationDelay: `${k * 150}ms` }}
                />
              ))}
            </span>
            {sound ? 'Sound on' : 'Sound off'}
          </button>
          <button type="button" onClick={() => setListOpen(true)} className={button}>
            All projects
          </button>
        </div>

        {/* every project, without the forest */}
        {listOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="All projects"
            className="absolute inset-0 flex items-end justify-center bg-black/30 md:items-center"
            onClick={() => setListOpen(false)}
          >
            <div
              className="max-h-[80svh] w-full overflow-y-auto rounded-t-2xl bg-[var(--background)] p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-foreground md:max-w-lg md:rounded-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-xl font-semibold tracking-[-0.03em]">All Projects</h2>
                <button
                  type="button"
                  onClick={() => setListOpen(false)}
                  aria-label="Close"
                  autoFocus
                  className="inline-flex size-11 items-center justify-center font-mono text-sm opacity-60 hover:opacity-100"
                >
                  ×
                </button>
              </div>
              <ul className="divide-y divide-foreground/10">
                {projects.map((p) => (
                  <li key={p._id}>
                    <Link
                      href={`/work/${p.slug}`}
                      scroll={false}
                      onClick={() => setListOpen(false)}
                      className="flex min-h-12 items-baseline justify-between gap-4 py-2 outline-none hover:text-glow focus-visible:text-glow"
                    >
                      <span className="font-semibold tracking-[-0.02em]">{p.title}</span>
                      <span className="shrink-0 font-mono text-xs opacity-60">
                        {[categoryLabel(p.category), p.year].filter(Boolean).join(' · ')}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
