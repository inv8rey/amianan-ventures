import { getPublishedArticles } from '@/lib/queries'
import { SITE_URL } from '@/lib/site'
import { SITE_NAME, articleUrl, xml } from '@/lib/article-seo'

export const dynamic = 'force-dynamic'

export async function GET() {
  const now = Date.now()
  const articles = (await getPublishedArticles(60))
    .filter((a) => a.published_at && Date.parse(a.published_at) <= now)
    .slice(0, 50)

  const items = articles
    .map(
      (a) => `    <item>
      <title>${xml(a.title)}</title>
      <link>${xml(articleUrl(a))}</link>
      <guid isPermaLink="true">${xml(articleUrl(a))}</guid>
      <pubDate>${new Date(a.published_at!).toUTCString()}</pubDate>
      <dc:creator>${xml(a.author)}</dc:creator>
      <category>${a.category === 'founder-stories' ? 'Founder Stories' : 'News'}</category>
      <description>${xml(a.excerpt)}</description>${
        a.cover_image ? `\n      <media:content url="${xml(a.cover_image)}" medium="image" />` : ''
      }
    </item>
`
    )
    .join('')

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <title>${xml(SITE_NAME)}</title>
    <link>${SITE_URL}</link>
    <atom:link href="${SITE_URL}/feed.xml" rel="self" type="application/rss+xml" />
    <description>Startup news, founder stories, and opportunities. Rooted in Northern Luzon.</description>
    <language>en-ph</language>
${items}  </channel>
</rss>
`
  return new Response(body, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
    },
  })
}
