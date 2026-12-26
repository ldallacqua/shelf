'use client'

import { useTranslations } from 'next-intl'
import { useState, type ReactNode } from 'react'

import { useHiddenNow } from '@/features/owner/hidden-now'

import { GameHiddenLater } from './game-hidden-later'
import { usePageTitle } from './use-page-title'

/** A game's page, until its own account makes it private and hides those from itself (spec 11.1). */
export function UnlessHidden({
  handle,
  slug,
  title,
  children,
}: {
  handle: string
  slug: string
  title: string
  children: ReactNode
}) {
  const t = useTranslations('Game')
  const hidden = useHiddenNow(handle, slug)
  // Once hidden, the tab said so: shown again, it takes the game's name back.
  const [wasHidden, setWasHidden] = useState(hidden)
  if (hidden && !wasHidden) setWasHidden(true)
  // Said here too: the router reads the title out before the hidden page's own code may be here.
  usePageTitle(hidden ? t('hiddenTitle') : wasHidden ? title : undefined)
  return hidden ? <GameHiddenLater /> : children
}
