import { createServiceClient } from '@/lib/supabase/service'
import { AGE_CHECK, apifyConfigured, APIFY_COST_PER_PLACE, APIFY_MAX_PLACES, GOOGLE_MAPS_SUGGESTIONS, LEAD_GROUPS, LEAD_STATUSES } from '@/lib/leads'
import { applyLeadFilters, parseLeadFilters } from '@/lib/lead-filters'
import { LeadsWorkspace, type LeadRow } from '@/components/admin/LeadsWorkspace'

export const dynamic = 'force-dynamic'

const PAGE_SIZE = 300

export default async function LeadsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const filters = parseLeadFilters(await searchParams)
  const supabase = createServiceClient()

  const [list, areas, ...counts] = await Promise.all([
    applyLeadFilters(
      supabase.from('business_leads').select('id,name,category,address,area,phone,email,facebook,maps_url,rating,reviews_count,earliest_review_at,score,status,notes,source,created_at', { count: 'exact' }),
      filters,
    )
      .order(filters.sort === 'newest' ? 'created_at' : 'score', { ascending: false })
      .order(filters.sort === 'newest' ? 'score' : 'created_at', { ascending: false })
      .limit(PAGE_SIZE),
    supabase.from('business_leads').select('area').limit(5000),
    ...LEAD_STATUSES.map(s => supabase.from('business_leads').select('id', { count: 'exact', head: true }).eq('status', s)),
  ])

  const statusCounts = Object.fromEntries(LEAD_STATUSES.map((s, i) => [s, counts[i].count ?? 0]))
  const areaNames = [...new Set((areas.data ?? []).map(a => a.area).filter(Boolean) as string[])].sort()

  return (
    <LeadsWorkspace
      leads={(list.data ?? []) as LeadRow[]}
      total={list.count ?? 0}
      pageSize={PAGE_SIZE}
      setupError={list.error ? 'The leads table is not set up yet. Run business-leads-schema.sql in the Supabase SQL Editor.' : null}
      statusCounts={statusCounts}
      areas={areaNames}
      filters={filters}
      groups={Object.entries(LEAD_GROUPS).map(([key, g]) => ({ key, label: g.label }))}
      apify={{ ready: apifyConfigured(), max: APIFY_MAX_PLACES, costPerPlace: APIFY_COST_PER_PLACE, suggestions: GOOGLE_MAPS_SUGGESTIONS, ageCheck: AGE_CHECK }}
    />
  )
}
