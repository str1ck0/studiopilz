/**
 * The dive from the home page's network into the walk below it, all in one scroll.
 *
 * A curtain of warm light sits over the page: as the camera glides into the glass mushroom
 * it fills the screen, holds while the space under the ground scrolls in beneath it, and
 * clears as you carry on down. The home page's scroll sets it, every frame.
 */

let el: HTMLDivElement | null = null

export function registerCurtain(node: HTMLDivElement | null) {
  el = node
}

/**
 * How far into the glass (0 → 1), and how far through its light (0 → 1, while the space
 * below scrolls in): the light blooms out from the middle, and keeps opening as you pass
 * through it, so even the stretch of pure light moves with the scroll.
 */
export function setCurtain(amount: number, through = 0) {
  if (!el) return
  const a = Math.min(Math.max(amount, 0), 1)
  el.style.transition = 'none'
  el.style.opacity = String(a)
  el.style.setProperty('--bloom', `${20 + a * 45 + Math.min(Math.max(through, 0), 1) * 30}%`)
}
