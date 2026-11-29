// Visitor statistics for the admin, read from PostHog's query API. Server-only: the personal
// API key must never reach the browser. Numbers are limited to the news site's hostname,
// because the same PostHog project also receives visits from amiananventures.org.

const HOSTNAME = 'news.amiananventures.org'
const TIMEZONE = 'Asia/Manila'
const DAY = 24 * 60 * 60 * 1000

const region = () => (process.env.NEXT_PUBLIC_POSTHOG_REGION === 'eu' ? 'eu' : 'us')
const API = () => (process.env.POSTHOG_API_URL || `https://${region()}.posthog.com`).replace(/\/$/, '')

export const posthogConfigured = () =>
  Boolean(process.env.POSTHOG_PERSONAL_API_KEY && /^\d+$/.test(process.env.POSTHOG_PROJECT_ID ?? ''))

export interface TrafficStats {
  totalPageviews: number
  totalSessions: number
  avgSessionDuration: number // seconds
  avgPageviewsPerSession: number
  topPages: { page: string; views: number }[]
  sources: { source: string; sessions: number; pct: number }[]
}

type Rows = (string | number | null)[][]

/** Runs a fixed HogQL query. Nothing typed by a visitor or admin is ever placed in the query. */
async function query(hogql: string): Promise<Rows | null> {
  if (!posthogConfigured()) return null
  try {
    const res = await fetch(`${API()}/api/projects/${process.env.POSTHOG_PROJECT_ID}/query/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.POSTHOG_PERSONAL_API_KEY}` },
      body: JSON.stringify({ query: { kind: 'HogQLQuery', query: hogql }, name: 'amianan admin dashboard' }),
      signal: AbortSignal.timeout(10000),
      next: { revalidate: 300 }, // five minutes, well inside PostHog's rate limit
    })
    if (!res.ok) {
      console.error(`[posthog] query returned ${res.status}`)
      return null
    }
    return ((await res.json()) as { results?: Rows }).results ?? null
  } catch (e) {
    console.error('[posthog] query failed:', e instanceof Error ? e.message : e)
    return null
  }
}

const where = (days: number, events = "event = '$pageview'") =>
  `${events} AND properties.$host = '${HOSTNAME}' AND timestamp >= now() - INTERVAL ${Math.trunc(days)} DAY`

function sourceName(host: string) {
  if (!host || host === '$direct' || /amiananventures\.org$/.test(host)) return 'Direct or within our sites'
  const h = host.replace(/^www\./, '')
  if (/(^|\.)google\./.test(h)) return 'Google'
  if (/facebook\.com$|^fb\.me$/.test(h)) return 'Facebook'
  if (/linkedin\.com$|^lnkd\.in$/.test(h)) return 'LinkedIn'
  if (/bing\.com$/.test(h)) return 'Bing'
  return h
}

export async function fetchPostHogStats(): Promise<TrafficStats | null> {
  const [totals, pages, referrers] = await Promise.all([
    query(`SELECT sum(views), count(), avg(seconds) FROM (
             SELECT properties.$session_id AS sid, countIf(event = '$pageview') AS views,
                    dateDiff('second', min(timestamp), max(timestamp)) AS seconds
             FROM events WHERE ${where(30, "event IN ('$pageview', '$pageleave')")}
             GROUP BY sid HAVING views > 0)`),
    query(`SELECT properties.$pathname AS path, count() AS views FROM events
           WHERE ${where(30)} GROUP BY path ORDER BY views DESC LIMIT 10`),
    // A visit's source is where its first page came from
    query(`SELECT source, count() AS visits FROM (
             SELECT properties.$session_id AS sid, argMin(properties.$referring_domain, timestamp) AS source
             FROM events WHERE ${where(30)} GROUP BY sid)
           GROUP BY source ORDER BY visits DESC LIMIT 100`),
  ])
  if (!totals) return null

  const [views, visits, seconds] = (totals[0] ?? []).map((v) => Number(v) || 0)

  const bySource = new Map<string, number>()
  for (const [host, n] of referrers ?? []) {
    const name = sourceName(String(host ?? ''))
    bySource.set(name, (bySource.get(name) ?? 0) + (Number(n) || 0))
  }
  const total = [...bySource.values()].reduce((s, n) => s + n, 0)

  return {
    totalPageviews: views || 0,
    totalSessions: visits || 0,
    avgSessionDuration: seconds || 0,
    avgPageviewsPerSession: visits ? views / visits : 0,
    topPages: (pages ?? []).map(([p, n]) => ({ page: String(p || '/'), views: Number(n) || 0 })),
    sources: [...bySource.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([source, sessions]) => ({ source, sessions, pct: total ? Math.round((sessions / total) * 100) : 0 })),
  }
}

/** Page views per day (Manila time), including days with none. */
export async function fetchPostHogDaily(days: number): Promise<{ date: string; pageviews: number }[] | null> {
  const rows = await query(`SELECT toString(toDate(toTimeZone(timestamp, '${TIMEZONE}'))) AS day, count() FROM events
                            WHERE ${where(days)} GROUP BY day ORDER BY day LIMIT 400`)
  if (!rows) return null
  const counts = new Map(rows.map(([d, n]) => [String(d).slice(0, 10), Number(n) || 0]))
  const dayKey = (t: number) => new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(t)
  const today = Date.now()
  return Array.from({ length: days }, (_, i) => {
    const date = dayKey(today - (days - 1 - i) * DAY)
    return { date, pageviews: counts.get(date) ?? 0 }
  })
}
