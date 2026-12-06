import { Analytics } from '@/components/site/Analytics'
import { MetaPixel } from '@/components/site/MetaPixel'
import { Header } from '@/components/site/Header'
import { Footer } from '@/components/site/Footer'
import { AnnouncementBarServer } from '@/components/site/AnnouncementBarServer'

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col min-h-screen">
      <AnnouncementBarServer />
      <Header />
      <main className="flex-1">{children}</main>
      <Footer />
      <Analytics />
      <MetaPixel />
    </div>
  )
}
