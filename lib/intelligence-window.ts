/**
 * Opportunity findings only count when the source is recent: published within the last
 * two weeks, or (when a feed gives no date) found within the last two weeks.
 * Safe to import from client components.
 */
export const OPPORTUNITY_WINDOW_DAYS = 14
const WINDOW_MS = OPPORTUNITY_WINDOW_DAYS * 24 * 60 * 60 * 1000

/** Start of the window, as an ISO timestamp. */
export const opportunityWindowStart = (now = Date.now()) => new Date(now - WINDOW_MS).toISOString()

/** True when the finding's source date (or discovery date) falls inside the window. */
export function isWithinOpportunityWindow(item: { published_at?: string | null; discovered_at?: string | null }, now = Date.now()) {
  const raw = item.published_at || item.discovered_at
  const t = raw ? Date.parse(raw) : NaN
  return Number.isFinite(t) && now - t <= WINDOW_MS
}

/** A finding shown under Opportunities: tagged by the scan and recent enough. */
export function isRecentOpportunity(item: { tags: string[]; published_at?: string | null; discovered_at?: string | null }, now = Date.now()) {
  return item.tags.includes('opportunity-candidate') && isWithinOpportunityWindow(item, now)
}
