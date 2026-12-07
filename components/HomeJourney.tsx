'use client'

import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { T, doorAt, fadeWindow, makeTimeline } from './mycelium/timeline'
import { setHomeHero } from '@/lib/spores'
import { setCurtain } from '@/lib/dive'
import { WALK_SELECTOR } from './forest/ForestExperience'
import SoundSwitch from './SoundSwitch'

// Three.js is client-only
const MyceliumScene = dynamic(() => import('./mycelium/MyceliumScene'), { ssr: false })
const ASCIIText = dynamic(() => import('./AsciiText'), { ssr: false })

// the logo, split in two: "studio" is its top half, "↑pilz" its bottom half
const STUDIO_CROP: [number, number, number, number] = [0, 0, 1, 0.49]
const PILZ_CROP: [number, number, number, number] = [0.19, 0.5, 0.81, 0.5]

// the four lines of the journey, drawn as living ASCII
const PHRASES = [
  'Welcome',
  'Bring\ncuriosity',
  'Let us bend\nyour\nperception',
  'Leave with\nnewborn\nwonder',
]

function show(el: HTMLElement | null, opacity: number, rise = 24) {
  if (!el) return
  el.style.opacity = String(opacity)
  el.style.visibility = opacity <= 0.01 ? 'hidden' : 'visible'
  el.style.transform = `translateY(${(1 - opacity) * rise}px)`
}

// mushroom → threads → dive → back out over the whole network → into the glass mushroom, which opens the menu
const TIMELINE = makeTimeline()

export default function HomeJourney() {
  const timeline = TIMELINE

  const sectionRef = useRef<HTMLElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  // scroll position in viewport heights — drives the whole scene
  const journeyRef = useRef(0)
  const hintRef = useRef<HTMLDivElement>(null)
  const welcomeRef = useRef<HTMLDivElement>(null)
  const curiosityRef = useRef<HTMLDivElement>(null)
  const wonderRef = useRef<HTMLDivElement>(null)
  const asciiRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<HTMLDivElement>(null)
  const studioRef = useRef<HTMLDivElement>(null)
  const pilzRef = useRef<HTMLDivElement>(null)
  // the ASCII logo only exists while the landing is on screen
  const [logoMounted, setLogoMounted] = useState(true)
  // which phrase the ASCII layer is drawing
  const [phrase, setPhrase] = useState(0)
  // the warm light that fills the screen as we arrive inside the mushroom
  // the menu opens once per glide in; scrolling back out a little arms it again

  useEffect(() => {
    const update = () => {
      const el = sectionRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      // measured against the sticky stage, whose height stays put while a phone's address bar
      // slides in and out (the window's height doesn't, which made the scene jump mid-scroll)
      const vh = stageRef.current?.clientHeight || window.innerHeight
      let u = Math.min(Math.max(-rect.top / vh, 0), timeline.total)
      // dev only: ?u=3.2 freezes the journey at a point, handy for screenshots
      if (process.env.NODE_ENV === 'development') {
        const forced = new URLSearchParams(window.location.search).get('u')
        if (forced !== null) u = Number(forced)
      }
      journeyRef.current = u

      // the navbar stays hidden through the opening scene; as the camera pulls back
      // out of the dive, it appears and the drifting spores swoosh into its logo
      const hero = u < timeline.endStart + T * 0.1
      document.documentElement.dataset.hero = hero ? 'on' : 'off'
      setHomeHero(hero)

      // the glide into the mushroom at the very end
      const door = doorAt(timeline, u)

      // the two halves of the logo part like curtains as the threads spread out
      const away = Math.min(Math.max(u / 0.45, 0), 1)
      const wide = window.innerWidth >= 768
      const halves: [HTMLDivElement | null, number][] = [
        [studioRef.current, -1],
        [pilzRef.current, 1],
      ]
      for (const [el, side] of halves) {
        if (!el) continue
        const shift = away * away * 30 * side
        el.style.opacity = String(1 - away)
        // a blur over a blended layer is costly on a phone, and barely shows on a small screen
        el.style.filter = wide && away > 0 ? `blur(${away * 5}px)` : ''
        el.style.transform = wide ? `translateX(${shift}vw)` : `translateY(${shift}vh)`
        el.style.visibility = away >= 1 ? 'hidden' : 'visible'
      }
      const wantLogo = u < 0.6
      setLogoMounted((prev) => (prev === wantLogo ? prev : wantLogo))
      const windows = [
        fadeWindow(u, 0.45, 1.25),
        fadeWindow(u, 1.3, 1.95),
        fadeWindow(u, 1.95, 2.55, 0.14),
        Math.min(Math.max((u - timeline.endStart - T * 0.6) / 0.3, 0), 1) * Math.max(1 - door * 4, 0),
      ]
      // "scroll" nudges on the landing, and again while resting over the network
      const resting = Math.min(Math.max((u - timeline.endStart - T) / 0.3, 0), 1) * Math.max(1 - door * 6, 0)
      show(hintRef.current, Math.max(1 - u / 0.15, resting), 0)
      show(welcomeRef.current, windows[0])
      show(curiosityRef.current, windows[1])
      show(wonderRef.current, windows[3])

      // one ASCII layer shows whichever phrase is current; it swaps text while invisible
      show(asciiRef.current, Math.max(...windows), 0)
      // (each swap happens while the layer is faded out, between two windows)
      const next = u < 1.275 ? 0 : u < 1.95 ? 1 : u < 2.6 ? 2 : 3
      setPhrase((prev) => (prev === next ? prev : next))

      // inside the glass its warm light fills the screen; it holds while the space below the
      // ground scrolls in underneath, then clears as you carry on down into it
      const light = Math.min(Math.max((door - 0.35) / 0.55, 0), 1)
      let amount = light * light * (3 - 2 * light)
      let through = 0
      const walk = document.querySelector<HTMLElement>(WALK_SELECTOR)
      if (walk) {
        const vh = window.innerHeight
        const top = walk.getBoundingClientRect().top
        // (the walk waits hidden right under the last screen of the dive, and shows once
        // it's in place: from there the light clears as you carry on down)
        through = 1 - top / vh
        if (top <= 1) {
          const clear = Math.min(Math.max(-top / (vh * 0.55), 0), 1)
          amount = 1 - clear * clear * (3 - 2 * clear)
        }
      }
      setCurtain(amount, through)

      // in the closing scene the threads melt into the page instead of ending in a hard edge
      if (sceneRef.current) {
        const closing = Math.min(Math.max((u - timeline.endStart) / T, 0), 1)
        const mask =
          closing > 0 ? `linear-gradient(to bottom, #000 55%, rgba(0,0,0,${1 - closing}) 100%)` : ''
        sceneRef.current.style.maskImage = mask
        sceneRef.current.style.webkitMaskImage = mask
      }
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
      setCurtain(0)
      delete document.documentElement.dataset.hero
      setHomeHero(false)
    }
  }, [timeline])

  // on a phone held sideways (a short screen) the words get smaller, so they clear the phrases
  const definition = 'max-w-md text-sm md:text-base leading-relaxed [@media(max-height:500px)]:max-w-xs [@media(max-height:500px)]:text-xs'
  const layer = 'pointer-events-none absolute inset-0 flex p-6 pb-12 md:p-16 opacity-0 will-change-transform'

  return (
    <section
      ref={sectionRef}
      data-hero-journey
      className="relative"
      style={{ height: `${(timeline.total + 1) * 100}vh` }}
    >
      <div ref={stageRef} className="sticky top-0 h-screen overflow-hidden">
        <div ref={sceneRef} className="absolute inset-0">
          <MyceliumScene journeyRef={journeyRef} timeline={timeline} />
        </div>

        {/* landing: the mushroom between "studio" and "pilz", and a quiet nudge */}
        <p className="sr-only">Studio Pilz</p>
        <div
          ref={studioRef}
          className="pointer-events-none absolute inset-x-0 top-[3vh] h-[22vh] md:inset-x-auto md:left-[3vw] md:top-[30vh] md:h-[34vh] md:w-[36vw] mix-blend-difference will-change-transform"
        >
          {logoMounted && (
            <ASCIIText
              imageSrc="/studiopilz_logo.svg"
              imageCrop={STUDIO_CROP}
              asciiFontSize={6}
              textFontSize={200}
              textColor="#ffffff"
              planeBaseHeight={14}
              enableWaves={true}
            />
          )}
        </div>
        <div
          ref={pilzRef}
          className="pointer-events-none absolute inset-x-0 bottom-[8vh] h-[22vh] md:inset-x-auto md:bottom-auto md:right-[3vw] md:top-[30vh] md:h-[34vh] md:w-[36vw] mix-blend-difference will-change-transform"
        >
          {logoMounted && (
            <ASCIIText
              imageSrc="/studiopilz_logo.svg"
              imageCrop={PILZ_CROP}
              asciiFontSize={6}
              textFontSize={200}
              textColor="#ffffff"
              planeBaseHeight={14}
              enableWaves={true}
            />
          )}
        </div>

        {/* the header (and its sound switch) is hidden through the journey: this one stands in */}
        <div className="home-sound absolute bottom-[calc(1.25rem+env(safe-area-inset-bottom))] right-2 z-10 sm:right-4 md:right-6">
          <SoundSwitch always />
        </div>

        <div ref={hintRef} className="pointer-events-none absolute inset-x-0 bottom-8 flex justify-center">
          <span className="font-mono text-xs uppercase tracking-[0.3em] opacity-50 animate-pulse">
            scroll
          </span>
        </div>

        {/* the network unravels */}
        <div ref={welcomeRef} className={`${layer} items-end`}>
          <div>
            <h1 className="sr-only">Welcome to Studio Pilz</h1>
            <p className={definition}>
              <span className="font-bold">Pilz</span>{' '}
              <span className="font-mono text-sm opacity-60">/pɪlts/</span>{' '}
              <em className="opacity-70">noun,</em> German for mushroom. A fruiting body that emerges
              when the conditions are right. Beneath the surface, a vast network connecting separate
              organisms, passing signals and nutrients between them. No centre, no hierarchy. Grows
              by connecting.
            </p>
          </div>
        </div>

        {/* the dive */}
        <div ref={curiosityRef} className={`${layer} items-end justify-end text-right`}>
          <div className="flex flex-col items-end">
            <p className="sr-only">Bring curiosity</p>
            <p className={definition}>
              <span className="font-bold">stu·di·o</span>{' '}
              <span className="font-mono text-sm opacity-60">/ˈstjuːdɪəʊ/</span>{' '}
              <em className="opacity-70">noun</em> A place where people make things. Ideas come in,
              get pulled apart, rebuilt, and eventually leave as something real.
            </p>
          </div>
        </div>

        {/* the phrases, as symbols and numbers */}
        <div
          ref={asciiRef}
          className="pointer-events-none absolute inset-0 flex items-center justify-center mix-blend-difference opacity-0"
        >
          <p className="sr-only">Let us bend your perception</p>
          {/* on a short screen, smaller and higher, clear of the words in the corners */}
          <div className="w-full h-[75vh] [@media(max-height:500px)]:h-[52vh] [@media(max-height:500px)]:-translate-y-[16vh]">
            <ASCIIText
              text={PHRASES[phrase]}
              // finer characters on narrower screens, where the width squeezes the words
              asciiFontSize={typeof window === 'undefined' ? 12 : Math.round(Math.min(12, Math.max(5, window.innerWidth / 110)))}
              textFontSize={200}
              textColor="#ffffff"
              planeBaseHeight={14}
              enableWaves={true}
            />
          </div>
        </div>

        {/* out over the whole network */}
        <div
          ref={wonderRef}
          className="pointer-events-none absolute inset-0 flex items-end justify-center p-6 pb-16 md:p-16 text-center opacity-0 will-change-transform"
          style={{ visibility: 'hidden' }}
        >
          <p className="sr-only">Leave with newborn wonder</p>
        </div>
      </div>
    </section>
  )
}
