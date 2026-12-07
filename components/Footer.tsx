'use client'

import { usePathname } from 'next/navigation'
import { SiteSettings } from '@/types'

export default function Footer({ settings }: { settings: SiteSettings | null }) {
  const pathname = usePathname()
  // the walk (on its own, and at the bottom of the home page) is a scene from edge to edge:
  // nothing under it
  if (pathname.startsWith('/studio') || pathname === '/forest' || pathname === '/work' || pathname === '/') return null

  const socials = settings?.socialLinks ?? []
  // the shop is a single screen, so its footer sits pinned to the bottom edge
  const pinned = pathname === '/shop'

  return (
    <footer
      className={`text-halo border-t border-foreground/10 px-6 flex flex-row flex-wrap items-center justify-between gap-x-6 gap-y-3 font-mono text-xs tracking-widest uppercase opacity-60 ${
        pinned
          ? 'fixed inset-x-0 bottom-0 z-10 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:pt-6'
          : 'mt-24 py-10'
      }`}
    >
      <span>© Studio Pilz 2026</span>
      <div className="flex gap-8">
        {socials.map((link) => (
          <a
            key={link.platform}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            // a full finger's height to tap, though the words stay small
            className="inline-flex min-h-11 items-center hover:opacity-100 transition-opacity"
          >
            {link.platform} ↗
          </a>
        ))}
      </div>
    </footer>
  )
}
