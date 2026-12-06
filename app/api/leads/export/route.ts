import { getSessionRole } from '@/lib/admin-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { toCsv } from '@/lib/leads'
import { applyLeadFilters, parseLeadFilters } from '@/lib/lead-filters'

const COLUMNS = ['name', 'category', 'phone', 'email', 'facebook', 'address', 'area', 'rating', 'reviews_count', 'earliest_review_at', 'score', 'status', 'notes', 'source', 'maps_url', 'created_at']

export async function GET(request: Request) {
  const { user, isAdmin } = await getSessionRole()
  if (!user || !isAdmin) return new Response('Not authorized', { status: 403 })
  const filters = parseLeadFilters(Object.fromEntries(new URL(request.url).searchParams))
  const query = applyLeadFilters(createServiceClient().from('business_leads').select(COLUMNS.join(',')), filters)
  const { data, error } = await query.order(filters.sort === 'newest' ? 'created_at' : 'score', { ascending: false }).limit(5000)
  if (error) return new Response(error.message, { status: 500 })
  const date = new Date().toISOString().slice(0, 10)
  return new Response(toCsv((data ?? []) as unknown as Record<string, unknown>[], COLUMNS), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="amianan-leads-${date}.csv"`,
      'Cache-Control': 'no-store',
    },
  })
}
