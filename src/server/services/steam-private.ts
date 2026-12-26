import 'server-only'

import { eq } from 'drizzle-orm'
import { revalidateTag } from 'next/cache'

import { database, type Db } from '@/server/db/client'
import { users } from '@/server/db/schema'
import { readSteamPrivacy } from '@/server/library/read'
import {
  bumpVersion,
  readVersion,
  readWaitingPrivateApps,
  setPrivateApps,
} from '@/server/library/store'
import { forPlugin } from '@/server/services/steam-scores'
import { libraryTag, shelvesTag } from '@/server/services/tags'

/**
 * Private games between Steam and one library (ADR 013). A game hidden in Steam becomes private
 * here, and one private here is hidden there. The way to public is this site's alone: nothing a
 * computer sends makes a game public. Hiding asked for on one side is asked for on all.
 *
 * Archived games are told apart: one is out of sight in Steam for as long as it is archived, whether
 * private games are being hidden or not.
 */

/** Whether the account hides its private games from itself, and when it last asked for that everywhere. */
export type Hiding = { hide: boolean; hiddenAt: number | null }

/** In one order whatever the database's, so that two reads compare. */
const inOrder = (apps: Iterable<string>) => [...apps].sort((a, b) => Number(a) - Number(b))

export const createSteamPrivate = (db: Db, libraryId: string) => {
  const hiding = async (): Promise<Hiding> => {
    const [account] = await db
      .select({ hide: users.hidePrivate, hiddenAt: users.hiddenAt })
      .from(users)
      .where(eq(users.id, libraryId))
      .limit(1)
    return account ?? { hide: false, hiddenAt: null }
  }

  /** Every private app and every archived one, or null for them when the library has not changed since version `known`. */
  const read = async (
    known?: number,
  ): Promise<Hiding & { version: number; apps: string[] | null; archived: string[] | null }> => {
    // The version first: a change made in between is read twice, never missed.
    const version = await readVersion(db, libraryId)
    const now = await hiding()
    if (version === known) return { version, ...now, apps: null, archived: null }
    const games = await readSteamPrivacy(db, libraryId)
    const apps = new Set(await readWaitingPrivateApps(db, libraryId))
    const archived = new Set<string>()
    for (const [app, game] of games) {
      if (game.private) apps.add(app)
      if (game.archived) archived.add(app)
    }
    return { version, ...now, apps: inOrder(apps), archived: inOrder(archived) }
  }

  /** Makes these apps' games private, and hides everywhere when asked. */
  const take = async (
    apps: readonly string[],
    hide = false,
    now = Date.now(),
  ): Promise<Hiding & { changed: boolean }> => {
    let changed = false
    if (apps.length > 0) {
      const games = await readSteamPrivacy(db, libraryId)
      const { before, after } = await setPrivateApps(
        db,
        libraryId,
        apps.map((app) => ({ app, entryIds: games.get(app)?.entryIds ?? [] })),
        now,
      )
      changed = after !== before
    }
    if (hide) {
      await db.transaction(async (tx) => {
        await tx
          .update(users)
          .set({ hidePrivate: true, hiddenAt: now })
          .where(eq(users.id, libraryId))
        await bumpVersion(tx, libraryId)
      })
      changed = true
    }
    return { ...(await hiding()), changed }
  }

  return { read, take }
}

export const readPrivateForSteam = (request: Request, known: number | undefined) =>
  forPlugin(request, ({ accountId }) => createSteamPrivate(database(), accountId).read(known), {
    privateGames: true,
  })

export const takePrivateFromSteam = (request: Request, apps: readonly string[], hide: boolean) =>
  forPlugin(
    request,
    async ({ accountId }) => {
      const { changed, ...now } = await createSteamPrivate(database(), accountId).take(apps, hide)
      if (changed) {
        revalidateTag(libraryTag(accountId), { expire: 0 })
        revalidateTag(shelvesTag(accountId), { expire: 0 })
      }
      return now
    },
    { writes: true, privateGames: true },
  )
