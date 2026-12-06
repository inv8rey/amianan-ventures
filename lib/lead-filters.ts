import { LEAD_STATUSES, type LeadStatus } from '@/lib/leads'

export type LeadFilters = { status?: LeadStatus; area?: string; source?: 'osm' | 'google_maps'; phone?: boolean; email?: boolean; q?: string }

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
    q: one('q')?.trim().replace(/[%,()*\\]/g, ' ').slice(0, 80) || undefined,
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function applyLeadFilters<T extends { eq: any; ilike: any; not: any; neq: any }>(query: T, f: LeadFilters): T {
  let q = query
  if (f.status) q = q.eq('status', f.status)
  else q = q.neq('status', 'do_not_contact')
  if (f.area) q = q.eq('area', f.area)
  if (f.source) q = q.eq('source', f.source)
  if (f.phone) q = q.not('phone', 'is', null)
  if (f.email) q = q.not('email', 'is', null)
  if (f.q) q = q.ilike('name', `%${f.q}%`)
  return q
}
