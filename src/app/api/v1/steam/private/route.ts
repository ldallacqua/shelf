import { connection } from 'next/server'
import { z } from 'zod'

import {
  apiSteamPrivate,
  apiSteamPrivateChanges,
  apiSteamPrivateTaken,
  pluginAnswer,
} from '@/server/api/steam'
import { paramsOf } from '@/server/api/respond'
import { bodyOf, refused } from '@/server/api/writes'
import { readPrivateForSteam, takePrivateFromSteam } from '@/server/services/steam-private'

/**
 * The private games of the account a computer's key is of, by Steam app id (ADR 013). Only for a
 * key its account let do more than scores.
 */

const since = z.coerce.number().int().min(0).optional().catch(undefined)

/** `GET /api/v1/steam/private?since=`: every private app, or none when the library is still at `since`. */
export async function GET(request: Request) {
  await connection()
  return pluginAnswer(
    apiSteamPrivate,
    await readPrivateForSteam(request, since.parse(paramsOf(request).since)),
  )
}

/** `POST /api/v1/steam/private`: games hidden in Steam, made private here; and hiding everywhere. */
export async function POST(request: Request) {
  const parsed = apiSteamPrivateChanges.safeParse(await bodyOf(request))
  if (!parsed.success) return refused({ ok: false, reason: 'invalid' })
  return pluginAnswer(
    apiSteamPrivateTaken,
    await takePrivateFromSteam(request, parsed.data.apps, parsed.data.hide === true),
  )
}
