import { notFound } from 'next/navigation'
import { getProjectBySlug } from '@/sanity/lib/api'
import ProjectContent from '@/components/ProjectContent'
import ProjectOverlay from '@/components/ProjectOverlay'

/**
 * A project opened from inside the site (the walk's caption, the project list) opens over the
 * page instead of replacing it: the walk and its sound carry on underneath. The address still
 * changes to the project's, so it can be shared, and a direct visit gets the full page.
 */
export default async function ProjectOverlayPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const project = await getProjectBySlug(slug)
  if (!project) notFound()
  return (
    <ProjectOverlay title={project.title}>
      <ProjectContent project={project} overlay />
    </ProjectOverlay>
  )
}
