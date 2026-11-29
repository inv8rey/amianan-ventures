// Visitor statistics for the admin, read from the Umami API. Server-only: the API key
// must never reach the browser. Numbers are limited to the news site's hostname, because
// the same Umami website also receives visits from amiananventures.org.

const API = (process.env.UMAMI_API_URL || 'https://api.umami.is/v1').replace(/\/$/, '')
const HOSTNAME = 'news.amiananventures.org'
const TIMEZONE = 'Asia/Manila'
const DAY = 24 * 60 * 60 * 1000

export const umamiConfigured = () =>
  Boolean(process.env.UMAMI_API_KEY && process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID)

export interface TrafficStats {
  totalPageviews: number
  totalSessions: number
  avgSessionDuration: number // seconds
  avgPageviewsPerSession: number
  topPages: { page: string; views: number }[]
  sources: { source: string; sessions: number; pct: number }[]
}

type Row = { x: string | null; y: number }

async function get<T>(path: string, params: Record<string, string | number>): Promise<T | null> {
  if (!umamiConfigured()) return null
  const query = new URLSearchParams({ hostname: HOSTNAME, ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])) })
  try {
    const res = await fetch(`${API}/websites/${process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID}/${path}?${query}`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${process.env.UMAMI_API_KEY}` },
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 300 }, // five minutes, well inside Umami's rate limit
    })
    if (!res.ok) {
      console.error(`[umami] ${path} returned ${res.status}`)
      return null
    }
    return (await res.json()) as T
  } catch (e) {
    console.error(`[umami] ${path} failed:`, e instanceof Error ? e.message : e)
    return null
  }
}

/** Start of the window, rounded to the hour so repeated page loads reuse the cached answer. */
function range(days: number) {
  const hour = 60 * 60 * 1000
  const endAt = Math.ceil(Date.now() / hour) * hour
  return { startAt: endAt - days * DAY, endAt }
}

// Umami returns plain numbers; older versions wrap them as { value }.
const num = (v: unknown) => Number((v as { value?: number } | null)?.value ?? v ?? 0) || 0

function sourceName(host: string) {
  const h = host.replace(/^www\./, '')
  if (/(^|\.)google\./.test(h)) return 'Google'
  if (/facebook\.com$|^fb\.me$/.test(h)) return 'Facebook'
  if (/linkedin\.com$|^lnkd\.in$/.test(h)) return 'LinkedIn'
  if (/bing\.com$/.test(h)) return 'Bing'
  return h
}

export async function fetchUmamiStats(): Promise<TrafficStats | null> {
  const r = range(30)
  const [stats, pages, referrers] = await Promise.all([
    get<Record<string, unknown>>('stats', r),
    get<Row[]>('metrics', { ...r, type: 'path', limit: 10 }),
    get<Row[]>('metrics', { ...r, type: 'referrer', limit: 100 }),
  ])
  if (!stats) return null

  const pageviews = num(stats.pageviews)
  const visits = num(stats.visits)

  const bySource = new Map<string, number>()
  for (const row of referrers ?? []) {
    if (!row.x || /amiananventures\.org$/.test(row.x)) continue
    const name = sourceName(row.x)
    bySource.set(name, (bySource.get(name) ?? 0) + num(row.y))
  }
  const referred = [...bySource.values()].reduce((s, n) => s + n, 0)
  if (visits > referred) bySource.set('Direct or within our sites', visits - referred)
  const total = [...bySource.values()].reduce((s, n) => s + n, 0)
  const sources = [...bySource.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([source, sessions]) => ({ source, sessions, pct: total ? Math.round((sessions / total) * 100) : 0 }))

  return {
    totalPageviews: pageviews,
    totalSessions: visits,
    avgSessionDuration: visits ? num(stats.totaltime) / visits : 0,
    avgPageviewsPerSession: visits ? pageviews / visits : 0,
    topPages: (pages ?? []).map((p) => ({ page: p.x || '/', views: num(p.y) })),
    sources,
  }
}

/** Page views per day (Manila time), including days with none. */
export async function fetchUmamiDaily(days: number): Promise<{ date: string; pageviews: number }[] | null> {
  const dayKey = (t: number) => new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(t)
  const r = range(days)
  const json = await get<{ pageviews: Row[] }>('pageviews', { ...r, unit: 'day', timezone: TIMEZONE })
  if (!json?.pageviews) return null
  const counts = new Map(json.pageviews.map((p) => [String(p.x).slice(0, 10), num(p.y)]))
  const today = Date.now()
  return Array.from({ length: days }, (_, i) => {
    const date = dayKey(today - (days - 1 - i) * DAY)
    return { date, pageviews: counts.get(date) ?? 0 }
  })
}
