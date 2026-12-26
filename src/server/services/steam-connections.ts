import 'server-only'

import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto'

import { and, desc, eq, gt, isNull, like, lt, lte } from 'drizzle-orm'

import type { Refusal } from '@/domain/library/adding'
import {
  CODE_LENGTH,
  CODE_LETTERS,
  computerName,
  readCode,
  showCode,
  type SteamComputer,
  type SteamRequest,
} from '@/domain/library/steam-scores'
import { database, databaseIsDurable, type Db } from '@/server/db/client'
import { rateLimits, steamConnections, steamConnectRequests, users } from '@/server/db/schema'
import { LibraryError } from '@/server/library/store'
import { spend, spendAs } from '@/server/services/fair-use'
import { forAccount, refusalFor } from '@/server/services/for-account'

/**
 * Connecting Save State for Steam to an account (ADR 013). The plugin asks for a code and shows it;
 * its account, signed in here, looks at the code and says yes or no; the plugin, asking again with
 * the secret only it has, is handed a key. The key reads and changes that account's scores and, where
 * its account said so, its private games; nothing else. It works until its row is gone:
 * disconnected, or unused for ninety days.
 *
 * The secret and the key are 256 random bits each, and only their hashes are kept.
 */

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** How long a code is good for. */
export const CODE_LASTS = 10 * MINUTE
/** How often the plugin may ask whether it was answered. */
export const ASK_EVERY = 5 * 1000
/** A key nobody used for this long opens nothing. */
export const KEY_LASTS = 90 * DAY
/** "Last synced" is told to within this: not a write for every read. */
const USED_WITHIN = 5 * MINUTE

const KEY_PREFIX = 'sss_'

const hashOf = (secret: string) => createHash('sha256').update(secret).digest('hex')
const newSecret = () => randomBytes(32).toString('base64url')
const newCode = () =>
  Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('')

export type Asked = { code: string; secret: string; expiresIn: number; interval: number }

export type Answered =
  | { state: 'waiting' }
  | { state: 'refused' }
  /** Its ten minutes are over, or it was handed out already. */
  | { state: 'expired' }
  | { state: 'connected'; key: string; account: { name: string; handle: string } }

/** A computer whose key was good: which, whose library it may read and score, and what more. */
export type SteamConnection = { id: string; accountId: string; privateGames: boolean }

export const createSteamConnections = (db: Db) => {
  const ask = async (
    computer: string,
    { privateGames = false, now = Date.now() }: { privateGames?: boolean; now?: number } = {},
  ): Promise<Asked> => {
    await db.delete(steamConnectRequests).where(lt(steamConnectRequests.expiresAt, now))
    const code = newCode()
    const secret = newSecret()
    await db.insert(steamConnectRequests).values({
      id: randomUUID(),
      code,
      secretHash: hashOf(secret),
      computer: computerName(computer),
      privateGames,
      expiresAt: now + CODE_LASTS,
    })
    return {
      code: showCode(code),
      secret,
      expiresIn: CODE_LASTS / 1000,
      interval: ASK_EVERY / 1000,
    }
  }

  /** A code still waiting for its answer. Any other is not found, whatever became of it. */
  const look = async (typed: string, now = Date.now()): Promise<SteamRequest> => {
    const code = readCode(typed)
    const [found] = code
      ? await db.select(ASKING).from(steamConnectRequests).where(waiting(code, now))
      : []
    if (!code || !found) throw new LibraryError('not-found', 'No such code is waiting')
    return { code: showCode(code), ...found }
  }

  /** The account's yes or no, once: a code already answered is not found. */
  const answer = async (
    accountId: string,
    typed: string,
    allowed: boolean,
    now = Date.now(),
  ): Promise<SteamRequest> => {
    const code = readCode(typed)
    const [found] = code
      ? await db
          .update(steamConnectRequests)
          .set({ userId: accountId, allowed })
          .where(waiting(code, now))
          .returning(ASKING)
      : []
    if (!code || !found) throw new LibraryError('not-found', 'No such code is waiting')
    return { code: showCode(code), ...found }
  }

  /** The plugin asking what came of its code. A yes is handed out once, with the key. */
  const collect = async (secret: string, now = Date.now()): Promise<Answered> => {
    const its = eq(steamConnectRequests.secretHash, hashOf(secret))
    const [request] = await db.select().from(steamConnectRequests).where(its)
    if (!request || request.expiresAt <= now) return { state: 'expired' }
    if (request.allowed === null) return { state: 'waiting' }
    return db.transaction(async (tx): Promise<Answered> => {
      // Deleted and read in one step: asked twice at once, only one is handed a key.
      const [taken] = await tx.delete(steamConnectRequests).where(its).returning()
      if (!taken?.userId) return { state: 'expired' }
      if (!taken.allowed) return { state: 'refused' }
      const [account] = await tx
        .select({ name: users.name, handle: users.username })
        .from(users)
        .where(eq(users.id, taken.userId))
      if (!account?.handle) return { state: 'expired' }
      const key = `${KEY_PREFIX}${newSecret()}`
      await tx.insert(steamConnections).values({
        id: randomUUID(),
        userId: taken.userId,
        computer: taken.computer,
        privateGames: taken.privateGames,
        keyHash: hashOf(key),
        createdAt: now,
        lastUsedAt: now,
      })
      return { state: 'connected', key, account: { name: account.name, handle: account.handle } }
    })
  }

  /** Whose library a key opens. Undefined: nobody's, any more. */
  const open = async (key: string, now = Date.now()): Promise<SteamConnection | undefined> => {
    if (!key.startsWith(KEY_PREFIX)) return undefined
    const [found] = await db
      .select()
      .from(steamConnections)
      .where(eq(steamConnections.keyHash, hashOf(key)))
    if (!found) return undefined
    if (found.lastUsedAt <= now - KEY_LASTS) {
      await db.delete(steamConnections).where(eq(steamConnections.id, found.id))
      return undefined
    }
    if (found.lastUsedAt <= now - USED_WITHIN) {
      await db
        .update(steamConnections)
        .set({ lastUsedAt: now })
        .where(eq(steamConnections.id, found.id))
    }
    return { id: found.id, accountId: found.userId, privateGames: found.privateGames }
  }

  /** The account's computers, the latest used first. */
  const list = async (accountId: string, now = Date.now()): Promise<SteamComputer[]> =>
    db
      .select({
        id: steamConnections.id,
        computer: steamConnections.computer,
        connectedAt: steamConnections.createdAt,
        lastUsedAt: steamConnections.lastUsedAt,
      })
      .from(steamConnections)
      .where(
        and(
          eq(steamConnections.userId, accountId),
          gt(steamConnections.lastUsedAt, now - KEY_LASTS),
        ),
      )
      .orderBy(desc(steamConnections.lastUsedAt), steamConnections.id)

  const disconnect = async (accountId: string, id: string): Promise<void> => {
    const gone = await db
      .delete(steamConnections)
      .where(and(eq(steamConnections.id, id), eq(steamConnections.userId, accountId)))
      .returning({ id: steamConnections.id })
    if (gone.length === 0) throw new LibraryError('not-found', 'No such computer is connected')
  }

  /**
   * Forgets what nobody can see or use any more: computers unused for ninety days, codes that are
   * over, and the internet addresses that asked for one more than an hour ago.
   */
  const forget = async (now = Date.now()): Promise<void> => {
    await db.delete(steamConnections).where(lte(steamConnections.lastUsedAt, now - KEY_LASTS))
    await db.delete(steamConnectRequests).where(lt(steamConnectRequests.expiresAt, now))
    await db
      .delete(rateLimits)
      .where(
        and(like(rateLimits.key, 'shelf:steam-connect:%'), lt(rateLimits.lastRequest, now - HOUR)),
      )
  }

  return { ask, look, answer, collect, open, list, disconnect, forget }
}

/** What a code's page is told of the computer asking. */
const ASKING = {
  computer: steamConnectRequests.computer,
  privateGames: steamConnectRequests.privateGames,
}

const waiting = (code: string, now: number) =>
  and(
    eq(steamConnectRequests.code, code),
    isNull(steamConnectRequests.allowed),
    gt(steamConnectRequests.expiresAt, now),
  )

/** Once a day, with the daily sync. */
export const forgetOldSteam = () => createSteamConnections(database()).forget()

/* For the plugin's routes: nobody is signed in there. */

/** `from`: the internet address asking, which may ask for only so many codes an hour. */
export const askToConnect = async (
  { computer, privateGames }: { computer: string; privateGames: boolean },
  from: string,
): Promise<{ ok: true; value: Asked } | Refusal> => {
  try {
    if (!databaseIsDurable()) return { ok: false, reason: 'not-kept' }
    await spendAs(from, 'steam-connect')
    return {
      ok: true,
      value: await createSteamConnections(database()).ask(computer, { privateGames }),
    }
  } catch (error) {
    return refusalFor(error)
  }
}

export const collectAnswer = async (
  secret: string,
): Promise<{ ok: true; value: Answered } | Refusal> => {
  try {
    return { ok: true, value: await createSteamConnections(database()).collect(secret) }
  } catch (error) {
    return refusalFor(error)
  }
}

/** The computer a request's key is of (`Authorization: Bearer …`), if it is good. */
export const connectionOf = async (request: Request): Promise<SteamConnection | undefined> => {
  const key = /^Bearer (\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1]
  return key ? createSteamConnections(database()).open(key) : undefined
}

/* For the site's routes: the signed-in account, about its own computers. */

export const lookAtMyCode = (code: string) =>
  forAccount(async (account) => {
    await spend(account, 'steam-code')
    return createSteamConnections(database()).look(code)
  })

export const answerMyCode = (code: string, allowed: boolean) =>
  forAccount(async (account) => {
    await spend(account, 'steam-code')
    return createSteamConnections(database()).answer(account.id, code, allowed)
  }, true)

export const mySteamComputers = () =>
  forAccount(async (account) => ({
    computers: await createSteamConnections(database()).list(account.id),
  }))

export const disconnectMySteam = (id: string) =>
  forAccount(async (account) => {
    await createSteamConnections(database()).disconnect(account.id, id)
    return { disconnected: true as const }
  }, true)
