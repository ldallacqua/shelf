import 'server-only'

import { z } from 'zod'

import { sortKeys } from '@/domain/library/sort'
import { groupings } from '@/domain/library/group'
import { siteUrl } from '@/server/site-url'

import {
  apiError,
  apiGame,
  apiGamePage,
  apiShelf,
  facetsAnswer,
  libraryAnswer,
  shelfOutline,
  shelvesAnswer,
} from './library'
import {
  apiSteamAnswer,
  apiSteamAsk,
  apiSteamAsked,
  apiSteamChanges,
  apiSteamCollect,
  apiSteamCollected,
  apiSteamComputers,
  apiSteamDisconnected,
  apiSteamPrivate,
  apiSteamPrivateChanges,
  apiSteamPrivateTaken,
  apiSteamRequest,
  apiSteamScores,
  apiSteamTaken,
} from './steam'
import {
  apiAdded,
  apiAdditions,
  apiArchived,
  apiArchivedGames,
  apiPlayable,
  apiBroughtBack,
  apiSeparated,
  apiAddUndo,
  apiChanged,
  apiCopyPatch,
  apiGamePatch,
  apiLineMatch,
  apiListMatch,
  apiNewCopy,
  apiNewGame,
  apiNewGames,
  apiOwnerGame,
  apiPastedLines,
  apiRemoved,
  apiRestored,
  apiSearchAnswer,
  apiSearchResult,
  apiRematch,
  apiRematched,
  apiStatusPatch,
  apiPlaySessions,
  apiPlaySessionsKept,
  apiDeviceName,
  apiDevices,
  apiStoreHours,
  apiUndoAdditions,
} from './writes'

/**
 * The API's own description, as OpenAPI 3.1, made from the same Zod schemas
 * the routes check their answers against.
 */

const json = (ref: string) => ({
  content: { 'application/json': { schema: { $ref: `#/components/schemas/${ref}` } } },
})

const query = (name: string, description: string, schema: Record<string, unknown>) => ({
  name,
  in: 'query',
  required: false,
  description,
  schema,
})

/** An account's session: what every write takes, and every write is to that account's own library. */
const OWNER = [{ session: [] }]

/** How a write is turned down. */
const REFUSALS = {
  400: { description: 'The body is not one Save State can carry out', ...json('Error') },
  401: { description: 'No session: sign in first', ...json('Error') },
  404: { description: 'No such game in your library', ...json('Error') },
  409: { description: 'That is there already', ...json('Error') },
  429: { description: 'Your hour of IGDB is spent; try later', ...json('Error') },
  503: { description: 'This deployment keeps nothing it is given', ...json('Error') },
}

/** A computer's Steam, by the key it was handed when connected (ADR 013). */
const STEAM = [{ steam: [] }]

const STEAM_REFUSALS = {
  401: { description: 'No key, or one that no longer works', ...json('Error') },
}

/** Whose shelf a read is of: a public one's handle. */
const HANDLE = {
  name: 'handle',
  in: 'path',
  required: true,
  description: 'The shelf’s handle, as in its address /u/{handle}. Public shelves only.',
  schema: { type: 'string' },
}

const STEAM_CODE = {
  name: 'code',
  in: 'path',
  required: true,
  description: 'The code Steam shows',
  schema: { type: 'string', example: 'BCDF-GHJK' },
}

const NO_SHELF = { description: 'No public shelf has that handle', ...json('Error') }

const ENTRY = {
  name: 'id',
  in: 'path',
  required: true,
  description: 'The entry’s id, or the address (slug) of any of its versions',
  schema: { type: 'string' },
}

const COPY = {
  name: 'copy',
  in: 'path',
  required: true,
  description: 'The copy’s id, from GET /entries/{id}',
  schema: { type: 'string' },
}

const VERSION = {
  name: 'version',
  in: 'path',
  required: true,
  description: 'The version’s `gameId`, from GET /entries/{id}',
  schema: { type: 'string' },
}

export const openApiDocument = () => {
  // Every schema with an id becomes a component; a schema inside another is a reference to it.
  const registry = z.registry<{ id: string }>()
  for (const schema of [
    libraryAnswer,
    facetsAnswer,
    shelvesAnswer,
    apiShelf,
    apiGame,
    apiGamePage,
    shelfOutline,
    apiError,
    apiSearchResult,
    apiSearchAnswer,
    apiNewGame,
    apiAdded,
    apiGamePatch,
    apiStatusPatch,
    apiRematch,
    apiRematched,
    apiChanged,
    apiRemoved,
    apiOwnerGame,
    apiNewCopy,
    apiCopyPatch,
    apiRestored,
    apiArchived,
    apiBroughtBack,
    apiSeparated,
    apiArchivedGames,
    apiPlaySessions,
    apiPlaySessionsKept,
    apiDevices,
    apiDeviceName,
    apiStoreHours,
    apiPlayable,
    apiPastedLines,
    apiLineMatch,
    apiListMatch,
    apiNewGames,
    apiAddUndo,
    apiAdditions,
    apiUndoAdditions,
    apiSteamAsk,
    apiSteamAsked,
    apiSteamCollect,
    apiSteamCollected,
    apiSteamScores,
    apiSteamChanges,
    apiSteamTaken,
    apiSteamPrivate,
    apiSteamPrivateChanges,
    apiSteamPrivateTaken,
    apiSteamDisconnected,
    apiSteamRequest,
    apiSteamAnswer,
    apiSteamComputers,
  ]) {
    registry.add(schema, { id: (schema.meta() as { id: string }).id })
  }
  const { schemas } = z.toJSONSchema(registry, {
    uri: (id) => `#/components/schemas/${id}`,
    target: 'draft-2020-12',
  })

  const filter = query(
    'q',
    'A filter in the filter language: `status:backlog genre:rpg -theme:horror`, `year:2015..2020`, `(owned:ps5 format:physical) OR rating:>=9`. See /llms.txt.',
    { type: 'string', maxLength: 1000 },
  )

  return {
    openapi: '3.1.0',
    info: {
      title: 'Save State',
      version: '1',
      description:
        'Game libraries, one an account, each a shelf with a handle: /u/{handle}. Reading a public shelf takes nothing; a private one answers 404. Writes are to your own library: they take the session cookie that signing in on the site sets, and answer 401 without it.',
    },
    servers: [{ url: `${siteUrl()}/api/v1` }],
    paths: {
      '/u/{handle}/library': {
        get: {
          summary: 'A shelf’s library, filtered, sorted and grouped',
          parameters: [
            HANDLE,
            filter,
            query('sort', 'A sort key; `-` in front reverses it', {
              type: 'string',
              enum: sortKeys.flatMap((key) => (key === 'random' ? [key] : [key, `-${key}`])),
              default: 'title',
            }),
            query('group', 'How the shelves are made', {
              type: 'string',
              enum: groupings,
              default: 'platform',
            }),
            query('seed', 'With `sort=random`: the same seed, the same order', {
              type: 'string',
              pattern: '^[a-zA-Z0-9]{1,16}$',
            }),
            query('limit', 'Games per page', {
              type: 'integer',
              minimum: 1,
              maximum: 200,
              default: 50,
            }),
            query('cursor', 'From the previous page’s `next`', { type: 'string' }),
            query('lang', 'The alphabet titles are sorted in', {
              type: 'string',
              enum: ['en', 'pt-BR'],
              default: 'en',
            }),
          ],
          responses: {
            200: { description: 'One page of matching games', ...json('Library') },
            404: NO_SHELF,
          },
        },
      },
      '/u/{handle}/facets': {
        get: {
          summary: 'Every value a filter can take on a shelf, with how many games each would match',
          parameters: [HANDLE, filter],
          responses: {
            200: { description: 'Values and counts', ...json('Facets') },
            404: NO_SHELF,
          },
        },
      },
      '/u/{handle}/games/{slug}': {
        get: {
          summary: 'One game on a shelf, with everything its page shows a visitor',
          parameters: [
            HANDLE,
            { name: 'slug', in: 'path', required: true, schema: { type: 'string' } },
          ],
          responses: {
            200: { description: 'The game', ...json('GamePage') },
            404: {
              description: 'No public shelf, or no game on it, by that name',
              ...json('Error'),
            },
          },
        },
      },
      '/igdb/search': {
        get: {
          summary: 'Search IGDB for a game to add. Signed in.',
          security: OWNER,
          parameters: [
            {
              name: 'q',
              in: 'query',
              required: true,
              description: 'A title, two characters or more',
              schema: { type: 'string', minLength: 2, maxLength: 100 },
            },
          ],
          responses: {
            200: { description: 'Up to eight games', ...json('IgdbSearch') },
            ...REFUSALS,
          },
        },
      },
      '/igdb/match': {
        post: {
          summary: 'Match a pasted list against IGDB, up to twenty lines at a time. Signed in.',
          description:
            'Each line gets its match, how sure it is, and alternatives. Nothing is added: send the games chosen to POST /additions.',
          security: OWNER,
          requestBody: { required: true, ...json('PastedLines') },
          responses: {
            200: { description: 'One match a line, in order', ...json('ListMatch') },
            ...REFUSALS,
          },
        },
      },
      '/additions': {
        post: {
          summary: 'Add many games at once, up to fifty. Signed in.',
          description:
            'Each is added as POST /entries would add it, in order, so a game can fold into one added before it. One that fails leaves the rest.',
          security: OWNER,
          requestBody: { required: true, ...json('NewGames') },
          responses: {
            200: { description: 'One result a game, in order', ...json('Additions') },
            ...REFUSALS,
          },
        },
      },
      '/additions/undo': {
        post: {
          summary: 'Take back what POST /additions added. Signed in.',
          security: OWNER,
          requestBody: { required: true, ...json('UndoAdditions') },
          responses: { 200: { description: 'Taken back', ...json('Changed') }, ...REFUSALS },
        },
      },
      '/entries': {
        post: {
          summary: 'Add a game from IGDB. Signed in.',
          description:
            'A game related to one in the library (an edition, a port, a remaster) is folded into it or kept apart as ADR 001 proposes, unless `grouping` says otherwise. A game already in the library gets only the copies it lacked.',
          security: OWNER,
          requestBody: { required: true, ...json('NewGame') },
          responses: {
            201: { description: 'Added', ...json('Added') },
            ...REFUSALS,
          },
        },
        patch: {
          summary: 'Give many games one status at once, up to a thousand. Signed in.',
          description:
            'What placing the games a sync brought in does (status `unsorted` until then). Nothing else about them changes. If any is not in the library, none changes.',
          security: OWNER,
          requestBody: { required: true, ...json('StatusPatch') },
          responses: { 200: { description: 'Changed', ...json('Changed') }, ...REFUSALS },
        },
      },
      '/entries/{id}': {
        get: {
          summary:
            'A game as its owner keeps it: private notes, its versions and copies, with ids. Signed in.',
          security: OWNER,
          parameters: [ENTRY],
          responses: { 200: { description: 'The game', ...json('OwnerGame') }, ...REFUSALS },
        },
        patch: {
          summary: 'Change what is mine about a game, in one step. Signed in.',
          security: OWNER,
          parameters: [ENTRY],
          requestBody: { required: true, ...json('GamePatch') },
          responses: { 200: { description: 'Changed', ...json('Changed') }, ...REFUSALS },
        },
        delete: {
          summary: 'Remove a game, with everything added with it. Signed in.',
          security: OWNER,
          parameters: [ENTRY],
          responses: { 200: { description: 'Removed', ...json('Removed') }, ...REFUSALS },
        },
      },
      '/entries/{id}/game': {
        put: {
          summary:
            'Say which game on IGDB this one is, when a sync took it for another. Signed in.',
          description:
            'Everything that is yours about it stays: status, rating, notes, tags, copies and their hours. If that game is in the library already, under any version, this one folds into it: its copies join it, its hours with them, and the entry it was goes.',
          security: OWNER,
          parameters: [ENTRY],
          requestBody: { required: true, ...json('Rematch') },
          responses: { 200: { description: 'Changed', ...json('Rematched') }, ...REFUSALS },
        },
      },
      '/entries/{id}/copies': {
        post: {
          summary: 'Add a copy: a platform and format I own the game on. Signed in.',
          security: OWNER,
          parameters: [ENTRY],
          requestBody: { required: true, ...json('NewCopy') },
          responses: { 201: { description: 'Added', ...json('Changed') }, ...REFUSALS },
        },
      },
      '/entries/{id}/copies/{copy}': {
        patch: {
          summary: 'Switch a copy between physical and digital. Signed in.',
          security: OWNER,
          parameters: [ENTRY, COPY],
          requestBody: { required: true, ...json('CopyPatch') },
          responses: { 200: { description: 'Changed', ...json('Changed') }, ...REFUSALS },
        },
        delete: {
          summary: 'Remove a copy. Signed in.',
          security: OWNER,
          parameters: [ENTRY, COPY],
          responses: { 200: { description: 'Removed', ...json('Changed') }, ...REFUSALS },
        },
      },
      '/entries/{id}/archived': {
        put: {
          summary:
            'Archive a game: off the shelf and out of every answer, kept whole until it is brought back. Signed in.',
          security: OWNER,
          parameters: [ENTRY],
          responses: { 200: { description: 'Archived', ...json('Archived') }, ...REFUSALS },
        },
        delete: {
          summary: 'Bring an archived game back, exactly as it was. Signed in.',
          security: OWNER,
          parameters: [ENTRY],
          responses: {
            200: { description: 'Back on the shelf', ...json('BroughtBack') },
            ...REFUSALS,
          },
        },
      },
      '/entries/{id}/sync': {
        post: {
          summary:
            'Bring one game up to date from Steam, with its achievements, the rest of the library left unread. A game Steam does not list for the account changes nothing. Signed in.',
          security: OWNER,
          parameters: [ENTRY],
          responses: { 200: { description: 'Asked', ...json('Changed') }, ...REFUSALS },
        },
      },
      '/entries/{id}/versions/{version}/separate': {
        post: {
          summary:
            'Make one of a game’s versions a game of its own, unsorted, with its copies and the hours stores report for it. Signed in.',
          security: OWNER,
          parameters: [ENTRY, VERSION],
          responses: { 200: { description: 'Separated', ...json('Separated') }, ...REFUSALS },
        },
      },
      '/me/archived': {
        get: {
          summary: 'The signed-in account’s archived games, the latest first. Signed in.',
          security: OWNER,
          responses: {
            200: { description: 'Archived games', ...json('ArchivedGames') },
            ...REFUSALS,
          },
        },
      },
      '/me/hours': {
        get: {
          summary:
            'The signed-in account’s games whose stores report far past IGDB’s time and that it has not looked at, the most hours first: to take time left idle out of (hoursIdle in PATCH /entries/{id}) or keep. Signed in.',
          security: OWNER,
          responses: {
            200: { description: 'Games, by their stores’ hours', ...json('StoreHours') },
            ...REFUSALS,
          },
        },
      },
      '/me/play/sessions': {
        post: {
          summary:
            'Keeps what Save State for Windows counted of the games it saw played. A session sent again is the same session. Signed in.',
          security: OWNER,
          requestBody: { required: true, ...json('PlaySessions') },
          responses: {
            200: { description: 'Which were kept', ...json('PlaySessionsKept') },
            ...REFUSALS,
          },
        },
      },
      '/steam/connect': {
        post: {
          summary:
            'Save State for Steam asks for a code, which its account then allows at /connect on the site.',
          requestBody: { required: true, ...json('SteamConnectAsk') },
          responses: {
            200: { description: 'The code, for ten minutes', ...json('SteamConnectAsked') },
            400: REFUSALS[400],
            429: { description: 'Too many codes from there this hour', ...json('Error') },
            503: REFUSALS[503],
          },
        },
      },
      '/steam/connect/answer': {
        post: {
          summary: 'What came of a code; once allowed, the computer’s key, handed out once.',
          requestBody: { required: true, ...json('SteamConnectCollect') },
          responses: {
            200: { description: 'So far', ...json('SteamConnectCollected') },
            400: REFUSALS[400],
          },
        },
      },
      '/steam/connection': {
        delete: {
          summary: 'A computer’s Steam disconnects itself: its key opens nothing from then on.',
          security: STEAM,
          responses: {
            200: { description: 'Disconnected', ...json('SteamDisconnected') },
            ...STEAM_REFUSALS,
          },
        },
      },
      '/steam/scores': {
        get: {
          summary: 'The account’s scores, by Steam app id, for a connected computer.',
          security: STEAM,
          parameters: [
            query('since', 'The version last read: at it still, no scores are sent again', {
              type: 'integer',
              minimum: 0,
            }),
          ],
          responses: {
            200: { description: 'Scores', ...json('SteamScores') },
            ...STEAM_REFUSALS,
          },
        },
        post: {
          summary:
            'Scores given in Steam. Each is taken only if the game’s is still what Steam last knew; otherwise Save State’s stays.',
          security: STEAM,
          requestBody: { required: true, ...json('SteamScoreChanges') },
          responses: {
            200: { description: 'What those scores are now', ...json('SteamScoresTaken') },
            400: REFUSALS[400],
            ...STEAM_REFUSALS,
            503: REFUSALS[503],
          },
        },
      },
      '/steam/private': {
        get: {
          summary:
            'The account’s private games, by Steam app id, for a connected computer its account let see them.',
          security: STEAM,
          parameters: [
            query('since', 'The version last read: at it still, no apps are sent again', {
              type: 'integer',
              minimum: 0,
            }),
          ],
          responses: {
            200: { description: 'Private games', ...json('SteamPrivateGames') },
            ...STEAM_REFUSALS,
            403: { description: 'Allowed for scores alone', ...json('Error') },
          },
        },
        post: {
          summary:
            'Makes games hidden in Steam private, each app heard once, or hides everywhere at once. Nothing here makes a game public.',
          security: STEAM,
          requestBody: { required: true, ...json('SteamPrivateChanges') },
          responses: {
            200: { description: 'How the account hides now', ...json('SteamPrivateGamesTaken') },
            400: REFUSALS[400],
            ...STEAM_REFUSALS,
            403: { description: 'Allowed for scores alone', ...json('Error') },
            503: REFUSALS[503],
          },
        },
      },
      '/me/steam/codes/{code}': {
        get: {
          summary: 'Which computer asks to be connected with a code. Signed in.',
          security: OWNER,
          parameters: [STEAM_CODE],
          responses: {
            200: { description: 'The computer', ...json('SteamConnectRequest') },
            ...REFUSALS,
          },
        },
        post: {
          summary: 'The signed-in account’s yes or no to it, once. Signed in.',
          security: OWNER,
          parameters: [STEAM_CODE],
          requestBody: { required: true, ...json('SteamConnectAnswer') },
          responses: {
            200: { description: 'Answered', ...json('SteamConnectRequest') },
            ...REFUSALS,
          },
        },
      },
      '/me/steam/computers': {
        get: {
          summary:
            'The signed-in account’s computers with Save State for Steam connected. Signed in.',
          security: OWNER,
          responses: {
            200: { description: 'Computers', ...json('SteamComputers') },
            ...REFUSALS,
          },
        },
      },
      '/me/steam/computers/{id}': {
        delete: {
          summary: 'Disconnects one of them, at once. Signed in.',
          security: OWNER,
          parameters: [
            {
              name: 'id',
              in: 'path',
              required: true,
              description: 'From GET /me/steam/computers',
              schema: { type: 'string', format: 'uuid' },
            },
          ],
          responses: {
            200: { description: 'Disconnected', ...json('SteamDisconnected') },
            ...REFUSALS,
          },
        },
      },
      '/me/devices': {
        get: {
          summary:
            'The signed-in account’s computers with Save State for Windows, by the app’s own random ids, and the names the account gave them. Signed in.',
          security: OWNER,
          responses: {
            200: { description: 'Computers', ...json('Devices') },
            ...REFUSALS,
          },
        },
      },
      '/me/devices/{id}': {
        put: {
          summary:
            'Names one of the signed-in account’s computers, or takes its name away. Only ever shown to the account itself. Signed in.',
          security: OWNER,
          parameters: [
            {
              name: 'id',
              in: 'path',
              required: true,
              description: 'Save State for Windows’ own id for the computer',
              schema: { type: 'string', format: 'uuid' },
            },
          ],
          requestBody: { required: true, ...json('DeviceName') },
          responses: {
            200: { description: 'Named', ...json('Changed') },
            ...REFUSALS,
          },
        },
      },
      '/me/play': {
        get: {
          summary:
            'Each of the signed-in account’s games, by its address, with its entry and its apps on Steam: what Ready to play in Save State for Windows reads. Signed in.',
          security: OWNER,
          responses: {
            200: { description: 'Games, to play', ...json('Playable') },
            ...REFUSALS,
          },
        },
      },
      '/removed/{undo}': {
        post: {
          summary: 'Put a removed game back as it was, within a day. Signed in.',
          security: OWNER,
          parameters: [
            {
              name: 'undo',
              in: 'path',
              required: true,
              description: 'What DELETE /entries/{id} answered with',
              schema: { type: 'string' },
            },
          ],
          responses: {
            200: { description: 'Back on the shelf', ...json('Restored') },
            ...REFUSALS,
          },
        },
      },
      '/u/{handle}/shelves': {
        get: {
          summary: 'A shelf’s smart shelves',
          parameters: [HANDLE],
          responses: {
            200: { description: 'Every smart shelf, in order', ...json('SmartShelves') },
            404: NO_SHELF,
          },
        },
      },
      '/u/{handle}/shelves/{slug}': {
        get: {
          summary:
            'One smart shelf. Its games are /u/{handle}/library with its query, sort and group.',
          parameters: [
            HANDLE,
            { name: 'slug', in: 'path', required: true, schema: { type: 'string' } },
          ],
          responses: {
            200: { description: 'The shelf', ...json('SmartShelf') },
            404: {
              description: 'No public shelf, or no smart shelf on it, by that name',
              ...json('Error'),
            },
          },
        },
      },
      '/shelves/{slug}': {
        put: {
          summary:
            'Save a smart shelf: the one at this address, or a new one named as asked. Signed in.',
          security: OWNER,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['name'],
                  properties: {
                    name: { type: 'string', maxLength: 60 },
                    query: { type: 'string', maxLength: 1000 },
                    sort: { type: 'string' },
                    group: { type: 'string', enum: groupings },
                  },
                },
              },
            },
          },
          responses: {
            200: { description: 'Saved' },
            201: { description: 'Added, at the address in the answer' },
            ...REFUSALS,
          },
        },
        delete: {
          summary: 'Remove a smart shelf. Signed in.',
          security: OWNER,
          responses: { 200: { description: 'Removed' }, ...REFUSALS },
        },
      },
      '/libraries/{key}/snapshot/{version}': {
        get: {
          summary: 'A public library in one compact file, cached for a year by its version',
          description:
            'What the site itself filters on the device. Its rows are positional; the format is internal and may change. The key is in the shelf’s page. Prefer /u/{handle}/library.',
          parameters: [
            { name: 'key', in: 'path', required: true, schema: { type: 'string' } },
            { name: 'version', in: 'path', required: true, schema: { type: 'integer' } },
            {
              name: 'revision',
              in: 'query',
              required: false,
              description:
                'Ignored here. The site adds the file’s revision so that a browser holding an older copy asks again.',
              schema: { type: 'integer' },
            },
          ],
          responses: {
            200: { description: 'The library file' },
            307: { description: 'Sent on to the current version' },
            404: { description: 'No public library has that key', ...json('Error') },
          },
        },
      },
    },
    components: {
      schemas,
      securitySchemes: {
        steam: {
          type: 'http',
          scheme: 'bearer',
          description:
            'A computer’s key, handed to Save State for Steam once its account allows it. It opens that account’s scores and nothing else, until it is disconnected or goes ninety days unused.',
        },
        session: {
          type: 'apiKey',
          in: 'cookie',
          name: 'shelf.session_token',
          description:
            'Set by signing in on the site, with your email address or handle and password. Anyone can make an account there. On HTTPS the cookie is named `__Secure-shelf.session_token`.',
        },
      },
    },
  }
}
