'use client'

import { useState, useTransition } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { toast } from 'sonner'
import { Download, ExternalLink, Loader2, Mail, MapPin, Phone, Search, Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { LEAD_STATUSES, LEAD_STATUS_LABELS, type LeadStatus } from '@/lib/leads'
import { ADDED_OPTIONS, leadFilterParams, type LeadFilters } from '@/lib/lead-filters'

export type LeadRow = {
  id: string
  name: string
  category: string | null
  address: string | null
  area: string | null
  phone: string | null
  email: string | null
  facebook: string | null
  maps_url: string | null
  rating: number | null
  reviews_count: number | null
  earliest_review_at: string | null
  score: number
  status: LeadStatus
  notes: string | null
  source: 'osm' | 'google_maps'
  created_at: string
}

type Props = {
  leads: LeadRow[]
  total: number
  pageSize: number
  setupError: string | null
  statusCounts: Record<string, number>
  areas: string[]
  filters: LeadFilters
  groups: { key: string; label: string }[]
  apify: { ready: boolean; max: number; costPerPlace: number; suggestions: { industry: string; terms: string[] }[]; ageCheck: { years: number; maxReviews: number; costPerPlace: number; costPerReview: number } }
}

const select = 'h-9 rounded-md border border-input bg-transparent px-2 text-sm'

export function LeadsWorkspace({ leads, total, pageSize, setupError, statusCounts, areas, filters, groups, apify }: Props) {
  const { ageCheck } = apify
  const router = useRouter()
  const pathname = usePathname()
  const [, startTransition] = useTransition()

  // ── Search form ─────────────────────────────────────────────
  const [source, setSource] = useState<'osm' | 'google_maps'>('osm')
  const [area, setArea] = useState('Baguio')
  const [picked, setPicked] = useState<string[]>(groups.map(g => g.key))
  const [term, setTerm] = useState('')
  const [maxPlaces, setMaxPlaces] = useState(50)
  const [skipOlder, setSkipOlder] = useState(false)
  const [busy, setBusy] = useState(false)

  async function runSearch(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const res = await fetch('/api/leads/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source, area, groups: picked, searchTerm: term, maxPlaces, skipOlder }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Search failed')
      const older = data.skippedOlder ? ` Skipped ${data.skippedOlder} open ${ageCheck.years}+ years.` : ''
      toast.success(`${data.area}: ${data.withoutWebsite} of ${data.found} have no website. ${data.added} new, ${data.alreadySaved} already saved.${older}`)
      startTransition(() => router.refresh())
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Search failed')
    } finally {
      setBusy(false)
    }
  }

  // ── Filters live in the URL so the list and CSV export match ─
  function setFilter(key: keyof LeadFilters, value: string | null) {
    const next = { ...filters, [key]: key === 'phone' || key === 'email' || key === 'facebook' ? value === '1' : value ?? undefined } as LeadFilters
    const sp = leadFilterParams(next)
    startTransition(() => router.push(`${pathname}${sp.size ? `?${sp}` : ''}`))
  }
  const exportQuery = leadFilterParams(filters).toString()

  // ── Row updates ─────────────────────────────────────────────
  const [rows, setRows] = useState(leads)
  const [seen, setSeen] = useState(leads)
  if (seen !== leads) { setSeen(leads); setRows(leads) }

  async function update(id: string, patch: { status?: LeadStatus; notes?: string }) {
    const before = rows
    setRows(r => r.map(x => (x.id === id ? { ...x, ...patch } : x)))
    const res = await fetch(`/api/leads/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) })
    if (!res.ok) {
      setRows(before)
      toast.error('Could not save that change')
    }
  }

  const estimate = (maxPlaces * apify.costPerPlace).toFixed(2)
  // With the age check: a place detail page, plus up to maxReviews recent reviews (most small businesses have far fewer)
  const ageLow = (maxPlaces * (apify.costPerPlace + ageCheck.costPerPlace + 10 * ageCheck.costPerReview)).toFixed(2)
  const ageHigh = (maxPlaces * (apify.costPerPlace + ageCheck.costPerPlace + ageCheck.maxReviews * ageCheck.costPerReview)).toFixed(2)

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Leads</h1>
        <p className="text-xs text-muted-foreground mt-1">
          Businesses with no website of their own, from OpenStreetMap and Google Maps. Only business details are kept.
        </p>
      </div>

      {setupError && <p className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-700">{setupError}</p>}

      {/* Search */}
      <form onSubmit={runSearch} className="mb-6 rounded-lg border border-border/40 bg-card p-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          {([['osm', 'OpenStreetMap (free)'], ['google_maps', 'Google Maps (Apify)']] as const).map(([key, label]) => (
            <button key={key} type="button" onClick={() => setSource(key)}
              className={`rounded-full border px-3 py-1 text-xs font-medium ${source === key ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground'}`}>
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-medium space-y-1">
            <span>Area</span>
            <Input value={area} onChange={e => setArea(e.target.value)} placeholder="Baguio, or La Trinidad, Benguet" className="w-64" />
          </label>
          {source === 'google_maps' && (
            <>
              <label className="text-xs font-medium space-y-1">
                <span>Search for</span>
                <Input value={term} onChange={e => setTerm(e.target.value)} placeholder="cafe, salon, hardware..." className="w-56" list="gmaps-terms" />
                <datalist id="gmaps-terms">
                  {apify.suggestions.flatMap(s => s.terms.map(t => <option key={`${s.industry}-${t}`} value={t}>{s.industry}</option>))}
                </datalist>
              </label>
              <label className="text-xs font-medium space-y-1">
                <span>Max places</span>
                <Input type="number" min={1} max={apify.max} value={maxPlaces} onChange={e => setMaxPlaces(Math.max(1, Math.min(apify.max, Number(e.target.value) || 1)))} className="w-24" />
              </label>
            </>
          )}
          <Button type="submit" size="sm" disabled={busy || (source === 'google_maps' && !apify.ready)}>
            {busy ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Search className="h-4 w-4 mr-1.5" />}
            {busy ? 'Searching...' : 'Find leads'}
          </Button>
        </div>

        {source === 'osm' ? (
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {groups.map(g => (
              <label key={g.key} className="flex items-center gap-1.5 text-xs">
                <input type="checkbox" checked={picked.includes(g.key)}
                  onChange={e => setPicked(p => (e.target.checked ? [...p, g.key] : p.filter(x => x !== g.key)))} />
                {g.label}
              </label>
            ))}
          </div>
        ) : (
          <>
          <label className="flex items-start gap-1.5 text-xs">
            <input type="checkbox" className="mt-0.5" checked={skipOlder} onChange={e => setSkipOlder(e.target.checked)} />
            <span>
              Skip businesses open {ageCheck.years}+ years
              <span className="block text-muted-foreground">Uses Google review dates: a place with reviews older than {ageCheck.years} years is left out. Places with no reviews are kept. Costs more per place.</span>
            </span>
          </label>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted-foreground mr-1">Quick picks:</span>
            {apify.suggestions.map(s => (
              <button key={s.industry} type="button" onClick={() => setTerm(s.terms[0])}
                className={`rounded-full border px-2.5 py-0.5 text-xs ${s.terms.includes(term) ? 'border-foreground' : 'border-border text-muted-foreground hover:text-foreground'}`}>
                {s.industry}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {apify.ready
              ? skipOlder
                ? `About US$${ageLow} to US$${ageHigh} of Apify credit for ${maxPlaces} places, depending on how many reviews they have. Takes 2 to 5 minutes.`
                : `Up to about US$${estimate} of Apify credit for ${maxPlaces} places. Only places without a website are fetched. Takes 1 to 4 minutes.`
              : 'Add APIFY_TOKEN in Vercel (Settings, Environment Variables) to search Google Maps.'}
          </p>
          </>
        )}
        {source === 'osm' && <p className="text-xs text-muted-foreground">Free. OpenStreetMap misses many small businesses, and a missing website there may just be unlisted, so check before reaching out.</p>}
      </form>

      {/* Filters */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <select className={select} value={filters.status ?? ''} onChange={e => setFilter('status', e.target.value || null)}>
          <option value="">All active ({LEAD_STATUSES.filter(s => s !== 'do_not_contact').reduce((n, s) => n + (statusCounts[s] ?? 0), 0)})</option>
          {LEAD_STATUSES.map(s => <option key={s} value={s}>{LEAD_STATUS_LABELS[s]} ({statusCounts[s] ?? 0})</option>)}
        </select>
        <select className={select} value={filters.area ?? ''} onChange={e => setFilter('area', e.target.value || null)}>
          <option value="">All areas</option>
          {areas.map(a => <option key={a} value={a}>{a}</option>)}
        </select>
        <select className={select} value={filters.added ?? ''} onChange={e => setFilter('added', e.target.value || null)}>
          <option value="">Added any time</option>
          {Object.entries(ADDED_OPTIONS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <select className={select} value={filters.sort ?? 'score'} onChange={e => setFilter('sort', e.target.value === 'newest' ? 'newest' : null)}>
          <option value="score">Best score first</option>
          <option value="newest">Newest first</option>
        </select>
        <select className={select} value={filters.source ?? ''} onChange={e => setFilter('source', e.target.value || null)}>
          <option value="">Both sources</option>
          <option value="osm">OpenStreetMap</option>
          <option value="google_maps">Google Maps</option>
        </select>
        <label className="flex items-center gap-1.5 text-xs">
          <input type="checkbox" checked={Boolean(filters.phone)} onChange={e => setFilter('phone', e.target.checked ? '1' : null)} /> Has phone
        </label>
        <label className="flex items-center gap-1.5 text-xs">
          <input type="checkbox" checked={Boolean(filters.email)} onChange={e => setFilter('email', e.target.checked ? '1' : null)} /> Has email
        </label>
        <label className="flex items-center gap-1.5 text-xs">
          <input type="checkbox" checked={Boolean(filters.facebook)} onChange={e => setFilter('facebook', e.target.checked ? '1' : null)} /> Has Facebook
        </label>
        <Input defaultValue={filters.q ?? ''} placeholder="Search names" className="w-48 h-9"
          onKeyDown={e => { if (e.key === 'Enter') setFilter('q', (e.target as HTMLInputElement).value.trim() || null) }} />
        <a href={`/api/leads/export${exportQuery ? `?${exportQuery}` : ''}`} className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-border px-3 h-9 text-sm hover:bg-muted/50">
          <Download className="h-4 w-4" /> Export CSV
        </a>
      </div>

      <p className="mb-2 text-xs text-muted-foreground">
        {total > pageSize ? `Showing the top ${pageSize} of ${total} by score. Narrow the filters or export the CSV for all.` : `${total} lead${total === 1 ? '' : 's'}`}
      </p>

      {/* List */}
      <div className="rounded-lg border border-border/40 bg-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/30 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-medium">Business</th>
              <th className="px-4 py-2.5 font-medium">Contact</th>
              <th className="px-4 py-2.5 font-medium">Score</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
              <th className="px-4 py-2.5 font-medium">Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/40">
            {rows.map(l => (
              <tr key={l.id} className="align-top">
                <td className="px-4 py-3 min-w-[220px]">
                  <div className="font-medium">{l.name}</div>
                  <div className="text-xs text-muted-foreground">{[l.category, l.area, `added ${new Date(l.created_at).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}`].filter(Boolean).join(' · ')}</div>
                  {l.address && <div className="text-xs text-muted-foreground flex items-start gap-1 mt-0.5"><MapPin className="h-3 w-3 mt-0.5 shrink-0" />{l.address}</div>}
                  {l.rating != null && <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5"><Star className="h-3 w-3" />{l.rating} ({l.reviews_count ?? 0} reviews)</div>}
                  {l.earliest_review_at && <div className="text-xs text-muted-foreground mt-0.5">Reviews since {new Date(l.earliest_review_at).toLocaleDateString('en-PH', { month: 'short', year: 'numeric' })}</div>}
                </td>
                <td className="px-4 py-3 text-xs space-y-1 min-w-[160px]">
                  {l.phone ? <a href={`tel:${l.phone.replace(/[^\d+]/g, '')}`} className="flex items-center gap-1 hover:underline"><Phone className="h-3 w-3" />{l.phone}</a> : <span className="text-muted-foreground">No phone listed</span>}
                  {l.email && <a href={`mailto:${l.email}`} className="flex items-center gap-1 hover:underline break-all"><Mail className="h-3 w-3 shrink-0" />{l.email}</a>}
                  {l.facebook && <a href={l.facebook.startsWith('http') ? l.facebook : `https://www.facebook.com/${l.facebook}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:underline"><ExternalLink className="h-3 w-3" />Facebook</a>}
                  {l.maps_url && <a href={l.maps_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:underline"><ExternalLink className="h-3 w-3" />{l.source === 'osm' ? 'OpenStreetMap' : 'Google Maps'}</a>}
                </td>
                <td className="px-4 py-3">
                  <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${l.score >= 70 ? 'bg-emerald-500/15 text-emerald-600' : l.score >= 50 ? 'bg-amber-500/15 text-amber-600' : 'bg-muted text-muted-foreground'}`}>{l.score}</span>
                </td>
                <td className="px-4 py-3">
                  <select className={select} value={l.status} onChange={e => update(l.id, { status: e.target.value as LeadStatus })}>
                    {LEAD_STATUSES.map(s => <option key={s} value={s}>{LEAD_STATUS_LABELS[s]}</option>)}
                  </select>
                </td>
                <td className="px-4 py-3 min-w-[200px]">
                  <textarea defaultValue={l.notes ?? ''} rows={2} placeholder="Add a note"
                    className="w-full rounded-md border border-input bg-transparent px-2 py-1 text-xs"
                    onBlur={e => { if (e.target.value.trim() !== (l.notes ?? '')) update(l.id, { notes: e.target.value }) }} />
                </td>
              </tr>
            ))}
            {!rows.length && !setupError && (
              <tr><td colSpan={5} className="px-4 py-12 text-center text-sm text-muted-foreground">No leads yet. Pick an area above and select Find leads.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
