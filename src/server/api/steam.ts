import 'server-only'

import { z } from 'zod'

import { CODE_LENGTH, MAX_SCORES } from '@/domain/library/steam-scores'
import { failure } from '@/server/api/respond'
import { refused } from '@/server/api/writes'
import type { Refusal } from '@/domain/library/adding'
import type { NotConnected } from '@/server/services/steam-scores'

/**
 * What Save State for Steam says and hears (ADR 013): connecting a computer to an account, and the
 * scores and private games between them. The site's own side of connecting is here too.
 */

const computer = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .describe('The computer’s name, as it calls itself')
const code = z.string().describe('The code Steam shows, as `BCDF-GHJK`')
const score = z.int().min(0).max(100).nullable().describe('Out of 100; null for none')
const app = z
  .string()
  .regex(/^[1-9]\d{0,9}$/)
  .describe('A Steam app id')
const scores = z.record(app, score).describe('Scores by Steam app id')

const privateGames = z
  .boolean()
  .describe('Whether it asks to read which games are private, and to make games private, too')

export const apiSteamAsk = z
  .object({ computer, privateGames: privateGames.default(false) })
  .meta({ id: 'SteamConnectAsk' })

export const apiSteamAsked = z
  .object({
    code,
    secret: z.string().describe('What the computer collects the answer with. Shown to nobody.'),
    expiresIn: z.int().describe('Seconds the code is good for'),
    interval: z.int().describe('Seconds to leave between asking for the answer'),
  })
  .meta({ id: 'SteamConnectAsked' })

export const apiSteamCollect = z
  .object({ secret: z.string().min(20).max(100) })
  .meta({ id: 'SteamConnectCollect' })

export const apiSteamCollected = z
  .discriminatedUnion('state', [
    z.object({ state: z.literal('waiting') }),
    z.object({ state: z.literal('refused') }),
    z.object({ state: z.literal('expired') }),
    z.object({
      state: z.literal('connected'),
      key: z.string().describe('Handed out this once. Sent as `Authorization: Bearer …`.'),
      account: z.object({ name: z.string(), handle: z.string() }),
    }),
  ])
  .meta({ id: 'SteamConnectCollected' })

export const apiSteamScores = z
  .object({
    version: z.int().describe('The library’s version'),
    scores: scores
      .nullable()
      .describe('Every game’s, on each of its Steam apps; null when nothing changed since `since`'),
  })
  .meta({ id: 'SteamScores' })

export const apiSteamChanges = z
  .object({
    known: z.int().min(0).nullable().describe('The library version last read'),
    changes: z
      .array(z.object({ app, was: score.describe('What it last was here'), score }))
      .min(1)
      .max(MAX_SCORES),
  })
  .meta({ id: 'SteamScoreChanges' })

export const apiSteamTaken = z
  .object({
    version: z
      .int()
      .nullable()
      .describe('The version now; null when something else changed too: read everything again'),
    scores: scores.describe('What each of those games’ scores is now, on all of its apps'),
    missing: z.array(app).describe('Apps of no game in the library'),
  })
  .meta({ id: 'SteamScoresTaken' })

const hide = z.boolean().describe('Whether the account hides its private games from itself now')
const hiddenAt = z
  .int()
  .nullable()
  .describe(
    'When the account last asked to hide everywhere at once, in milliseconds: a computer that has not seen this moment hides too',
  )

export const apiSteamPrivate = z
  .object({
    version: z.int().describe('The library’s version'),
    hide,
    hiddenAt,
    apps: z
      .array(app)
      .nullable()
      .describe('Every app that is private; null when nothing changed since `since`'),
    archived: z
      .array(app)
      .nullable()
      .describe(
        'Every app whose game is archived, to keep hidden in Steam at all times; null like `apps`',
      ),
  })
  .meta({ id: 'SteamPrivateGames' })

export const apiSteamPrivateChanges = z
  .object({
    apps: z
      .array(app)
      .max(MAX_SCORES)
      .default([])
      .describe('Apps to make private, each heard once'),
    hide: z.literal(true).optional().describe('Hide everywhere, now'),
  })
  .refine((sent) => sent.hide || sent.apps.length > 0)
  .meta({ id: 'SteamPrivateChanges' })

export const apiSteamPrivateTaken = z
  .object({ hide, hiddenAt })
  .meta({ id: 'SteamPrivateGamesTaken' })

export const apiSteamDisconnected = z
  .object({ disconnected: z.literal(true) })
  .meta({ id: 'SteamDisconnected' })

export const apiSteamRequest = z
  .object({ code, computer: z.string(), privateGames })
  .meta({ id: 'SteamConnectRequest' })

export const apiSteamAnswer = z.object({ allow: z.boolean() }).meta({ id: 'SteamConnectAnswer' })

export const apiSteamComputers = z
  .object({
    computers: z.array(
      z.object({
        id: z.uuid(),
        computer: z.string(),
        connectedAt: z.int().describe('Milliseconds'),
        lastUsedAt: z.int().describe('Milliseconds, to within five minutes'),
      }),
    ),
  })
  .meta({ id: 'SteamComputers' })

/** Longer than any code, however it is spaced. */
export const codeParam = z.string().max(CODE_LENGTH * 3)

/** An answer to the plugin: checked, and kept by nothing on the way. */
export const pluginAnswer = <T extends z.ZodType>(
  schema: T,
  result: { ok: true; value: z.input<T> } | Refusal | NotConnected,
): Response => {
  if (result.ok) {
    return Response.json(schema.parse(result.value), {
      headers: { 'Cache-Control': 'private, no-store' },
    })
  }
  if (result.reason === 'not-connected') {
    return failure(
      401,
      'not-connected',
      'This computer is not connected to an account, or no longer is.',
    )
  }
  if (result.reason === 'not-allowed') {
    return failure(403, 'not-allowed', 'Its account has not let this computer do that.')
  }
  return refused({ ok: false, reason: result.reason })
}

/** Where a request comes from, as Vercel's edge says: a header a visitor sends is replaced there. */
export const addressOf = (request: Request): string =>
  request.headers.get('x-real-ip') ??
  request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
  'unknown'
