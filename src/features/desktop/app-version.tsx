'use client'

import { AppWindowIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { AppWords } from './app-words'
import { desktop } from './bridge'

function Words({ version }: { version: string }) {
  return useTranslations('AppSettings')('menuVersion', { version })
}

/** Which Shelf for Windows is installed, as the account's menu says it, on its last line. */
export function AppVersion({ version }: { version: string }) {
  return (
    <AppWords>
      <AppWindowIcon aria-hidden="true" />
      <Words version={version} />
    </AppWords>
  )
}

/** The same, with what the app says its version is. Every version of the app answers this. */
export const appVersion = async () => <AppVersion version={(await desktop.info()).version} />
