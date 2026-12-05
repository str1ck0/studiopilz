'use client'

import { motion, useScroll, useSpring, useTransform } from 'framer-motion'
import { useRef, type ReactNode } from 'react'

/**
 * Slides its content in from the side with the scroll: it sets off as its place enters at the
 * bottom of the screen, has arrived a little below the middle, and slides back out on the way
 * up. With reduced motion it is simply there. The page around it must clip sideways overflow.
 */
export default function SlideIn({
  from,
  children,
}: {
  from: 'left' | 'right'
  children: ReactNode
}) {
  // the place itself stays still, so it's the place that is followed, not what slides
  const placeRef = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: placeRef, offset: ['start end', 'start 0.6'] })
  // a little give, so it glides rather than sticking to every notch of the wheel
  const progress = useSpring(scrollYProgress, { stiffness: 90, damping: 22, restDelta: 0.0005 })
  const side = from === 'left' ? -1 : 1
  // quick at first, then easing into place
  const x = useTransform(progress, (p) => `${(side * 100 * Math.pow(1 - Math.min(p, 1), 2)).toFixed(2)}%`)
  const opacity = useTransform(progress, [0, 0.5], [0, 1])

  return (
    <div ref={placeRef}>
      <motion.div className="motion-reduce:transform-none! motion-reduce:opacity-100!" style={{ x, opacity }}>
        {children}
      </motion.div>
    </div>
  )
}
