/**
 * Whose "Hide now" (spec 11.1), pressed in this browser, the server has not heard yet, by handle:
 * a reload stays hidden. Every page carries this file, so what writes it is in `hide-memory.ts`.
 */
export const HIDE_WAITS = 'shelf:hide-waits'

/** The same, for as long as the page is open, where storage is off or full. */
export const held: { by: string | null } = { by: null }

export const hideWaits = (): string | null => {
  try {
    return window.localStorage.getItem(HIDE_WAITS) ?? held.by
  } catch {
    return held.by
  }
}
