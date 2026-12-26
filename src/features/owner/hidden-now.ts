'use client'

import { useSyncExternalStore } from 'react'

import { useAccount } from './account'

/**
 * The games made private in this visit, while their account hides those from itself (spec 11.1).
 * The router keeps the pages one has left as they stood, and a public shelf's page of a game was
 * built from the public file, before it was private: Back would show it whole. Its page asks here.
 */
const slugs = new Set<string>()
const listeners = new Set<() => void>()

const changed = () => {
  for (const listener of [...listeners]) listener()
}

/** This game of my own was just made private. */
export const madePrivate = (slug: string): void => {
  slugs.add(slug)
  changed()
}

/** It no longer is. */
export const madePublic = (slug: string): void => {
  if (slugs.delete(slug)) changed()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Whether this game is hidden from the account looking at it, on its own shelf only. */
export const useHiddenNow = (handle: string, slug: string): boolean => {
  const account = useAccount()
  const isPrivate = useSyncExternalStore(
    subscribe,
    () => slugs.has(slug),
    () => false,
  )
  return (
    isPrivate &&
    account.status === 'signed-in' &&
    account.handle === handle &&
    account.hidePrivate === true
  )
}
