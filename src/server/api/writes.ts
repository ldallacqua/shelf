import 'server-only'

import { revalidateTag } from 'next/cache'
import { z } from 'zod'

import { imageUrl } from '@/domain/igdb/images'
import {
  refusalReasons,
  type AddedGame,
  type AddInput,
  type Answer,
  type Candidate,
  type Refusal,
  type SearchAnswer,
} from '@/domain/library/adding'
import {
  MAX_ADDITIONS,
  MAX_LINE_LENGTH,
  MAX_MATCH_LINES,
  type MatchAnswer,
} from '@/domain/library/bulk'
import { deviceName } from '@/domain/library/devices'
import { MAX_NOTES, type OwnerGame } from '@/domain/library/editing'
import { MAX_PLACED } from '@/domain/library/placing'
import { storeList } from '@/domain/library/store-list'
import { formats, kinds, relations, statuses, syncSources } from '@/domain/library/values'
import { failure } from '@/server/api/respond'
import type { Done } from '@/server/services/for-account'
import { libraryTag } from '@/server/services/library'

/**
 * The API's writes (architecture, section 16), each to the signed-in
 * account's own library: search IGDB, add, change and remove games. They
 * take the session, the same as the interface, and run the same services.
 * Each body and answer has a schema here, which the OpenAPI document is
 * made from.
 */

const platformId = z.int().positive().describe('An IGDB platform id, from GET /igdb/search')

export const apiSearchResult = z
  .object({
    igdbId: z.int(),
    slug: z.string().describe('IGDB’s address for it'),
    title: z.string(),
    year: z.int().nullable(),
    kind: z.enum(kinds),
    cover: z.url().nullable(),
    platforms: z.array(platformId).describe('The platforms it was released on'),
    alsoOn: z.array(platformId).describe('More platforms, through ports folded into it'),
    onShelf: z
      .object({
        slug: z.string(),
        title: z.string(),
        archived: z
          .string()
          .optional()
          .describe('Its entry, when it is archived: DELETE /entries/{id}/archived brings it back'),
      })
      .nullable()
      .describe('The game in the library it already is, under any version'),
  })
  .meta({ id: 'SearchResult' })

const apiPlatformLabel = z.object({
  id: platformId,
  key: z.string(),
  name: z.string(),
  short: z.string(),
})

export const apiSearchAnswer = z
  .object({
    results: z.array(apiSearchResult).describe('Up to eight, editions left out, ports folded in'),
    platforms: z.array(apiPlatformLabel),
  })
  .meta({ id: 'IgdbSearch' })

export const apiPastedLines = z
  .object({
    lines: z
      .array(
        z
          .string()
          .trim()
          .min(1)
          .max(MAX_LINE_LENGTH * 2),
      )
      .min(1)
      .max(MAX_MATCH_LINES)
      .describe(
        'Titles, one a line. A year in brackets and a platform in square brackets are understood: `Hollow Knight (2017) [Switch]`.',
      ),
  })
  .meta({ id: 'PastedLines' })

export const apiLineMatch = z
  .object({
    text: z.string().describe('The line as sent, spaces tidied'),
    title: z.string(),
    year: z.int().nullable(),
    platform: z.string().nullable().describe('What the square brackets said'),
    platformId: platformId.nullable().describe('The platform they name, when they name one'),
    confidence: z
      .enum(['exact', 'close', 'none'])
      .describe('The title as written (and the year, if given); close to it; nothing found'),
    candidates: z
      .array(apiSearchResult)
      .describe('The match first, then up to five alternatives. Empty for none.'),
  })
  .meta({ id: 'LineMatch' })

export const apiListMatch = z
  .object({
    lines: z.array(apiLineMatch).describe('One for each line sent, in order'),
    platforms: z.array(apiPlatformLabel),
    habits: z
      .object({
        order: z.array(platformId).describe('The platforms the owner owns most on, most first'),
        formats: z
          .record(z.string(), z.enum(formats))
          .describe('The format last chosen on each platform, by its id'),
      })
      .describe('What the interface proposes for each row'),
  })
  .meta({ id: 'ListMatch' })

const STORES_OF_COPY =
  'Where a download on a PC is from, as `store:` takes them; left out of any other copy'
const WANTED_STORES =
  'On the wishlist, of what it is wanted on, the stores it would be bought from on a PC'

export const apiNewGame = z
  .object({
    igdbId: z.int().positive(),
    status: z.enum(statuses).default('backlog'),
    copies: z
      .array(
        z.object({
          platform: platformId,
          format: z.enum(formats),
          stores: storeList.optional().describe(STORES_OF_COPY),
        }),
      )
      .max(30)
      .default([]),
    rating: z.number().min(0).max(10).optional().describe('Out of ten, in half steps'),
    tags: z.array(z.string().min(1).max(40)).max(20).optional(),
    completedOn: z.iso.date().optional(),
    wanted: z
      .array(platformId)
      .max(20)
      .optional()
      .describe('For a wishlist game, the platforms it is wanted on, by IGDB id'),
    wantedStores: storeList.optional().describe(WANTED_STORES),
    grouping: z
      .enum(['join', 'separate'])
      .optional()
      .describe(
        'For a game related to one in the library: fold it in, or keep it apart. Absent: what ADR 001 proposes.',
      ),
  })
  .meta({ id: 'NewGame' })

export const apiAdded = z
  .object({
    slug: z.string().describe('The game it is now, or joined: /en/u/{handle}/game/{slug}'),
    title: z.string(),
    version: z.int().describe('The library’s version after the change'),
  })
  .meta({ id: 'Added' })

export const apiNewGames = z
  .object({ games: z.array(apiNewGame).min(1).max(MAX_ADDITIONS) })
  .meta({ id: 'NewGames' })

export const apiAddUndo = z
  .object({
    entryId: z.string().min(1),
    gameId: z.string().min(1),
    newEntry: z.boolean(),
    newVersion: z.boolean(),
    copyIds: z.array(z.string().min(1)).max(30),
  })
  .describe('Exactly what one add wrote, for POST /additions/undo to take back')
  .meta({ id: 'AddUndo' })

/** A game my own library does not show me (spec 11.1), so the page names nothing it would not find. */
const apiQuiet = z
  .literal(true)
  .optional()
  .describe('Your library does not show this game: say only that it was saved')

export const apiAdditions = z
  .object({
    results: z
      .array(
        z.discriminatedUnion('added', [
          z.object({
            added: z.literal(true),
            slug: z.string(),
            title: z.string(),
            undo: apiAddUndo,
            quiet: apiQuiet,
          }),
          z.object({ added: z.literal(false), error: z.enum(refusalReasons) }),
        ]),
      )
      .describe('One for each game sent, in order. One that fails leaves the rest.'),
    version: z.int().describe('The library’s version after the change'),
  })
  .meta({ id: 'Additions' })

export const apiUndoAdditions = z
  .object({ undo: z.array(apiAddUndo).min(1).max(MAX_ADDITIONS) })
  .meta({ id: 'UndoAdditions' })

export const apiGamePatch = z
  .object({
    status: z.enum(statuses).optional(),
    wanted: z
      .array(platformId)
      .max(20)
      .nullable()
      .optional()
      .describe(
        'On the wishlist, the platforms it is wanted on, by IGDB id; kept only while it is on the wishlist',
      ),
    wantedStores: storeList.nullable().optional().describe(WANTED_STORES),
    private: z
      .boolean()
      .optional()
      .describe('Only its owner sees it: in no public page, file or answer'),
    rating: z.number().min(0).max(10).nullable().optional().describe('Out of ten; null clears it'),
    completedOn: z.iso
      .date()
      .nullable()
      .optional()
      .describe(
        'The day it was finished. A completed game left without one takes the day a linked platform last saw it played',
      ),
    notes: z.string().max(MAX_NOTES).nullable().optional(),
    notesPublic: z.boolean().optional(),
    tags: z.array(z.string().min(1).max(40)).max(20).optional().describe('All of them: replaces'),
    hoursIdle: z
      .number()
      .min(0)
      .max(100_000)
      .optional()
      .describe(
        'Of the hours its stores report, those it sat open and unplayed: they come off those hours. 0 keeps them as they are',
      ),
    mainVersion: z
      .string()
      .optional()
      .describe('A version’s id, from GET /entries/{id}: it names the game and gives its cover'),
  })
  .meta({ id: 'GamePatch' })

export const apiStatusPatch = z
  .object({
    entries: z
      .array(z.string().min(1).max(100))
      .min(1)
      .max(MAX_PLACED)
      .describe('Entries’ ids, from GET /entries/{id}'),
    status: z.enum(statuses),
  })
  .describe('Many games given one status. If any is not in the library, none changes.')
  .meta({ id: 'StatusPatch' })

export const apiRematch = z
  .object({ igdbId: z.int().positive().describe('The game on IGDB it is') })
  .describe(
    'Which game on IGDB this one is, when a sync took it for another. Its status, rating, notes, tags, copies and hours stay. If that game is in the library already, under any version, this one folds into it.',
  )
  .meta({ id: 'Rematch' })

export const apiRematched = z
  .object({
    version: z.int().describe('The library’s version after the change'),
    entryId: z.string().describe('The entry it is now: another, when it folded into one'),
    slug: z.string(),
    title: z.string(),
    merged: z.boolean().describe('It folded into the game already in the library'),
    quiet: apiQuiet,
  })
  .meta({ id: 'Rematched' })

export const apiOwnerGame = z
  .object({
    entryId: z.string(),
    slug: z.string(),
    title: z.string(),
    status: z.enum(statuses),
    wanted: z
      .array(platformId)
      .describe('On the wishlist, the platforms it is wanted on, by IGDB id; empty otherwise'),
    wantedStores: storeList.optional().describe(WANTED_STORES),
    soldOn: storeList.optional().describe('The stores it is sold on, across its versions'),
    private: z.boolean().describe('Only its owner sees it'),
    rating: z.number().min(0).max(10).optional().describe('Out of ten'),
    completedOn: z.iso.date().optional(),
    lastPlayedOn: z.iso
      .date()
      .optional()
      .describe(
        'The day a linked platform or Save State for Windows last saw it played; absent when none did',
      ),
    behind: z
      .array(z.enum(syncSources))
      .optional()
      .describe('Linked platforms reporting its hours whose last read failed: they may be behind'),
    notes: z
      .string()
      .optional()
      .describe('Whether or not they are public: this is the owner’s view'),
    notesPublic: z.boolean(),
    hoursTracked: z
      .number()
      .min(0)
      .describe('Hours Save State for Windows counted, with no time away in them'),
    hoursIdle: z
      .number()
      .min(0)
      .optional()
      .describe(
        'Of the hours its stores report, those said to have sat idle, taken off them; absent until said',
      ),
    copies: z.array(
      z.object({
        id: z.string().describe('For PATCH and DELETE /entries/{id}/copies/{copy}'),
        platform: platformId,
        format: z.enum(formats),
        stores: storeList.optional().describe(STORES_OF_COPY),
        synced: z
          .array(z.object({ source: z.enum(syncSources), hours: z.number().min(0) }))
          .optional()
          .describe('Hours a sync reports on this copy, by source'),
        readFrom: z
          .array(z.enum(syncSources))
          .optional()
          .describe(
            'Linked accounts that list this copy. While they do it cannot be removed (DELETE answers 409), and their store cannot be taken off it',
          ),
      }),
    ),
    tags: z.array(z.string()),
    versions: z.array(
      z.object({
        gameId: z.string().describe('For `mainVersion` in PATCH /entries/{id}'),
        slug: z.string(),
        title: z.string(),
        relation: z.enum(relations),
        kind: z.enum(kinds),
        year: z.int().optional(),
        platforms: z.array(z.int()),
        cover: z
          .string()
          .optional()
          .describe('An image id: IGDB’s, or its path on Steam’s image servers'),
        colors: z.array(z.string()).readonly().optional(),
        hash: z.string().optional(),
      }),
    ),
    platforms: z.array(
      z.object({ id: z.int(), key: z.string(), name: z.string(), short: z.string() }),
    ),
    steam: z
      .object({
        owned: z
          .string()
          .optional()
          .describe('The app the Steam sync found the account owns, on one of its copies'),
        known: z
          .array(z.string())
          .describe('Every app the account owns for it and every one IGDB lists, owned first'),
      })
      .optional()
      .describe('Its apps on Steam, by app id, to play it there; absent when it has none'),
  })
  .meta({ id: 'OwnerGame' })

export const apiNewCopy = z
  .object({
    platform: platformId,
    format: z.enum(formats),
    stores: storeList.optional().describe(STORES_OF_COPY),
  })
  .meta({ id: 'NewCopy' })

export const apiCopyPatch = z
  .object({
    format: z.enum(formats).optional(),
    stores: storeList.optional().describe(STORES_OF_COPY),
  })
  .refine((patch) => patch.format !== undefined || patch.stores !== undefined)
  .meta({ id: 'CopyPatch' })

export const apiRestored = z.object({ version: z.int(), slug: z.string() }).meta({ id: 'Restored' })

export const apiChanged = z
  .object({ version: z.int().describe('The library’s version after the change') })
  .meta({ id: 'Changed' })

export const apiRemoved = z
  .object({
    version: z.int(),
    title: z.string(),
    undo: z.string().describe('Kept for a day; the interface’s Undo takes it'),
  })
  .meta({ id: 'Removed' })

export const apiArchived = z
  .object({
    version: z.int(),
    entryId: z.string().describe('For DELETE /entries/{id}/archived, which brings it back'),
    title: z.string(),
  })
  .meta({ id: 'Archived' })

export const apiBroughtBack = z
  .object({ version: z.int(), slug: z.string(), title: z.string() })
  .meta({ id: 'BroughtBack' })

export const apiSeparated = z
  .object({
    version: z.int(),
    slug: z.string().describe('The new game’s address'),
    title: z.string(),
  })
  .meta({ id: 'Separated' })

export const apiArchivedGames = z
  .object({
    games: z.array(
      z.object({
        entryId: z.string(),
        slug: z.string(),
        title: z.string(),
        year: z.int().optional(),
        cover: z
          .string()
          .optional()
          .describe('An image id: IGDB’s, or its path on Steam’s image servers'),
        colors: z.array(z.string()).optional(),
        hash: z.string().optional(),
        platforms: z.array(z.string()).describe('Its copies’ platforms, by their short names'),
      }),
    ),
  })
  .meta({ id: 'ArchivedGames' })

const SEVEN_DAYS = 7 * 24 * 60 * 60

/** What Shelf for Windows sends of what it counted (ADR 005, section 12): up to 200 at once. */
export const apiPlaySessions = z
  .object({
    sessions: z
      .array(
        z.object({
          id: z.uuid().describe('The app’s own: the same session sent again is the same session'),
          game: z
            .union([
              z.object({ entry: z.string().min(1).max(100) }),
              z.object({ steam: z.string().regex(/^[0-9]{1,10}$/) }),
            ])
            .describe('The entry whose file it is, or the Steam app it was'),
          startedAt: z.number().int().min(0).describe('Milliseconds since 1970'),
          endedAt: z.number().int().min(0).describe('Milliseconds since 1970'),
          seconds: z.number().int().min(0).max(SEVEN_DAYS).describe('Played, not merely open'),
          device: z
            .uuid()
            .optional()
            .describe(
              'The computer it was played on: Save State for Windows’ own random id for it, which says nothing of the machine. Absent from an app older than 0.11.0',
            ),
        }),
      )
      .max(200),
  })
  .meta({ id: 'PlaySessions' })

export const apiPlaySessionsKept = z
  .object({
    kept: z
      .array(z.string())
      .describe(
        'The sessions kept. The rest are of games not on this shelf: send them again later',
      ),
    version: z.number().int(),
  })
  .meta({ id: 'PlaySessionsKept' })

export const apiDevices = z
  .object({
    devices: z.array(
      z.object({
        id: z.string().describe('Save State for Windows’ own random id for it'),
        name: z.string().optional().describe('The name the account gave it; absent until it has'),
        number: z
          .int()
          .min(1)
          .describe(
            'Its place among the account’s computers, in the order Save State first heard of them: what to call it until it is named',
          ),
        firstSeenAt: z
          .int()
          .optional()
          .describe('The start of its first session kept, in milliseconds since 1970'),
        lastSeenAt: z
          .int()
          .optional()
          .describe('The end of its latest session kept, in milliseconds since 1970'),
      }),
    ),
  })
  .meta({ id: 'Devices' })

export const apiDeviceName = z
  .object({
    name: deviceName
      .nullable()
      .describe('What to call it. Null, or nothing but spaces, takes its name away'),
  })
  .meta({ id: 'DeviceName' })

export const apiStoreHours = z
  .object({
    games: z.array(
      z.object({
        entryId: z.string(),
        slug: z.string(),
        title: z.string(),
        year: z.int().optional(),
        cover: z
          .string()
          .optional()
          .describe('An image id: IGDB’s, or its path on Steam’s image servers'),
        colors: z.array(z.string()).optional(),
        hash: z.string().optional(),
        hoursReported: z.number().min(0).describe('What its stores report together'),
        sources: z.array(z.enum(syncSources)).describe('The stores reporting them, the most first'),
        igdb: z.object({
          hours: z.number().min(0),
          of: z
            .enum(['completely', 'normally'])
            .describe('IGDB’s time to see everything, or else for a normal playthrough'),
        }),
      }),
    ),
  })
  .meta({ id: 'StoreHours' })

export const apiPlayable = z
  .object({
    games: z.array(
      z.object({
        slug: z.string().describe('Its address, as the library file names it'),
        entryId: z
          .string()
          .describe('Its entry: what Save State for Windows keeps a file chosen by'),
        steam: z
          .array(z.string())
          .describe(
            'Every Steam app it may be, by app id: the ones the Steam sync found the account owns, then the ones IGDB lists',
          ),
      }),
    ),
  })
  .meta({ id: 'Playable' })

const toApiResult = (result: Candidate): z.input<typeof apiSearchResult> => ({
  igdbId: result.igdbId,
  slug: result.slug,
  title: result.title,
  year: result.year ?? null,
  kind: result.kind,
  cover: result.cover ? imageUrl(result.cover.id, 'cover_big') : null,
  platforms: result.platforms,
  alsoOn: result.alsoOn,
  onShelf: result.onShelf ?? null,
})

export const toApiSearch = (answer: SearchAnswer): z.input<typeof apiSearchAnswer> => ({
  results: answer.results.map(toApiResult),
  platforms: answer.platforms,
})

export const toApiMatch = (answer: MatchAnswer): z.input<typeof apiListMatch> => ({
  lines: answer.lines.map((line) => ({
    text: line.text,
    title: line.title,
    year: line.year ?? null,
    platform: line.platform ?? null,
    platformId: line.platformId ?? null,
    confidence: line.confidence,
    candidates: line.candidates.map(toApiResult),
  })),
  platforms: answer.platforms,
  habits: answer.habits,
})

/** A new game in the API's shape, as the services take it: copies by platform id, a rating out of 100. */
export const toAddInput = ({ copies, rating, ...rest }: z.output<typeof apiNewGame>): AddInput => ({
  ...rest,
  copies: copies.map((copy) => ({
    platformId: copy.platform,
    format: copy.format,
    ...(copy.stores ? { stores: copy.stores } : {}),
  })),
  ...(rating === undefined ? {} : { rating: Math.round(rating * 10) }),
})

export const toApiAdditions = (answer: {
  results: Answer<AddedGame>[]
  version: number
}): z.input<typeof apiAdditions> => ({
  results: answer.results.map((result) =>
    result.ok
      ? {
          added: true,
          slug: result.value.slug,
          title: result.value.title,
          undo: result.value.undo,
          ...(result.value.quiet ? { quiet: true } : {}),
        }
      : { added: false, error: result.reason },
  ),
  version: answer.version,
})

/** The owner's view of a game, in the API's units: a rating out of ten, time in hours. */
export const toApiOwnerGame = ({
  rating,
  tracked,
  idle,
  copies,
  ...rest
}: OwnerGame): z.input<typeof apiOwnerGame> => ({
  ...rest,
  ...(rating === undefined ? {} : { rating: rating / 10 }),
  hoursTracked: tracked / 60,
  ...(idle === undefined ? {} : { hoursIdle: idle / 60 }),
  copies: copies.map(({ id, platformId, format, stores, synced, readFrom }) => ({
    id,
    platform: platformId,
    format,
    ...(stores ? { stores } : {}),
    ...(synced
      ? { synced: synced.map(({ source, minutes }) => ({ source, hours: minutes / 60 })) }
      : {}),
    ...(readFrom ? { readFrom } : {}),
  })),
})

const STATUS: Record<Refusal['reason'], number> = {
  'not-signed-in': 401,
  invalid: 400,
  'not-found': 404,
  conflict: 409,
  'not-kept': 503,
  igdb: 502,
  'too-many': 429,
  'not-allowed': 403,
  steam: 502,
  failed: 500,
}

const MESSAGE: Record<Refusal['reason'], string> = {
  'not-signed-in':
    'Sign in first: an account changes its own library, and the session cookie is the key.',
  invalid: 'The request is not one Save State can carry out. See /api/v1/openapi.json.',
  'not-found': 'There is no such game in your library.',
  conflict: 'That is there already.',
  'not-kept': 'This deployment keeps nothing it is given, so nothing was saved.',
  igdb: 'IGDB did not answer. Try again.',
  'too-many': 'Every account shares one IGDB allowance, and this one has used its hour. Try later.',
  'not-allowed': 'Only a moderator may do that.',
  steam: 'Steam did not answer. Try again.',
  failed: 'That did not work. Try again.',
}

/** Writes are never kept by anything between here and the account. */
const PRIVATE = { 'Cache-Control': 'private, no-store' }

/** The answer to a write: its schema checked, its library's pages drawn again on their next visit. */
export const written = <T extends z.ZodType>(
  schema: T,
  result: Done<z.input<T>>,
  status = 200,
): Response => {
  if (!result.ok) return refused(result)
  revalidateTag(libraryTag(result.libraryId), { expire: 0 })
  return Response.json(schema.parse(result.value), { status, headers: PRIVATE })
}

/** The answer to an account's read of its own: checked, and kept by no one. */
export const ownerRead = <T extends z.ZodType>(schema: T, result: Answer<z.input<T>>): Response =>
  result.ok ? Response.json(schema.parse(result.value), { headers: PRIVATE }) : refused(result)

export const refused = (refusal: Refusal): Response =>
  failure(STATUS[refusal.reason], refusal.reason, MESSAGE[refusal.reason])

/** What a refusal says, for an answer that is not HTTP: an MCP tool's. */
export const refusalMessage = (refusal: Refusal): string => MESSAGE[refusal.reason]

/** A patch in the API's shape, as the editing service takes it: a rating out of 100, time in minutes. */
export const toEditPatch = ({
  tags,
  hoursIdle,
  rating,
  mainVersion,
  ...mine
}: z.output<typeof apiGamePatch>) => {
  const changes = {
    ...mine,
    ...(rating === undefined ? {} : { rating: rating === null ? null : Math.round(rating * 10) }),
  }
  return {
    ...(Object.keys(changes).length > 0 ? { mine: changes } : {}),
    ...(tags ? { tags } : {}),
    ...(hoursIdle === undefined ? {} : { idle: Math.round(hoursIdle * 60) }),
    ...(mainVersion ? { mainVersion } : {}),
  }
}

/** A body that is JSON, or nothing. */
export const bodyOf = async (request: Request): Promise<unknown> => {
  try {
    return await request.json()
  } catch {
    return undefined
  }
}
