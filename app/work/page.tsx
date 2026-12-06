import { getProjects } from '@/sanity/lib/api'
import ProjectReel from '@/components/ProjectReel'
import { AnimatedSection } from '@/components/AnimatedSection'
import PracticeList from '@/components/PracticeList'

export const revalidate = 60

export const metadata = {
  title: 'Work | Studio Pilz',
  description: 'Selected creative technology and design projects by Studio Pilz.',
}

// the tools we're working with right now: grows as we do
const TOOLS = ['touchdesigner', 'ollama', 'whisper', 'webgl', 'three.js', 'p5.js', 'web technologies', 'blender']

const OFFERINGS = [
  { title: 'Installations', tags: 'interactive, generative, digital, analog' },
  { title: 'Web Development', tags: 'websites, web apps, digital experiences' },
  { title: 'Design', tags: 'graphic design, visual identity, art direction' },
]

export default async function WorkPage() {
  const projects = await getProjects()

  return (
    <main className="text-halo min-h-screen pt-32 pb-24">
      <div className="max-w-[1400px] mx-auto px-6 md:px-12">
        <div className="mb-16 border-b border-foreground/10 pb-8 flex flex-col md:flex-row items-baseline justify-between gap-4">
          <h1 className="font-semibold lowercase leading-[0.9] tracking-[-0.05em] break-words" style={{ fontSize: 'clamp(3rem, 9vw, 8rem)' }}>work</h1>
        </div>

        {/* What we do: our offerings and the practice behind them */}
        <AnimatedSection className="mb-24">
          <div className="mb-10 md:mb-14">
            <h2 className="mb-2 text-2xl font-semibold lowercase tracking-[-0.03em]">what we do</h2>
            <div className="w-12 h-px bg-black dark:bg-white opacity-20"></div>
          </div>
          <PracticeList offerings={OFFERINGS} />
          <p className="mt-12 max-w-2xl text-lg leading-relaxed text-foreground md:mt-16 md:text-xl">
            We&rsquo;re creative technologists. We design, code and build, for the browser and for physical
            space, always exploring new tools to make things that feel alive.
          </p>
          <div className="mt-6 max-w-2xl font-mono text-xs lowercase tracking-wide">
            {/* solid tags, so the spores drifting behind the page don't run through the words */}
            <ul className="flex flex-wrap gap-2">
              {TOOLS.map((tool) => (
                <li
                  key={tool}
                  className="bg-[color-mix(in_srgb,var(--foreground)_8%,var(--background))] px-3 py-1.5 text-foreground"
                >
                  {tool}
                </li>
              ))}
            </ul>
          </div>
        </AnimatedSection>

        <AnimatedSection delay={0.15} className="border-t border-foreground/10 pt-12">
          <h2 className="text-2xl font-semibold lowercase tracking-[-0.03em]">projects</h2>
        </AnimatedSection>
      </div>

      {/* an index of every project, then project after project, left to right */}
      <div className="mt-6 md:mt-0">
        <ProjectReel projects={projects} />
      </div>

      <div className="max-w-[1400px] mx-auto px-6 md:px-12">

        <AnimatedSection delay={0.2} className="mt-32 border-t border-foreground/10 pt-24 mb-16">
          <div className="grid grid-cols-1 md:grid-cols-[1fr_2fr] gap-12">
            <div>
              <h2 className="mb-4 text-3xl font-semibold lowercase tracking-[-0.03em] md:text-4xl">about the work</h2>
              <div className="w-12 h-px bg-black dark:bg-white opacity-20 mb-6"></div>
              <p className="font-mono text-xs uppercase tracking-widest opacity-60">Practice & Methodology</p>
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-12 gap-y-16 text-lg text-foreground/80 leading-relaxed">
              
              <div>
                <h3 className="text-xl font-bold mb-4 text-foreground">Tech Stack & Tools</h3>
                <p className="mb-4">
                  There is always a software and a hardware component to our work. We heavily utilize <strong>TouchDesigner</strong> as our &ldquo;Quarterback&rdquo;, orchestrating and collating all sources and tools.
                </p>
                <p>
                  We build custom signal chains blending Python scripts, creative coding libraries (like p5.js), local LLMs (Ollama, Whisper), and vintage CRT video synthesis alongside modern web technologies and APIs.
                </p>
              </div>

              <div>
                <h3 className="text-xl font-bold mb-4 text-foreground">Conceptual Interests</h3>
                <p>
                  Our work explores the tension between the forgotten analog and the modern digital. We subvert traditional broadcast media consumption patterns—taking power back and challenging a viewer’s conception of observation and participation, often using AI and surveillance aesthetics to provoke critical thought around technology.
                </p>
              </div>

              <div>
                <h3 className="text-xl font-bold mb-4 text-foreground">Working Methodology</h3>
                <p>
                  I/O (Inputs and Outputs) sits at the core of the art we make. What information are we inputting, and what mechanisms parse this to form a captivating output? We use dynamic human inputs (movement, language, fine motor control of knobs and sliders) alongside environmental data (heat, light, noise) to drive generative systems.
                </p>
              </div>

              <div>
                <h3 className="text-xl font-bold mb-4 text-foreground">Hardware & Fabrication</h3>
                <p>
                  To complement and modify salvaged analog hardware (like our flagship CRT Televisions), we utilize industrial design processes. 3D modeling, CAD, material research, and 3D printing grant us total freedom to ideate and build new physical interfaces tailored to unique, interactive use cases.
                </p>
              </div>

            </div>
          </div>
        </AnimatedSection>
      </div>
    </main>
  )
}
