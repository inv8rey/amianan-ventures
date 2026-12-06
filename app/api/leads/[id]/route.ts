import { NextResponse } from 'next/server'
import { getSessionRole } from '@/lib/admin-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { LEAD_STATUSES, type LeadStatus } from '@/lib/leads'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, isAdmin } = await getSessionRole()
  if (!user || !isAdmin) return NextResponse.json({ error: 'Not authorized' }, { status: 403 })
  const { id } = await params
  let body: { status?: unknown; notes?: unknown }
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Invalid request' }, { status: 400 }) }

  const update: { status?: LeadStatus; notes?: string | null; updated_at: string } = { updated_at: new Date().toISOString() }
  if (body.status !== undefined) {
    if (typeof body.status !== 'string' || !(LEAD_STATUSES as readonly string[]).includes(body.status)) return NextResponse.json({ error: 'Invalid status' }, { status: 400 })
    update.status = body.status as LeadStatus
  }
  if (body.notes !== undefined) update.notes = typeof body.notes === 'string' && body.notes.trim() ? body.notes.trim().slice(0, 2000) : null

  const { error } = await createServiceClient().from('business_leads').update(update).eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
