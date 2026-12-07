import { client } from './client'
import { Project, About, Homepage, SiteSettings } from '../../types'

export async function getHomepageData(): Promise<Homepage> {
  return client.fetch(`
    *[_type == "homepage"][0] {
      "heroVideo": heroVideo.asset->url,
      workSectionTitle
    }
  `)
}

export async function getProjects(): Promise<Project[]> {
  return client.fetch(`
    *[_type == "project"] | order(coalesce(projectDate, _createdAt) desc) {
      _id,
      title,
      "slug": slug.current,
      category,
      description,
      year,
      mainImage,
      "mainAspect": mainImage.asset->metadata.dimensions.aspectRatio,
      "coverVideo": gallery[_type == "video"][0]{ "url": asset->url, previewPosition },
      featured
    }
  `)
}

/** the projects for the forest: as above, with a few gallery pictures for the projector */
export async function getForestProjects(): Promise<Project[]> {
  return client.fetch(`
    *[_type == "project"] | order(coalesce(projectDate, _createdAt) desc) {
      _id,
      title,
      "slug": slug.current,
      category,
      year,
      mainImage,
      "coverVideo": gallery[_type == "video"][0]{ "url": asset->url },
      "slides": gallery[_type == "image"][0...5]
    }
  `)
}

export async function getProjectBySlug(slug: string): Promise<Project> {
  return client.fetch(
    `
    *[_type == "project" && slug.current == $slug][0] {
      _id,
      title,
      "slug": slug.current,
      category,
      description,
      longDescription,
      gallery[]{..., "url": asset->url, previewPosition},
      year,
      tags,
      link,
      mainImage
    }
  `,
    { slug }
  )
}

export async function getAboutData(): Promise<About> {
  return client.fetch(`
    *[_type == "about"][0] {
      title,
      philosophy,
      "philosophyImage": philosophyImage{..., "url": asset->url},
      artistStatement,
      "artistStatementImage": artistStatementImage{..., "url": asset->url},
      exhibitions,
      team[]{..., cvEntries[]},
      skills,
contactEmail,
      socialLinks
    }
  `)
}

export async function getSiteSettings(): Promise<SiteSettings> {
  return client.fetch(`
    *[_type == "siteSettings"][0] {
      contactEmail,
      socialLinks
    }
  `)
}

export async function getGuestbookEntries(): Promise<import('../../types').GuestbookEntry[]> {
  return client.fetch(`
    *[_type == "guestbookEntry"] | order(_createdAt desc) {
      _id,
      _createdAt,
      authorName,
      message,
      drawingData,
      paperColor
    }
  `)
}
