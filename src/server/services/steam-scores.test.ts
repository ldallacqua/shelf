import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'

import { toGameData } from '@/domain/igdb/game'
import { igdbGameSchema } from '@/domain/igdb/schema'
import type { Db } from '@/server/db/client'
import { copies, entries, sourceItems } from '@/server/db/schema'
import {
  createEntry,
  patchEntry,
  readVersion,
  saveGame,
  savePlatforms,
  setArchived,
} from '@/server/library/store'
import { curatedPlatform } from '@/domain/platforms/platforms'
import { createTestAccount, createTestDatabase } from '@/test/database'

import { createSteamScores } from './steam-scores'

const PC = 6

let db: Db
let me: string
let other: string
let steam: ReturnType<typeof createSteamScores>

/** An IGDB game that lists these Steam apps. */
const onSteam = (id: number, name: string, ...apps: string[]) =>
  saveGame(
    db,
    toGameData(
      igdbGameSchema.parse({
        id,
        name,
        slug: name.toLowerCase().replace(/ /g, '-'),
        platforms: [PC],
        external_games: apps.map((uid, at) => ({
          id: id * 10 + at,
          uid,
          external_game_source: 1,
        })),
      }),
    ),
    { lineage: [] },
  )

const shelve = async (gameId: string, rating?: number, library = me) => {
  const entryId = await createEntry(db, library, {
    primaryGameId: gameId,
    status: 'playing',
    copies: [{ platformId: PC, format: 'digital' }],
  })
  if (rating !== undefined) await patchEntry(db, library, entryId, { mine: { rating } })
  return entryId
}

const ratingOf = async (entryId: string) =>
  (await db.select({ rating: entries.rating }).from(entries).where(eq(entries.id, entryId)))[0]
    ?.rating

beforeEach(async () => {
  db = await createTestDatabase()
  await savePlatforms(db, [curatedPlatform(PC)!])
  me = await createTestAccount(db, 'me')
  other = await createTestAccount(db, 'other')
  steam = createSteamScores(db, me)
})

describe('reading scores for Steam (ADR 013)', () => {
  it('gives each app its game’s score, nought and none apart', async () => {
    await shelve(await onSteam(1, 'Hades', '10', '11'), 82)
    await shelve(await onSteam(2, 'Bad Game', '20'), 0)
    await shelve(await onSteam(3, 'New Game', '30'))
    const { version, scores } = await steam.read()
    expect(scores).toEqual({ '10': 82, '11': 82, '20': 0, '30': null })
    expect(version).toBe(await readVersion(db, me))
  })

  it('gives nothing again until the library changes', async () => {
    const hades = await shelve(await onSteam(1, 'Hades', '10'), 82)
    const { version } = await steam.read()
    expect(await steam.read(version)).toEqual({ version, scores: null })
    await patchEntry(db, me, hades, { mine: { rating: 90 } })
    expect((await steam.read(version)).scores).toEqual({ '10': 90 })
  })

  it('leaves out archived games and other libraries', async () => {
    const hades = await onSteam(1, 'Hades', '10')
    await setArchived(db, me, await shelve(hades, 82), true)
    await shelve(hades, 40, other)
    expect((await steam.read()).scores).toEqual({})
  })

  it('takes an app a sync found owned for that game, whatever IGDB lists', async () => {
    const listed = await shelve(await onSteam(1, 'Listed', '10'), 10)
    const owned = await shelve(await onSteam(2, 'Owned'), 70)
    const [copy] = await db.select().from(copies).where(eq(copies.entryId, owned))
    await db.insert(sourceItems).values({
      id: 'item',
      userId: me,
      source: 'steam',
      storeId: '10',
      title: 'Owned',
      evidence: 'owned',
      minutes: 5,
      firstSeenAt: 1,
      lastSeenAt: 1,
      igdbId: 2,
      copyId: copy!.id,
    })
    expect((await steam.read()).scores).toEqual({ '10': 70 })
    expect(await ratingOf(listed)).toBe(10)
  })
})

describe('taking scores from Steam', () => {
  let hades: string
  let version: number
  beforeEach(async () => {
    hades = await shelve(await onSteam(1, 'Hades', '10', '11'), 82)
    version = await readVersion(db, me)
  })

  it('saves one, on all of the game’s apps, and moves the version on by one', async () => {
    const taken = await steam.take(version, [{ app: '10', was: 82, score: 87 }])
    expect(taken).toEqual({
      version: version + 1,
      scores: { '10': 87, '11': 87 },
      missing: [],
      changed: true,
    })
    expect(await ratingOf(hades)).toBe(87)
    expect(await readVersion(db, me)).toBe(version + 1)
  })

  it('takes one away, and tells that from nought', async () => {
    await steam.take(version, [{ app: '10', was: 82, score: 0 }])
    expect(await ratingOf(hades)).toBe(0)
    await steam.take(version + 1, [{ app: '10', was: 0, score: null }])
    expect(await ratingOf(hades)).toBeNull()
  })

  it('keeps this side’s when it changed here meanwhile, and says so', async () => {
    await patchEntry(db, me, hades, { mine: { rating: 95 } })
    const taken = await steam.take(version, [{ app: '10', was: 82, score: 60 }])
    expect(taken).toEqual({
      version: null,
      scores: { '10': 95, '11': 95 },
      missing: [],
      changed: false,
    })
    expect(await ratingOf(hades)).toBe(95)
  })

  it('fills a game with no score, but not one that has one', async () => {
    const fresh = await shelve(await onSteam(2, 'Fresh', '20'))
    const now = await readVersion(db, me)
    const taken = await steam.take(now, [
      { app: '20', was: null, score: 55 },
      { app: '10', was: null, score: 5 },
    ])
    expect(taken.scores).toEqual({ '20': 55, '10': 82, '11': 82 })
    expect(await ratingOf(fresh)).toBe(55)
  })

  it('of two apps of one game, takes the first', async () => {
    const taken = await steam.take(version, [
      { app: '11', was: 82, score: 60 },
      { app: '10', was: 82, score: 40 },
    ])
    expect(taken.scores).toEqual({ '10': 60, '11': 60 })
  })

  it('names the apps of no game here, and changes nothing for them', async () => {
    const taken = await steam.take(version, [{ app: '999', was: null, score: 50 }])
    expect(taken).toEqual({ version, scores: {}, missing: ['999'], changed: false })
  })

  it('asks for a new reading when something else changed too', async () => {
    const another = await shelve(await onSteam(2, 'Another', '20'), 10)
    await patchEntry(db, me, another, { mine: { rating: 20 } })
    const taken = await steam.take(version, [{ app: '10', was: 82, score: 87 }])
    expect(taken).toMatchObject({ version: null, scores: { '10': 87 }, changed: true })
  })

  it('never touches another library', async () => {
    const theirs = await shelve(await onSteam(2, 'Theirs', '20'), 40, other)
    await steam.take(version, [{ app: '20', was: 40, score: 1 }])
    expect(await ratingOf(theirs)).toBe(40)
  })

  it('changes only the score', async () => {
    const [before] = await db.select().from(entries).where(eq(entries.id, hades))
    await steam.take(version, [{ app: '10', was: 82, score: 87 }])
    const [after] = await db.select().from(entries).where(eq(entries.id, hades))
    expect({ ...after, updatedAt: 0 }).toEqual({ ...before, rating: 87, updatedAt: 0 })
  })
})
