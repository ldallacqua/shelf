'use client'

import { useState, type ReactNode } from 'react'

import { useHiddenNow } from '@/features/owner/hidden-now'

import { GameHidden } from './game-hidden'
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
  // Once hidden, the tab said so: shown again, it takes the game's name back.
  const [wasHidden, setWasHidden] = useState(hidden)
  if (hidden && !wasHidden) setWasHidden(true)
  usePageTitle(wasHidden && !hidden ? title : undefined)
  return hidden ? <GameHidden /> : children
}
