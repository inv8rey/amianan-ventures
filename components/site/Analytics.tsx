import Script from 'next/script'
import { GoogleAnalytics } from '@next/third-parties/google'
import { PostHogTracker } from './PostHogTracker'

/**
 * Visitor analytics for public pages only. It lives in the public site layout, so the
 * admin area's private address is never sent to an analytics service.
 *
 * PostHog is used once NEXT_PUBLIC_POSTHOG_KEY is set. Until then the previous tool keeps
 * running (Umami, or Google Analytics), so there is never a gap in visitor numbers.
 */
export function Analytics() {
  const posthogKey = process.env.NEXT_PUBLIC_POSTHOG_KEY
  if (posthogKey) {
    const region = process.env.NEXT_PUBLIC_POSTHOG_REGION === 'eu' ? 'eu' : 'us'
    return <PostHogTracker token={posthogKey} region={region} />
  }
  const umamiId = process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID
  if (umamiId) {
    return (
      <Script
        src="https://cloud.umami.is/script.js"
        strategy="afterInteractive"
        data-website-id={umamiId}
        data-domains="news.amiananventures.org,amiananventures.org"
        data-exclude-search="true"
        data-exclude-hash="true"
      />
    )
  }
  return process.env.NEXT_PUBLIC_GA_ID ? <GoogleAnalytics gaId={process.env.NEXT_PUBLIC_GA_ID} /> : null
}
