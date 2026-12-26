import 'server-only'

import { revalidateTag } from 'next/cache'

import type { Refusal } from '@/domain/library/adding'
import type { SteamScore } from '@/domain/library/steam-scores'
import { database, databaseIsDurable, type Db } from '@/server/db/client'
import { readSteamScores } from '@/server/library/read'
import { readVersion, setScores, type ScoreChange } from '@/server/library/store'
import {
  connectionOf,
  createSteamConnections,
  type SteamConnection,
} from '@/server/services/steam-connections'
import { refusalFor } from '@/server/services/for-account'
import { libraryTag } from '@/server/services/tags'

/**
 * Scores between Steam and one library (ADR 013). Save State is the source of truth: a score given
 * in Steam is taken only while this side's is what Steam last knew, and the plugin takes whatever
 * this answers with. Both work on the library the plugin's key opens, and no other.
 */

/** Scores out of 100 by Steam app id; null for a game here without one. */
export type Scores = Record<string, number | null>

/** A score given in Steam: `was`, what the plugin last knew it to be here. */
export type SteamChange = { app: string; was: number | null; score: number | null }

const scoresOf = (games: ReadonlyMap<string, SteamScore>, only?: ReadonlySet<string>): Scores =>
  Object.fromEntries(
    [...games]
      .filter(([, game]) => !only || only.has(game.entryId))
      .map(([app, game]) => [app, game.score]),
  )

export const createSteamScores = (db: Db, libraryId: string) => {
  /** Every score, or null when the library has not changed since version `known`. */
  const read = async (known?: number): Promise<{ version: number; scores: Scores | null }> => {
    // The version first: a change made in between is read twice, never missed.
    const version = await readVersion(db, libraryId)
    if (version === known) return { version, scores: null }
    return { version, scores: scoresOf(await readSteamScores(db, libraryId)) }
  }

  /**
   * Takes scores given in Steam, and answers with the score each of those games now has, on all of
   * its apps. `missing`: apps of no game here. `version` is null when something else changed since
   * version `known`: the plugin reads everything again.
   */
  const take = async (
    known: number | null,
    changes: readonly SteamChange[],
  ): Promise<{ version: number | null; scores: Scores; missing: string[]; changed: boolean }> => {
    const games = await readSteamScores(db, libraryId)
    const mine = changes.flatMap(({ app, was, score }): ScoreChange[] => {
      const game = games.get(app)
      return game ? [{ entryId: game.entryId, was, score }] : []
    })
    const { before, after } = await setScores(db, libraryId, mine)
    const touched = new Set(mine.map((change) => change.entryId))
    return {
      version: before === known ? after : null,
      scores: scoresOf(await readSteamScores(db, libraryId), touched),
      missing: changes.map((change) => change.app).filter((app) => !games.has(app)),
      changed: after !== before,
    }
  }

  return { read, take }
}

/** No key, or a good one its account never let do this. */
export type NotConnected = { ok: false; reason: 'not-connected' | 'not-allowed' }
type PluginAnswer<T> = { ok: true; value: T } | Refusal | NotConnected

/** Runs a plugin's request on the library its key opens, or refuses it. */
export const forPlugin = async <T>(
  request: Request,
  run: (connection: SteamConnection) => Promise<T>,
  { writes = false, privateGames = false }: { writes?: boolean; privateGames?: boolean } = {},
): Promise<PluginAnswer<T>> => {
  try {
    const connection = await connectionOf(request)
    if (!connection) return { ok: false, reason: 'not-connected' }
    if (privateGames && !connection.privateGames) return { ok: false, reason: 'not-allowed' }
    if (writes && !databaseIsDurable()) return { ok: false, reason: 'not-kept' }
    return { ok: true, value: await run(connection) }
  } catch (error) {
    return refusalFor(error)
  }
}

export const readForSteam = (request: Request, known: number | undefined) =>
  forPlugin(request, ({ accountId }) => createSteamScores(database(), accountId).read(known))

export const takeFromSteam = (
  request: Request,
  known: number | null,
  changes: readonly SteamChange[],
) =>
  forPlugin(
    request,
    async ({ accountId }) => {
      const { changed, ...taken } = await createSteamScores(database(), accountId).take(
        known,
        changes,
      )
      if (changed) revalidateTag(libraryTag(accountId), { expire: 0 })
      return taken
    },
    { writes: true },
  )

/** The plugin disconnecting itself. */
export const disconnectSteam = (request: Request) =>
  forPlugin(
    request,
    async ({ id, accountId }) => {
      await createSteamConnections(database()).disconnect(accountId, id)
      return { disconnected: true as const }
    },
    { writes: true },
  )
