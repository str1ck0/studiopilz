/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @next/next/no-img-element */
import { PortableText } from '@portabletext/react'
import Image from 'next/image'
import { urlForImage } from '@/sanity/lib/image'
import { AnimatedSection } from '@/components/AnimatedSection'

function Plain({ children, className }: { children: React.ReactNode; className?: string; delay?: number; seed?: string; leaveOnly?: boolean }) {
  return <div className={className}>{children}</div>
}
import { ProjectGallery } from '@/components/ProjectGallery'
import ScrollBloom from '@/components/ScrollBloom'
import type { Project } from '@/types'

/** a project's title, details, pictures and text: on its own page, and in the overlay over the walk */
export default function ProjectContent({ project, overlay = false }: { project: Project; overlay?: boolean }) {
  // in the overlay the sheet itself slides in, and the sections' own fade-ins (which wait to
  // be scrolled into view of the page) never fired inside it: there they simply show
  const Section = overlay ? Plain : AnimatedSection
  // likewise the pictures' scroll effect, which follows the page's scroll (still, under the
  // sheet), and whose blur and colour filters cost a phone dearly
  const Bloom = overlay ? Plain : ScrollBloom
  // Custom components for Sanity PortableText
  const components = {
    types: {
      image: ({ value }: any) => {
        if (!value?.asset?._ref) {
          return null
        }
        return (
          <Bloom seed={value._key || value.asset._ref} className="my-8">
            <img
              alt={value.alt || ' '}
              loading="lazy"
              src={urlForImage(value).width(1600).quality(85).url()}
              className="w-full bg-black/5 dark:bg-white/5 object-cover rounded"
            />
          </Bloom>
        )
      },
    },
    block: {
      normal: ({ children }: any) => <p className="mb-6 leading-relaxed text-lg text-zinc-800 dark:text-zinc-300">{children}</p>,
      h2: ({ children }: any) => <h2 className="text-3xl font-bold mt-12 mb-6">{children}</h2>,
      h3: ({ children }: any) => <h3 className="text-2xl font-bold mt-8 mb-4">{children}</h3>,
      blockquote: ({ children }: any) => (
        <blockquote className="border-l-4 border-black dark:border-white pl-6 my-8 italic text-xl">
          {children}
        </blockquote>
      ),
    },
    marks: {
      link: ({ value, children }: any) => {
        const target = (value?.href || '').startsWith('http') ? '_blank' : undefined
        return (
          <a href={value?.href} target={target} rel={target === '_blank' ? 'noindex nofollow' : ''} className="underline underline-offset-4 decoration-black/30 dark:decoration-white/30 hover:decoration-black dark:hover:decoration-white transition-colors">
            {children}
          </a>
        )
      },
    },
  }

  return (
    <>
      <Section className="mb-12">
        <h1 className="mb-6 font-semibold leading-[0.9] tracking-[-0.05em] break-words" style={{ fontSize: 'clamp(3rem, 9vw, 8rem)' }}>
          {project.title}
        </h1>
        
        <div className="flex flex-wrap gap-8 py-6 border-y border-black/10 dark:border-white/10 mt-8 font-mono text-sm uppercase tracking-widest">
          <div>
            <span className="block opacity-50 mb-1">Category</span>
            {project.category.replace('-', ' ')}
          </div>
          <div>
            <span className="block opacity-50 mb-1">Year</span>
            {project.year}
          </div>
          {project.link && (
            <div>
              <span className="block opacity-50 mb-1">Link</span>
              <a href={project.link} target="_blank" rel="noopener noreferrer" className="hover:underline">
                View live ↗
              </a>
            </div>
          )}
        </div>
      </Section>

      {/* Main Image */}
      {project.mainImage && (
        <Section delay={0.1} className="aspect-[16/9] md:aspect-[21/9] w-full mb-16 overflow-hidden bg-black/5 dark:bg-white/5 relative group rounded">
          <Bloom seed={project._id} leaveOnly className="absolute inset-0">
            <Image
              src={urlForImage(project.mainImage).width(2400).quality(90).url()}
              alt={project.mainImage.alt || project.title}
              fill
              sizes="100vw"
              priority
              className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
            />
          </Bloom>
        </Section>
      )}

      {/* Description Content */}
      <Section delay={0.2} className="grid grid-cols-1 md:grid-cols-[1fr_2fr] gap-12 mb-24">
        <div>
           <p className="text-xl font-semibold leading-snug">
             {project.description}
           </p>
           
           {project.tags && project.tags.length > 0 && (
              <div className="mt-8">
                <h4 className="font-mono text-xs uppercase tracking-widest opacity-50 mb-3">Tags</h4>
                <div className="flex flex-wrap gap-2">
                  {project.tags.map(tag => (
                    <span key={tag} className="px-3 py-1 bg-black/5 dark:bg-white/10 rounded-full text-xs font-mono">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
           )}
        </div>
        
        <div className="prose prose-lg dark:prose-invert max-w-none text-foreground/80">
          {project.longDescription && (
            <PortableText value={project.longDescription as any} components={components} />
          )}
        </div>
      </Section>

      {/* Gallery */}
      {project.gallery && project.gallery.length > 0 && (
        <Section delay={0.3}>
          <ProjectGallery items={project.gallery} />
        </Section>
      )}
    </>
  )
}
