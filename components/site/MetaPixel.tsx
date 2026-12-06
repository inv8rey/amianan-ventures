'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'

const PIXEL_ID = '2673783459753476'
// Sign-in, password reset, and draft pages can carry private addresses, so they are never tracked
const PRIVATE = ['/preview', '/contribute', '/contributions']

type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void
  queue: unknown[]
  push: unknown
  loaded: boolean
  version: string
  disablePushState?: boolean
  allowDuplicatePageViews?: boolean
}

function loadPixel(): Fbq {
  const w = window as unknown as { fbq?: Fbq; _fbq?: Fbq }
  if (w.fbq) return w.fbq
  const fbq = function (...args: unknown[]) {
    if (fbq.callMethod) fbq.callMethod(...args)
    else fbq.queue.push(args)
  } as Fbq
  fbq.push = fbq
  fbq.loaded = true
  fbq.version = '2.0'
  fbq.queue = []
  // Page views are sent from here, so the pixel does not also count route changes itself
  fbq.disablePushState = true
  // Without this the pixel ignores every PageView after the first
  fbq.allowDuplicatePageViews = true
  w.fbq = fbq
  w._fbq ??= fbq
  const script = document.createElement('script')
  script.async = true
  script.src = 'https://connect.facebook.net/en_US/fbevents.js'
  document.head.appendChild(script)
  fbq('init', PIXEL_ID)
  return fbq
}

/** Meta Pixel for public pages on the live site only. */
export function MetaPixel() {
  const pathname = usePathname()

  useEffect(() => {
    if (location.hostname !== 'news.amiananventures.org') return
    if (PRIVATE.some(p => pathname === p || pathname.startsWith(`${p}/`))) return
    loadPixel()('track', 'PageView')
  }, [pathname])

  return (
    <noscript>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img height="1" width="1" alt="" style={{ display: 'none' }} src={`https://www.facebook.com/tr?id=${PIXEL_ID}&ev=PageView&noscript=1`} />
    </noscript>
  )
}
