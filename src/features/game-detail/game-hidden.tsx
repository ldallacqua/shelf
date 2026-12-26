'use client'

import { useTranslations } from 'next-intl'

import { useShelf } from '@/features/library/shelf'
import { libraryHref } from '@/features/library/shelf-address'
import { EmptyLedge } from '@/features/shell/empty-ledge'
import { Page } from '@/features/shell/page'
import { Link } from '@/i18n/navigation'
import { Button } from '@/ui/button'

import { usePageTitle } from './use-page-title'

/**
 * The address of a private game whose account hides those from itself (spec 11.1): only that
 * account is told so. It names no game, since someone else may be looking at the screen, and
 * offers no way to show it here: that would show every private game, on every device.
 */
export function GameHidden() {
  const t = useTranslations('Game')
  const library = useTranslations('Library')
  const { handle } = useShelf()
  usePageTitle(t('hiddenTitle'))

  return (
    <Page>
      <h1 className="pt-10 title text-3xl sm:pt-14 sm:text-5xl">{library('title')}</h1>
      <EmptyLedge
        label={library('title')}
        title={t('hidden')}
        body={t('hiddenBody')}
        count={null}
        action={
          <div className="flex flex-wrap justify-center gap-3">
            <Button variant="primary" asChild>
              <Link href={libraryHref(handle)}>{t('notFoundAction')}</Link>
            </Button>
            <Button variant="secondary" asChild>
              <Link href={{ pathname: '/settings/privacy', hash: 'private-games' }}>
                {t('hiddenSettings')}
              </Link>
            </Button>
          </div>
        }
      />
    </Page>
  )
}
