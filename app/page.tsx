import HomeJourney from '@/components/HomeJourney'
import ForestExperience, { type StudioInfo } from '@/components/forest/ForestExperience'
import { getAboutData, getForestProjects } from '@/sanity/lib/api'
import { plainText } from '@/lib/text'

export const revalidate = 60

/**
 * One continuous scroll: the logo, down the threads, out over the network, into the glass
 * mushroom's light, and on down through it into the space under the ground where the work is.
 */
export default async function Home() {
  const [all, about] = await Promise.all([getForestProjects(), getAboutData()])
  const studio: StudioInfo = {
    blurb: plainText(about?.philosophy),
    team: (about?.team ?? []).map((m) => ({ name: m.name, role: m.role })),
    email: about?.contactEmail || 'hello@studiopilz.com',
  }
  return (
    <main className="min-h-screen">
      <HomeJourney />
      <ForestExperience projects={all.filter((p) => p.mainImage)} studio={studio} afterDive />
    </main>
  )
}
