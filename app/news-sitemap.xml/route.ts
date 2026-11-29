import { getPublishedArticles } from '@/lib/queries'
import { SITE_NAME, articleUrl, xml } from '@/lib/article-seo'

export const dynamic = 'force-dynamic'

// Google News only reads articles published in the last two days, up to 1,000 of them.
const WINDOW_MS = 48 * 60 * 60 * 1000

export async function GET() {
  const now = Date.now()
  const recent = (await getPublishedArticles(200))
    .filter((a) => {
      const t = Date.parse(a.published_at ?? '')
      return Number.isFinite(t) && t <= now && now - t <= WINDOW_MS
    })
    .slice(0, 1000)

  const urls = recent
    .map(
      (a) => `  <url>
    <loc>${xml(articleUrl(a))}</loc>
    <news:news>
      <news:publication>
        <news:name>${xml(SITE_NAME)}</news:name>
        <news:language>en</news:language>
      </news:publication>
      <news:publication_date>${new Date(a.published_at!).toISOString()}</news:publication_date>
      <news:title>${xml(a.title)}</news:title>
    </news:news>
  </url>
`
    )
    .join('')

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${urls}</urlset>
`
  return new Response(body, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
    },
  })
}
