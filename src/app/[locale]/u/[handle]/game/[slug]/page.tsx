import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { Suspense } from 'react'
import { preconnect } from 'react-dom'

import { imageUrl, IMAGE_HOSTS } from '@/domain/igdb/images'
import { videoGameData } from '@/domain/library/game-page'
import { GameDetail } from '@/features/game-detail/game-detail'
import { GameMissing } from '@/features/game-detail/game-missing'
import { HiddenTitleScript } from '@/features/game-detail/hidden-title-script'
import { GameSkeleton } from '@/features/game-detail/game-skeleton'
import { FromLibrary } from '@/features/game-detail/hand-off'
import { PrivateGameLater } from '@/features/game-detail/private-game-later'
import { UnlessHidden } from '@/features/game-detail/unless-hidden'
import { KnowShelf } from '@/features/library-beside/know-shelf'
import { GameAbove } from '@/features/library-beside/steps'
import { NoShelf } from '@/features/library/no-shelf'
import { ShelfProvider } from '@/features/library/shelf'
import { findLibrary, getGamePage } from '@/server/services/library'
import { siteUrl } from '@/server/site-url'

import { NO_HANDLE, shelfInfoOf } from '../../shelf-info'

/**
 * No game's page is built ahead: each is built on its first visit, from
 * the shell built here, and kept until its library changes. Next.js 16.4
 * answers a client navigation to a page built ahead with a 404 once a change
 * has expired it, until its HTML has been asked for once; a page built on a
 * visit has no such trouble. Cache Components needs one path to build the
 * shell from, and `none` is no game's and no shelf's.
 */
export function generateStaticParams() {
  return [{ handle: NO_HANDLE, slug: 'none' }]
}

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/u/[handle]/game/[slug]'>): Promise<Metadata> {
  const { handle, slug } = await params
  const library = await findLibrary(handle)
  const page = library?.public ? await getGamePage(library.id, slug) : undefined
  if (!page) {
    const t = await getTranslations('Game')
    // It may be the reader's own private game: only the page learns which, and titles itself.
    return { title: t('metaUnknown'), robots: { index: false, follow: false } }
  }
  const { game, facts } = page
  return {
    title: game.title,
    description: facts.summary?.slice(0, 300),
    openGraph: game.cover ? { images: [imageUrl(game.cover, 'cover_big_2x')] } : undefined,
  }
}

/**
 * The game, by its shelf's handle and its slug: its page, a private shelf's
 * frame for its own account to fill, or a page saying there is no such game
 * or shelf. Not `notFound()`: on a route built ahead, Next.js would draw
 * that only in the browser.
 */
async function GameFrame({
  params,
}: Pick<PageProps<'/[locale]/u/[handle]/game/[slug]'>, 'params'>) {
  const { locale, handle, slug } = await params
  const library = await findLibrary(handle)
  if (!library) return <NoShelf />
  const shelf = shelfInfoOf(library)
  if (!library.public) {
    return (
      <ShelfProvider shelf={shelf}>
        {/* A private shelf's version stays on the server too: its own account reads it fresh. */}
        <KnowShelf version={0} />
        <PrivateGameLater slug={slug} />
      </ShelfProvider>
    )
  }

  const page = await getGamePage(library.id, slug)
  if (!page) {
    return (
      <ShelfProvider shelf={shelf}>
        <KnowShelf version={library.version} />
        <GameMissing slug={slug} />
      </ShelfProvider>
    )
  }

  const data = videoGameData(page, `${siteUrl()}/${locale}/u/${library.handle}/game/${slug}`, {
    cover: (id) => imageUrl(id, 'cover_big_2x'),
    screenshot: (id) => imageUrl(id, 'screenshot_huge'),
  })
  const t = await getTranslations('Game')
  const platforms = new Map(page.facts.names.platform.map((platform) => [platform.id, platform]))

  return (
    <ShelfProvider shelf={shelf}>
      {/* For the list beside the page, when it was not opened from the library. */}
      <KnowShelf version={library.version} />
      <script
        type="application/ld+json"
        // Our own data, with `<` escaped so no text in it can close the script.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
      />
      {page.game.adult ? <HiddenTitleScript title={t('metaNotFound')} /> : null}
      <UnlessHidden
        handle={library.handle}
        slug={page.game.slug}
        title={page.game.title}
        adult={page.game.adult}
      >
        <GameDetail
          handle={library.handle}
          game={page.game}
          tags={page.tags}
          platforms={platforms}
          facts={page.facts}
          above={<GameAbove handle={library.handle} slug={page.game.slug} />}
          // For its account, once the browser knows it is theirs; every change is checked on the server.
          editable
        />
      </UnlessHidden>
    </ShelfProvider>
  )
}

/**
 * A game's page (spec 7.1), however it is reached. Opened from the library,
 * it is drawn at once from what the library knows, until the server's
 * arrives (`hand-off.tsx`).
 */
export default function GamePage({ params }: PageProps<'/[locale]/u/[handle]/game/[slug]'>) {
  // Covers and art come from Steam's and IGDB's image servers: open the connections while the
  // page arrives.
  for (const host of IMAGE_HOSTS) preconnect(host)

  return (
    <Suspense
      fallback={
        <FromLibrary>
          <GameSkeleton />
        </FromLibrary>
      }
    >
      <GameFrame params={params} />
    </Suspense>
  )
}
