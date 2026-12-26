import 'server-only'

import { z } from 'zod'

import { CODE_LENGTH, MAX_SCORES } from '@/domain/library/steam-scores'
import { failure } from '@/server/api/respond'
import { refused } from '@/server/api/writes'
import type { Refusal } from '@/domain/library/adding'
import type { NotConnected } from '@/server/services/steam-scores'

/**
 * What Save State for Steam says and hears (ADR 013): connecting a computer to an account, and the
 * scores between them. The site's own side of connecting is here too.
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

export const apiSteamAsk = z.object({ computer }).meta({ id: 'SteamConnectAsk' })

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

export const apiSteamDisconnected = z
  .object({ disconnected: z.literal(true) })
  .meta({ id: 'SteamDisconnected' })

export const apiSteamRequest = z
  .object({ code, computer: z.string() })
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
  return result.reason === 'not-connected'
    ? failure(
        401,
        'not-connected',
        'This computer is not connected to an account, or no longer is.',
      )
    : refused(result)
}

/** Where a request comes from, as Vercel's edge says: a header a visitor sends is replaced there. */
export const addressOf = (request: Request): string =>
  request.headers.get('x-real-ip') ??
  request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
  'unknown'
