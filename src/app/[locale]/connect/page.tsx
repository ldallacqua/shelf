import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { Suspense } from 'react'

import { Connect, ConnectGhosts } from '@/features/owner/connect'
import { Page } from '@/features/shell/page'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('SteamConnect')
  // Only ever reached from Steam, with a code: not a page to find.
  return { title: t('title'), robots: { index: false, follow: false } }
}

/** Where Save State for Steam sends someone to connect it to their account (ADR 013). */
export default async function ConnectPage() {
  const t = await getTranslations('SteamConnect')
  return (
    <Page className="pb-16">
      <h1 className="pt-10 title text-3xl text-balance sm:pt-14 sm:text-5xl">{t('title')}</h1>
      {/* The code is in the address. */}
      <Suspense fallback={<ConnectGhosts />}>
        <Connect />
      </Suspense>
    </Page>
  )
}
