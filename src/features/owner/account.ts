'use client'

import { useSyncExternalStore } from 'react'

import { inDesktopApp } from '@/features/desktop/tauri'

import { hideWaits } from './hide-waits'

/**
 * Who is signed in (architecture, section 9; ADR 004). Pages are built ahead
 * for everyone, so they never ask the server who is reading; the browser
 * asks, once, and only when the hint cookie set at sign-in is there. Edit
 * controls wait for the answer, and appear only on the account's own shelf:
 * a visitor is never shown one, not even for a moment.
 */

export type SignedIn = {
  status: 'signed-in'
  /** The handle in its shelf's address, `/u/{handle}`. */
  handle: string
  name: string
  image?: string
  shelfPublic: boolean
  /** Whether its private games are hidden from it too (spec 11.1): its own files then have none. */
  hidePrivate?: boolean
  /** When it last asked to hide everywhere at once ("Hide now"), in milliseconds; absent if never. */
  hiddenAt?: number
  /** Whether any of its games is private or adult: what "Hide now" would hide; unknown until said. */
  holds?: { private: boolean; adult: boolean }
  /**
   * Hidden here, and not yet by the server, which still answers with its private games: what reads
   * them from there waits, as while checking. Only ever said by this browser.
   */
  hiding?: boolean
  /** The last try to tell the server so did not reach it. */
  hideFailed?: boolean
  /** How many of its games wait for a status (spec 4.5), for the header's count; unknown until said. */
  waiting?: number
}

export type AccountState =
  | { status: 'visitor' }
  /** The hint is there; the answer is on its way. */
  | { status: 'checking' }
  | SignedIn

const HINT = 'shelf_signed_in'
const VISITOR: AccountState = { status: 'visitor' }
const CHECKING: AccountState = { status: 'checking' }

let state: AccountState | undefined
let asking: Promise<void> | undefined
/** How many times this visit changed whether private games are hidden (`useOwnView`). */
let ownView = 0
const listeners = new Set<() => void>()

const set = (next: AccountState) => {
  state = next
  // Nobody after all: the header stops holding an account's place (`hinted:`).
  if (next.status === 'visitor') delete document.documentElement.dataset.hinted
  for (const listener of listeners) listener()
}

const hinted = (): boolean => document.cookie.split(/;\s*/).includes(`${HINT}=1`)

type Answer =
  ({ signedIn: true } & Omit<SignedIn, 'status' | 'hiding' | 'hideFailed'>) | { signedIn: false }

const ask = () => {
  asking ??= fetch('/api/v1/me', { cache: 'no-store' })
    .then((response): Promise<Answer> | Answer =>
      response.ok ? (response.json() as Promise<Answer>) : { signedIn: false },
    )
    .then((answer: Answer) => set(answer.signedIn ? signedIn(answer) : VISITOR))
    .catch(() => set(VISITOR))
  return asking
}

/** As the server says, unless it was hidden here since and the server has yet to hear it. */
const signedIn = (account: Omit<SignedIn, 'status'>): SignedIn => {
  const hiding = hideWaits() === account.handle
  return {
    ...account,
    status: 'signed-in',
    hidePrivate: hiding || account.hidePrivate,
    hiding,
  }
}

const current = (): AccountState => {
  if (!state) {
    state = hinted() ? CHECKING : VISITOR
    if (state === CHECKING) void ask()
  }
  return state
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * A visitor while the page is drawn on the server and until the browser knows better. A page only
 * for an account asks with `checking`: built ahead as its ghosts, it tells nobody signed in to sign in.
 */
export const useAccount = (ahead: 'visitor' | 'checking' = 'visitor'): AccountState =>
  useSyncExternalStore(subscribe, current, () => (ahead === 'checking' ? CHECKING : VISITOR))

/**
 * The same, for a page that asks the server for one's own games: still checking while "Hide now"
 * has not reached the server, which would answer with what was just hidden.
 */
export const useOwnGames = (): AccountState => {
  const account = useAccount('checking')
  return account.status === 'signed-in' && account.hiding ? CHECKING : account
}

/** Whether the shelf with this handle is the signed-in account's own: where edit controls go. */
export const useIsMine = (handle: string | undefined): boolean => {
  const account = useAccount()
  return account.status === 'signed-in' && handle !== undefined && account.handle === handle
}

/** The signed-in account, for code outside React. */
export const signedInAccount = (): SignedIn | undefined => {
  const now = current()
  return now.status === 'signed-in' ? now : undefined
}

/**
 * After the account page saved a change: the new name, handle, visibility or view of its private
 * games, everywhere at once.
 */
export const accountChanged = (next: Omit<SignedIn, 'status'>) => {
  const before = state?.status === 'signed-in' ? state : undefined
  const after = signedIn({ waiting: before?.waiting, holds: before?.holds, ...next })
  if (before && Boolean(before.hidePrivate) !== Boolean(after.hidePrivate)) ownView += 1
  set(after)
}

/**
 * A key for what is drawn from one's own library: another once this visit changes whether private
 * games are hidden. The router keeps the pages one has left as they stood; with this as its key,
 * such a page starts again rather than show a game that is now hidden while it reads the new file.
 */
export const useOwnView = (): number =>
  useSyncExternalStore(
    subscribe,
    () => ownView,
    () => 0,
  )

/**
 * After games were placed, or the library changed under them: how many wait now, for the
 * header's count. The library and the page for placing say so as they learn it.
 */
export const waitingChanged = (waiting: number) => {
  if (state?.status === 'signed-in' && state.waiting !== waiting) set({ ...state, waiting })
}

/** One of its games was just made private: from now on there is something to hide. */
export const holdsPrivate = () => {
  if (state?.status === 'signed-in' && state.holds && !state.holds.private)
    set({ ...state, holds: { ...state.holds, private: true } })
}

/** After signing out, or deleting the account: a visitor again, at once. */
export const forgetAccount = () => {
  asking = undefined
  set(VISITOR)
}

/**
 * Opens a page of the site as a whole new page, after signing in, up or out
 * of everywhere: every part of it, the header included, asks afresh who is
 * here. A move within the site would keep what the old page knew.
 */
export const openAfresh = (path: string) => window.location.assign(path)

/**
 * Where signing out leads: the same page, as a visitor sees it, or in Save State for Windows its
 * welcome (spec 7.7), as a signed-out start of the app shows.
 */
export const afterSignOut = (router: {
  refresh: () => void
  replace: (href: '/welcome') => void
}) => {
  if (inDesktopApp()) router.replace('/welcome')
  else router.refresh()
}

/** Ends the session. False when the server could not be reached. */
export const signOut = async (): Promise<boolean> => {
  try {
    const response = await fetch('/api/auth/sign-out', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    })
    if (response.ok) forgetAccount()
    return response.ok
  } catch {
    return false
  }
}
