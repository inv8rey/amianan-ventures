import Script from 'next/script'
import { GoogleAnalytics } from '@next/third-parties/google'

/**
 * Visitor analytics for public pages only. It lives in the public site layout, so the
 * admin area's private address is never sent to the analytics service.
 *
 * Umami (cookie-free) is used once NEXT_PUBLIC_UMAMI_WEBSITE_ID is set. Until then
 * Google Analytics keeps running, so there is never a gap in visitor numbers.
 */
export function Analytics() {
  const umamiId = process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID
  if (umamiId) {
    return (
      <Script
        src="https://cloud.umami.is/script.js"
        strategy="afterInteractive"
        data-website-id={umamiId}
        data-domains="news.amiananventures.org,amiananventures.org"
        // Leave query strings and #fragments out: they can carry search text or sign-in tokens.
        data-exclude-search="true"
        data-exclude-hash="true"
      />
    )
  }
  return process.env.NEXT_PUBLIC_GA_ID ? <GoogleAnalytics gaId={process.env.NEXT_PUBLIC_GA_ID} /> : null
}
