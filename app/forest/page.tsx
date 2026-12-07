import { getAboutData, getForestProjects } from '@/sanity/lib/api'
import ForestExperience, { type StudioInfo } from '@/components/forest/ForestExperience'
import { plainText } from '@/lib/text'

export const revalidate = 60

// the walk on its own (on the home page it follows the dive): kept out of search results
export const metadata = {
  title: 'The Walk | Studio Pilz',
  robots: { index: false, follow: false },
}

export default async function ForestPage() {
  const [all, about] = await Promise.all([getForestProjects(), getAboutData()])
  const studio: StudioInfo = {
    blurb: plainText(about?.philosophy),
    team: (about?.team ?? []).map((m) => ({ name: m.name, role: m.role })),
    email: about?.contactEmail || 'hello@studiopilz.com',
  }
  return (
    <main>
      <ForestExperience projects={all.filter((p) => p.mainImage)} studio={studio} />
    </main>
  )
}
