'use client'

import { useSyncExternalStore } from 'react'

import { holdsPrivate, useAccount } from './account'

/**
 * The games of my own made private, or public again, in this visit. The router keeps the pages one
 * has left as they stood, and a public shelf's page of a game was built from the public file,
 * before it was private: Back would show it whole to an account that hides those from itself
 * (spec 11.1). Its page asks here.
 */
const changed = new Map<string, boolean>()
const listeners = new Set<() => void>()

/** This game of my own was just made private, or no longer is. */
export const setPrivateNow = (slug: string, isPrivate: boolean): void => {
  changed.set(slug, isPrivate)
  if (isPrivate) holdsPrivate()
  listeners.forEach((listener) => listener())
}

/** Whether this visit made this game private. */
export const isPrivateNow = (slug: string): boolean => changed.get(slug) === true

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * Whether this game is hidden from the account looking at it, on its own shelf only. Nothing for
 * a game this visit left as it was: its page is then right as the server made it.
 */
export const useHiddenNow = (handle: string, slug: string): boolean | undefined => {
  const account = useAccount()
  const isPrivate = useSyncExternalStore(
    subscribe,
    () => changed.get(slug),
    () => undefined,
  )
  return (
    isPrivate &&
    account.status === 'signed-in' &&
    account.handle === handle &&
    Boolean(account.hidePrivate)
  )
}
