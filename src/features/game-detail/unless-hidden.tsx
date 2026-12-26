'use client'

import type { ReactNode } from 'react'

import { useHiddenNow } from '@/features/owner/hidden-now'

import { GameMissing } from './game-missing'
import { usePageTitle } from './use-page-title'

/**
 * A game's page, until its own account makes it private and hides those from itself (spec 11.1):
 * then there is no such game, in the words of any address without one, so nothing on the screen
 * says that something is hidden.
 */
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
  const hidden = useHiddenNow(handle, slug)
  // While hidden, the tab said there is no game: shown again, it takes the game's name back.
  usePageTitle(hidden === false ? title : undefined)
  return hidden ? <GameMissing /> : children
}
