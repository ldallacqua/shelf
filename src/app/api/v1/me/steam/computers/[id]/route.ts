import { z } from 'zod'

import { apiSteamDisconnected } from '@/server/api/steam'
import { ownerRead, refused } from '@/server/api/writes'
import { disconnectMySteam } from '@/server/services/steam-connections'

/** `DELETE /api/v1/me/steam/computers/{id}`: disconnects one. Its key opens nothing from then on. */
export async function DELETE(
  _request: Request,
  { params }: RouteContext<'/api/v1/me/steam/computers/[id]'>,
) {
  const id = z.uuid().safeParse((await params).id)
  if (!id.success) return refused({ ok: false, reason: 'not-found' })
  return ownerRead(apiSteamDisconnected, await disconnectMySteam(id.data))
}
