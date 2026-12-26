'use client'

import type { ReactNode } from 'react'

import { useAdult } from '@/features/library/use-preference'
import { useHiddenNow } from '@/features/owner/hidden-now'

import { GameMissing } from './game-missing'
import { usePageTitle } from './use-page-title'

/**
 * A game's page, unless this device hides adult games and it is one (spec 3.13), or its own account
 * makes it private and hides those from itself (spec 11.1): then there is no such game, in the
 * words of any address without one, so nothing on the screen says that something is hidden.
 */
export function UnlessHidden({
  handle,
  slug,
  title,
  adult = false,
  children,
}: {
  handle: string
  slug: string
  title: string
  adult?: boolean
  children: ReactNode
}) {
  const [adultGames] = useAdult()
  const privately = useHiddenNow(handle, slug)
  const hidden = (adult && adultGames === 'hidden') || privately
  // While hidden, the tab said there is no game: shown again, it takes the game's name back.
  usePageTitle(!hidden && (adult || privately === false) ? title : undefined)
  return hidden ? <GameMissing /> : children
}
