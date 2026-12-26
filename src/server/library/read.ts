import 'server-only'

import {
  and,
  avg,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
  sql,
  type SQL,
  type SQLWrapper,
} from 'drizzle-orm'

import {
  achievementProviders,
  isAchievementProvider,
  type AchievementProvider,
} from '@/domain/achievements/achievements'
import type { Palette } from '@/domain/color/palette'
import { EROTIC, lengthMinutes, type GameImage, type StoreId } from '@/domain/igdb/game'
import type {
  ArchivedGame,
  OwnerGame,
  PlayableGame,
  SteamApps,
  StoreHoursGame,
} from '@/domain/library/editing'
import type { Device } from '@/domain/library/devices'
import { steamFirst, type GameExtras, type ShelfScore } from '@/domain/library/game-page'
import {
  appsOfGames,
  gamesOfApps,
  type AppClaim,
  type SteamScore,
} from '@/domain/library/steam-scores'
import { linksOfRecord, mergeStoreLinks, steamStoreLink } from '@/domain/library/store-links'
import { accountsReading } from '@/server/library/read-from'
import {
  gameTimeOf,
  pastIgdb,
  playedMinutes,
  trackedMinutes,
  type StoreReport,
} from '@/domain/library/hours'
import {
  emptyTally,
  type Placing,
  type PlayedOn,
  type Standing,
  type Tally,
  type UnsortedGame,
} from '@/domain/library/placing'
import {
  emptyNames,
  type Library,
  type LibraryCopy,
  type LibraryGame,
  type LibraryPlatform,
  type Named,
} from '@/domain/library/library'
import { dayOf, isStatus, type SyncSource } from '@/domain/library/values'
import type { GameKeywords } from '@/domain/query/evaluate'
import { comparePlatforms } from '@/domain/platforms/platforms'
import type { Db, Executor } from '@/server/db/client'
import {
  achievementProgress,
  copies,
  devices,
  entries,
  entryTags,
  entryVersions,
  games,
  libraries,
  platformLinks,
  platforms,
  playSessions,
  playTime,
  sourceItems,
  users,
  tags,
  vocab,
} from '@/server/db/schema'
import { progressStayed } from '@/server/sync/achievements'

/**
 * Reads one library, an account's (ADR 004), whole, in a handful of
 * queries, and puts it together in memory. A library is always read whole:
 * it is small, and every view filters and sorts it on the device. Nothing
 * here asks whether the reader may see it: the services do.
 */

const union = <T>(lists: readonly (readonly T[])[]): T[] => [...new Set(lists.flat())]

const byId = <T extends { id: number }>(a: T, b: T) => a.id - b.id

/** The store page on Steam says it is for adults (ADR 010): so it is on a shelf, whatever IGDB says. */
const adultOnSteam = sql<number | null>`json_extract(${games.steamPage}, '$.adult')`

/**
 * The art for a game's banner where its store page on Steam has none: IGDB's key art, then any art,
 * then a screenshot. Never one kept for adults: a banner is shown to anyone who sees the shelf.
 */
const artForBanner = sql<string | null>`coalesce(
  (select json_extract(value, '$.id') from json_each(${games.artworks})
    where json_extract(value, '$.type') = 'key' and json_extract(value, '$.mature') is null limit 1),
  (select json_extract(value, '$.id') from json_each(${games.artworks})
    where json_extract(value, '$.mature') is null limit 1),
  (select json_extract(value, '$.id') from json_each(${games.screenshots})
    where json_extract(value, '$.mature') is null limit 1))`

/**
 * A game's cover wherever a shelf draws one (ADR 010): its store page on Steam's, then IGDB's.
 * Its colors and blur are read from the same image; IGDB's stand in when Steam's could not be read.
 */
const drawnCover = {
  cover: sql`coalesce(${games.steamCover}, ${games.cover})`.mapWith(
    games.cover,
  ) as SQL<GameImage | null>,
  colors:
    sql`case when ${games.steamCover} is null then ${games.colors} else coalesce(${games.steamColors}, ${games.colors}) end`.mapWith(
      games.colors,
    ) as SQL<Palette | null>,
  thumbhash:
    sql`case when ${games.steamCover} is null then ${games.thumbhash} else coalesce(${games.steamThumbhash}, ${games.thumbhash}) end`.mapWith(
      games.thumbhash,
    ) as SQL<string | null>,
}

/** IGDB's cover where the drawn one is Steam's: the library file's `smallCover`, for thumbnails. */
const smallCover =
  sql`case when ${games.steamCover} is null then null else ${games.cover} end`.mapWith(
    games.cover,
  ) as SQL<GameImage | null>

/**
 * A game's cover where only a row's thumbnail draws it (`thumbnailOf`): IGDB's, then its store
 * page's on Steam, which has no file that small. Its colors and blur are read from the same image.
 */
const thumbnailCover = {
  cover: sql`coalesce(${games.cover}, ${games.steamCover})`.mapWith(
    games.cover,
  ) as SQL<GameImage | null>,
  colors:
    sql`case when ${games.cover} is null then ${games.steamColors} else ${games.colors} end`.mapWith(
      games.colors,
    ) as SQL<Palette | null>,
  thumbhash:
    sql`case when ${games.cover} is null then ${games.steamThumbhash} else ${games.thumbhash} end`.mapWith(
      games.thumbhash,
    ) as SQL<string | null>,
}

export const readLibrary = async (
  db: Db,
  libraryId: string,
  /** Its own account's read: with the games only it sees (spec 11.1). Anyone else's has none of them. */
  { mine = false }: { mine?: boolean } = {},
): Promise<Library> => {
  const own = sql`(select ${entries.id} from ${entries} where ${entries.userId} = ${libraryId})`
  // One batch is one transaction: every query sees the library as it was at
  // one moment. Run side by side, a write landing between them would give a
  // file that claims the new version without the new game, kept a year at
  // that version's address. On Turso it is also one round trip.
  const [
    versionRow,
    entryRows,
    versionRows,
    copyRows,
    timeRows,
    trackedRows,
    tagRows,
    entryTagRows,
    vocabRows,
    platformRows,
  ] = await db.batch([
    db
      .select({ version: libraries.version })
      .from(libraries)
      .where(eq(libraries.userId, libraryId))
      .limit(1),
    db.select().from(entries).where(eq(entries.userId, libraryId)),
    db
      .select({
        entryId: entryVersions.entryId,
        relation: entryVersions.relation,
        gameId: games.id,
        slug: games.slug,
        title: games.title,
        kind: games.kind,
        releasedOn: games.releasedOn,
        year: games.year,
        ...drawnCover,
        smallCover,
        igdbRating: games.igdbRating,
        igdbRatingCount: games.igdbRatingCount,
        adultsOnly: games.adultsOnly,
        adultOnSteam,
        steamBanner: games.steamBanner,
        artForBanner,
        ages: games.ages,
        length: games.length,
        genres: games.genres,
        themes: games.themes,
        modes: games.modes,
        perspectives: games.perspectives,
        platforms: games.platforms,
        franchises: games.franchises,
        series: games.series,
        developers: games.developers,
        publishers: games.publishers,
      })
      .from(entryVersions)
      .innerJoin(games, eq(games.id, entryVersions.gameId))
      .where(eq(entryVersions.userId, libraryId)),
    // The order they were added in. Two copies added in the same millisecond
    // are told apart by SQLite's own row number, which only ever grows.
    db
      .select()
      .from(copies)
      .where(sql`${copies.entryId} in ${own}`)
      .orderBy(copies.createdAt, sql`rowid`),
    // What its sources report, by source: a game's hours are made of them and of what the app
    // counted (`playedMinutes`). Hours once typed by hand stay in their rows, and count for nothing.
    db
      .select({
        entryId: playTime.entryId,
        source: playTime.source,
        // The copy's platform says whether it is the same play the app counted (#153).
        platform: copies.platformId,
        minutes: sql<number>`sum(${playTime.minutes})`,
      })
      .from(playTime)
      .leftJoin(copies, eq(copies.id, playTime.copyId))
      .where(and(sql`${playTime.entryId} in ${own}`, ne(playTime.source, 'manual')))
      .groupBy(playTime.entryId, playTime.source, copies.platformId),
    trackedSeconds(db, own),
    db.select().from(tags).where(eq(tags.userId, libraryId)).orderBy(tags.name),
    db
      .select()
      .from(entryTags)
      .where(sql`${entryTags.entryId} in ${own}`),
    db
      .select()
      .from(vocab)
      .where(sql`${vocab.kind} != 'keyword'`),
    db.select().from(platforms),
  ])
  const version = versionRow[0]?.version ?? 0

  type VersionRow = (typeof versionRows)[number]
  const versionsByEntry = new Map<string, VersionRow[]>()
  const gameById = new Map<string, VersionRow>()
  for (const row of versionRows) {
    gameById.set(row.gameId, row)
    const list = versionsByEntry.get(row.entryId)
    if (list) list.push(row)
    else versionsByEntry.set(row.entryId, [row])
  }

  const copiesByEntry = new Map<string, (typeof copyRows)[number][]>()
  for (const row of copyRows) {
    const list = copiesByEntry.get(row.entryId)
    if (list) list.push(row)
    else copiesByEntry.set(row.entryId, [row])
  }

  const timeByEntry = gameTimes(timeRows, trackedRows)
  /** A game's hours (ADR 003). */
  const minutesOf = (entry: (typeof entryRows)[number]) => {
    const time = timeByEntry.get(entry.id)
    return time ? playedMinutes(time, entry.idleMinutes ?? 0) : 0
  }

  const tagPosition = new Map(tagRows.map((tag, index) => [tag.id, index]))
  const tagsByEntry = new Map<string, number[]>()
  for (const row of entryTagRows) {
    const position = tagPosition.get(row.tagId)
    if (position === undefined) continue
    const list = tagsByEntry.get(row.entryId)
    if (list) list.push(position)
    else tagsByEntry.set(row.entryId, [position])
  }

  const used = {
    genre: new Set<number>(),
    theme: new Set<number>(),
    mode: new Set<number>(),
    perspective: new Set<number>(),
    franchise: new Set<number>(),
    series: new Set<number>(),
    company: new Set<number>(),
    platform: new Set<number>(),
  }
  const note = (set: Set<number>, values: readonly number[]) => {
    for (const value of values) set.add(value)
  }

  const libraryGames: LibraryGame[] = []
  for (const entry of entryRows) {
    // Archived, it is in no view, count or answer (spec 7.4); private, in its own account's only.
    if (entry.archivedAt !== null || (entry.isPrivate && !mine)) continue
    const versions = versionsByEntry.get(entry.id) ?? []
    const primary = versions.find((version) => version.relation === 'primary')
    // An entry without a primary cannot be shown. The schema makes one hard to lose.
    if (!primary) continue

    const owned = copiesByEntry.get(entry.id) ?? []
    // The copy chosen for display stands first; the rest keep the order they were added in.
    const ordered = [
      ...owned.filter((copy) => copy.id === entry.displayCopyId),
      ...owned.filter((copy) => copy.id !== entry.displayCopyId),
    ]
    const gameCopies = ordered.map((copy): LibraryCopy => {
      const result: LibraryCopy = { platform: copy.platformId, format: copy.format }
      const version = copy.gameId ? gameById.get(copy.gameId) : undefined
      if (version?.cover && version.cover.id !== primary.cover?.id) result.cover = version.cover.id
      if (copy.stores.length > 0) result.stores = copy.stores
      return result
    })

    const game: LibraryGame = {
      slug: primary.slug,
      title: primary.title,
      status: entry.status,
      addedOn: dayOf(entry.addedAt),
      minutes: minutesOf(entry),
      igdbRatingCount: primary.igdbRatingCount,
      kind: primary.kind,
      featured: entry.featured,
      hasNotes: Boolean(entry.notes) && entry.notesPublic,
      copies: gameCopies,
      genres: primary.genres,
      themes: primary.themes,
      modes: primary.modes,
      perspectives: primary.perspectives,
      platforms: union(versions.map((version) => version.platforms)),
      franchises: primary.franchises,
      series: primary.series,
      developers: primary.developers,
      publishers: primary.publishers,
      tags: (tagsByEntry.get(entry.id) ?? []).sort((a, b) => a - b),
    }
    if (entry.rating !== null) game.rating = entry.rating
    if (entry.completedOn) game.completedOn = entry.completedOn
    if (entry.status === 'wishlist' && entry.wanted?.length) game.wanted = entry.wanted
    if (entry.status === 'wishlist' && entry.wantedStores?.length) {
      game.wantedStores = entry.wantedStores
    }
    if (entry.isPrivate) game.private = true
    if (primary.adultsOnly || primary.themes.includes(EROTIC) || primary.adultOnSteam)
      game.adult = true
    if (primary.ages?.length) game.ages = primary.ages
    if (primary.releasedOn) {
      game.releasedOn = primary.releasedOn
      game.year = Number(primary.releasedOn.slice(0, 4))
    }
    if (primary.igdbRating !== null) game.igdbRating = primary.igdbRating
    const length = lengthMinutes(primary.length ?? undefined)
    if (length) game.length = length
    const hasty = primary.length?.hastily
    const share = length && hasty ? Math.round((hasty / length) * 100) : 0
    if (share > 0 && share < 100) game.hastyShare = share
    if (primary.cover) {
      game.cover = primary.cover.id
      game.coverRatio = Math.round((primary.cover.width / primary.cover.height) * 100)
    }
    if (primary.smallCover && primary.smallCover.id !== game.cover)
      game.smallCover = primary.smallCover.id
    if (primary.steamBanner) {
      game.banner = primary.steamBanner.id
      game.bannerTitled = true
    } else if (primary.artForBanner) game.banner = primary.artForBanner
    if (primary.colors) game.colors = primary.colors
    if (primary.thumbhash) game.hash = primary.thumbhash

    note(used.genre, game.genres)
    note(used.theme, game.themes)
    note(used.mode, game.modes)
    note(used.perspective, game.perspectives)
    note(used.franchise, game.franchises)
    note(used.series, game.series)
    note(used.company, game.developers)
    note(used.company, game.publishers)
    note(used.platform, game.platforms)
    note(
      used.platform,
      game.copies.map((copy) => copy.platform),
    )

    libraryGames.push(game)
  }

  // A stable order for the file itself. Views sort it their own way.
  libraryGames.sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))

  const names = emptyNames()
  if (libraryGames.length > 0) {
    for (const row of vocabRows) {
      if (row.kind === 'keyword') continue
      if (!used[row.kind].has(row.id)) continue
      names[row.kind].push({ id: row.id, name: row.name, slug: row.slug } satisfies Named)
    }
    for (const kind of [
      'genre',
      'theme',
      'mode',
      'perspective',
      'franchise',
      'series',
      'company',
    ] as const) {
      names[kind].sort(byId)
    }
    names.platform = platformRows
      .filter((row) => used.platform.has(row.igdbId))
      .map((row) => ({
        platform: {
          igdbId: row.igdbId,
          key: row.key,
          name: row.name,
          short: row.short,
          family: row.family,
          shape: row.shape,
          plastic: row.plastic,
          ...(row.generation === null ? {} : { generation: row.generation }),
        },
      }))
      .sort((a, b) => comparePlatforms(a.platform, b.platform))
      .map(({ platform }): LibraryPlatform => {
        const { igdbId, ...rest } = platform
        return { id: igdbId, ...rest }
      })
    names.tag = tagRows.map((tag) => ({ name: tag.name, slug: tag.slug }))
  }

  return { version, games: libraryGames, names }
}

/**
 * What a game's page shows beyond the library file, for the game whose
 * primary version has this slug. Nothing for a slug that is no game's
 * address, including a version folded into another game.
 */
export const readGameExtras = async (
  db: Executor,
  libraryId: string,
  slug: string,
): Promise<GameExtras | undefined> => {
  const [primary] = await db
    .select({ entryId: entryVersions.entryId, relation: entryVersions.relation })
    .from(games)
    .innerJoin(entryVersions, eq(entryVersions.gameId, games.id))
    .where(and(eq(games.slug, slug), eq(entryVersions.userId, libraryId)))
  if (!primary || primary.relation !== 'primary') return undefined

  const [entryRows, versionRows, fromProviders, keptProgress, steamRows] = await Promise.all([
    db
      .select({ notes: entries.notes, notesPublic: entries.notesPublic })
      .from(entries)
      .where(and(eq(entries.id, primary.entryId), isNull(entries.archivedAt))),
    db
      .select({
        relation: entryVersions.relation,
        versionTitle: games.versionTitle,
        summary: games.summary,
        storyline: games.storyline,
        artworks: games.artworks,
        screenshots: games.screenshots,
        videos: games.videos,
        releases: games.releases,
        length: games.length,
        igdbUrl: games.igdbUrl,
        gameId: games.id,
        storeIds: games.storeIds,
        storeLinks: games.storeLinks,
        steamReviews: games.steamReviews,
        steamPage: games.steamPage,
        steamDescription: games.steamDescription,
      })
      .from(entryVersions)
      .innerJoin(games, eq(games.id, entryVersions.gameId))
      .where(eq(entryVersions.entryId, primary.entryId)),
    // The providers with achievements for it (issue 72): those that put one of its copies on
    // the shelf, and those whose progress for one was kept after a disconnect.
    db
      .selectDistinct({ source: sourceItems.source })
      .from(sourceItems)
      .innerJoin(copies, eq(copies.id, sourceItems.copyId))
      .where(
        and(
          eq(copies.entryId, primary.entryId),
          inArray(sourceItems.source, [...achievementProviders]),
        ),
      ),
    db
      .selectDistinct({ setId: achievementProgress.setId })
      .from(achievementProgress)
      .innerJoin(copies, eq(copies.id, achievementProgress.copyId))
      .where(and(eq(copies.entryId, primary.entryId), progressStayed)),
    // The app Steam listed it under, whatever IGDB lists: its page is the one I bought.
    db
      .select({ storeId: sourceItems.storeId })
      .from(sourceItems)
      .innerJoin(copies, eq(copies.id, sourceItems.copyId))
      .where(and(eq(copies.entryId, primary.entryId), eq(sourceItems.source, 'steam')))
      .orderBy(desc(sourceItems.minutes))
      .limit(1),
  ])
  const entry = entryRows[0]
  const main = versionRows.find((row) => row.relation === 'primary')
  if (!entry || !main) return undefined
  const providers = new Set<AchievementProvider>()
  for (const { source } of fromProviders) if (isAchievementProvider(source)) providers.add(source)
  for (const { setId } of keptProgress) {
    const provider = setId.slice(0, setId.indexOf(':'))
    if (isAchievementProvider(provider)) providers.add(provider)
  }

  // Its store page on Steam first, and IGDB's record for what the store leaves empty (ADR 010).
  const shown = steamFirst(
    {
      artworks: main.artworks,
      screenshots: main.screenshots,
      ...(main.summary ? { summary: main.summary } : {}),
    },
    main.steamPage ?? undefined,
  )
  const extras: GameExtras = {
    artworks: shown.artworks,
    screenshots: shown.screenshots,
    videos: main.videos ?? [],
    // The primary's releases first, then each version's.
    releases: [main, ...versionRows.filter((row) => row !== main)].map((row) => row.releases),
    notesPublic: entry.notesPublic,
  }
  if (main.versionTitle) extras.versionTitle = main.versionTitle
  if (shown.summary) extras.summary = shown.summary
  if (main.steamDescription) extras.description = main.steamDescription
  if (main.storyline) extras.storyline = main.storyline
  if (main.length) extras.length = main.length
  if (main.igdbUrl) extras.igdbUrl = main.igdbUrl
  const app = steamRows[0]?.storeId
  extras.storeLinks = mergeStoreLinks([
    app ? [steamStoreLink(app)] : [],
    ...[main, ...versionRows.filter((row) => row !== main)].map(linksOfRecord),
  ])
  // Across its versions, the one most people reviewed: a game's editions can each have a page.
  const steamReviews = versionRows
    .flatMap((row) => row.steamReviews ?? [])
    .sort((a, b) => b.count - a.count)[0]
  if (steamReviews) extras.steamReviews = steamReviews
  const shelfScore = await readShelfScore(
    db,
    versionRows.map((row) => row.gameId),
  )
  if (shelfScore) extras.shelfScore = shelfScore
  if (entry.notes) extras.notes = entry.notes
  if (providers.size > 0) extras.achievements = [...providers]
  return extras
}

/**
 * What people on Shelf gave a game, any of these being its versions (spec 7.11):
 * the one read across libraries, and it gives back a sum and nothing of whose.
 * Only what its account already shows anyone counts: no private shelf, no game
 * kept private, nothing archived.
 */
export const readShelfScore = async (
  db: Executor,
  gameIds: readonly string[],
): Promise<ShelfScore | undefined> => {
  const [found] = await db
    .select({ count: count(), rating: avg(entries.rating) })
    .from(entries)
    .innerJoin(users, eq(users.id, entries.userId))
    .where(
      and(
        isNotNull(entries.rating),
        isNull(entries.archivedAt),
        eq(entries.isPrivate, false),
        eq(users.shelfPublic, true),
        inArray(
          entries.id,
          db
            .select({ id: entryVersions.entryId })
            .from(entryVersions)
            .where(inArray(entryVersions.gameId, [...gameIds])),
        ),
      ),
    )
  if (!found?.count || found.rating === null) return undefined
  return { rating: Number(found.rating), count: found.count }
}

/**
 * Every game's keywords, by its slug, with the names of the keywords used:
 * the second file. Keywords are many (thousands across a library), so the
 * library file leaves them out and this is fetched the first time a
 * filter asks for one. It holds the games `readLibrary` does: none archived
 * (spec 7.4), and a private one only when `mine`, for its own account (spec 11.1).
 */
export const readKeywords = async (
  db: Executor,
  libraryId: string,
  { mine = false }: { mine?: boolean } = {},
): Promise<GameKeywords> => {
  const rows = await db
    .select({ slug: games.slug, keywords: games.keywords })
    .from(entryVersions)
    .innerJoin(entries, eq(entries.id, entryVersions.entryId))
    .innerJoin(games, eq(games.id, entryVersions.gameId))
    .where(
      and(
        eq(entryVersions.relation, 'primary'),
        eq(entryVersions.userId, libraryId),
        isNull(entries.archivedAt),
        ...(mine ? [] : [eq(entries.isPrivate, false)]),
      ),
    )
  const used = new Set(rows.flatMap((row) => row.keywords))
  const names =
    used.size === 0
      ? []
      : (await db.select().from(vocab).where(eq(vocab.kind, 'keyword')))
          .filter((row) => used.has(row.id))
          .map((row): Named => ({ id: row.id, name: row.name, slug: row.slug }))
          .sort(byId)
  const byGame: Record<string, number[]> = {}
  for (const row of rows) if (row.keywords.length > 0) byGame[row.slug] = row.keywords
  return { names, games: byGame }
}

/**
 * A game as its owner edits it: the ids the edits need, the notes whether or
 * not they are public, the versions folded into it, and every platform it
 * could be owned on. Only for its library's owner: the caller checks. An
 * entry of another library is not found.
 */
export const readOwnerGame = async (
  db: Executor,
  libraryId: string,
  entryId: string,
): Promise<OwnerGame | undefined> => {
  const [
    entryRows,
    versionRows,
    copyRows,
    timeRows,
    trackedRows,
    tagRows,
    steamRows,
    playedRows,
    troubleRows,
  ] = await Promise.all([
    db
      .select()
      .from(entries)
      .where(
        and(eq(entries.id, entryId), eq(entries.userId, libraryId), isNull(entries.archivedAt)),
      ),
    db
      .select({
        gameId: games.id,
        igdbId: games.igdbId,
        storeIds: games.storeIds,
        storeLinks: games.storeLinks,
        slug: games.slug,
        title: games.title,
        relation: entryVersions.relation,
        kind: games.kind,
        year: games.year,
        platforms: games.platforms,
        ...thumbnailCover,
      })
      .from(entryVersions)
      .innerJoin(games, eq(games.id, entryVersions.gameId))
      .where(eq(entryVersions.entryId, entryId)),
    db
      .select({
        id: copies.id,
        platformId: copies.platformId,
        format: copies.format,
        stores: copies.stores,
      })
      .from(copies)
      .where(eq(copies.entryId, entryId))
      .orderBy(copies.createdAt, sql`rowid`),
    db
      .select({ source: playTime.source, copyId: playTime.copyId, minutes: playTime.minutes })
      .from(playTime)
      .where(eq(playTime.entryId, entryId)),
    trackedSeconds(db, [entryId]),
    db
      .select({ name: tags.name })
      .from(entryTags)
      .innerJoin(tags, eq(tags.id, entryTags.tagId))
      .where(eq(entryTags.entryId, entryId))
      .orderBy(tags.name),
    // The Steam apps the sync found I own, feeding this game's copies (spec 7.7).
    db
      .select({
        storeId: sourceItems.storeId,
        igdbId: sourceItems.igdbId,
        minutes: sourceItems.minutes,
      })
      .from(sourceItems)
      .innerJoin(copies, eq(copies.id, sourceItems.copyId))
      .where(
        and(
          eq(sourceItems.userId, libraryId),
          eq(sourceItems.source, 'steam'),
          eq(copies.entryId, entryId),
        ),
      ),
    // Its last play on any platform, which a finish without a day takes (spec 7.3).
    db
      .select({ last: sql<number | null>`max(${sourceItems.lastPlayedAt})` })
      .from(sourceItems)
      .innerJoin(copies, eq(copies.id, sourceItems.copyId))
      .where(and(eq(sourceItems.userId, libraryId), eq(copies.entryId, entryId))),
    // The linked platforms whose last read failed: what they report may be behind.
    db
      .select({ source: platformLinks.source })
      .from(platformLinks)
      .where(and(eq(platformLinks.userId, libraryId), isNotNull(platformLinks.problem))),
  ])
  const entry = entryRows[0]
  const primary = versionRows.find((row) => row.relation === 'primary')
  if (!entry || !primary) return undefined

  const platformIds = union([
    ...versionRows.map((row) => row.platforms),
    copyRows.map((copy) => copy.platformId),
  ])
  const platformRows =
    platformIds.length > 0
      ? await db.select().from(platforms).where(inArray(platforms.igdbId, platformIds))
      : []

  const reading = await accountsReading(
    db,
    libraryId,
    copyRows.map((copy) => copy.id),
  )
  const owned: OwnerGame = {
    entryId,
    slug: primary.slug,
    title: primary.title,
    status: entry.status,
    wanted: entry.status === 'wishlist' ? (entry.wanted ?? []) : [],
    wantedStores: entry.status === 'wishlist' ? (entry.wantedStores ?? []) : [],
    soldOn: mergeStoreLinks(versionRows.map(linksOfRecord)).map((link) => link.store),
    private: entry.isPrivate,
    notesPublic: entry.notesPublic,
    // Not rounded down to whole minutes: a few seconds counted still show as something.
    tracked: (Number(trackedRows[0]?.seconds) || 0) / 60,
    ...(entry.idleMinutes === null ? {} : { idle: entry.idleMinutes }),
    copies: copyRows.map((copy) => {
      const synced = timeRows.flatMap((row) =>
        row.copyId === copy.id && row.source !== 'manual'
          ? [{ source: row.source as SyncSource, minutes: row.minutes }]
          : [],
      )
      const readFrom = reading.get(copy.id)
      return {
        ...copy,
        ...(synced.length > 0 ? { synced } : {}),
        ...(readFrom ? { readFrom } : {}),
      }
    }),
    tags: tagRows.map((tag) => tag.name),
    versions: [primary, ...versionRows.filter((row) => row !== primary)].map((row) => ({
      gameId: row.gameId,
      slug: row.slug,
      title: row.title,
      relation: row.relation,
      kind: row.kind,
      ...(row.year === null ? {} : { year: row.year }),
      platforms: row.platforms,
      ...(row.cover ? { cover: row.cover.id } : {}),
      ...(row.colors ? { colors: row.colors } : {}),
      ...(row.thumbhash ? { hash: row.thumbhash } : {}),
    })),
    platforms: platformRows
      .map((row) => ({
        platform: {
          igdbId: row.igdbId,
          key: row.key,
          name: row.name,
          short: row.short,
          family: row.family,
          shape: row.shape,
          plastic: row.plastic,
          ...(row.generation === null ? {} : { generation: row.generation }),
        },
      }))
      .sort((a, b) => comparePlatforms(a.platform, b.platform))
      .map(({ platform }) => ({
        id: platform.igdbId,
        key: platform.key,
        name: platform.name,
        short: platform.short,
      })),
  }
  if (entry.rating !== null) owned.rating = entry.rating
  if (entry.completedOn) owned.completedOn = entry.completedOn
  // On a platform, or in a session Shelf for Windows counted: a game from outside the big stores
  // has only the app to say when.
  const last = Math.max(playedRows[0]?.last ?? 0, Number(trackedRows[0]?.last) || 0)
  if (last > 0) owned.lastPlayedOn = dayOf(last)
  const reporting = new Set(
    owned.copies.flatMap((copy) => copy.synced ?? []).map((each) => each.source),
  )
  const behind = troubleRows.map((row) => row.source).filter((source) => reporting.has(source))
  if (behind.length > 0) owned.behind = behind
  if (entry.notes) owned.notes = entry.notes
  const steam = steamAppsOf(primary.igdbId, steamRows, [
    primary,
    ...versionRows.filter((row) => row !== primary),
  ])
  if (steam) owned.steam = steam
  return owned
}

/**
 * My computers with Shelf for Windows, in the order Shelf first heard of them, which never changes:
 * an unnamed one is called by its place in it. Only for its library's owner: the caller checks.
 */
export const readDevices = async (db: Executor, libraryId: string): Promise<Device[]> => {
  const rows = await db
    .select()
    .from(devices)
    .where(eq(devices.userId, libraryId))
    .orderBy(devices.createdAt, devices.id)
  return rows.map((row, index) => ({
    id: row.id,
    number: index + 1,
    ...(row.name ? { name: row.name } : {}),
    ...(row.firstSeenAt === null ? {} : { firstSeenAt: row.firstSeenAt }),
    ...(row.lastSeenAt === null ? {} : { lastSeenAt: row.lastSeenAt }),
  }))
}

/**
 * What Shelf for Windows counted, by game, in seconds, of a list of entries or a query for them, and
 * when its latest session ended.
 */
const trackedSeconds = (db: Executor, ids: SQLWrapper | string[]) =>
  db
    .select({
      entryId: playSessions.entryId,
      seconds: sql<number>`sum(${playSessions.seconds})`,
      last: sql<number | null>`max(${playSessions.endedAt})`,
    })
    .from(playSessions)
    .where(inArray(playSessions.entryId, ids as string[]))
    .groupBy(playSessions.entryId)

/** Rows of what stores report, by game, each on its copy's platform when it has one. */
const reportsByEntry = (
  rows: readonly { entryId: string; source: string; platform: number | null; minutes: number }[],
) => {
  const byEntry = new Map<string, StoreReport[]>()
  for (const { entryId, source, platform, minutes } of rows) {
    if (source === 'manual') continue
    const list = byEntry.get(entryId) ?? []
    list.push({
      source: source as SyncSource,
      ...(platform === null ? {} : { platform }),
      minutes: Number(minutes) || 0,
    })
    byEntry.set(entryId, list)
  }
  return byEntry
}

/** Every game's time, from rows of what its stores report and of what the app counted. */
const gameTimes = (
  reported: readonly {
    entryId: string
    source: string
    platform: number | null
    minutes: number
  }[],
  tracked: readonly { entryId: string; seconds: number }[],
) => {
  const byEntry = reportsByEntry(reported)
  const seconds = new Map(tracked.map((row) => [row.entryId, Number(row.seconds) || 0]))
  return new Map(
    [...new Set([...byEntry.keys(), ...seconds.keys()])].map((entryId) => [
      entryId,
      gameTimeOf(trackedMinutes(seconds.get(entryId) ?? 0), byEntry.get(entryId) ?? []),
    ]),
  )
}

/**
 * Each of my games' entry and apps on Steam (spec 7.7), worked out as one
 * game's `steam` is: what Ready to play in the desktop app matches against
 * what this computer has. Archived games are not on the shelf, so not here.
 * Only for its library's owner: the caller checks.
 */
export const readOwnerPlay = async (db: Executor, libraryId: string): Promise<PlayableGame[]> => {
  const [versionRows, steamRows] = await Promise.all([
    db
      .select({
        entryId: entryVersions.entryId,
        relation: entryVersions.relation,
        slug: games.slug,
        igdbId: games.igdbId,
        storeIds: games.storeIds,
      })
      .from(entryVersions)
      .innerJoin(entries, eq(entries.id, entryVersions.entryId))
      .innerJoin(games, eq(games.id, entryVersions.gameId))
      .where(and(eq(entries.userId, libraryId), isNull(entries.archivedAt))),
    db
      .select({
        entryId: copies.entryId,
        storeId: sourceItems.storeId,
        igdbId: sourceItems.igdbId,
        minutes: sourceItems.minutes,
      })
      .from(sourceItems)
      .innerJoin(copies, eq(copies.id, sourceItems.copyId))
      .where(and(eq(sourceItems.userId, libraryId), eq(sourceItems.source, 'steam'))),
  ])
  const versionsOf = byEntry(versionRows)
  const itemsOf = byEntry(steamRows)
  return [...versionsOf]
    .flatMap(([entryId, versions]) => {
      const primary = versions.find((row) => row.relation === 'primary')
      if (!primary) return []
      const steam = steamAppsOf(primary.igdbId, itemsOf.get(entryId) ?? [], [
        primary,
        ...versions.filter((row) => row !== primary),
      ])
      return [{ slug: primary.slug, entryId, steam: steam?.known ?? [] }]
    })
    .sort((a, b) => a.slug.localeCompare(b.slug))
}

/** Which of a library's games are on Steam, and as which apps: what `appsOfGames` decides from. */
const readSteamClaims = async (db: Executor, libraryId: string, archived: boolean) => {
  const [versionRows, ownedRows] = await Promise.all([
    db
      .select({
        entryId: entryVersions.entryId,
        relation: entryVersions.relation,
        rating: entries.rating,
        isPrivate: entries.isPrivate,
        archivedAt: entries.archivedAt,
        storeIds: games.storeIds,
      })
      .from(entryVersions)
      .innerJoin(entries, eq(entries.id, entryVersions.entryId))
      .innerJoin(games, eq(games.id, entryVersions.gameId))
      .where(and(eq(entries.userId, libraryId), archived ? undefined : isNull(entries.archivedAt))),
    db
      .select({ entryId: copies.entryId, app: sourceItems.storeId })
      .from(sourceItems)
      .innerJoin(copies, eq(copies.id, sourceItems.copyId))
      .where(and(eq(sourceItems.userId, libraryId), eq(sourceItems.source, 'steam'))),
  ])
  const held = new Map(versionRows.map((row) => [row.entryId, row]))
  const claims = [
    ...ownedRows.map((row): AppClaim => ({ ...row, by: 'owned' })),
    ...versionRows.flatMap((row) =>
      row.storeIds.flatMap((store): AppClaim[] =>
        store.source === 'steam'
          ? [
              {
                entryId: row.entryId,
                app: store.uid,
                by: row.relation === 'primary' ? 'game' : 'version',
              },
            ]
          : [],
      ),
    ),
  ].filter((claim) => held.has(claim.entryId))
  return { held, claims }
}

/**
 * Every Steam app of a library's games, with the game's score (ADR 013). Archived games are left
 * out, as everywhere. Which game an app is comes from `appsOfGames`.
 */
export const readSteamScores = async (
  db: Executor,
  libraryId: string,
): Promise<Map<string, SteamScore>> => {
  const { held, claims } = await readSteamClaims(db, libraryId, false)
  return new Map(
    [...appsOfGames(claims)].map(([app, entryId]) => [
      app,
      { entryId, score: held.get(entryId)?.rating ?? null },
    ]),
  )
}

/**
 * Every Steam app of a library's games, with the games it may be, whether any is private and
 * whether all are archived (ADR 013). Unlike a score, an app two games claim alike is told for
 * both: better one hidden too many, but never archived while one of them is on the shelf. Archived
 * games count as private too: one brought back still is.
 */
export const readSteamPrivacy = async (
  db: Executor,
  libraryId: string,
): Promise<Map<string, { entryIds: string[]; private: boolean; archived: boolean }>> => {
  const { held, claims } = await readSteamClaims(db, libraryId, true)
  return new Map(
    [...gamesOfApps(claims)].map(([app, entryIds]) => [
      app,
      {
        entryIds: [...entryIds],
        private: [...entryIds].some((id) => held.get(id)?.isPrivate),
        archived: [...entryIds].every((id) => (held.get(id)?.archivedAt ?? null) !== null),
      },
    ]),
  )
}

const byEntry = <Row extends { entryId: string }>(rows: readonly Row[]) => {
  const grouped = new Map<string, Row[]>()
  for (const row of rows) {
    const group = grouped.get(row.entryId)
    if (group) group.push(row)
    else grouped.set(row.entryId, [row])
  }
  return grouped
}

/**
 * A game's apps on Steam (spec 7.7). The one I own is the app of a Steam
 * item on one of its copies: the main version's first, since a game with
 * its expanded edition can have both, then the one played most. The other
 * apps I own follow, then IGDB's own list, for the desktop app to look up in
 * Steam.
 */
const steamAppsOf = (
  primaryIgdbId: number | null,
  items: readonly { storeId: string; igdbId: number | null; minutes: number }[],
  versions: readonly { storeIds: readonly StoreId[] }[],
): SteamApps | undefined => {
  const mine = [...items]
    .sort(
      (a, b) =>
        Number(b.igdbId === primaryIgdbId) - Number(a.igdbId === primaryIgdbId) ||
        b.minutes - a.minutes,
    )
    .map((item) => item.storeId)
  const known = union([
    mine,
    ...versions.map((version) =>
      version.storeIds.flatMap((store) => (store.source === 'steam' ? [store.uid] : [])),
    ),
  ])
  if (known.length === 0) return undefined
  return mine[0] ? { owned: mine[0], known } : { known }
}

/**
 * My unsorted games, with what helps me place them (spec 4.5): each one's
 * hours and last play on every source that reported it, and how many games
 * the library has in each status. One batch, so the tally and the list are
 * the same moment's.
 */
/** How many games stand in each status: the library's own counts, filter or none. */
/** Whether an account's own private games are left out of its own reads too (spec 11.1). */
type Own = { hidePrivate?: boolean }

/** The condition an own read adds to leave them out, when the account asks for it. */
const seenByOwner = (hidePrivate: boolean) =>
  hidePrivate ? eq(entries.isPrivate, false) : undefined

const statusCounts = (db: Db, libraryId: string, hidePrivate: boolean) =>
  db
    .select({ status: entries.status, count: sql<number>`count(*)` })
    .from(entries)
    .where(and(eq(entries.userId, libraryId), isNull(entries.archivedAt), seenByOwner(hidePrivate)))
    .groupBy(entries.status)

const tallyOf = (rows: readonly { status: string; count: number }[]): Tally => {
  const tally = emptyTally()
  for (const row of rows) if (isStatus(row.status)) tally[row.status] = Number(row.count)
  return tally
}

/** The tally alone, for the page that sets a new shelf up: no game is read. */
export const readStanding = async (
  db: Db,
  libraryId: string,
  { hidePrivate = false }: Own = {},
): Promise<Standing> => {
  const [versionRow, statusRows] = await db.batch([
    db
      .select({ version: libraries.version })
      .from(libraries)
      .where(eq(libraries.userId, libraryId))
      .limit(1),
    statusCounts(db, libraryId, hidePrivate),
  ])
  return { version: versionRow[0]?.version ?? 0, tally: tallyOf(statusRows) }
}

/** Whether a library has any private game, and any adult one (spec 3.13): what there is to hide. */
export type Holds = { private: boolean; adult: boolean }

/** The archived count too: Organize lists them. */
export const readHolds = async (db: Db, libraryId: string): Promise<Holds> => {
  const [privateRows, adultRows] = await db.batch([
    db
      .select({ id: entries.id })
      .from(entries)
      .where(and(eq(entries.userId, libraryId), eq(entries.isPrivate, true)))
      .limit(1),
    db
      .select({ id: entryVersions.entryId })
      .from(entryVersions)
      .innerJoin(games, eq(games.id, entryVersions.gameId))
      .where(
        and(
          eq(entryVersions.userId, libraryId),
          eq(entryVersions.relation, 'primary'),
          or(
            eq(games.adultsOnly, true),
            sql`${adultOnSteam}`,
            sql`exists (select 1 from json_each(${games.themes}) where value = ${EROTIC})`,
          ),
        ),
      )
      .limit(1),
  ])
  return { private: privateRows.length > 0, adult: adultRows.length > 0 }
}

export const readUnsorted = async (
  db: Db,
  libraryId: string,
  { hidePrivate = false }: Own = {},
): Promise<Placing> => {
  const waiting = sql`(select ${entries.id} from ${entries} where ${entries.userId} = ${libraryId} and ${entries.status} = 'unsorted')`
  const [
    versionRow,
    statusRows,
    entryRows,
    copyRows,
    timeRows,
    trackedRows,
    playedRows,
    platformRows,
  ] = await db.batch([
    db
      .select({ version: libraries.version })
      .from(libraries)
      .where(eq(libraries.userId, libraryId))
      .limit(1),
    statusCounts(db, libraryId, hidePrivate),
    db
      .select({
        entryId: entries.id,
        rating: entries.rating,
        addedAt: entries.addedAt,
        displayCopyId: entries.displayCopyId,
        idleMinutes: entries.idleMinutes,
        slug: games.slug,
        title: games.title,
        year: games.year,
        ...thumbnailCover,
        themes: games.themes,
        adultsOnly: games.adultsOnly,
        adultOnSteam,
      })
      .from(entries)
      .innerJoin(
        entryVersions,
        and(eq(entryVersions.entryId, entries.id), eq(entryVersions.relation, 'primary')),
      )
      .innerJoin(games, eq(games.id, entryVersions.gameId))
      .where(
        and(
          eq(entries.userId, libraryId),
          eq(entries.status, 'unsorted'),
          isNull(entries.archivedAt),
          seenByOwner(hidePrivate),
        ),
      ),
    db
      .select({ id: copies.id, entryId: copies.entryId, platformId: copies.platformId })
      .from(copies)
      .where(sql`${copies.entryId} in ${waiting}`)
      .orderBy(copies.createdAt, sql`rowid`),
    db
      .select({
        entryId: playTime.entryId,
        source: playTime.source,
        platform: copies.platformId,
        minutes: sql<number>`sum(${playTime.minutes})`,
      })
      .from(playTime)
      .leftJoin(copies, eq(copies.id, playTime.copyId))
      .where(sql`${playTime.entryId} in ${waiting}`)
      .groupBy(playTime.entryId, playTime.source, copies.platformId),
    trackedSeconds(db, waiting),
    db
      .select({
        entryId: copies.entryId,
        source: sourceItems.source,
        last: sql<number | null>`max(${sourceItems.lastPlayedAt})`,
      })
      .from(sourceItems)
      .innerJoin(copies, eq(copies.id, sourceItems.copyId))
      .where(and(eq(sourceItems.userId, libraryId), sql`${copies.entryId} in ${waiting}`))
      .groupBy(copies.entryId, sourceItems.source),
    db.select().from(platforms),
  ])

  const tally = tallyOf(statusRows)

  // The copy shown when the game stands once comes first, as on the shelf.
  const shownCopy = new Map(entryRows.map((row) => [row.entryId, row.displayCopyId]))
  const platformsOf = new Map<string, number[]>()
  for (const copy of copyRows) {
    const list = platformsOf.get(copy.entryId) ?? []
    if (copy.id === shownCopy.get(copy.entryId)) list.unshift(copy.platformId)
    else list.push(copy.platformId)
    platformsOf.set(copy.entryId, list)
  }

  const playedOf = new Map<string, Map<SyncSource, PlayedOn>>()
  const playedOn = (entryId: string, source: SyncSource): PlayedOn => {
    const bySource = playedOf.get(entryId) ?? new Map<SyncSource, PlayedOn>()
    playedOf.set(entryId, bySource)
    const found = bySource.get(source) ?? { source, minutes: 0 }
    bySource.set(source, found)
    return found
  }
  for (const row of timeRows) {
    if (row.source !== 'manual') {
      playedOn(row.entryId, row.source).minutes += Number(row.minutes) || 0
    }
  }
  const trackedOf = new Map(
    trackedRows.map((row) => [row.entryId, trackedMinutes(Number(row.seconds) || 0)]),
  )
  const reportsOf = reportsByEntry(timeRows)
  // Every source that feeds a copy says so, played there or not.
  for (const row of playedRows) {
    const played = playedOn(row.entryId, row.source)
    if (row.last !== null && row.last > 0) played.lastPlayedAt = row.last
  }

  const unsorted = entryRows.map((row): UnsortedGame => {
    const played = [...(playedOf.get(row.entryId)?.values() ?? [])]
    const game: UnsortedGame = {
      entryId: row.entryId,
      slug: row.slug,
      title: row.title,
      addedOn: dayOf(row.addedAt),
      // The shelf's rule (ADR 003).
      minutes: playedMinutes(
        gameTimeOf(trackedOf.get(row.entryId) ?? 0, reportsOf.get(row.entryId) ?? []),
        row.idleMinutes ?? 0,
      ),
      platforms: [...new Set(platformsOf.get(row.entryId) ?? [])],
      played: played.sort((a, b) => b.minutes - a.minutes),
    }
    if (row.year !== null) game.year = row.year
    if (row.rating !== null) game.rating = row.rating
    if (row.cover) game.cover = row.cover.id
    if (row.colors) game.colors = row.colors
    if (row.thumbhash) game.hash = row.thumbhash
    if (row.adultsOnly || row.themes.includes(EROTIC) || row.adultOnSteam) game.adult = true
    return game
  })

  const used = new Set(unsorted.flatMap((game) => game.platforms))
  const labels = platformRows
    .filter((row) => used.has(row.igdbId))
    .map((row) => ({
      igdbId: row.igdbId,
      key: row.key,
      name: row.name,
      short: row.short,
      family: row.family,
      shape: row.shape,
      plastic: row.plastic,
      ...(row.generation === null ? {} : { generation: row.generation }),
    }))
    .sort(comparePlatforms)
    .map((platform) => ({
      id: platform.igdbId,
      key: platform.key,
      name: platform.name,
      short: platform.short,
    }))

  return {
    version: versionRow[0]?.version ?? 0,
    games: unsorted,
    tally,
    platforms: labels,
  }
}

/**
 * My archived games, the latest first (spec 7.4): the one place they are
 * listed, on the account page, each with what it needs to be told apart and
 * brought back.
 */
export const readArchived = async (
  db: Executor,
  libraryId: string,
  { hidePrivate = false }: Own = {},
): Promise<ArchivedGame[]> => {
  const rows = await db
    .select({
      entryId: entries.id,
      slug: games.slug,
      title: games.title,
      year: games.year,
      ...thumbnailCover,
    })
    .from(entries)
    .innerJoin(
      entryVersions,
      and(eq(entryVersions.entryId, entries.id), eq(entryVersions.relation, 'primary')),
    )
    .innerJoin(games, eq(games.id, entryVersions.gameId))
    .where(
      and(eq(entries.userId, libraryId), isNotNull(entries.archivedAt), seenByOwner(hidePrivate)),
    )
    .orderBy(desc(entries.archivedAt))
  if (rows.length === 0) return []
  const owned = await db
    .select({ entryId: copies.entryId, platformId: platforms.short })
    .from(copies)
    .innerJoin(platforms, eq(platforms.igdbId, copies.platformId))
    .where(
      inArray(
        copies.entryId,
        rows.map((row) => row.entryId),
      ),
    )
  return rows.map((row) => {
    const game: ArchivedGame = {
      entryId: row.entryId,
      slug: row.slug,
      title: row.title,
      platforms: [
        ...new Set(
          owned.filter((copy) => copy.entryId === row.entryId).map((copy) => copy.platformId),
        ),
      ],
    }
    if (row.year !== null) game.year = row.year
    if (row.cover) game.cover = row.cover.id
    if (row.colors) game.colors = row.colors
    if (row.thumbhash) game.hash = row.thumbhash
    return game
  })
}

/**
 * My games whose stores report far past IGDB's time, and that I have said
 * nothing about yet: the most hours first, and none archived.
 */
export const readStoreHours = async (
  db: Executor,
  libraryId: string,
  { hidePrivate = false }: Own = {},
): Promise<StoreHoursGame[]> => {
  const rows = await db
    .select({
      entryId: entries.id,
      slug: games.slug,
      title: games.title,
      year: games.year,
      ...thumbnailCover,
      length: games.length,
    })
    .from(entries)
    .innerJoin(
      entryVersions,
      and(eq(entryVersions.entryId, entries.id), eq(entryVersions.relation, 'primary')),
    )
    .innerJoin(games, eq(games.id, entryVersions.gameId))
    .where(
      and(
        eq(entries.userId, libraryId),
        isNull(entries.archivedAt),
        isNull(entries.idleMinutes),
        isNotNull(games.length),
        seenByOwner(hidePrivate),
      ),
    )
  if (rows.length === 0) return []
  const time = await db
    .select({
      entryId: playTime.entryId,
      source: playTime.source,
      minutes: sql<number>`sum(${playTime.minutes})`,
    })
    .from(playTime)
    .where(
      sql`${playTime.entryId} in (select ${entries.id} from ${entries} where ${entries.userId} = ${libraryId})`,
    )
    .groupBy(playTime.entryId, playTime.source)
  const stores = new Map<string, Map<SyncSource, number>>()
  for (const row of time) {
    const minutes = Number(row.minutes) || 0
    if (row.source === 'manual') continue
    const bySource = stores.get(row.entryId) ?? new Map<SyncSource, number>()
    bySource.set(row.source, minutes)
    stores.set(row.entryId, bySource)
  }
  return rows
    .flatMap((row): StoreHoursGame[] => {
      const bySource = stores.get(row.entryId)
      if (!bySource) return []
      const reported = [...bySource.values()].reduce((sum, minutes) => sum + minutes, 0)
      const igdb = pastIgdb(reported, row.length ?? undefined)
      if (!igdb) return []
      const game: StoreHoursGame = {
        entryId: row.entryId,
        slug: row.slug,
        title: row.title,
        reported,
        sources: [...bySource.entries()]
          .filter(([, minutes]) => minutes > 0)
          .sort((a, b) => b[1] - a[1])
          .map(([source]) => source),
        igdb,
      }
      if (row.year !== null) game.year = row.year
      if (row.cover) game.cover = row.cover.id
      if (row.colors) game.colors = row.colors
      if (row.thumbhash) game.hash = row.thumbhash
      return [game]
    })
    .sort((a, b) => b.reported - a.reported || a.title.localeCompare(b.title))
}
