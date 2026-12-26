'use client'

import { useEffect, useState } from 'react'

import type { GameFacts } from '@/domain/library/game-page'
import type { Library } from '@/domain/library/library'
import { PrivateShelf } from '@/features/library/private-shelf'
import { useShelf } from '@/features/library/shelf'
import { factsAddress } from '@/features/library/shelf-address'
import { loadMine } from '@/features/library/use-library'
import { useAccount } from '@/features/owner/account'
import { useLibraryChange } from '@/features/owner/library-change'
import { GameAbove } from '@/features/library-beside/steps'

import { GameDetail } from './game-detail'
import { GameHidden } from './game-hidden'
import { GameMissing } from './game-missing'
import { GameSkeleton } from './game-skeleton'
import { FromLibrary } from './hand-off'
import { usePageTitle } from './use-page-title'

/** While one's own game is read: as the library handed it off, if it was opened from there. */
const waiting = (
  <FromLibrary>
    <GameSkeleton />
  </FromLibrary>
)

type Loaded = {
  library: Library
  facts?: GameFacts
  /** It is a private game, which this account hides from itself (spec 11.1). */
  hidden?: boolean
}

/** One's own game, fetched fresh: the library it stands in, and what its page shows beyond it. */
const loadGame = async (slug: string): Promise<Loaded> => {
  const [library, response] = await Promise.all([
    loadMine(),
    fetch(factsAddress({ kind: 'mine' }, 0, slug), { cache: 'no-store' }),
  ])
  if (response.status === 404) {
    const answer = (await response.json().catch(() => undefined)) as
      { error?: { code?: string } } | undefined
    return { library, hidden: answer?.error?.code === 'hidden' }
  }
  if (!response.ok) throw new Error(`A game's facts answered ${response.status}`)
  return { library, facts: (await response.json()) as GameFacts }
}

function MyGame({ slug, handle }: { slug: string; handle: string }) {
  const [own, setOwn] = useState<Loaded>()
  const [failed, setFailed] = useState(false)
  // A change made here, in the editor below: read the game again, so all of the page shows it.
  const changed = useLibraryChange()?.version

  useEffect(() => {
    let current = true
    loadGame(slug)
      .then((loaded) => current && setOwn(loaded))
      .catch(() => current && setFailed(true))
    return () => {
      current = false
    }
  }, [slug, changed])

  const game = own?.library.games.find((each) => each.slug === slug)
  usePageTitle(own?.facts && !own.hidden ? game?.title : undefined, game?.private === true)

  if (failed) throw new Error('This game could not be read.')
  if (!own) return waiting
  if (own.hidden) return <GameHidden />
  if (!game || !own.facts) return <GameMissing />
  const platforms = new Map(own.facts.names.platform.map((platform) => [platform.id, platform]))
  return (
    <GameDetail
      handle={handle}
      game={game}
      tags={game.tags.flatMap((position) => own.library.names.tag[position] ?? [])}
      platforms={platforms}
      facts={own.facts}
      above={<GameAbove handle={handle} slug={game.slug} />}
      editable
    />
  )
}

/**
 * A game on a private shelf, opened at its own address (ADR 004): for the
 * shelf's account, drawn in the browser from `/api/v1/me/…`; for anyone
 * else, only that the shelf is private.
 */
export function PrivateGame({ slug }: { slug: string }) {
  const account = useAccount()
  const { handle } = useShelf()
  if (account.status === 'checking') return waiting
  if (account.status !== 'signed-in' || account.handle !== handle) return <PrivateShelf />
  return <MyGame slug={slug} handle={handle} />
}
