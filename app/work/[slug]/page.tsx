import { getProjectBySlug } from '@/sanity/lib/api'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import ProjectContent from '@/components/ProjectContent'

export const revalidate = 60

export default async function ProjectPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const project = await getProjectBySlug(slug)

  if (!project) {
    notFound()
  }

  return (
    <article className="min-h-screen pt-32 pb-24 px-6 max-w-5xl mx-auto overflow-hidden">
      <Link
        href="/work"
        className="mb-8 inline-flex min-h-11 items-center font-mono text-sm tracking-wide opacity-60 underline-offset-4 transition-opacity hover:underline hover:opacity-100"
      >
        ← Back to work
      </Link>
      <ProjectContent project={project} />
    </article>
  )
}
