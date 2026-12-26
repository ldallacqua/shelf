import { addressOf, apiSteamAsk, apiSteamAsked, pluginAnswer } from '@/server/api/steam'
import { bodyOf, refused } from '@/server/api/writes'
import { askToConnect } from '@/server/services/steam-connections'

/** `POST /api/v1/steam/connect`: a computer's Steam asks for a code to be connected with (ADR 013). */
export async function POST(request: Request) {
  const parsed = apiSteamAsk.safeParse(await bodyOf(request))
  if (!parsed.success) return refused({ ok: false, reason: 'invalid' })
  return pluginAnswer(apiSteamAsked, await askToConnect(parsed.data.computer, addressOf(request)))
}
