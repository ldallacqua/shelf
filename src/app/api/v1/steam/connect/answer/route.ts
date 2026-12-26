import { apiSteamCollect, apiSteamCollected, pluginAnswer } from '@/server/api/steam'
import { bodyOf, refused } from '@/server/api/writes'
import { collectAnswer } from '@/server/services/steam-connections'

/** `POST /api/v1/steam/connect/answer`: what came of the code, and, allowed, the computer's key, once. */
export async function POST(request: Request) {
  const parsed = apiSteamCollect.safeParse(await bodyOf(request))
  if (!parsed.success) return refused({ ok: false, reason: 'invalid' })
  return pluginAnswer(apiSteamCollected, await collectAnswer(parsed.data.secret))
}
