import { connection } from 'next/server'
import { z } from 'zod'

import { apiSteamChanges, apiSteamScores, apiSteamTaken, pluginAnswer } from '@/server/api/steam'
import { paramsOf } from '@/server/api/respond'
import { bodyOf, refused } from '@/server/api/writes'
import { readForSteam, takeFromSteam } from '@/server/services/steam-scores'

/**
 * The scores of the account a computer's key is of, by Steam app id (ADR 013). The key alone says
 * whose: a session cookie opens nothing here.
 */

const since = z.coerce.number().int().min(0).optional().catch(undefined)

/** `GET /api/v1/steam/scores?since=`: every score, or none when the library is still at `since`. */
export async function GET(request: Request) {
  await connection()
  return pluginAnswer(
    apiSteamScores,
    await readForSteam(request, since.parse(paramsOf(request).since)),
  )
}

/** `POST /api/v1/steam/scores`: scores given in Steam. One that changed here meanwhile stays as it is. */
export async function POST(request: Request) {
  const parsed = apiSteamChanges.safeParse(await bodyOf(request))
  if (!parsed.success) return refused({ ok: false, reason: 'invalid' })
  return pluginAnswer(
    apiSteamTaken,
    await takeFromSteam(request, parsed.data.known, parsed.data.changes),
  )
}
