/**
 * Business lead search for the admin Leads tab.
 *
 * Two sources:
 * - OpenStreetMap (free, no key): Nominatim finds the area, Overpass lists named businesses in it.
 * - Google Maps through Apify (needs APIFY_TOKEN): better coverage, about US$0.005 per place.
 *
 * Only business details are kept (name, category, public phone and email, address, map link). No personal
 * profiles, reviewers, or emails of people.
 */

export type LeadSource = 'osm' | 'google_maps'

export type LeadInput = {
  source: LeadSource
  source_id: string
  name: string
  category: string | null
  address: string | null
  area: string
  phone: string | null
  email: string | null
  facebook: string | null
  website: string | null
  has_website: boolean
  maps_url: string | null
  latitude: number | null
  longitude: number | null
  rating: number | null
  reviews_count: number | null
  earliest_review_at: string | null
  score: number
}

export const LEAD_STATUSES = ['new', 'contacted', 'replied', 'won', 'not_a_fit', 'do_not_contact'] as const
export type LeadStatus = (typeof LEAD_STATUSES)[number]
export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  replied: 'Replied',
  won: 'Won',
  not_a_fit: 'Not a fit',
  do_not_contact: 'Do not contact',
}

/** Business groups people can pick in the search form, with their OpenStreetMap tags. */
export const LEAD_GROUPS = {
  food: { label: 'Food and drinks', osm: ['amenity~"^(restaurant|cafe|fast_food|bar|pub|food_court|ice_cream)$"', 'shop~"^(bakery|deli|coffee|tea|pastry|confectionery|beverages)$"'] },
  retail: { label: 'Shops and retail', osm: ['shop~"^(clothes|shoes|hardware|electronics|mobile_phone|furniture|gift|books|stationery|variety_store|general|convenience|farm|florist|jewelry|bag|boutique|second_hand|houseware|sports|bicycle|computer|optician|toys|pet|garden_centre|doityourself|fabric|craft|art)$"'] },
  services: { label: 'Personal services', osm: ['shop~"^(beauty|hairdresser|massage|tailor|laundry|dry_cleaning|car_repair|tyres|motorcycle|photo|printing|copyshop|travel_agency)$"', 'amenity~"^(car_wash)$"', 'leisure~"^(fitness_centre)$"'] },
  health: { label: 'Clinics and health', osm: ['amenity~"^(clinic|dentist|doctors|veterinary|pharmacy)$"', 'healthcare~"."'] },
  lodging: { label: 'Hotels and lodging', osm: ['tourism~"^(hotel|guest_house|hostel|motel|apartment)$"'] },
  trades: { label: 'Trades and workshops', osm: ['craft~"."'] },
  offices: { label: 'Offices and companies', osm: ['office~"^(company|consulting|accountant|lawyer|estate_agent|insurance|architect|it|travel_agent|coworking|advertising_agency|employment_agency)$"'] },
  agriculture: { label: 'Agriculture', osm: ['shop~"^(agrarian|farm|feed|garden_centre|seeds)$"', 'landuse~"^(farmyard|orchard|greenhouse_horticulture|plant_nursery|aquaculture)$"', 'place~"^(farm)$"', 'craft~"^(beekeeper|agricultural_engines)$"', 'office~"^(cooperative|agriculture)$"'] },
  events: { label: 'Event services', osm: ['craft~"^(caterer|photographer|dj|florist)$"', 'shop~"^(party|wedding|bridal|photo_studio)$"', 'office~"^(event_management|wedding_planner)$"'] },
  venues: {
    label: 'Event venues',
    osm: [
      'amenity~"^(events_venue|conference_centre|exhibition_centre)$"',
      // Function halls and event gardens are often mapped only by name. Leave out car parks, parks, and roads.
      'name~"(function|banquet|reception|convention|wedding|party) ?(hall|room|venue|center|centre|place)|events? ?(place|venue|hall|center|centre|garden|pavilion)|garden ?(venue|events?)",i][amenity!~"^(parking|parking_entrance|parking_space)$"][leisure!~"^(park|playground|pitch)$"][!"highway"',
    ],
  },
  construction: { label: 'Construction', osm: ['shop~"^(hardware|doityourself|trade|paint|tiles|building_materials|glaziery|plumbing|electrical|bathroom_furnishing|kitchen|flooring|doors|windows)$"', 'craft~"^(builder|carpenter|electrician|plumber|roofer|tiler|stonemason|metal_construction|welder|painter|plasterer|glaziery|hvac|window_construction|insulation|floorer)$"', 'office~"^(architect|engineer|construction_company|surveyor)$"'] },
  tourism: { label: 'Tourism', osm: ['tourism~"^(attraction|museum|gallery|theme_park|camp_site|caravan_site|zoo|aquarium|guest_house|hostel)$"', 'shop~"^(travel_agency|souvenir)$"', 'office~"^(travel_agent|guide|tourism)$"', 'leisure~"^(resort|water_park|horse_riding)$"'] },
  fashion: { label: 'Fashion', osm: ['shop~"^(clothes|shoes|boutique|fashion|fashion_accessories|bag|jewelry|tailor|fabric|watches|sewing|cosmetics|perfumery|leather)$"', 'craft~"^(tailor|dressmaker|shoemaker|jeweller|handicraft|sewing|weaver|embroiderer)$"'] },
} as const
export type LeadGroup = keyof typeof LEAD_GROUPS

// Names that mark an event venue when the map gives no category
const VENUE_NAME = /(function|banquet|reception|convention|wedding|party) ?(hall|room|venue|center|centre|place)|events? ?(place|venue|hall|center|centre|garden|pavilion)|garden ?(venue|events?)/i

/** Suggested Google Maps searches, by industry. */
export const GOOGLE_MAPS_SUGGESTIONS: { industry: string; terms: string[] }[] = [
  { industry: 'Agriculture', terms: ['farm', 'agricultural supply', 'plant nursery', 'poultry farm', 'coffee farm', 'farmers cooperative'] },
  { industry: 'Event venues', terms: ['events place', 'function hall', 'wedding venue', 'garden events venue', 'banquet hall', 'conference venue'] },
  { industry: 'Event services', terms: ['event planner', 'wedding planner', 'catering', 'photographer', 'florist', 'lights and sounds rental'] },
  { industry: 'Construction', terms: ['construction company', 'hardware store', 'contractor', 'architect', 'construction supply', 'welding shop'] },
  { industry: 'Tourism', terms: ['tour operator', 'travel agency', 'resort', 'tourist attraction', 'souvenir shop', 'homestay'] },
  { industry: 'Fashion', terms: ['clothing store', 'boutique', 'tailor', 'dress shop', 'ukay ukay', 'shoe store'] },
  { industry: 'Food', terms: ['cafe', 'restaurant', 'bakery', 'food stall'] },
  { industry: 'Services', terms: ['salon', 'spa', 'laundry shop', 'printing shop', 'auto repair'] },
]

const USER_AGENT = 'AmiananLeads/1.0'
// Public Overpass servers are often at capacity, so try the main one, then a mirror, with a pause between
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass-api.de/api/interpreter']

async function overpass(query: string): Promise<OsmElement[]> {
  let busy = false
  for (const [i, url] of OVERPASS.entries()) {
    if (i) await new Promise(r => setTimeout(r, 2000 * i))
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'User-Agent': USER_AGENT, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
        cache: 'no-store',
        signal: AbortSignal.timeout(75_000),
      })
      if (res.ok) return ((await res.json()) as { elements?: OsmElement[] }).elements ?? []
      busy ||= [429, 502, 503, 504].includes(res.status)
    } catch {
      busy = true
    }
  }
  throw new Error(busy ? 'OpenStreetMap is busy right now. Try again in a minute.' : 'OpenStreetMap search failed.')
}

// Big chains and franchises already have websites through head office
const CHAIN = /\b(jollibee|mcdonald'?s|chowking|greenwich|mang inasal|kfc|7-?eleven|ministop|family ?mart|alfamart|uncle john'?s|mercury drug|watsons|the generics pharmacy|starbucks|bdo|bpi|metrobank|landbank|pnb|security bank|cebuana|m ?lhuillier|palawan express|shell|petron|caltex|seaoil|phoenix|sm |robinsons|puregold|savemore|national book store|pizza hut|shakey'?s|army navy|bonchon|potato corner|dunkin|red ribbon|goldilocks|max'?s|yellow cab|angel'?s burger|minute burger|siomai house)\b/i

/** 0 to 100: higher means a better prospect for a first website or digital tool. */
export function scoreLead(l: Pick<LeadInput, 'has_website' | 'phone' | 'email' | 'facebook' | 'address' | 'rating' | 'reviews_count'>): number {
  if (l.has_website) return 5
  let s = 30
  if (l.phone) s += 20
  if (l.email) s += 15
  if (l.facebook) s += 10 // active online, but only on social media
  if (l.address) s += 5
  const reviews = l.reviews_count ?? 0
  if (reviews >= 100) s += 25
  else if (reviews >= 30) s += 18
  else if (reviews >= 10) s += 10
  else if (reviews >= 1) s += 4
  if ((l.rating ?? 0) >= 4.3) s += 10
  return Math.min(100, s)
}

const clean = (v: unknown, max = 300): string | null => {
  if (typeof v !== 'string') return null
  const s = v.trim()
  return s ? s.slice(0, max) : null
}

// A business email, kept only when it looks like one
const cleanEmail = (v: unknown): string | null => {
  const s = clean(v, 254)?.split(/[;,\s]+/)[0]?.replace(/^mailto:/i, '').toLowerCase()
  return s && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(s) ? s : null
}

// OpenStreetMap category names that read oddly on their own
const CATEGORY_NAMES: Record<string, string> = { trade: 'Building supply', doityourself: 'Hardware', agrarian: 'Agricultural supply', farmyard: 'Farm', fast_food: 'Fast food' }
const humanize = (v: string | undefined) => (v ? CATEGORY_NAMES[v] ?? v.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()) : null)

// ---------------------------------------------------------------------------
// OpenStreetMap
// ---------------------------------------------------------------------------

type Area = { label: string; selector: string }

/** Find the area with Nominatim. Cities and towns become an Overpass area; a point becomes a 4 km radius. */
export async function findArea(query: string): Promise<Area> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=ph&limit=1&q=${encodeURIComponent(query)}`
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'en' }, cache: 'no-store' })
  if (!res.ok) throw new Error('Could not look up that area. Try again in a minute.')
  const [hit] = (await res.json()) as { osm_type: string; osm_id: number; lat: string; lon: string; name?: string; display_name: string }[]
  if (!hit) throw new Error(`No place called "${query}" was found in the Philippines.`)
  const label = hit.name || hit.display_name.split(',')[0]
  if (hit.osm_type === 'relation') return { label, selector: `area(${3600000000 + hit.osm_id})->.a;` }
  if (hit.osm_type === 'way') return { label, selector: `area(${2400000000 + hit.osm_id})->.a;` }
  return { label, selector: `nwr(around:4000,${Number(hit.lat)},${Number(hit.lon)})->.a;` }
}

type OsmElement = { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }

export async function searchOpenStreetMap(areaQuery: string, groups: LeadGroup[]): Promise<{ area: string; leads: LeadInput[]; found: number }> {
  const area = await findArea(areaQuery)
  const inArea = area.selector.startsWith('area(') ? '(area.a)' : '.a'
  const filters = groups.flatMap(g => LEAD_GROUPS[g].osm).map(f => `nwr${inArea}["name"][${f}];`).join('')
  const query = `[out:json][timeout:60];${area.selector}(${filters});out tags center;`
  const elements = await overpass(query)

  const leads: LeadInput[] = []
  for (const el of elements) {
    const t = el.tags ?? {}
    const name = clean(t.name, 200)
    if (!name || t.brand || t['brand:wikidata'] || CHAIN.test(` ${name} `)) continue
    const website = clean(t.website || t['contact:website'] || t.url)
    const facebook = clean(t['contact:facebook'] || t.facebook)
    const email = cleanEmail(t.email || t['contact:email'])
    const phone = clean(t.phone || t['contact:phone'] || t['contact:mobile'] || t.mobile, 80)
    const street = [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' ')
    const address = clean([street, t['addr:suburb'] || t['addr:village'], t['addr:city']].filter(Boolean).join(', '))
    const lat = el.lat ?? el.center?.lat ?? null
    const lon = el.lon ?? el.center?.lon ?? null
    const lead = {
      source: 'osm' as const,
      source_id: `osm:${el.type}/${el.id}`,
      name,
      category: humanize(t.shop || t.amenity || t.craft || t.office || t.tourism || t.healthcare || t.leisure || t.landuse || t.place) ?? (VENUE_NAME.test(name) ? 'Event venue' : null),
      address,
      area: area.label,
      phone,
      email,
      facebook,
      website,
      has_website: Boolean(website),
      maps_url: `https://www.openstreetmap.org/${el.type}/${el.id}`,
      latitude: lat,
      longitude: lon,
      rating: null,
      reviews_count: null,
      earliest_review_at: null,
    }
    leads.push({ ...lead, score: scoreLead(lead) })
  }
  return { area: area.label, leads, found: elements.length }
}

// ---------------------------------------------------------------------------
// Google Maps through Apify
// ---------------------------------------------------------------------------

export const APIFY_MAX_PLACES = 200
export const APIFY_COST_PER_PLACE = 0.005 // place + "without website" filter, Apify free tier (US$)

/** Skipping older businesses reads each place's recent Google reviews, which costs more. */
export const AGE_CHECK = {
  years: 4,
  maxReviews: 60, // reviews read per place at most; busier places are kept, since their age can't be told
  costPerPlace: 0.002, // place detail page
  costPerReview: 0.0005,
}

type ApifyPlace = {
  title?: string
  placeId?: string
  categoryName?: string
  address?: string
  city?: string
  phone?: string
  website?: string
  url?: string
  totalScore?: number
  reviewsCount?: number
  permanentlyClosed?: boolean
  temporarilyClosed?: boolean
  location?: { lat?: number; lng?: number }
  reviews?: { publishedAtDate?: string }[]
}

export function apifyConfigured() {
  return Boolean(process.env.APIFY_TOKEN)
}

/**
 * How old a place looks from its Google reviews, read only for the last AGE_CHECK.years.
 * If Google counts clearly more reviews than were posted in that window, some are older,
 * so the business has been around longer. A small gap is allowed for reviews Google hides.
 */
function reviewAge(p: ApifyPlace): { older: boolean; earliest: string | null } {
  const recent = (p.reviews ?? []).map(r => Date.parse(r.publishedAtDate ?? '')).filter(Number.isFinite)
  const total = p.reviewsCount ?? 0
  if (recent.length >= AGE_CHECK.maxReviews) return { older: false, earliest: null } // too busy to tell
  const older = total - recent.length > Math.max(2, Math.ceil(total * 0.1))
  const earliest = !older && recent.length ? new Date(Math.min(...recent)).toISOString() : null
  return { older, earliest }
}

export async function searchGoogleMaps(searchTerm: string, location: string, maxPlaces: number, skipOlder = false): Promise<{ area: string; leads: LeadInput[]; found: number; skippedOlder: number }> {
  const token = process.env.APIFY_TOKEN
  if (!token) throw new Error('Add APIFY_TOKEN in Vercel to search Google Maps.')
  const max = Math.max(1, Math.min(APIFY_MAX_PLACES, Math.round(maxPlaces)))
  const res = await fetch('https://api.apify.com/v2/acts/compass~crawler-google-places/run-sync-get-dataset-items?timeout=270&format=json&clean=true', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      searchStringsArray: [searchTerm],
      locationQuery: `${location}, Philippines`,
      maxCrawledPlacesPerSearch: max,
      language: 'en',
      website: 'withoutWebsite',
      scrapePlaceDetailPage: false,
      scrapeContacts: false,
      maxImages: 0,
      scrapeReviewsPersonalData: false,
      ...(skipOlder
        ? { maxReviews: AGE_CHECK.maxReviews, reviewsStartDate: `${AGE_CHECK.years} years`, reviewsSort: 'newest', reviewsOrigin: 'google' }
        : { maxReviews: 0 }),
    }),
    cache: 'no-store',
  })
  if (res.status === 402) throw new Error('Your Apify credit for this month is used up.')
  if (res.status === 401 || res.status === 403) throw new Error('Apify rejected the token. Check APIFY_TOKEN in Vercel.')
  if (res.status === 408) throw new Error('The Google Maps search took too long. Try fewer places.')
  if (!res.ok) throw new Error(`Google Maps search failed (Apify ${res.status}).`)
  const places = (await res.json()) as ApifyPlace[]

  const leads: LeadInput[] = []
  let skippedOlder = 0
  for (const p of places) {
    const name = clean(p.title, 200)
    if (!name || !p.placeId || p.permanentlyClosed || CHAIN.test(` ${name} `)) continue
    const age = skipOlder ? reviewAge(p) : { older: false, earliest: null }
    if (age.older) { skippedOlder++; continue }
    const website = clean(p.website)
    const lead = {
      source: 'google_maps' as const,
      source_id: `gmaps:${p.placeId}`,
      name,
      category: clean(p.categoryName, 120),
      address: clean(p.address),
      area: location,
      phone: clean(p.phone, 80),
      email: null, // Google Maps listings do not show an email
      facebook: website && /facebook\.com/i.test(website) ? website : null,
      website: website && !/facebook\.com|instagram\.com/i.test(website) ? website : null,
      has_website: Boolean(website && !/facebook\.com|instagram\.com/i.test(website)),
      maps_url: clean(p.url, 500),
      latitude: p.location?.lat ?? null,
      longitude: p.location?.lng ?? null,
      rating: typeof p.totalScore === 'number' ? Math.round(p.totalScore * 10) / 10 : null,
      reviews_count: typeof p.reviewsCount === 'number' ? p.reviewsCount : null,
      earliest_review_at: age.earliest,
    }
    leads.push({ ...lead, score: scoreLead(lead) })
  }
  return { area: location, leads, found: places.length, skippedOlder }
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

export function toCsv(rows: Record<string, unknown>[], columns: string[]): string {
  const cell = (v: unknown) => {
    if (v === null || v === undefined) return ''
    let s = String(v)
    // Stop spreadsheets running cell text as a formula (phone numbers such as +63 are fine)
    if (/^[=+\-@]/.test(s) && !/^\+?[\d\s()-]+$/.test(s)) s = `'${s}`
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [columns.join(','), ...rows.map(r => columns.map(c => cell(r[c])).join(','))].join('\n')
}
