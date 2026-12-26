import { apiSteamDisconnected, pluginAnswer } from '@/server/api/steam'
import { disconnectSteam } from '@/server/services/steam-scores'

/** `DELETE /api/v1/steam/connection`: the computer whose key this is disconnects itself. */
export async function DELETE(request: Request) {
  return pluginAnswer(apiSteamDisconnected, await disconnectSteam(request))
}
