import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'

import type { Db } from '@/server/db/client'
import { rateLimits, steamConnections, steamConnectRequests, users } from '@/server/db/schema'
import { removeLibrary } from '@/server/library/store'
import { createTestAccount, createTestDatabase } from '@/test/database'

import {
  ASK_EVERY,
  CODE_LASTS,
  createSteamConnections,
  KEY_LASTS,
  type Asked,
} from './steam-connections'

let db: Db
let me: string
let other: string
let steam: ReturnType<typeof createSteamConnections>

beforeEach(async () => {
  db = await createTestDatabase()
  me = await createTestAccount(db, 'me')
  other = await createTestAccount(db, 'other')
  steam = createSteamConnections(db)
})

const connect = async (account = me, now = Date.now()) => {
  const asked = await steam.ask('DESKTOP-1', { now })
  await steam.answer(account, asked.code, true, now)
  const got = await steam.collect(asked.secret, now)
  if (got.state !== 'connected') throw new Error(got.state)
  return got.key
}

describe('connecting Steam (ADR 013)', () => {
  let asked: Asked
  beforeEach(async () => {
    asked = await steam.ask('DESKTOP-1')
  })

  it('asks for a code, shows whose computer it is, and hands the key out once', async () => {
    expect(asked.code).toMatch(/^[B-Z]{4}-[B-Z]{4}$/)
    expect(asked.interval * 1000).toBe(ASK_EVERY)
    expect(await steam.collect(asked.secret)).toEqual({ state: 'waiting' })
    expect(await steam.look(asked.code.toLowerCase())).toEqual({
      code: asked.code,
      computer: 'DESKTOP-1',
      privateGames: false,
    })

    await steam.answer(me, asked.code, true)
    const got = await steam.collect(asked.secret)
    expect(got).toMatchObject({ state: 'connected', account: { name: 'me', handle: 'me' } })
    expect(await steam.collect(asked.secret)).toEqual({ state: 'expired' })
    const key = got.state === 'connected' ? got.key : ''
    expect(await steam.open(key)).toMatchObject({ accountId: me })
  })

  it('opens private games only to a computer that asked, and was allowed, to see them', async () => {
    await steam.answer(me, asked.code, true)
    const scores = await steam.collect(asked.secret)
    const more = await steam.ask('DESKTOP-1', { privateGames: true })
    expect(await steam.look(more.code)).toMatchObject({ privateGames: true })
    await steam.answer(me, more.code, true)
    const both = await steam.collect(more.secret)
    const opened = (got: typeof both) => steam.open(got.state === 'connected' ? got.key : '')
    expect(await opened(scores)).toMatchObject({ privateGames: false })
    expect(await opened(both)).toMatchObject({ privateGames: true })
  })

  it('refused, gives no key', async () => {
    await steam.answer(me, asked.code, false)
    expect(await steam.collect(asked.secret)).toEqual({ state: 'refused' })
    expect(await steam.list(me)).toEqual([])
  })

  it('takes one answer: a second account cannot turn it its way', async () => {
    await steam.answer(me, asked.code, true)
    await expect(steam.answer(other, asked.code, true)).rejects.toMatchObject({ code: 'not-found' })
    await expect(steam.look(asked.code)).rejects.toMatchObject({ code: 'not-found' })
    await steam.collect(asked.secret)
    expect(await steam.list(other)).toEqual([])
  })

  it('ends after ten minutes, answered or not', async () => {
    const late = Date.now() + CODE_LASTS + 1
    await expect(steam.look(asked.code, late)).rejects.toMatchObject({ code: 'not-found' })
    await expect(steam.answer(me, asked.code, true, late)).rejects.toMatchObject({
      code: 'not-found',
    })
    await steam.answer(me, asked.code, true)
    expect(await steam.collect(asked.secret, late)).toEqual({ state: 'expired' })
    // The next to ask sweeps it away.
    await steam.ask('DESKTOP-2', { now: late })
    expect(await db.select().from(steamConnectRequests)).toHaveLength(1)
  })

  it('knows nothing of a made-up code or secret', async () => {
    await expect(steam.look('BCDF-GHJK')).rejects.toMatchObject({ code: 'not-found' })
    expect(await steam.collect('made-up')).toEqual({ state: 'expired' })
  })

  it('keeps neither the secret nor the key', async () => {
    const [request] = await db.select().from(steamConnectRequests)
    expect(JSON.stringify(request)).not.toContain(asked.secret)
    const key = await connect()
    const kept = JSON.stringify(await db.select().from(steamConnections))
    expect(kept).not.toContain(key)
    expect(kept).not.toContain(key.slice(4))
  })
})

describe('a connected computer', () => {
  it('is disconnected by its own account only, at once', async () => {
    const key = await connect()
    const [mine] = await steam.list(me)
    expect(mine).toMatchObject({ computer: 'DESKTOP-1' })
    expect(await steam.list(other)).toEqual([])
    await expect(steam.disconnect(other, mine!.id)).rejects.toMatchObject({ code: 'not-found' })
    expect(await steam.open(key)).toBeDefined()

    await steam.disconnect(me, mine!.id)
    expect(await steam.open(key)).toBeUndefined()
    expect(await steam.list(me)).toEqual([])
  })

  it('unused for ninety days, opens nothing; used, goes on', async () => {
    const start = Date.now()
    const key = await connect(me, start)
    const later = start + KEY_LASTS - 1000
    expect(await steam.open(key, later)).toBeDefined()
    expect(await steam.open(key, later + KEY_LASTS - 1000)).toBeDefined()
    expect(await steam.open(key, later + 3 * KEY_LASTS)).toBeUndefined()
  })

  it('is forgotten after ninety days, with old codes and the addresses that asked for them', async () => {
    const start = Date.now()
    await connect(me, start)
    await steam.ask('LAPTOP', { now: start })
    const row = (key: string) => ({ id: key, key, count: 1, lastRequest: start })
    await db
      .insert(rateLimits)
      .values([row('shelf:steam-connect:192.0.2.1'), row('shelf:search:me')])
    await steam.forget(start + 1000)
    expect(await db.select().from(steamConnections)).toHaveLength(1)
    expect(await db.select().from(steamConnectRequests)).toHaveLength(1)
    expect(await db.select().from(rateLimits)).toHaveLength(2)

    await steam.forget(start + KEY_LASTS)
    expect(await db.select().from(steamConnections)).toEqual([])
    expect(await db.select().from(steamConnectRequests)).toEqual([])
    expect((await db.select().from(rateLimits)).map((each) => each.key)).toEqual([
      'shelf:search:me',
    ])
  })

  it('goes with its account', async () => {
    const key = await connect()
    await removeLibrary(db, me)
    await db.delete(users).where(eq(users.id, me))
    expect(await steam.open(key)).toBeUndefined()
  })
})
