import { SITE_URL } from '@/lib/site'
import type { Article } from '@/types'

export const SITE_NAME = 'Amianan Ventures News'

/** The one true address of an article. News and founder stories live under their own folder. */
export function articleUrl(a: Pick<Article, 'category' | 'slug'>) {
  const folder = a.category === 'founder-stories' ? 'founder-stories' : 'news'
  return `${SITE_URL}/${folder}/${encodeURIComponent(a.slug)}`
}

export const RSS_ALTERNATE = {
  'application/rss+xml': [{ url: `${SITE_URL}/feed.xml`, title: SITE_NAME }],
}

const publisher = {
  '@type': 'NewsMediaOrganization',
  name: 'Amianan Ventures',
  url: 'https://amiananventures.org',
  logo: { '@type': 'ImageObject', url: `${SITE_URL}/icon.png`, width: 192, height: 192 },
}

/** schema.org data for an article page. Google reads this for headlines, dates, and authorship. */
export function articleSchema(a: Article, type: 'NewsArticle' | 'Article') {
  const url = articleUrl(a)
  const isOrg = !a.author || /amianan/i.test(a.author)
  const published = a.published_at ?? undefined
  // Never report an update that is earlier than publication
  const modified = published && Date.parse(a.updated_at) < Date.parse(published) ? published : a.updated_at
  return {
    '@context': 'https://schema.org',
    '@type': type,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    url,
    headline: a.title.slice(0, 110),
    description: a.excerpt,
    image: a.cover_image ? [a.cover_image] : undefined,
    datePublished: published,
    dateModified: modified,
    inLanguage: 'en-PH',
    author: isOrg
      ? { '@type': 'Organization', name: 'Amianan Ventures', url: 'https://amiananventures.org' }
      : { '@type': 'Person', name: a.author },
    publisher,
  }
}

/** Escape text for XML feeds and sitemaps (also drops characters XML does not allow). */
export function xml(value: unknown) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!)
}
