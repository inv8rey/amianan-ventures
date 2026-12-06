import { NextResponse } from 'next/server'
import { getSessionRole } from '@/lib/admin-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { APIFY_MAX_PLACES, LEAD_GROUPS, searchGoogleMaps, searchOpenStreetMap, type LeadGroup, type LeadInput } from '@/lib/leads'

export const maxDuration = 300

export async function POST(request: Request) {
  const { user, isAdmin } = await getSessionRole()
  if (!user || !isAdmin) return NextResponse.json({ error: 'Not authorized' }, { status: 403 })

  let body: { source?: unknown; area?: unknown; groups?: unknown; searchTerm?: unknown; maxPlaces?: unknown; skipOlder?: unknown }
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Invalid request' }, { status: 400 }) }
  const area = typeof body.area === 'string' ? body.area.trim().slice(0, 120) : ''
  if (!area) return NextResponse.json({ error: 'Enter an area, such as Baguio or La Trinidad, Benguet.' }, { status: 400 })

  let result: { area: string; leads: LeadInput[]; found: number; skippedOlder?: number }
  try {
    if (body.source === 'osm') {
      const groups = Array.isArray(body.groups) ? body.groups.filter((g): g is LeadGroup => typeof g === 'string' && g in LEAD_GROUPS) : []
      if (!groups.length) return NextResponse.json({ error: 'Pick at least one type of business.' }, { status: 400 })
      result = await searchOpenStreetMap(area, groups)
    } else if (body.source === 'google_maps') {
      const term = typeof body.searchTerm === 'string' ? body.searchTerm.trim().slice(0, 80) : ''
      if (!term) return NextResponse.json({ error: 'Enter what to search for, such as cafe or salon.' }, { status: 400 })
      const max = typeof body.maxPlaces === 'number' && Number.isFinite(body.maxPlaces) ? body.maxPlaces : 50
      result = await searchGoogleMaps(term, area, Math.min(max, APIFY_MAX_PLACES), body.skipOlder === true)
    } else {
      return NextResponse.json({ error: 'Unknown source' }, { status: 400 })
    }
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Search failed' }, { status: 502 })
  }

  // Keep only businesses with no website of their own
  const leads = result.leads.filter(l => !l.has_website)
  const supabase = createServiceClient()

  // Which of these are already saved (their status and notes stay as they are)
  const ids = leads.map(l => l.source_id)
  const existing = new Set<string>()
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase.from('business_leads').select('source_id').in('source_id', ids.slice(i, i + 200))
    if (error) return NextResponse.json({ error: error.message.includes('business_leads') ? 'The leads table is not set up yet. Run business-leads-schema.sql in Supabase.' : error.message }, { status: 500 })
    data?.forEach(r => existing.add(r.source_id))
  }
  const fresh = leads.filter(l => !existing.has(l.source_id))
  // Leads saved before: add an email the listing now has, without touching status or notes
  for (const l of leads) {
    if (!existing.has(l.source_id) || !l.email) continue
    await supabase.from('business_leads').update({ email: l.email, score: l.score }).eq('source_id', l.source_id).is('email', null)
  }
  for (let i = 0; i < fresh.length; i += 500) {
    const { error } = await supabase.from('business_leads').upsert(fresh.slice(i, i + 500), { onConflict: 'source_id', ignoreDuplicates: true })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({
    area: result.area,
    found: result.found,
    withoutWebsite: leads.length,
    added: fresh.length,
    alreadySaved: leads.length - fresh.length,
    skippedOlder: result.skippedOlder ?? 0,
  })
}
