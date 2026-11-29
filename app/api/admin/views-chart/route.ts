import { NextResponse } from 'next/server'
import { getSessionRole } from '@/lib/admin-auth'
import { fetchUmamiDaily, umamiConfigured } from '@/lib/umami'

export async function GET(req: Request) {
  const { isAdmin } = await getSessionRole()
  if (!isAdmin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!umamiConfigured()) return NextResponse.json({ error: 'Umami not configured' }, { status: 503 })

  const period = new URL(req.url).searchParams.get('period') ?? '30d'
  const days = period === '7d' ? 7 : period === '3m' ? 90 : 30

  const daily = await fetchUmamiDaily(days)
  if (!daily) return NextResponse.json({ error: 'Umami request failed' }, { status: 502 })

  const data = daily.map(({ date, pageviews }) => ({
    date,
    pageviews,
    label: new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
      timeZone: 'UTC',
      ...(period === '7d' ? { weekday: 'short' as const } : {}),
      month: 'short',
      day: 'numeric',
    }),
  }))

  return NextResponse.json({ data }, { headers: { 'Cache-Control': 'no-store' } })
}
