'use client'

import { adultPreference, writePreference } from '@/features/library/preferences'
import { forgetHandedOver } from '@/features/library-beside/store'
import { dismissNotice } from '@/features/shell/notices'

import { accountChanged, signedInAccount, type SignedIn } from './account'
import { callApi } from './call-api'
import { lastHidden, rememberHidden, setHideWaits } from './hide-memory'
import { HIDE_WAITS, hideWaits } from './hide-waits'
import { announceChange } from './library-change'

/**
 * "Hide now" (spec 11.1): every private and adult game leaves the screen at once, then the account
 * hears it, and with it every browser and every Steam that is connected to it. Here it holds
 * whatever the server answers: what did not reach it is kept, and told again until it does.
 *
 * Nothing shows again by itself anywhere. The switches in Settings show again, each what it hides.
 */

type Account = Omit<SignedIn, 'status'>

/** How often an open page asks whether it was pressed somewhere else. */
const LOOK_EVERY = 60_000
/** Coming back to the page asks at once, but not again this soon. */
const NOT_BEFORE = 5_000

/** Takes off this screen what the server has no part in: adult games, and any words about a game. */
const clearScreen = () => {
  writePreference(adultPreference, 'hidden')
  dismissNotice()
  forgetHandedOver()
}

let telling: Promise<void> | undefined

const tell = async (): Promise<void> => {
  const answer = await callApi<Account & { version: number }>('PATCH', '/api/v1/me', {
    hideEverywhere: true,
  })
  const account = signedInAccount()
  // Signed out, or shown again in Settings, while this was on its way.
  if (!account || hideWaits() !== account.handle) return
  if (!answer.ok) return accountChanged({ ...account, hideFailed: true })
  const { version, ...next } = answer.value
  rememberHidden(next.hiddenAt)
  setHideWaits(null)
  accountChanged(next)
  announceChange({ version })
}

/** Tells the account, once at a time. */
const tellAccount = (): void => {
  telling ??= tell().finally(() => {
    telling = undefined
  })
}

/** Pressed: hidden here before anything is asked of the server. */
export const hideNow = (account: SignedIn): void => {
  clearScreen()
  setHideWaits(account.handle)
  accountChanged({ ...account, hideFailed: false })
  tellAccount()
}

/**
 * What the account says now. Pressed somewhere since this browser last knew, it hides here too. A
 * browser that knows of no press follows one only while the account still hides its private games:
 * it may be new, long after they were shown again.
 */
const hear = (next: Account, onHide: () => void): void => {
  const pressed = next.hiddenAt ?? 0
  const known = lastHidden()
  const hide = pressed > known && (known > 0 || next.hidePrivate === true)
  rememberHidden(next.hiddenAt)
  const account = signedInAccount()
  if (hide) onHide()
  if (hide) clearScreen()
  // Hidden from the account in Settings elsewhere: here too. Shown again there: from the next visit.
  if (account?.hiding || (next.hidePrivate && !account?.hidePrivate)) {
    forgetHandedOver()
    accountChanged(next)
  }
}

/**
 * Listens for a press made elsewhere, and tells the account of one made here that did not reach it:
 * now, when the connection or the person comes back, and every minute the page is in view.
 * `onHide` is called before anything leaves the screen.
 */
export const follow = (onHide: () => void): (() => void) => {
  let asked = 0
  const look = async () => {
    const account = signedInAccount()
    if (!account || document.visibilityState !== 'visible') return
    if (hideWaits() === account.handle) return tellAccount()
    if (Date.now() - asked < NOT_BEFORE) return
    asked = Date.now()
    const answer = await callApi<Account & { signedIn: boolean }>('GET', '/api/v1/me')
    if (answer.ok && answer.value.signedIn && answer.value.handle === signedInAccount()?.handle) {
      hear(answer.value, onHide)
    }
  }
  /** Another tab of this browser: at once, as they may stand side by side. */
  const onStorage = (event: StorageEvent) => {
    const account = signedInAccount()
    if (event.key === adultPreference.storageKey && event.newValue === 'hidden') {
      writePreference(adultPreference, 'hidden')
    } else if (event.key === HIDE_WAITS && account) {
      if (event.newValue === account.handle) {
        onHide()
        clearScreen()
        accountChanged(account)
      } else if (account.hiding) {
        asked = 0
        void look()
      }
    }
  }
  const onLook = () => void look()

  const account = signedInAccount()
  if (account?.hiding) tellAccount()
  else if (account) hear(account, onHide)
  const timer = setInterval(onLook, LOOK_EVERY)
  window.addEventListener('online', onLook)
  window.addEventListener('focus', onLook)
  window.addEventListener('storage', onStorage)
  document.addEventListener('visibilitychange', onLook)
  return () => {
    clearInterval(timer)
    window.removeEventListener('online', onLook)
    window.removeEventListener('focus', onLook)
    window.removeEventListener('storage', onStorage)
    document.removeEventListener('visibilitychange', onLook)
  }
}
