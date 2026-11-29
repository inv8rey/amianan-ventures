'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import type { CaptureResult } from 'posthog-js'

const HOSTNAME = 'news.amiananventures.org'

// True only while a public page is showing. The admin area and sign-in pages do not render
// this component, and anything PostHog tries to send from them is dropped.
let onPublicPage = false
let client: Promise<typeof import('posthog-js').default> | null = null

/** Keep search text and sign-in tokens (query strings, #fragments) out of recorded addresses. */
function scrub(event: CaptureResult | null) {
  if (!event || !onPublicPage) return null
  for (const bag of [event.properties, event.$set, event.$set_once]) {
    if (!bag) continue
    for (const [key, value] of Object.entries(bag)) {
      if (typeof value === 'string' && /(url|referrer)$/i.test(key)) bag[key] = value.split(/[?#]/)[0]
    }
  }
  return event
}

function load(token: string, region: string) {
  client ??= import('posthog-js').then(({ default: posthog }) => {
    posthog.init(token, {
      api_host: `https://${region}.i.posthog.com`,
      persistence: 'sessionStorage', // no cookies; forgotten when the tab closes
      person_profiles: 'identified_only', // visitors stay anonymous
      autocapture: false,
      capture_pageview: false, // sent below, one per public page
      capture_pageleave: true,
      disable_session_recording: true,
      disable_surveys: true,
      advanced_disable_flags: true,
      disable_external_dependency_loading: true,
      before_send: scrub,
    })
    return posthog
  })
  return client
}

export function PostHogTracker({ token, region }: { token: string; region: string }) {
  const pathname = usePathname()

  useEffect(() => {
    // Local testing and preview links don't count
    if (window.location.hostname !== HOSTNAME) return
    onPublicPage = true
    load(token, region).then((posthog) => posthog.capture('$pageview'))
    return () => { onPublicPage = false }
  }, [pathname, token, region])

  return null
}
