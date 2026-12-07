'use client'

import { setSoundOn, useHasSound, useSoundOn } from '@/lib/sound'

/**
 * The site's sound switch. In the header it only shows on pages that make sound; a page
 * can also place one of its own (`always`), where the header is hidden.
 * Three little bars: still and faint when it's off, gently moving when it's on.
 */
export default function SoundSwitch({ always = false, className = '' }: { always?: boolean; className?: string }) {
  const has = useHasSound()
  const on = useSoundOn()
  if (!has && !always) return null
  return (
    <button
      type="button"
      onClick={() => setSoundOn(!on)}
      aria-pressed={on}
      aria-label={on ? 'Sound on: switch it off' : 'Sound off: switch it on'}
      className={`flex min-h-11 min-w-11 items-center justify-center gap-2 px-2 font-mono text-xs tracking-[0.15em] opacity-70 transition-opacity hover:opacity-100 ${className}`}
    >
      <span aria-hidden className="flex h-3 items-end gap-[2px]">
        {[0.55, 1, 0.75].map((h, k) => (
          <span
            key={k}
            className={`w-[2px] rounded-full bg-current ${on ? 'motion-safe:animate-pulse' : 'opacity-50'}`}
            style={{ height: `${on ? h * 100 : 30}%`, animationDelay: `${k * 150}ms` }}
          />
        ))}
      </span>
      <span aria-hidden className="max-[400px]:hidden">
        Sound
      </span>
    </button>
  )
}
