'use client'

import type { ReactNode } from 'react'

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
  const hidden = useHiddenNow(handle, slug)
  // While hidden, the tab said so: shown again, it takes the game's name back.
  usePageTitle(hidden === false ? title : undefined)
  return hidden ? <GameHiddenLater /> : children
}
