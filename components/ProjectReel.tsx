'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { urlForImage } from '@/sanity/lib/image'
import type { Project } from '@/types'

// odd glyphs the title passes through while the channel tunes in (as on the studio page)
const GLYPHS = '◐◑◒◓□■○●△▽◇⊓⊔⊏⊐↯∞ʘɸƎИʁʕ⌐¬ʎ'
// how much page scroll each channel gets, in small-viewport heights
const PER = 70
// how long the static lasts when the channel changes
const STATIC_MS = 320

const pad = (n: number) => String(n).padStart(2, '0')
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Our projects as channels on an old television, the way our installations work.
 * The screen stays put while you scroll; every so far it changes channel with a burst
 * of static and a roll of the picture, and the name tunes in from glyphs. A dial with a
 * needle shows where you are, and its marks jump straight to a channel.
 */
export default function ProjectReel({ projects }: { projects: Project[] }) {
  const shown = projects.filter((p) => p.mainImage)
  const n = shown.length
  const sectionRef = useRef<HTMLElement>(null)
  const needleRef = useRef<HTMLDivElement>(null)
  const screenRef = useRef<HTMLDivElement>(null)
  const noiseRef = useRef<HTMLCanvasElement>(null)
  const [current, setCurrent] = useState(0)
  // pictures are only fetched once their channel is near
  const [reached, setReached] = useState(1)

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
      // within a channel the picture slowly comes closer
      screenRef.current?.style.setProperty('--push', (1 + (p * n - i) * 0.06).toFixed(4))
      setCurrent(i)
      setReached((r) => Math.max(r, i + 2))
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

  // a burst of static whenever the channel changes
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const canvas = noiseRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || reducedMotion()) return
    const img = ctx.createImageData(canvas.width, canvas.height)
    const start = performance.now()
    let raf = 0
    const draw = (now: number) => {
      const t = (now - start) / STATIC_MS
      if (t >= 1) {
        canvas.style.opacity = '0'
        return
      }
      const d = img.data
      // a bright band rolls down through the snow
      const band = ((t * 1.6) % 1) * canvas.height
      for (let y = 0; y < canvas.height; y++) {
        const lift = Math.max(0, 1 - Math.abs(y - band) / 6) * 90
        for (let x = 0; x < canvas.width; x++) {
          const v = Math.min(255, Math.random() * 255 + lift)
          const k = (y * canvas.width + x) * 4
          d[k] = d[k + 1] = d[k + 2] = v
          d[k + 3] = 255
        }
      }
      ctx.putImageData(img, 0, 0)
      canvas.style.opacity = String(1 - t * t)
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [current])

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

  return (
    <section ref={sectionRef} aria-label="Projects" className="relative" style={{ height: `calc(${n * PER}svh + 100svh)` }}>
      <div className="sticky top-0 flex h-[100svh] flex-col justify-start overflow-hidden landscape:justify-center px-6 pb-6 pt-20 md:px-12 md:pb-10">
        <div className="mx-auto grid w-full max-w-[1400px] items-center gap-5 landscape:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] landscape:gap-12">
          {/* the screen */}
          <Link
            href={`/work/${project.slug}`}
            tabIndex={-1}
            aria-hidden
            // above the words when upright (taller on a phone), beside them when sideways;
            // never taller than the screen allows
            className="group relative mx-auto block w-full max-w-[calc((100svh-18rem)*4/5)] md:portrait:max-w-[calc((100svh-20rem)*4/3)] landscape:max-w-[calc((100svh-9rem)*4/3)]"
          >
            <div
              ref={screenRef}
              className="relative aspect-[4/5] w-full md:aspect-[4/3] landscape:aspect-[4/3] overflow-hidden rounded-[clamp(0.75rem,2vw,1.75rem)] bg-[#0d0d0d]"
            >
              {shown.map((p, i) =>
                i < reached || Math.abs(i - current) <= 1 ? (
                  <Channel key={p._id} project={p} on={i === current} first={i === 0} />
                ) : null,
              )}
              <canvas
                ref={noiseRef}
                width={96}
                height={72}
                aria-hidden
                className="pointer-events-none absolute inset-0 h-full w-full opacity-0 mix-blend-screen [image-rendering:pixelated]"
              />
              {/* scanlines and the curve of the glass */}
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 opacity-30 mix-blend-multiply"
                style={{
                  background: 'repeating-linear-gradient(to bottom, transparent 0 2px, rgba(0,0,0,0.55) 2px 3px)',
                }}
              />
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0"
                style={{
                  background: 'radial-gradient(120% 95% at 50% 50%, transparent 60%, rgba(0,0,0,0.55) 100%)',
                }}
              />
              {/* the channel number, as the set would show it */}
              <span
                key={current}
                aria-hidden
                className="osd [text-shadow:none] pointer-events-none absolute left-[5%] top-[6%] font-mono text-[clamp(1rem,2.6vw,2rem)] uppercase tracking-widest text-white"
                style={{
                  textShadow: '0 0 6px rgba(255,255,255,0.6), 2px 0 0 rgba(255,0,60,0.5), -2px 0 0 rgba(0,200,255,0.5)',
                }}
              >
                ch {pad(current + 1)}
              </span>
            </div>
          </Link>

          {/* what's on */}
          <div className="flex min-w-0 flex-col gap-4 md:gap-8">
            <p className="hidden font-mono text-xs lowercase tracking-wide opacity-60 landscape:block">
              now showing · {pad(current + 1)} of {pad(n)}
            </p>
            <div className="min-w-0">
              <Link href={`/work/${project.slug}`} className="group block outline-none">
                <h3
                  className="line-clamp-3 break-words font-semibold lowercase tracking-[-0.05em] transition-colors duration-200 group-hover:text-glow group-focus-visible:text-glow"
                  style={{
                    fontSize: 'clamp(2rem, 5.2vw, 5.5rem)',
                    lineHeight: 0.95,
                    paddingBottom: '0.12em',
                  }}
                >
                  <TunedTitle text={project.title} />
                </h3>
                <p className="mt-3 flex flex-wrap gap-x-3 font-mono text-xs lowercase tracking-wide opacity-60">
                  <span>{[project.category?.replace('-', ' '), project.year].filter(Boolean).join(' · ')}</span>
                  <span className="inline-block transition-transform duration-200 group-hover:translate-x-1 group-focus-visible:translate-x-1">
                    view project →
                  </span>
                </p>
              </Link>
            </div>

            {/* the dial */}
            <div className="relative">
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
      </div>

      <style>{`
        @keyframes roll { 0% { transform: translateY(-14%) skewX(-4deg); filter: brightness(1.8) contrast(1.4); } 60% { transform: translateY(2%) skewX(1deg); } 100% { transform: none; filter: none; } }
        @keyframes osd { 0%, 70% { opacity: 1 } 100% { opacity: 0 } }
        .roll-in { animation: roll 420ms cubic-bezier(.2,.7,.2,1) both; }
        .osd { animation: osd 1.6s steps(1, end) forwards; }
        @media (prefers-reduced-motion: reduce) { .roll-in, .osd { animation: none; } }
      `}</style>
    </section>
  )
}

/** one channel's picture (and its video, if it has one), only seen while it's on */
function Channel({ project, on, first }: { project: Project; on: boolean; first: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const video = project.coverVideo?.url

  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    if (on && !reducedMotion()) v.play().catch(() => {})
    else v.pause()
  }, [on])

  const src = urlForImage(project.mainImage).width(1400).height(1050).url()

  return (
    <div className={`absolute inset-0 ${on ? 'roll-in visible' : 'invisible'}`}>
      <div className="absolute inset-0" style={{ transform: 'scale(var(--push, 1))' }}>
        <Image
          src={src}
          alt={project.mainImage.alt || project.title}
          fill
          sizes="(min-width: 768px) 58vw, 92vw"
          className="object-cover"
          priority={first}
        />
        {video && (
          <video
            ref={videoRef}
            src={on ? video : undefined}
            muted
            loop
            playsInline
            preload="none"
            aria-hidden
            className="absolute inset-0 h-full w-full object-cover"
            style={{
              objectPosition: project.coverVideo?.previewPosition || 'center',
            }}
          />
        )}
      </div>
    </div>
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
