'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { format, isSameYear } from 'date-fns'
import { Archive, ArrowLeft, Check, Copy, ExternalLink, Inbox, Loader2, Mail, RotateCcw, Search } from 'lucide-react'
import { toast } from 'sonner'
import { Button, buttonVariants } from '@/components/ui/button'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import type { FormSubmission, FormSubmissionType } from '@/types'

type Status = FormSubmission['status']
type StatusFilter = Status | 'all'

const TYPE_LABELS: Record<FormSubmissionType, string> = {
  startup: 'Startup',
  partner: 'Partner',
  'founder-story': 'Founder story',
  spotlight: 'Get featured',
  'innovation-story': 'Innovation story',
}

const TYPE_COLORS: Record<FormSubmissionType, string> = {
  startup: 'bg-blue-100 text-blue-900',
  partner: 'bg-emerald-100 text-emerald-900',
  'founder-story': 'bg-amber-100 text-amber-900',
  spotlight: 'bg-violet-100 text-violet-900',
  'innovation-story': 'bg-teal-100 text-teal-900',
}

// Messages from the contact form are saved as "partner"; the topic the visitor picked says more.
const TOPIC_LABELS: Record<string, string> = {
  question: 'Question',
  story: 'Story idea',
  opportunity: 'Opportunity',
  partnership: 'Partnership',
  ambassador: 'Ambassador',
}
const SOURCE_LABELS: Record<string, string> = { contact_quick_message: 'Contact form' }

const STATUS_TABS: { key: StatusFilter; label: string }[] = [
  { key: 'new', label: 'New' },
  { key: 'reviewed', label: 'Reviewed' },
  { key: 'archived', label: 'Archived' },
  { key: 'all', label: 'All' },
]

const extraOf = (s: FormSubmission) => (s.extra_data ?? {}) as Record<string, unknown>

function labelFor(s: FormSubmission) {
  const topic = TOPIC_LABELS[String(extraOf(s).topic ?? '')]
  if (extraOf(s).form_source === 'contact_quick_message') return topic ?? 'Contact form'
  return TYPE_LABELS[s.type] ?? s.type
}

const humanKey = (k: string) => k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
const isWebLink = (v: unknown): v is string => typeof v === 'string' && /^https?:\/\/\S+$/i.test(v)

/** Everything extra the form sent, with nested "answers" shown inline. */
function details(s: FormSubmission) {
  const out: { key: string; value: unknown }[] = []
  for (const [k, v] of Object.entries(extraOf(s))) {
    if (k === 'answers' && v && typeof v === 'object' && !Array.isArray(v)) {
      for (const [qk, qv] of Object.entries(v as Record<string, unknown>)) out.push({ key: humanKey(qk), value: qv })
    } else if (k === 'form_source') {
      out.push({ key: 'Sent from', value: SOURCE_LABELS[String(v)] ?? humanKey(String(v)) })
    } else if (k === 'topic') {
      out.push({ key: 'Topic', value: TOPIC_LABELS[String(v)] ?? v })
    } else {
      out.push({ key: humanKey(k), value: v })
    }
  }
  return out.filter((d) => d.value !== null && d.value !== undefined && d.value !== '')
}

const asText = (v: unknown) => (Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v))

function shortDate(iso: string) {
  const d = new Date(iso)
  return format(d, isSameYear(d, new Date()) ? 'MMM d' : 'MMM d, yyyy')
}

function TypePill({ submission }: { submission: FormSubmission }) {
  return (
    <span className={cn('inline-flex shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium', TYPE_COLORS[submission.type] ?? 'bg-muted')}>
      {labelFor(submission)}
    </span>
  )
}

export function SubmissionsInbox({ submissions }: { submissions: FormSubmission[] }) {
  const router = useRouter()
  const [items, setItems] = useState(submissions)
  const [tab, setTab] = useState<StatusFilter>(submissions.some((s) => s.status === 'new') ? 'new' : 'all')
  const [type, setType] = useState('all')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const counts = useMemo(
    () => ({
      new: items.filter((s) => s.status === 'new').length,
      reviewed: items.filter((s) => s.status === 'reviewed').length,
      archived: items.filter((s) => s.status === 'archived').length,
      all: items.length,
    }),
    [items]
  )
  const types = useMemo(() => [...new Set(items.map(labelFor))].sort(), [items])

  const needle = query.trim().toLowerCase()
  const visible = items.filter(
    (s) =>
      (tab === 'all' || s.status === tab) &&
      (type === 'all' || labelFor(s) === type) &&
      (!needle || [s.name, s.email, s.organization, s.message].some((v) => v?.toLowerCase().includes(needle)))
  )
  // On wide screens the first message is shown until another is picked.
  const picked = visible.find((s) => s.id === selectedId) ?? null
  const shown = picked ?? visible[0] ?? null

  async function setStatus(submission: FormSubmission, status: Status) {
    setSaving(true)
    const { data, error } = await createClient().from('form_submissions').update({ status }).eq('id', submission.id).select('id')
    setSaving(false)
    if (error || !data?.length) return toast.error('Could not update this message. Please sign in again and retry.')

    // Move on to the next message in the list, like an email inbox
    const index = visible.findIndex((s) => s.id === submission.id)
    const next = visible[index + 1] ?? visible[index - 1]
    setItems((list) => list.map((s) => (s.id === submission.id ? { ...s, status } : s)))
    setSelectedId(picked && tab !== 'all' ? (next?.id ?? null) : (picked?.id ?? null))
    toast.success(status === 'new' ? 'Marked as new' : status === 'reviewed' ? 'Marked as reviewed' : 'Archived')
    router.refresh() // updates the sidebar count
  }

  async function copyEmail(email: string) {
    try {
      await navigator.clipboard.writeText(email)
      toast.success('Email address copied')
    } catch {
      toast.error('Could not copy the address')
    }
  }

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-2xl font-bold">Form Submissions</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {counts.new} new of {counts.all} messages from the public forms
        </p>
      </div>

      <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div role="tablist" aria-label="Filter by status" className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg border border-border bg-card p-1">
          {STATUS_TABS.map(({ key, label }) => (
            <button
              key={key}
              role="tab"
              aria-selected={tab === key}
              onClick={() => { setTab(key); setSelectedId(null) }}
              className={cn(
                'flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                tab === key ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              {label}
              <span className={cn('rounded-full px-1.5 text-[11px] tabular-nums', tab === key ? 'bg-background/20' : 'bg-muted')}>{counts[key]}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <select
            aria-label="Filter by type"
            value={type}
            onChange={(e) => { setType(e.target.value); setSelectedId(null) }}
            className="h-9 rounded-lg border border-border bg-card px-3 text-sm"
          >
            <option value="all">All types</option>
            {types.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              type="search"
              aria-label="Search submissions"
              placeholder="Search name, email, or message…"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setSelectedId(null) }}
              className="h-9 w-full rounded-lg border border-border bg-card pl-9 pr-3 text-sm outline-none focus:border-foreground sm:w-72"
            />
          </div>
        </div>
      </div>

      {!shown ? (
        <div className="rounded-xl border border-border bg-card p-12 text-center">
          <Inbox className="mx-auto mb-3 h-8 w-8 text-muted-foreground" aria-hidden />
          <p className="text-sm font-semibold">
            {items.length === 0 ? 'No submissions yet' : tab === 'new' && !needle && type === 'all' ? 'All caught up' : 'Nothing matches'}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {items.length === 0 ? 'Messages from your public forms will appear here.' : 'Try another tab, type, or search.'}
          </p>
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(260px,360px)_minmax(0,1fr)]">
          {/* Message list */}
          <ul
            aria-label="Messages"
            className={cn(
              'divide-y divide-border overflow-hidden rounded-xl border border-border bg-card lg:max-h-[calc(100vh-14rem)] lg:overflow-y-auto',
              picked && 'hidden lg:block'
            )}
          >
            {visible.map((s) => {
              const active = s.id === shown.id
              return (
                <li key={s.id}>
                  <button
                    onClick={() => setSelectedId(s.id)}
                    aria-current={active ? 'true' : undefined}
                    className={cn(
                      'block w-full border-l-[3px] px-4 py-3 text-left transition-colors hover:bg-muted/60',
                      active ? 'border-l-transparent lg:border-l-foreground lg:bg-muted' : 'border-l-transparent'
                    )}
                  >
                    <span className="flex items-center gap-2">
                      {s.status === 'new' && <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600" aria-label="New" />}
                      <span className={cn('min-w-0 flex-1 truncate text-sm', s.status === 'new' ? 'font-semibold' : 'font-medium')}>{s.name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{shortDate(s.created_at)}</span>
                    </span>
                    <span className="mt-1 line-clamp-2 break-words text-[13px] leading-snug text-muted-foreground">
                      {s.message || 'No message'}
                    </span>
                    <span className="mt-2 block"><TypePill submission={s} /></span>
                  </button>
                </li>
              )
            })}
          </ul>

          {/* Selected message */}
          <article className={cn('min-w-0 rounded-xl border border-border bg-card lg:max-h-[calc(100vh-14rem)] lg:overflow-y-auto', !picked && 'hidden lg:block')}>
            <header className="border-b border-border p-5">
              <button onClick={() => setSelectedId(null)} className="mb-3 flex items-center gap-1.5 text-sm font-medium text-muted-foreground lg:hidden">
                <ArrowLeft className="h-4 w-4" aria-hidden /> All messages
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <TypePill submission={shown} />
                <span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-medium capitalize text-muted-foreground">{shown.status}</span>
                <time dateTime={shown.created_at} className="ml-auto text-xs text-muted-foreground">
                  {format(new Date(shown.created_at), 'MMM d, yyyy · h:mm a')}
                </time>
              </div>
              <h2 className="mt-3 break-words text-xl font-semibold">{shown.name}</h2>
              {shown.organization && <p className="break-words text-sm text-muted-foreground">{shown.organization}</p>}
              <div className="mt-1 flex items-center gap-1">
                <a href={`mailto:${shown.email}`} className="break-all text-sm font-medium underline decoration-border underline-offset-4 hover:decoration-foreground">
                  {shown.email}
                </a>
                <Button variant="ghost" size="icon-sm" onClick={() => copyEmail(shown.email)} aria-label="Copy email address">
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <a
                  href={`mailto:${encodeURIComponent(shown.email).replace('%40', '@')}?subject=${encodeURIComponent('Re: your message to Amianan Ventures')}`}
                  className={cn(buttonVariants({ size: 'sm' }))}
                >
                  <Mail className="mr-1.5 h-3.5 w-3.5" aria-hidden /> Reply
                </a>
                {shown.status !== 'reviewed' && (
                  <Button variant="outline" size="sm" disabled={saving} onClick={() => setStatus(shown, 'reviewed')}>
                    {saving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Check className="mr-1.5 h-3.5 w-3.5" />} Mark reviewed
                  </Button>
                )}
                {shown.status !== 'archived' && (
                  <Button variant="outline" size="sm" disabled={saving} onClick={() => setStatus(shown, 'archived')}>
                    <Archive className="mr-1.5 h-3.5 w-3.5" /> Archive
                  </Button>
                )}
                {shown.status !== 'new' && (
                  <Button variant="ghost" size="sm" disabled={saving} onClick={() => setStatus(shown, 'new')}>
                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Mark as new
                  </Button>
                )}
              </div>
            </header>

            <div className="space-y-6 p-5">
              {/* Visitor text stays plain: links inside messages are deliberately not clickable */}
              <p className="max-w-[70ch] whitespace-pre-wrap break-words text-[15px] leading-relaxed">{shown.message || 'No message was written.'}</p>

              {details(shown).length > 0 && (
                <dl className="grid gap-x-6 gap-y-2 border-t border-border pt-4 text-sm sm:grid-cols-[10rem_minmax(0,1fr)]">
                  {details(shown).map(({ key, value }) => (
                    <div key={key} className="contents">
                      <dt className="text-muted-foreground">{key}</dt>
                      <dd className="break-words font-medium">
                        {isWebLink(value) ? (
                          <a href={value} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-start gap-1 break-all underline underline-offset-4">
                            {value} <ExternalLink className="mt-1 h-3 w-3 shrink-0" aria-hidden />
                          </a>
                        ) : (
                          asText(value)
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          </article>
        </div>
      )}
    </div>
  )
}
