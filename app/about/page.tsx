/* eslint-disable @next/next/no-img-element */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { tidy } from '@/lib/text'
import { getAboutData, getGuestbookEntries } from '@/sanity/lib/api'
import { urlForImage } from '@/sanity/lib/image'
import { PortableText } from '@portabletext/react'
import DrawingPad from '@/components/DrawingPad'
import PracticeList from '@/components/PracticeList'
import GuestbookGallery from '@/components/GuestbookGallery'
import ZoomChapters from '@/components/ZoomChapters'

export const revalidate = 60

// the tools we're working with right now: grows as we do
// shown only if the skills in Sanity are empty
const TOOLS = ['TouchDesigner', 'Ollama', 'Whisper', 'WebGL', 'Three.js', 'p5.js', 'Web technologies', 'Blender']

const OFFERINGS = [
  { title: 'Installations', tags: 'interactive, generative, digital, analog' },
  { title: 'Web development', tags: 'websites, web apps, digital experiences' },
  { title: 'Design', tags: 'graphic design, visual identity, art direction' },
]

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
      title: 'Artist Statement',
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
      title: 'What We Do',
      body: (
        // the offerings on the left, what we are and what we use on the right (stacked on phones and tablets)
        <div className="grid grid-cols-1 items-center gap-x-12 gap-y-12 lg:grid-cols-[3fr_2fr]">
          <PracticeList offerings={OFFERINGS} />
          <div>
          <p className="max-w-2xl text-lg leading-relaxed text-foreground md:text-xl">
            We&rsquo;re creative technologists. We design, code and build, for the browser and for physical
            space, always exploring new tools to make things that feel alive.
          </p>
          {/* solid tags, so the spores drifting behind the page don't run through the words */}
          <ul className="mt-6 flex max-w-2xl flex-wrap gap-2 font-mono text-xs tracking-wide">
            {(about?.skills?.length ? about.skills : TOOLS).map((tool) => (
              <li
                key={tool}
                className="bg-[color-mix(in_srgb,var(--foreground)_8%,var(--background))] px-3 py-1.5 text-foreground"
              >
                {tool}
              </li>
            ))}
          </ul>
          </div>
        </div>
      ),
    },
    {
      title: 'Exhibitions & Events',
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
      // the two of us side by side: photo, name, role and portfolio. The photo is a link too
      title: 'The Network',
      body: (
        <div className="flex flex-col gap-10">
          <p className="font-mono text-sm uppercase tracking-widest opacity-60">Nodes in the ecosystem.</p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-12 md:gap-x-12">
            {(about?.team ?? []).map((member, i) => {
              // the same slow zoom on hover as the philosophy and artist statement photos
              const photo = member.image ? (
                <div className="overflow-hidden rounded">
                  <img
                    src={urlForImage(member.image).width(800).height(800).url()}
                    alt={member.name}
                    className="aspect-square w-full object-cover transition-transform duration-1000 ease-out hover:scale-105 active:scale-105 motion-reduce:scale-100!"
                  />
                </div>
              ) : (
                <div className="aspect-square w-full rounded bg-foreground/5" />
              )
              return (
                <article key={`${member.name}-${i}`} className="min-w-0">
                  {member.link ? (
                    <a
                      href={member.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${member.name}'s portfolio`}
                      className="block rounded outline-none focus-visible:ring-2 focus-visible:ring-foreground"
                    >
                      {photo}
                    </a>
                  ) : (
                    photo
                  )}
                  <h3 className="mt-4 text-lg font-bold leading-tight break-words md:text-2xl">{member.name}</h3>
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
                </article>
              )
            })}
          </div>
        </div>
      ),
    },
    {
      title: 'Leave a Note',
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
