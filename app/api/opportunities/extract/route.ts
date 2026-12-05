import { NextResponse } from 'next/server'
import { getSessionRole } from '@/lib/admin-auth'
import { Readability } from '@mozilla/readability'
// linkedom is a light HTML parser that runs on Vercel (jsdom fails to load there)
import { parseHTML } from 'linkedom'
import { findFundingInText } from '@/lib/funding'

const categories = ['funding-grants','competition','program-incubation','events','partnerships','jobs-fellowships'] as const

function extractLocally(text: string, pageTitle = '', pageUrl = '') {
  const clean = text.replace(/\s+/g, ' ').trim()
  const title = pageTitle || clean.split(/(?<=[.!?])\s/)[0]?.slice(0,180) || ''
  const category = /grant|funding|scholarship|financial assistance/i.test(clean) ? 'funding-grants'
    : /competition|contest|challenge|pitch/i.test(clean) ? 'competition'
    : /accelerator|incubat|training|capacity.building|program/i.test(clean) ? 'program-incubation'
    : /conference|summit|forum|event|workshop/i.test(clean) ? 'events'
    : /partner(ship)?/i.test(clean) ? 'partnerships'
    : /fellowship|internship|job opening/i.test(clean) ? 'jobs-fellowships' : 'funding-grants'
  const dateMatch = clean.match(/(?:deadline|apply(?:ing)? by|applications? close(?:s)?|closing date)[:\s-]{0,30}((?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+20\d{2}|\d{1,2}[/-]\d{1,2}[/-]20\d{2})/i)
  const parsedDate = dateMatch ? new Date(dateMatch[1]) : null
  const location = clean.match(/Northern Luzon|Cordillera(?: Administrative Region)?|Ilocos(?: Region)?|Cagayan Valley|Philippines/i)?.[0] || ''
  const applyLink = clean.match(/https?:\/\/[^\s<>"']+/i)?.[0] || pageUrl
  const funding = findFundingInText(clean)
  return { title, category, organization: '', summary: clean.slice(0,700), location, funding_max: funding?.amount ?? null, funding_currency: funding?.currency ?? null, deadline: parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : null, apply_url: applyLink }
}

export async function POST(request: Request) {
  const { user, isAdmin } = await getSessionRole()
  if (!user || !isAdmin) return NextResponse.json({ error: 'Not authorized' }, { status: 403 })
  try {
    const body = await request.json() as { text?: string; url?: string; image?: string; mimeType?: string }
    let source = (body.text || '').slice(0, 10000)
    if (body.image) return NextResponse.json({ error: 'Image OCR must be completed in the browser before sending extracted text.' }, { status: 400 })
    let pageTitle = ''
    let pageUrl = ''
    if (body.url) {
      const url = new URL(body.url)
      if (url.protocol !== 'https:') return NextResponse.json({ error: 'Use an HTTPS source link.' }, { status: 400 })
      const response = await fetch(url, { signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'AmiananOpportunityImporter/1.0' } })
      if (!response.ok) return NextResponse.json({ error: 'Could not read that page. Paste its text or upload an image instead.' }, { status: 422 })
      const html = (await response.text()).slice(0, 1_000_000)
      const { document } = parseHTML(html)
      // Read the page's own tags first: Readability rewrites the document it parses
      const fallbackTitle = document.querySelector('meta[property="og:title"]')?.getAttribute('content') || document.querySelector('title')?.textContent || ''
      const fallbackDescription = document.querySelector('meta[property="og:description"],meta[name="description"]')?.getAttribute('content') || ''
      let article: ReturnType<Readability['parse']> = null
      try { article = new Readability(document as unknown as Document).parse() } catch { /* use the page's tags */ }
      source = `${article?.title || fallbackTitle}\n${article?.textContent?.slice(0,10000) || fallbackDescription}`
      pageTitle = article?.title || fallbackTitle
      pageUrl = url.toString()
    }
    return NextResponse.json(extractLocally(source, pageTitle, pageUrl))
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Extraction failed.' }, { status: 400 }) }
}
