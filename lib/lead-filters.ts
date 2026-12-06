import { LEAD_STATUSES, type LeadStatus } from '@/lib/leads'

export const ADDED_OPTIONS = { today: 'Added today', '7d': 'Last 7 days', '30d': 'Last 30 days' } as const
export type AddedWindow = keyof typeof ADDED_OPTIONS
export type LeadSort = 'score' | 'newest'

export type LeadFilters = {
  status?: LeadStatus
  area?: string
  source?: 'osm' | 'google_maps'
  phone?: boolean
  email?: boolean
  facebook?: boolean
  q?: string
  added?: AddedWindow
  sort?: LeadSort
}

/** When a date-added window starts. "Today" starts at midnight Philippine time. */
export function addedSince(window: AddedWindow, now = Date.now()): string {
  if (window === 'today') {
    const manila = new Date(now + 8 * 3600_000) // UTC+8, no daylight saving
    return new Date(Date.UTC(manila.getUTCFullYear(), manila.getUTCMonth(), manila.getUTCDate()) - 8 * 3600_000).toISOString()
  }
  return new Date(now - (window === '7d' ? 7 : 30) * 86400_000).toISOString()
}

/** The filters as URL params, for links and the CSV export. */
export function leadFilterParams(f: LeadFilters): URLSearchParams {
  const sp = new URLSearchParams()
  const entries: [string, string | undefined][] = [
    ['status', f.status], ['area', f.area], ['source', f.source], ['phone', f.phone ? '1' : undefined],
    ['email', f.email ? '1' : undefined], ['facebook', f.facebook ? '1' : undefined], ['q', f.q], ['added', f.added], ['sort', f.sort === 'newest' ? 'newest' : undefined],
  ]
  for (const [k, v] of entries) if (v) sp.set(k, v)
  return sp
}

/** Read the Leads page filters from URL search params. */
export function parseLeadFilters(sp: Record<string, string | string[] | undefined>): LeadFilters {
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]?.[0] : sp[k]) as string | undefined
  const status = one('status')
  const source = one('source')
  return {
    status: status && (LEAD_STATUSES as readonly string[]).includes(status) ? (status as LeadStatus) : undefined,
    area: one('area')?.trim().slice(0, 120) || undefined,
    source: source === 'osm' || source === 'google_maps' ? source : undefined,
    phone: one('phone') === '1',
    email: one('email') === '1',
    facebook: one('facebook') === '1',
    q: one('q')?.trim().replace(/[%,()*\\]/g, ' ').slice(0, 80) || undefined,
    added: (one('added') ?? '') in ADDED_OPTIONS ? (one('added') as AddedWindow) : undefined,
    sort: one('sort') === 'newest' ? 'newest' : 'score',
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function applyLeadFilters<T extends { eq: any; ilike: any; not: any; neq: any; gte: any }>(query: T, f: LeadFilters): T {
  let q = query
  if (f.status) q = q.eq('status', f.status)
  else q = q.neq('status', 'do_not_contact')
  if (f.area) q = q.eq('area', f.area)
  if (f.source) q = q.eq('source', f.source)
  if (f.phone) q = q.not('phone', 'is', null)
  if (f.email) q = q.not('email', 'is', null)
  if (f.facebook) q = q.not('facebook', 'is', null)
  if (f.q) q = q.ilike('name', `%${f.q}%`)
  if (f.added) q = q.gte('created_at', addedSince(f.added))
  return q
}
