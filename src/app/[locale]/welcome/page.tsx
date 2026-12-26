import type { Metadata } from 'next'
import { NextIntlClientProvider } from 'next-intl'
import { getLocale, getMessages } from 'next-intl/server'

import { WelcomeInApp } from '@/features/desktop/welcome'
import { Page } from '@/features/shell/page'
import en from '@messages/app/en.json'
import ptBR from '@messages/app/pt-BR.json'

const appWords = async () => ((await getLocale()) === 'pt-BR' ? ptBR : en)

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: (await appWords()).Welcome.metaTitle,
    robots: { index: false, follow: false },
  }
}

/**
 * Where Save State for Windows opens for someone not signed in (spec 7.7). Its words are the app's
 * (ADR 007, decision 4), so this page alone sends them, and only the ones it draws.
 */
export default async function WelcomeRoute() {
  const { Landing, Account } = await getMessages()
  const { Welcome } = await appWords()
  return (
    <NextIntlClientProvider
      messages={{
        Landing: { create: Landing.create },
        Account: { signIn: Account.signIn },
        Welcome,
      }}
    >
      <Page className="pb-12">
        <WelcomeInApp />
      </Page>
    </NextIntlClientProvider>
  )
}
