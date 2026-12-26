import 'server-only'

import { randomUUID } from 'node:crypto'

import { sql } from 'drizzle-orm'

import type { Account } from '@/server/auth/account'
import { database } from '@/server/db/client'
import { rateLimits } from '@/server/db/schema'
import { mocksRequested } from '@/server/env'

/**
 * Every account shares one IGDB allowance, four requests a second (ADR
 * 004). So each account may search, match pasted lines and add games only
 * so often an hour; past that, the request is refused with "too many" until
 * the hour has gone by. The count is kept in the database, where every
 * server sees it, in sign-in's own table under keys of ours. The browser
 * tests all come from one account, so with the test doubles on there is no
 * limit, as for sign-in.
 */

const HOUR = 60 * 60 * 1000

export const FAIR_USE = {
  /** A search as one types: a few for every game added. */
  search: { per: HOUR, max: 600 },
  /** Up to ten pasted lines each. */
  match: { per: HOUR, max: 100 },
  /** Games added, one or many at a time. */
  add: { per: HOUR, max: 300 },
  /**
   * Games a sync puts on the shelf (ADR 003): a whole Steam library at once,
   * a few IGDB requests for every twenty. The daily sync is not counted.
   */
  sync: { per: HOUR, max: 2000 },
  /** Times a source is read on my asking. */
  read: { per: HOUR, max: 60 },
  /**
   * Steps of reading achievements on my asking (issue 72), each a quarter
   * of a minute of Steam's time at most: an hour of them, end to end.
   */
  achievements: { per: HOUR, max: 240 },
  /** Codes looked at while connecting Steam (ADR 013): too few to guess someone else's. */
  'steam-code': { per: HOUR, max: 30 },
  /** Codes one internet address asks for. */
  'steam-connect': { per: HOUR, max: 30 },
} as const

export type FairUse = keyof typeof FAIR_USE

export class TooManyError extends Error {
  constructor(what: FairUse) {
    super(`Too many requests to ${what} this hour.`)
    this.name = 'TooManyError'
  }
}

/** Counts `amount` against this account's hour, and refuses when it is spent. */
export const spend = (account: Account, what: FairUse, amount = 1): Promise<void> =>
  spendAs(account.id, what, amount)

/** The same for whoever `who` names: an account's id, or, before there is one, an internet address. */
export const spendAs = async (who: string, what: FairUse, amount = 1): Promise<void> => {
  if (mocksRequested()) return
  const { per, max } = FAIR_USE[what]
  const now = Date.now()
  const stale = sql`${now} - ${rateLimits.lastRequest} > ${per}`
  const [row] = await database()
    .insert(rateLimits)
    .values({
      id: randomUUID(),
      key: `shelf:${what}:${who}`,
      count: amount,
      lastRequest: now,
    })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${stale} then ${amount} else ${rateLimits.count} + ${amount} end`,
        lastRequest: sql`case when ${stale} then ${now} else ${rateLimits.lastRequest} end`,
      },
    })
    .returning({ count: rateLimits.count })
  if ((row?.count ?? 0) > max) throw new TooManyError(what)
}
