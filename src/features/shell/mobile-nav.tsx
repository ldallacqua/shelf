'use client'

import { MenuIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Suspense } from 'react'

import { LanguageSwitch } from '@/features/language/language-switch'
import { useAccount } from '@/features/owner/account'
import { ThemeChoices } from '@/features/theme/theme-switch'
import { Link, usePathname } from '@/i18n/navigation'
import { Button } from '@/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/ui/dropdown-menu'
import { Tip } from '@/ui/tooltip'

import { isCurrent, navItems, ownItems, placingItem } from './nav'
import { useNavHandle, useOwnHandle, useOwnWaiting } from './nav-handle'
import { WaitingCount } from './waiting-count'

type MenuProps = { handle?: string; pathname?: string; className?: string }

function Menu({ handle, pathname, className }: MenuProps) {
  const t = useTranslations('Shell')
  const account = useTranslations('Account')
  const theme = useTranslations('Theme')
  // Signed in, the account menu beside this one has the way out; a visitor's ways in are here.
  const visitor = useAccount().status === 'visitor'
  const waiting = useOwnWaiting(handle)

  return (
    <DropdownMenu>
      <Tip label={t('menu')} side="bottom">
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={t('menu')} className={className}>
            <MenuIcon aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
      </Tip>
      <DropdownMenuContent align="end" className="min-w-48">
        {handle
          ? navItems.map((item) => (
              <DropdownMenuItem key={item.label} asChild>
                <Link
                  href={item.href(handle)}
                  aria-current={isCurrent(item, pathname) ? 'page' : undefined}
                >
                  {t(item.label)}
                </Link>
              </DropdownMenuItem>
            ))
          : null}
        {waiting === undefined
          ? null
          : ownItems.map((item) => (
              <DropdownMenuItem key={item.label} asChild>
                <Link
                  href={item.href}
                  aria-current={isCurrent(item, pathname) ? 'page' : undefined}
                >
                  {t(item.label)}
                  {item === placingItem ? <WaitingCount count={waiting} /> : null}
                </Link>
              </DropdownMenuItem>
            ))}
        {visitor ? (
          <>
            {handle ? <DropdownMenuSeparator /> : null}
            <DropdownMenuItem asChild>
              <Link href="/sign-up">{account('createShelf')}</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/sign-in">{account('signIn')}</Link>
            </DropdownMenuItem>
          </>
        ) : null}
        {/* Last, the settings the header's row has no room for on a phone. */}
        {handle || waiting !== undefined || visitor ? <DropdownMenuSeparator /> : null}
        <DropdownMenuLabel>{theme('label')}</DropdownMenuLabel>
        <ThemeChoices />
        <DropdownMenuSeparator />
        <LanguageSwitch menu />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function MenuForPage({ className }: { className?: string }) {
  return <Menu handle={useNavHandle()} pathname={usePathname()} className={className} />
}

function MenuForAccount({ className }: { className?: string }) {
  return <Menu handle={useOwnHandle()} className={className} />
}

/**
 * On a phone the main links fold into one menu button, with a visitor's
 * ways in, the theme and the other language. Until the address is known, the menu shows
 * one's own shelf, with no link marked as current.
 */
export function MobileNav({ className }: { className?: string }) {
  return (
    <Suspense fallback={<MenuForAccount className={className} />}>
      <MenuForPage className={className} />
    </Suspense>
  )
}
