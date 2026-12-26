import { connection } from 'next/server'

import { apiSteamComputers } from '@/server/api/steam'
import { ownerRead } from '@/server/api/writes'
import { mySteamComputers } from '@/server/services/steam-connections'

/** `GET /api/v1/me/steam/computers`: the signed-in account's computers with Steam connected (ADR 013). */
export async function GET() {
  // Whose they are comes from the session: never built ahead.
  await connection()
  return ownerRead(apiSteamComputers, await mySteamComputers())
}
