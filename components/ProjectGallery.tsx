'use client'

/* eslint-disable @next/next/no-img-element */
import { useRef, useState } from 'react'
import { urlForImage } from '@/sanity/lib/image'
import ScrollBloom from './ScrollBloom'

type GalleryItem = {
  _type: string
  url?: string
  alt?: string
  caption?: string
  asset?: { _ref: string }
  poster?: { asset?: { _ref: string }; hotspot?: unknown }
  previewPosition?: string
}

// Animated bars — indicates "this is a video" without being a play button
function MotionIndicator({ active }: { active: boolean }) {
  const heights = [55, 85, 40, 70, 60]
  return (
    <div className="flex items-end gap-[2.5px] h-5">
      {heights.map((h, i) => (
        <div
          key={i}
          className="w-[3px] bg-white rounded-full origin-bottom"
          style={{
            height: `${h}%`,
            animation: active
              ? `equalize ${0.5 + i * 0.1}s ease-in-out ${i * 0.08}s infinite alternate`
              : 'none',
            opacity: active ? 1 : 0.7,
            transform: active ? undefined : `scaleY(${0.3 + (h / 100) * 0.4})`,
          }}
        />
      ))}
    </div>
  )
}

function VideoItem({ item, style }: { item: GalleryItem; style?: React.CSSProperties }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)

  const posterUrl = item.poster?.asset
    ? urlForImage(item.poster).width(1200).quality(85).url()
    : undefined

  const handleMouseEnter = () => {
    if (videoRef.current) {
      videoRef.current.muted = false
      videoRef.current.play()
    }
    setPlaying(true)
  }
  const handleMouseLeave = () => {
    if (videoRef.current) {
      videoRef.current.pause()
      videoRef.current.currentTime = 0
      videoRef.current.muted = true
    }
    setPlaying(false)
  }

  return (
    <div
      className="relative overflow-hidden rounded bg-black/10 dark:bg-white/5 cursor-pointer w-full"
      style={style}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <video
        ref={videoRef}
        src={item.url}
        poster={posterUrl}
        // nothing downloaded until it plays (the poster stands in), or just its first frame
        // when there's no poster
        preload={posterUrl ? 'none' : 'metadata'}
        muted
        playsInline
        loop
        className="w-full h-full object-cover transition-transform duration-700 ease-out hover:scale-[1.03]"
        style={{ objectPosition: item.previewPosition || 'center' }}
      />

      <div
        className="absolute inset-0 bg-black/20 transition-opacity duration-300 pointer-events-none"
        style={{ opacity: playing ? 0 : 1 }}
      />

      <div className="absolute top-3 right-3 bg-black/40 backdrop-blur-sm rounded-full px-2 py-1.5 pointer-events-none">
        <MotionIndicator active={playing} />
      </div>

      {item.caption && (
        <div
          className="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/50 to-transparent transition-opacity duration-300 pointer-events-none"
          style={{ opacity: playing ? 1 : 0 }}
        >
          <p className="text-white text-xs font-mono">{item.caption}</p>
        </div>
      )}
    </div>
  )
}

function ImageItem({ item, index, style }: { item: GalleryItem; index: number; style?: React.CSSProperties }) {
  return (
    <ScrollBloom
      seed={item.asset?._ref ?? `${item.url}-${index}`}
      className="relative overflow-hidden rounded bg-black/5 dark:bg-white/5 group w-full"
      style={style}
    >
      <img
        src={urlForImage(item).width(1400).quality(85).auto('format').url()}
        // a phone gets a picture its own size, and only once it's scrolled near
        srcSet={[700, 1000, 1400].map((w) => `${urlForImage(item).width(w).quality(85).auto('format').url()} ${w}w`).join(', ')}
        sizes="(min-width: 768px) 50vw, 100vw"
        loading="lazy"
        decoding="async"
        alt={item.alt || `Gallery image ${index + 1}`}
        className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
      />
      {item.caption && (
        <div className="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none">
          <p className="text-white text-xs font-mono">{item.caption}</p>
        </div>
      )}
    </ScrollBloom>
  )
}

function Item({ item, index }: { item: GalleryItem; index: number }) {
  return item._type === 'video' ? (
    <VideoItem item={item} style={{ height: '100%' }} />
  ) : (
    <ImageItem item={item} index={index} style={{ height: '100%' }} />
  )
}

type MobileRow =
  | { kind: 'single'; item: GalleryItem; index: number }
  | { kind: 'pair'; a: GalleryItem; aIndex: number; b: GalleryItem; bIndex: number }

// on a phone: one full width, then two side by side, and again; videos and pictures alike
function buildMobileRows(items: GalleryItem[]): MobileRow[] {
  const rows: MobileRow[] = []
  let i = 0
  let wide = true
  while (i < items.length) {
    if (wide || !items[i + 1]) {
      rows.push({ kind: 'single', item: items[i], index: i })
      i++
    } else {
      rows.push({ kind: 'pair', a: items[i], aIndex: i, b: items[i + 1], bIndex: i + 1 })
      i += 2
    }
    wide = !wide
  }
  return rows
}

// Desktop bento on a 3-column grid. Each tile fills the full width with no gaps, and the tiles
// take turns so the gallery never settles into one rhythm. Videos join in like pictures.
const TILES: string[][] = [
  // big left, small and tall stacked on the right
  ['col-span-2 row-span-3', 'col-span-1 row-span-1', 'col-span-1 row-span-2'],
  // wide left, narrow right
  ['col-span-2 row-span-2', 'col-span-1 row-span-2'],
  // small and tall stacked on the left, big right
  ['col-span-1 row-span-1', 'col-span-2 row-span-3', 'col-span-1 row-span-2'],
  // narrow left, wide right
  ['col-span-1 row-span-2', 'col-span-2 row-span-2'],
]
// what's left over at the end
const ENDINGS: Record<number, string[]> = {
  1: ['col-span-3 row-span-3'],
  2: TILES[1],
}

function computeDesktopSpans(items: GalleryItem[]): string[] {
  const spans: string[] = []
  let t = 0
  while (spans.length < items.length) {
    const rem = items.length - spans.length
    let tile = TILES[t % TILES.length]
    t++
    if (tile.length > rem) tile = ENDINGS[rem] ?? TILES[0]
    spans.push(...tile.slice(0, rem))
  }
  return spans
}

export function ProjectGallery({ items }: { items: GalleryItem[] }) {
  if (!items || items.length === 0) return null

  const mobileRows = buildMobileRows(items)
  const desktopSpans = computeDesktopSpans(items)

  return (
    <>
      {/* ── Mobile layout: explicit heights so object-cover works reliably ── */}
      <div className="flex flex-col gap-3 md:hidden">
        {mobileRows.map((row, rowIdx) => {
          if (row.kind === 'single') {
            return (
              <div key={rowIdx} className="h-60">
                <Item item={row.item} index={row.index} />
              </div>
            )
          }
          // pair
          return (
            <div key={rowIdx} className="flex gap-3 h-48">
              <div className="flex-1 h-full min-w-0">
                <Item item={row.a} index={row.aIndex} />
              </div>
              <div className="flex-1 h-full min-w-0">
                <Item item={row.b} index={row.bIndex} />
              </div>
            </div>
          )
        })}
      </div>

      {/* ── Desktop layout: bento grid ── */}
      <div
        className="hidden md:grid md:grid-cols-3 gap-3"
        style={{ gridAutoRows: 'clamp(120px, 18vw, 180px)' }}
      >
        {items.map((item, index) => {
          return (
            <div key={index} className={desktopSpans[index]}>
              <Item item={item} index={index} />
            </div>
          )
        })}
      </div>
    </>
  )
}
