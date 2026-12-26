/**
 * Scores kept in step with Save State for Steam (ADR 013). Steam knows a game by its app; here a
 * game is an entry, which may be several apps (its expanded edition, its old release), and an app
 * may be listed under more than one entry.
 */

/** Why an app is taken for a game: a sync found it owned, it is the game's own, or another version's. */
export type AppClaim = { app: string; entryId: string; by: 'owned' | 'game' | 'version' }

const STRENGTH = { owned: 0, game: 1, version: 2 } as const

/** A game's score, out of 100, by one of its Steam apps. Null: it has none yet. */
export type SteamScore = { entryId: string; score: number | null }

/** Steam's app ids are whole numbers; IGDB's lists hold a few addresses that are not. */
const isApp = (app: string) => /^[1-9]\d{0,9}$/.test(app)

/** The games each app may be: whoever claims it most strongly, together where they do so equally. */
export const gamesOfApps = (claims: readonly AppClaim[]): Map<string, ReadonlySet<string>> => {
  const best = new Map<string, { strength: number; games: Set<string> }>()
  for (const { app, entryId, by } of claims) {
    if (!isApp(app)) continue
    const strength = STRENGTH[by]
    const held = best.get(app)
    if (!held || strength < held.strength) best.set(app, { strength, games: new Set([entryId]) })
    else if (strength === held.strength) held.games.add(entryId)
  }
  return new Map([...best].map(([app, { games }]) => [app, games]))
}

/**
 * The game each app is. Claimed as strongly by two games, it is neither's: a score given in Steam
 * would land on one of them by chance.
 */
export const appsOfGames = (claims: readonly AppClaim[]): Map<string, string> =>
  new Map(
    [...gamesOfApps(claims)].flatMap(([app, games]) => {
      const [only, another] = games
      return only && !another ? [[app, only] as const] : []
    }),
  )

/** The letters of a code: no vowels, so it spells nothing, and none taken for another. */
export const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'
export const CODE_LENGTH = 8

/** A code as typed or pasted, however spaced, dashed or cased. Undefined: it is not one. */
export const readCode = (typed: string): string | undefined => {
  const code = typed.toUpperCase().replace(/[^A-Z0-9]/g, '')
  return code.length === CODE_LENGTH && [...code].every((letter) => CODE_LETTERS.includes(letter))
    ? code
    : undefined
}

/** A code as Steam and the site both show it: `BCDF-GHJK`. */
export const showCode = (code: string): string => `${code.slice(0, 4)}-${code.slice(4)}`

/**
 * A computer's name as it may be shown: without the characters nobody sees, which could turn the
 * words around it back to front.
 */
export const computerName = (given: string): string =>
  given.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '').trim() || 'PC'

/**
 * A computer asking to be connected, as its code's page shows it. `privateGames`: it asks to read
 * which games are private, and to make games private, beside the scores.
 */
export type SteamRequest = { code: string; computer: string; privateGames: boolean }

/** A computer whose Steam is connected, as Settings lists it. Times in milliseconds. */
export type SteamComputer = {
  id: string
  computer: string
  connectedAt: number
  lastUsedAt: number
}

/** Scores, or private games, sent at once: more go in a next request. */
export const MAX_SCORES = 200
