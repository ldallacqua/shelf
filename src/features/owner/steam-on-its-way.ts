import type { SteamComputer } from '@/domain/library/steam-scores'

/**
 * A computer just allowed on `/connect` is connected only once it comes for its answer, which it
 * does every five seconds (ADR 013). Until then the list of computers is a moment behind.
 */
const COMES_WITHIN = 20_000
/** How far this device's clock may be from the server's. */
const CLOCKS_APART = 2 * 60_000

let allowed: { computer: string; at: number } | undefined

export const steamAllowed = (computer: string) => {
  allowed = { computer, at: Date.now() }
}

/** Whether a computer allowed a moment ago is still missing from these. */
export const steamOnItsWay = (computers: readonly SteamComputer[]): boolean => {
  if (!allowed) return false
  const { computer, at } = allowed
  const came = computers.some(
    (each) => each.computer === computer && each.connectedAt > at - CLOCKS_APART,
  )
  if (came || Date.now() - at > COMES_WITHIN) allowed = undefined
  return allowed !== undefined
}
