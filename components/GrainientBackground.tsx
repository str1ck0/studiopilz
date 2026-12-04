'use client'

import { useEffect, useRef } from 'react'
import { useTheme } from 'next-themes'

// from the middle of the screen outward
const COLORS = {
  dark: { middle: [26, 26, 26], edge: [40, 40, 45] }, // #1A1A1A
  light: { middle: [242, 231, 213], edge: [255, 245, 230] }, // #F2E7D5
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
      const w = window.innerWidth
      const h = window.innerHeight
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
    }
    const onResize = () => {
      // a phone's address bar sliding away only stretches it a little: not worth repainting
      if (window.innerWidth === canvas.width && Math.abs(window.innerHeight - canvas.height) < 130) return
      if (!frame) frame = requestAnimationFrame(paint)
    }

    paint()
    window.addEventListener('resize', onResize)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', onResize)
    }
  }, [resolvedTheme])

  return (
    <div className="fixed inset-0" style={{ zIndex: -1 }}>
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
