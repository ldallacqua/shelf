import { held, HIDE_WAITS } from './hide-waits'

/**
 * What this browser remembers of "Hide now" (spec 11.1): a press here the server has not heard yet,
 * and the last press it knows of, its own or another device's. With storage off or full, both hold
 * for as long as the page is open.
 */
const SEEN = 'shelf:hidden-at'

export const setHideWaits = (handle: string | null): void => {
  held.by = null
  try {
    if (handle === null) window.localStorage.removeItem(HIDE_WAITS)
    else window.localStorage.setItem(HIDE_WAITS, handle)
  } catch {
    held.by = handle
  }
}

/** As this page last read it: another tab writes the stored one before this one has heard. */
let seen: number | undefined

/** The last press this browser knows of, in the server's time; 0 when it knows of none. */
export const lastHidden = (): number => {
  if (seen === undefined) {
    try {
      seen = Number(window.localStorage.getItem(SEEN)) || 0
    } catch {
      seen = 0
    }
  }
  return seen
}

export const rememberHidden = (hiddenAt: number | undefined): void => {
  if (!hiddenAt || hiddenAt === lastHidden()) return
  seen = hiddenAt
  try {
    window.localStorage.setItem(SEEN, String(hiddenAt))
  } catch {
    // Known for as long as this page is open.
  }
}
