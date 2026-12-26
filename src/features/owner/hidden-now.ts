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

/** This game of my own was just made private, or no longer is. */
export const setPrivateNow = (slug: string, isPrivate: boolean): void => {
  if (isPrivate) slugs.add(slug)
  else slugs.delete(slug)
  listeners.forEach((listener) => listener())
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
