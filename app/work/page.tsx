import { getAboutData, getForestProjects } from '@/sanity/lib/api'
import ForestExperience, { type StudioInfo } from '@/components/forest/ForestExperience'
import { plainText } from '@/lib/text'

export const revalidate = 60

export const metadata = {
  title: 'Work | Studio Pilz',
  description: 'Selected creative technology and design projects by Studio Pilz: a walk underground, past one sculpture per project.',
}

// the work is the walk: the same underground space the home page dives into
export default async function WorkPage() {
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
