import { useTranslations } from 'next-intl'

import type { AddActions } from '@/features/add-game/actions'
import { AddButton } from '@/features/add-game/add-button'
import { InAppHeader } from '@/features/desktop/in-app-header-later'
import { WindowControls } from '@/features/desktop/window-controls'
import { WindowFrame } from '@/features/desktop/window-frame'
import { LanguageSwitch } from '@/features/language/language-switch'
import { AccountMenu } from '@/features/owner/account-menu'
import { HideNowLater } from '@/features/owner/hide-now-later'
import { ThemeSwitch } from '@/features/theme/theme-switch'
import { Link } from '@/i18n/navigation'
import { LogoMark } from '@/ui/logo'

import { HeaderSearch } from './header-search'
import { MobileNav } from './mobile-nav'
import { NavLinks } from './nav-links'

/**
 * The header on every page: the name, the links into the shelf in the
 * address (or one's own), search, theme and language, and the account's
 * menu. Signed in, "Hide now" while there is something to hide, and Add, for
 * one's own shelf. In Shelf for Windows it is
 * also the window's bar, with the window's controls at its right end, and
 * says when a newer version is ready to go in.
 *
 * On a phone the links, the theme and the language fold into the menu, so the
 * name keeps its place from 23rem, signed in with "Hide now" and Add too:
 * below that, the mark stands for it. One rule for everyone, so the first paint is right before
 * the account is known.
 */
export function Header({ add }: { add?: AddActions }) {
  const t = useTranslations('Shell')
  const meta = useTranslations('Meta')

  return (
    // It stays in view while the page scrolls, so theme and language are always in reach.
    <header
      data-title-bar=""
      className="sticky top-0 z-40 border-b border-line/70 bg-wall/85 backdrop-blur-md frameless:pr-34.5"
    >
      <div className="mx-auto flex h-14 w-full max-w-(--page-width) items-stretch gap-2 px-4 sm:px-6 lg:px-10">
        <Link
          href="/"
          aria-label={t('home')}
          className="-ml-1 flex items-center gap-2 self-center rounded-control px-1 py-1 title text-lg"
        >
          <LogoMark />
          <span data-yields="name" className="whitespace-nowrap max-[23rem]:hidden">
            {meta('siteName')}
          </span>
        </Link>

        <nav aria-label={t('mainNav')} className="ml-4 hidden md:block">
          <NavLinks />
        </nav>

        <div className="ml-auto flex items-center gap-0.5">
          <HideNowLater />
          {add ? <AddButton actions={add} /> : null}
          <HeaderSearch />
          <InAppHeader />
          <ThemeSwitch className="max-md:hidden" />
          <LanguageSwitch className="max-md:hidden" />
          <AccountMenu />
          <MobileNav className="md:hidden" />
        </div>
      </div>
      <WindowControls />
      <WindowFrame />
    </header>
  )
}
