/* eslint-disable @next/next/no-img-element */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { tidy } from '@/lib/text'
import { getAboutData, getGuestbookEntries } from '@/sanity/lib/api'
import { urlForImage } from '@/sanity/lib/image'
import { PortableText } from '@portabletext/react'
import DrawingPad from '@/components/DrawingPad'
import GuestbookGallery from '@/components/GuestbookGallery'
import ZoomChapters from '@/components/ZoomChapters'
import SlideIn from '@/components/SlideIn'

export const revalidate = 60

export default async function AboutPage() {
  const about = await getAboutData()
  const guestbookEntries = await getGuestbookEntries()

  const title = tidy(about?.title) || 'About Studio Pilz'
  const email = about?.contactEmail || 'hello@studiopilz.com'

  const components = {
    block: {
      normal: ({ children }: any) => <p className="mb-6 leading-relaxed text-lg text-zinc-800 dark:text-zinc-300">{children}</p>,
    }
  }


  const bioComponents = {
    block: {
      normal: ({ children }: any) => <p className="mb-3 text-base leading-relaxed text-foreground/80 last:mb-0 md:text-lg">{children}</p>,
    }
  }

  const cards = [
    {
      title: 'Philosophy',
      body: (
          <div className="grid grid-cols-1 md:grid-cols-[1fr_2fr] gap-x-12 gap-y-8 items-start">
            {about?.philosophyImage?.url && (
              <div className="overflow-hidden rounded">
                <img
                  src={`${about.philosophyImage.url}?w=1400&auto=format`}
                  alt="Philosophy"
                  className="w-full object-cover transition-transform duration-1000 ease-out hover:scale-105 active:scale-105 motion-reduce:scale-100!"
                />
              </div>
            )}
            <div className="prose prose-lg dark:prose-invert max-w-none text-foreground/80">
              {about?.philosophy ? (
                <PortableText value={about.philosophy as any} components={components} />
              ) : (
                <>
                  <p className="mb-6 leading-relaxed text-lg">
                    Gathering data and information from the environment to create novel, generative visuals and sounds. From a more open-ended approach, we explain that as artists we have been working in these spaces, employing a diverse tech stack, techniques, tools, and processes.
                  </p>
                  <p className="mb-6 leading-relaxed text-lg">
                    The data is fed into TouchDesigner—this software acts as our composer or Quarterback, orchestrating and collating all sources and other tools, defining and holding the logic and structure of the system. I/O inputs and outputs are at the core of the art we make: what information are we inputting, and what mechanisms change or parse this information to form an interesting, visually striking, engaging, thought-provoking or convention-defying output.
                  </p>
                  <p className="mb-6 leading-relaxed text-lg">
                    We are particularly interested in dynamic human inputs (movement, sound, language, even fine-motor-skill adjustments of parameter controls like knobs, switches, and sliders), as well as environmental factors—heat, humidity, air pollution, noise, population density, and light. There is always a software and hardware component to our work.
                  </p>
                </>
              )}
            </div>
          </div>
      ),
    },
    {
      title: 'Artist statement',
      body: (
          <div className="grid grid-cols-1 md:grid-cols-[1fr_2fr] gap-x-12 gap-y-8 items-start">
            {about?.artistStatementImage?.url && (
              <div className="overflow-hidden rounded">
                <img
                  src={`${about.artistStatementImage.url}?w=1400&auto=format`}
                  alt="Artist Statement"
                  className="w-full object-cover transition-transform duration-1000 ease-out hover:scale-105 active:scale-105 motion-reduce:scale-100!"
                />
              </div>
            )}
            <div className="prose prose-lg dark:prose-invert max-w-none text-foreground/80">
              {about?.artistStatement ? (
                <PortableText value={about.artistStatement as any} components={components} />
              ) : (
                <>
                  <p className="mb-6 leading-relaxed text-lg">
                    We take advantage of our unique perspectives as digital natives born into a world where floppy disks, dial-up, VCRs, landlines, and FAX machines were still used alongside the burgeoning world-wide-web. We aim to explore the relationships between the forgotten analog and the modern digital, and how humans interact and shape our lives around such ubiquitous yet often transitory technologies.
                  </p>
                  <p className="mb-6 leading-relaxed text-lg">
                    Up until now, we have worked primarily with vintage CRT Televisions—a technology that has been largely abandoned. We derive great pleasure and satisfaction in giving this old tech another shot at life, demonstrating the huge value it still has in bringing joy to people, subverting expectations, and provoking critical thought around technology and media consumption. Television has historically been one of the most powerful tools for propaganda, with media production and presentation almost entirely a top-down exercise.
                  </p>
                  <p className="mb-6 leading-relaxed text-lg">
                    Our work subverts this entire media consumption pattern, taking power back and challenging the viewer&apos;s conceptions of television—to be more mindful and critical of their consumption. In our work, we control the channels, the content on screen, and we radically switch up the physical context—from the comfort of the private lounge to the unpredictability, aliveness, and chaos of a public exhibition space or festival dancefloor. To further democratise the process, we turn viewers into participants, showing themselves mirrored by multiple camera feeds atop algorithmic imagery, sparking a deep sense of involvement and collaboration.
                  </p>
                </>
              )}
            </div>
          </div>
      ),
    },
    {
      title: 'Exhibitions & events',
      body: (
          <div className="space-y-4 font-mono text-sm tracking-wide">
            {about?.exhibitions && about.exhibitions.length > 0 ? (
              about.exhibitions.map((ex, i) => (
                <div key={i} className="border-b border-black/5 dark:border-white/5 pb-4 flex flex-col gap-1 sm:flex-row sm:justify-between sm:items-baseline">
                  <div>
                    <span className="opacity-50 mr-4">{ex.year}</span>
                    <span className="font-semibold uppercase">{ex.name}</span>
                  </div>
                  <span className="opacity-70 pl-0 sm:pl-4 shrink-0">{ex.location}</span>
                </div>
              ))
            ) : (
              <>
                <div className="border-b border-black/5 dark:border-white/5 pb-4 flex flex-col gap-1 sm:flex-row sm:justify-between sm:items-baseline">
                  <div><span className="opacity-50 mr-4">2024</span><span className="font-semibold uppercase">Lumina Festival of Lights</span></div>
                  <span className="opacity-70 shrink-0">Berlin, DE</span>
                </div>
                <div className="border-b border-black/5 dark:border-white/5 pb-4 flex flex-col gap-1 sm:flex-row sm:justify-between sm:items-baseline">
                  <div><span className="opacity-50 mr-4">2023</span><span className="font-semibold uppercase">Digital Mycology</span></div>
                  <span className="opacity-70 shrink-0">London, UK</span>
                </div>
                <div className="border-b border-black/5 dark:border-white/5 pb-4 flex flex-col gap-1 sm:flex-row sm:justify-between sm:items-baseline">
                  <div><span className="opacity-50 mr-4">2022</span><span className="font-semibold uppercase">Echoes of the Network</span></div>
                  <span className="opacity-70 shrink-0">New York, NY</span>
                </div>
              </>
            )}
          </div>
      ),
    },
    {
      // a row each, mirrored: the photo on one side, the words beside it, and the whole
      // row slides in from the photo's side with the scroll.
      // on a phone the name sits beside the photo and the bio runs underneath
      title: 'The network',
      body: (
        <div className="flex flex-col gap-10">
          <p className="font-mono text-sm uppercase tracking-widest opacity-60">Nodes in the ecosystem.</p>
          <div className="flex flex-col gap-16 md:gap-20">
            {(about?.team ?? []).map((member, i) => {
              const right = i % 2 === 1
              const photoCol = right ? 'col-start-2' : 'col-start-1'
              const textCol = right ? 'col-start-1' : 'col-start-2'
              return (
                <SlideIn key={`${member.name}-${i}`} from={right ? 'right' : 'left'}>
                  <article
                    className={`grid gap-x-5 gap-y-5 md:gap-x-12 ${
                      right ? 'grid-cols-[3fr_2fr] md:grid-cols-[2fr_1fr]' : 'grid-cols-[2fr_3fr] md:grid-cols-[1fr_2fr]'
                    }`}
                  >
                    <div className={`row-start-1 md:row-span-2 ${photoCol}`}>
                      {member.image ? (
                        <img
                          src={urlForImage(member.image).width(800).height(800).url()}
                          alt={member.name}
                          className="aspect-square w-full rounded object-cover"
                        />
                      ) : (
                        <div className="aspect-square w-full rounded bg-foreground/5" />
                      )}
                    </div>
                    <div className={`row-start-1 min-w-0 self-center md:self-end ${textCol}`}>
                      <h3 className="text-xl font-bold leading-tight break-words md:text-2xl">{member.name}</h3>
                      <p className="mt-2 font-mono text-xs uppercase tracking-widest opacity-50">{member.role}</p>
                      {member.link && (
                        <a
                          href={member.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-widest underline-offset-4 opacity-70 transition-opacity hover:underline hover:opacity-100 focus-visible:underline focus-visible:opacity-100"
                        >
                          Portfolio ↗
                        </a>
                      )}
                    </div>
                    {member.bio && (
                      <div className={`col-span-2 col-start-1 row-start-2 md:col-span-1 ${right ? 'md:col-start-1' : 'md:col-start-2'}`}>
                        <PortableText value={member.bio as any} components={bioComponents} />
                      </div>
                    )}
                  </article>
                </SlideIn>
              )
            })}
          </div>
        </div>
      ),
    },
    {
      title: 'Leave a note',
      body: <DrawingPad />,
    },
  ]

  return (
    <main className="text-halo min-h-screen pb-24 overflow-x-clip">

      {/* a tall opening only on wide screens: on a phone it would just be an empty half-screen */}
      <section className="relative flex items-end lg:min-h-[70svh]">
        <div className="relative mx-auto flex w-full max-w-5xl flex-col justify-between gap-8 border-b border-black/10 px-4 pb-12 pt-32 sm:px-6 md:flex-row md:items-end dark:border-white/10">
          <div>
            <h1 className="block font-semibold leading-[0.9] tracking-[-0.05em] break-words" style={{ fontSize: 'clamp(3rem, 9vw, 8rem)' }}>
              {title}
            </h1>
          </div>
          <a
            href={`mailto:${email}`}
            className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap font-mono text-sm uppercase tracking-widest underline-offset-4 hover:underline"
          >
            {email.replace(/\.[^.]+$/, '')} ↗
          </a>
        </div>
      </section>

      <div className="mx-auto flex max-w-5xl flex-col gap-y-24 px-4 sm:px-6">

        {/* the chapters: each eases back as it ends, and the next comes forward out of it */}
        <ZoomChapters chapters={cards} />

        {/* everything visitors have left so far, in the same column */}
        <GuestbookGallery entries={guestbookEntries} />

      </div>

    </main>
  )
}
