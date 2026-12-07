'use client'

import { useEffect, useRef } from 'react'
import { useTheme } from 'next-themes'

// from the middle of the screen outward
const COLORS = {
  // the same all the way out: a lighter edge read as a border beside the scenes, which are flat
  dark: { middle: [26, 26, 26], edge: [26, 26, 26] }, // #1A1A1A
  light: { middle: [242, 231, 213], edge: [242, 231, 213] }, // #F2E7D5
}

/**
 * The site's background: a very soft glow toward the edges, under a fine grain.
 *
 * There are only a dozen or so shades between the two colours, so a plain gradient shows
 * them as rings. Here each pixel is rounded up or down at random instead, in proportion to
 * how close it is to either shade, and the eye blends them into one smooth fade. It is
 * painted once, and again only when the theme or the size changes.
 */
export default function GrainientBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { resolvedTheme } = useTheme()

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const { middle, edge } = resolvedTheme === 'dark' ? COLORS.dark : COLORS.light
    let frame = 0

    const paint = () => {
      frame = 0
      // the layer reaches past the screen's top and bottom edges (see below), so measure it
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      if (!w || !h) return
      canvas.width = w
      canvas.height = h
      const image = ctx.createImageData(w, h)
      const px = image.data
      const reach = Math.max(w, h)
      for (let y = 0, i = 0; y < h; y++) {
        const dy = y - h / 2
        for (let x = 0; x < w; x++, i += 4) {
          const dx = x - w / 2
          const t = Math.sqrt(dx * dx + dy * dy) / reach
          const chance = Math.random()
          px[i] = Math.floor(middle[0] + (edge[0] - middle[0]) * t + chance)
          px[i + 1] = Math.floor(middle[1] + (edge[1] - middle[1]) * t + chance)
          px[i + 2] = Math.floor(middle[2] + (edge[2] - middle[2]) * t + chance)
          px[i + 3] = 255
        }
      }
      ctx.putImageData(image, 0, 0)

      // the colour where the screen's top and bottom edges cut through it (the same at both)
      const top = -canvas.getBoundingClientRect().top
      const atEdge = Math.min(Math.abs(top - h / 2) / reach, 1)
      const mix = (i: number) => Math.round(middle[i] + (edge[i] - middle[i]) * atEdge)
      document.documentElement.style.setProperty('--page-edge', `rgb(${mix(0)}, ${mix(1)}, ${mix(2)})`)
    }
    const onResize = () => {
      // a phone's address bar sliding away only stretches it a little: not worth repainting
      if (canvas.clientWidth === canvas.width && Math.abs(canvas.clientHeight - canvas.height) < 130) return
      if (!frame) frame = requestAnimationFrame(paint)
    }

    paint()
    window.addEventListener('resize', onResize)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', onResize)
      document.documentElement.style.removeProperty('--page-edge')
    }
  }, [resolvedTheme])

  return (
    // it reaches past the top and bottom of the screen: newer phone browsers (Safari on iOS)
    // also show the page under the status bar and the floating address bar, and a layer that
    // stopped at the screen's edge would leave a band of plain page colour there
    <div className="fixed inset-x-0 -top-[20vh] -bottom-[20vh]" style={{ zIndex: -1 }}>
      {/* pixelated: smoothing it on sharp screens would bring the rings back */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full [image-rendering:pixelated]" />
      <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.03] mix-blend-overlay dark:opacity-[0.05]">
        <filter id="noiseFilter">
          <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter="url(#noiseFilter)" />
      </svg>
    </div>
  )
}
