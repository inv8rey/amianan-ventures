'use client'

import { useState } from 'react'
import { createWorker } from 'tesseract.js'
import { useRouter } from 'next/navigation'
import { Save, Trash2, Loader2, ExternalLink, Sparkles, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { ImageUpload } from '@/components/admin/ImageUpload'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { fromManilaInputValue, toManilaInputValue } from '@/lib/countdown'
import { toPlainLine, toPlainText } from '@/lib/plain-text'
import { FUNDING_CURRENCIES, formatFunding, parseFundingInput } from '@/lib/funding'
import type { FundingCurrency } from '@/lib/funding'
import { OPPORTUNITY_CATEGORY_LABELS } from '@/types/opportunities'
import type { Opportunity, OpportunityCategory } from '@/types/opportunities'

const CATEGORIES = Object.keys(OPPORTUNITY_CATEGORY_LABELS) as OpportunityCategory[]

const slugify = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 80)

interface FormState {
  title: string
  slug: string
  category: OpportunityCategory
  organization: string
  summary: string
  location: string
  deadlineLocal: string // Manila wall-clock "YYYY-MM-DDTHH:mm"
  apply_url: string
  cover_image: string | null
  fundingInput: string // typed amount, e.g. "500,000" or "1.5M"
  fundingCurrency: FundingCurrency
  featured: boolean
  status: 'draft' | 'published'
}

export function OpportunityForm({ opportunity }: { opportunity?: Opportunity }) {
  const router = useRouter()
  const isNew = !opportunity
  const [slugTouched, setSlugTouched] = useState(!isNew)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [extracting, setExtracting] = useState(false)
  const [sourceText, setSourceText] = useState('')
  const [sourceUrl, setSourceUrl] = useState('')
  const [sourceImage, setSourceImage] = useState<{ data: string; mimeType: string; name: string } | null>(null)

  function readSourceImage(file: File) {
    if (!['image/png','image/jpeg','image/webp'].includes(file.type)) return toast.error('Use a PNG, JPEG, or WebP image')
    if (file.size > 5_000_000) return toast.error('Image must be under 5 MB')
    const reader = new FileReader()
    reader.onload = () => setSourceImage({ data: String(reader.result).split(',')[1], mimeType: file.type, name: file.name || 'Pasted screenshot' })
    reader.readAsDataURL(file)
  }

  const [form, setForm] = useState<FormState>({
    title: toPlainLine(opportunity?.title),
    slug: opportunity?.slug ?? '',
    category: opportunity?.category ?? 'funding-grants',
    organization: toPlainLine(opportunity?.organization),
    summary: toPlainText(opportunity?.summary),
    location: toPlainLine(opportunity?.location),
    deadlineLocal: toManilaInputValue(opportunity?.deadline ?? null),
    apply_url: opportunity?.apply_url ?? '',
    cover_image: opportunity?.cover_image ?? null,
    fundingInput: opportunity?.funding_max ? Number(opportunity.funding_max).toLocaleString('en-US') : '',
    fundingCurrency: opportunity?.funding_currency === 'USD' ? 'USD' : 'PHP',
    featured: opportunity?.featured ?? false,
    status: opportunity?.status ?? 'draft',
  })

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  async function autofill() {
    if (!sourceText.trim() && !sourceUrl.trim() && !sourceImage) return toast.error('Add a link, text, or flyer image first')
    setExtracting(true)
    try {
      let text = sourceText
      if (sourceImage) {
        setExtracting(true)
        const worker = await createWorker('eng', 1, { workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/worker.min.js', corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0', langPath: 'https://tessdata.projectnaptha.com/4.0.0' })
        try { text = (await worker.recognize(`data:${sourceImage.mimeType};base64,${sourceImage.data}`)).data.text } finally { await worker.terminate() }
        if (!text.trim()) throw new Error('No text was readable in this image. Try a clearer screenshot.')
      }
      const response = await fetch('/api/opportunities/extract', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, url: sourceUrl }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not extract details')
      const title = toPlainLine(result.title)
      setForm((f) => ({ ...f, title: title || f.title, slug: !slugTouched && title ? slugify(title) : f.slug, category: CATEGORIES.includes(result.category) ? result.category : f.category, organization: toPlainLine(result.organization) || f.organization, summary: toPlainText(result.summary) || f.summary, location: toPlainLine(result.location) || f.location, deadlineLocal: result.deadline ? toManilaInputValue(result.deadline) : f.deadlineLocal, apply_url: result.apply_url || sourceUrl || f.apply_url, fundingInput: result.funding_max ? Number(result.funding_max).toLocaleString('en-US') : f.fundingInput, fundingCurrency: result.funding_currency === 'USD' ? 'USD' : result.funding_max ? 'PHP' : f.fundingCurrency, status: 'draft' }))
      toast.success('Fields filled. Review the details before saving.')
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Could not extract details') } finally { setExtracting(false) }
  }

  async function save() {
    // Pasted posts often carry bold/italic "fonts", fake underlines, or markdown. Save regular text.
    const title = toPlainLine(form.title)
    const organization = toPlainLine(form.organization)
    const summary = toPlainText(form.summary)
    const location = toPlainLine(form.location)
    setForm((f) => ({ ...f, title, organization, summary, location }))
    if (!title) return toast.error('Title is required')
    if (!organization) return toast.error('Organizing institution is required')
    const deadline = fromManilaInputValue(form.deadlineLocal)
    if (!deadline) return toast.error('Application deadline is required')
    if (form.apply_url && !/^https?:\/\//i.test(form.apply_url)) return toast.error('Application link must start with https://')
    const isFunding = form.category === 'funding-grants'
    const fundingMax = isFunding && form.fundingInput.trim() ? parseFundingInput(form.fundingInput) : null
    if (isFunding && form.fundingInput.trim() && !fundingMax) return toast.error('Enter the funding amount as a number, for example 500,000 or 1.5M')

    const payload = {
      title,
      slug: form.slug.trim() || slugify(title),
      category: form.category,
      organization,
      summary: summary || null,
      location: location || null,
      deadline,
      apply_url: form.apply_url.trim() || null,
      cover_image: form.cover_image,
      funding_max: fundingMax,
      funding_currency: form.fundingCurrency,
      featured: form.featured,
      status: form.status,
    }

    setSaving(true)
    const supabase = createClient()
    if (isNew) {
      const { data, error } = await supabase.from('opportunities').insert(payload).select('id').single()
      setSaving(false)
      if (error) return toast.error('Save failed: ' + error.message)
      toast.success('Opportunity created')
      router.push(`/rkgd6dg3k0w935/opportunities/${data.id}`)
    } else {
      const { error } = await supabase.from('opportunities').update(payload).eq('id', opportunity.id)
      setSaving(false)
      if (error) return toast.error('Save failed: ' + error.message)
      toast.success('Opportunity saved')
      router.refresh()
    }
  }

  async function handleDelete() {
    if (!opportunity || !confirm('Delete this opportunity? This cannot be undone.')) return
    setDeleting(true)
    const { error } = await createClient().from('opportunities').delete().eq('id', opportunity.id)
    if (error) {
      setDeleting(false)
      return toast.error('Delete failed')
    }
    toast.success('Opportunity deleted')
    router.push('/rkgd6dg3k0w935/opportunities')
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 space-y-5">
        <div className="rounded-lg border border-border/60 bg-card p-4 space-y-3">
          <h3 className="text-sm font-semibold">Fill from a source</h3>
          <Input aria-label="Opportunity source link" type="url" placeholder="Paste a source link (optional)" value={sourceUrl} onChange={e=>setSourceUrl(e.target.value)} />
          <Textarea aria-label="Opportunity source text or screenshot" rows={3} placeholder="Paste opportunity text here, or focus this box and press Cmd/Ctrl+V to paste a screenshot" value={sourceText} onChange={e=>setSourceText(e.target.value)} onPaste={e=>{const file=Array.from(e.clipboardData.items).find(item=>item.type.startsWith('image/'))?.getAsFile();if(file){e.preventDefault();readSourceImage(file)}}} />
          {sourceImage&&<div className="flex items-start gap-3 rounded-md border p-3"><img src={`data:${sourceImage.mimeType};base64,${sourceImage.data}`} alt="Screenshot ready for opportunity autofill" className="max-h-48 max-w-full rounded object-contain"/><div className="min-w-0 flex-1"><p className="break-all text-sm text-muted-foreground">{sourceImage.name}</p><Button type="button" variant="outline" size="sm" className="mt-2" onClick={()=>setSourceImage(null)}><X className="mr-1 h-4 w-4"/>Remove image</Button></div></div>}
          <Input aria-label="Opportunity flyer image" type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const file=e.target.files?.[0];if(file)readSourceImage(file)}} />
          <Button type="button" variant="outline" onClick={autofill} disabled={extracting}><Sparkles className="h-4 w-4 mr-1"/>{extracting?(sourceImage?'Reading screenshot in your browser…':'Reading source…'):'Fill fields from source'}</Button>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="title">Title *</Label>
          <Input
            id="title"
            value={form.title}
            onChange={(e) => {
              set('title', e.target.value)
              if (!slugTouched) set('slug', slugify(e.target.value))
            }}
            placeholder="Northern Luzon Startup Grant Program"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="slug">Slug</Label>
          <Input
            id="slug"
            value={form.slug}
            onChange={(e) => { setSlugTouched(true); set('slug', slugify(e.target.value)) }}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Category</Label>
            <Select value={form.category} onValueChange={(v) => v && set('category', v as OpportunityCategory)}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>{OPPORTUNITY_CATEGORY_LABELS[c]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="organization">Organizing institution *</Label>
            <Input id="organization" value={form.organization} onChange={(e) => set('organization', e.target.value)} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="deadline">Application deadline * (Philippine time)</Label>
            <Input
              id="deadline"
              type="datetime-local"
              value={form.deadlineLocal}
              onChange={(e) => set('deadlineLocal', e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="location">Location or coverage</Label>
            <Input id="location" value={form.location} onChange={(e) => set('location', e.target.value)} placeholder="Northern Luzon, Nationwide…" />
          </div>
        </div>

        {form.category === 'funding-grants' && (
          <div className="space-y-1.5">
            <Label htmlFor="funding">Funding, up to</Label>
            <div className="flex gap-2">
              <Select value={form.fundingCurrency} onValueChange={(v) => v && set('fundingCurrency', v as FundingCurrency)}>
                <SelectTrigger className="w-24" aria-label="Currency"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {FUNDING_CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input
                id="funding"
                inputMode="decimal"
                value={form.fundingInput}
                onChange={(e) => set('fundingInput', e.target.value)}
                placeholder="500,000 or 1.5M"
                aria-describedby="funding-help"
              />
            </div>
            <p id="funding-help" className="text-xs text-muted-foreground">
              {form.fundingInput.trim()
                ? (parseFundingInput(form.fundingInput)
                    ? <>Cards will show <strong>Up to {formatFunding(parseFundingInput(form.fundingInput), form.fundingCurrency)}</strong></>
                    : 'Use a number, for example 500,000 or 1.5M')
                : 'The most an applicant can receive. Leave empty if the call does not say.'}
            </p>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="apply_url">Official application link</Label>
          <Input id="apply_url" type="url" value={form.apply_url} onChange={(e) => set('apply_url', e.target.value)} placeholder="https://" />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="summary">Summary</Label>
          <Textarea id="summary" rows={3} value={form.summary} onChange={(e) => set('summary', e.target.value)} />
        </div>

        <ImageUpload value={form.cover_image} onChange={(url) => set('cover_image', url)} label="Image (optional)" />
      </div>

      <div className="space-y-5">
        <div className="rounded-lg border border-border/40 bg-card p-4 space-y-3">
          <h3 className="text-sm font-semibold">Publish</h3>
          <div className="space-y-1.5">
            <Label>Status</Label>
            <Select value={form.status} onValueChange={(v) => v && set('status', v as FormState['status'])}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="published">Published</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.featured}
              onChange={(e) => set('featured', e.target.checked)}
              className="h-4 w-4 rounded border-border"
            />
            Feature on the homepage
          </label>
          <p className="text-xs text-muted-foreground">
            The nearest featured opportunity gets the large countdown. Without one, the nearest deadline is featured.
          </p>
          <Button className="w-full" size="sm" onClick={save} disabled={saving}>
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <Save className="h-3.5 w-3.5 mr-1" />}
            {isNew ? 'Create Opportunity' : 'Save Changes'}
          </Button>
          {!isNew && form.status === 'published' && (
            <a href="/opportunities" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-primary hover:underline">
              <ExternalLink className="h-3 w-3" /> View live
            </a>
          )}
        </div>

        {!isNew && (
          <Button variant="destructive" size="sm" className="w-full" onClick={handleDelete} disabled={deleting}>
            {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <Trash2 className="h-3.5 w-3.5 mr-1" />}
            Delete Opportunity
          </Button>
        )}
      </div>
    </div>
  )
}
