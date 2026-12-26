'use client'

import { AppWindowIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { Link } from '@/i18n/navigation'
import type { DropdownMenuItem, DropdownMenuSeparator } from '@/ui/dropdown-menu'

import { AppWords } from './app-words'
import { desktop } from './bridge'

/**
 * The menu's own parts, handed over by the menu that draws the line. Imported here, they split a file
 * every page shares and put over 1 KB on each.
 */
export type MenuParts = { Item: typeof DropdownMenuItem; Separator: typeof DropdownMenuSeparator }

function Words({ version }: { version: string }) {
  return useTranslations('AppSettings')('menuVersion', { version })
}

/**
 * Which Shelf for Windows is installed: the account's menu's last line, so that coming late it moves
 * nothing above it, and the way to its updates. A link, as a menu's arrow keys pass over plain text.
 */
export function AppVersion({ version, Item, Separator }: MenuParts & { version: string }) {
  return (
    <AppWords>
      <Separator />
      <Item asChild className="text-muted tabular-nums data-[highlighted]:text-text">
        <Link href="/settings/app">
          <AppWindowIcon aria-hidden="true" />
          <Words version={version} />
        </Link>
      </Item>
    </AppWords>
  )
}

/** The same, with what the app says its version is. Every version of the app answers this. */
export const appVersion = async (parts: MenuParts) => (
  <AppVersion {...parts} version={(await desktop.info()).version} />
)
