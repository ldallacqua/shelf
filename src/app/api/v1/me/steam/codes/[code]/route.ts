import { connection } from 'next/server'

import { apiSteamAnswer, apiSteamRequest, codeParam } from '@/server/api/steam'
import { bodyOf, ownerRead, refused } from '@/server/api/writes'
import { answerMyCode, lookAtMyCode } from '@/server/services/steam-connections'

type Context = RouteContext<'/api/v1/me/steam/codes/[code]'>

/** `GET /api/v1/me/steam/codes/{code}`: which computer is asking with that code (ADR 013). */
export async function GET(_request: Request, { params }: Context) {
  await connection()
  const code = codeParam.safeParse((await params).code)
  if (!code.success) return refused({ ok: false, reason: 'not-found' })
  return ownerRead(apiSteamRequest, await lookAtMyCode(code.data))
}

/** `POST /api/v1/me/steam/codes/{code}`: the signed-in account's yes or no, once. */
export async function POST(request: Request, { params }: Context) {
  const code = codeParam.safeParse((await params).code)
  const parsed = apiSteamAnswer.safeParse(await bodyOf(request))
  if (!code.success || !parsed.success) return refused({ ok: false, reason: 'invalid' })
  return ownerRead(apiSteamRequest, await answerMyCode(code.data, parsed.data.allow))
}
