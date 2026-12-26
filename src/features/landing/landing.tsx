import { useTranslations } from 'next-intl'

import { WelcomeInstead } from '@/features/desktop/welcome-instead'

import { AddDemo } from './add-demo'
import { AskDemo } from './ask-demo'
import { Assistant } from './assistant'
import { Closing } from './closing'
import {
  askGames,
  askMatches,
  demoDuel,
  demoGames,
  demoTrophies,
  everyCopy,
  platformSync,
} from './demo'
import type { DemoGame } from './demo-case'
import { DesktopDemo, DesktopPoints } from './desktop-demo'
import { DEMO_FACTS, DuelDemo } from './duel-demo'
import { EveryCopy } from './every-copy'
import { FinishedWall } from './finished-wall'
import { Hero } from './hero'
import { LookDemo } from './look-demo'
import { MediaDemo } from './media-demo'
import { Overview } from './overview'
import { Privacy } from './privacy'
import { Reveals } from './reveals'
import { Section } from './section'
import { StartSteps } from './start-steps'
import { SyncDemo } from './sync-demo'
import { ViewsDemo } from './views-demo'

import './landing.css'

/** The hero's games: every seventeenth of the example shelf, round, so its case shapes mix. */
const HERO_GAMES = 24

/** What is typed in "Add in seconds", and the list pasted there, by title and by slug. */
const TYPED = 'zelda'
const PASTED = [
  ['Hades', 'hades--1'],
  ['Celeste', 'celeste'],
  ['Outer Wilds', 'outer-wilds'],
  ['Disco Elysium', 'disco-elysium'],
  ['Inside', 'inside'],
] as const

/** The games "Bring your Steam library" shows coming in, by slug: PC games with hours. */
const FROM_STEAM = ['hollow-knight', 'hades--1', 'elden-ring', 'half-life-2']
/** Switch games of the example shelf, as Nintendo's play history brings them, cartridges once said. */
const FROM_NINTENDO = ['the-legend-of-zelda-breath-of-the-wild', 'animal-crossing-new-horizons']

/** "Paint the room your way": the games each room's shelf holds. */
const IN_THE_ROOM = ['hollow-knight', 'celeste', 'hades--1']

/** "Press Play on your shelf": the game ready to play, and the PC games on the shelf under it. */
const READY = 'hades--1'
const ON_THE_PC = [
  'hollow-knight',
  'elden-ring',
  'half-life-2',
  'celeste',
  'disco-elysium',
  'outer-wilds',
  'tunic',
  'balatro',
  'firewatch',
]

/** "Choose your next game": two of the example shelf's backlog, face to face. */
const DUEL = ['outer-wilds', 'hades-ii'] as const

const pick = (games: readonly DemoGame[], slugs: readonly string[]): DemoGame[] =>
  slugs.flatMap((slug) => games.find((game) => game.slug === slug) ?? [])

/**
 * The landing page (spec 15): what Shelf is, shown with an example shelf of
 * real games, part by part, each with the call to create one's own. It is
 * built ahead whole, from `demo-library.json`; nothing on it asks the server
 * anything, and no account's games are on it.
 */
export function Landing() {
  const t = useTranslations('Landing')
  const games = demoGames()
  const matches = askMatches()
  const trophies = demoTrophies()
  const synced = platformSync(FROM_STEAM, FROM_NINTENDO)
  const duel = demoDuel(DUEL, DEMO_FACTS)

  const hero = Array.from({ length: HERO_GAMES }, (_, index) => games[(index * 17) % games.length])
  const typed = games.filter((game) => game.title.toLowerCase().includes(TYPED)).slice(0, 3)
  const pasted = PASTED.flatMap(([line, slug]) =>
    pick(games, [slug]).map((game) => ({ line, game })),
  )
  const picks = games.filter((game) =>
    Object.values(matches).every((found) => found.includes(game.slug)),
  )
  const rated = games
    .filter((game) => game.rating !== undefined)
    .toSorted((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
    .slice(0, 12)
  const ready = pick(games, [READY])[0]
  if (!ready) throw new Error(`${READY} is not on the example shelf: run pnpm landing:demo`)

  return (
    <div id="landing">
      <WelcomeInstead />
      <Reveals root="landing" />
      <Hero games={hero.filter((game) => game !== undefined)} />
      <Overview />
      <Section id="how" eyebrow={t('ask.eyebrow')} title={t('ask.title')} body={t('ask.body')}>
        <AskDemo games={askGames()} matches={matches} />
      </Section>
      <Section
        id="copies"
        flip
        eyebrow={t('copies.eyebrow')}
        title={t('copies.title')}
        body={t('copies.body')}
        aside={<p className="mt-4 text-sm text-muted">{t('copies.beside')}</p>}
      >
        <EveryCopy copies={everyCopy()} />
      </Section>
      <Section id="add" eyebrow={t('add.eyebrow')} title={t('add.title')} body={t('add.body')}>
        <AddDemo query={TYPED} found={typed} pasted={pasted} />
      </Section>
      <Section
        id="sync"
        flip
        eyebrow={t('sync.eyebrow')}
        title={t('sync.title')}
        body={t('sync.body')}
        aside={<p className="mt-4 text-sm text-pretty text-muted">{t('sync.organize')}</p>}
      >
        <SyncDemo steam={synced.steam} nintendo={synced.nintendo} count={synced.count} />
      </Section>
      <Section
        id="views"
        eyebrow={t('views.eyebrow')}
        title={t('views.title')}
        body={t('views.body')}
      >
        <ViewsDemo games={rated} />
      </Section>
      <Section
        id="look"
        flip
        eyebrow={t('look.eyebrow')}
        title={t('look.title')}
        body={t('look.body')}
      >
        <LookDemo games={pick(games, IN_THE_ROOM)} />
      </Section>
      <Section
        id="media"
        eyebrow={t('media.eyebrow')}
        title={t('media.title')}
        body={t('media.body')}
      >
        <MediaDemo />
      </Section>
      <Section
        id="desktop"
        flip
        eyebrow={t('desktop.eyebrow')}
        title={t('desktop.title')}
        body={t('desktop.body')}
        aside={<DesktopPoints />}
      >
        <DesktopDemo game={ready} shelf={pick(games, ON_THE_PC)} />
      </Section>
      <Section
        id="finished"
        eyebrow={t('finished.eyebrow')}
        title={t('finished.title')}
        body={t('finished.body')}
      >
        <FinishedWall stats={trophies.stats} latest={trophies.latest} />
      </Section>
      <Section
        id="duel"
        flip
        eyebrow={t('duel.eyebrow')}
        title={t('duel.title')}
        body={t('duel.body')}
      >
        <DuelDemo games={duel.games} facts={duel.facts} />
      </Section>
      <Section
        id="privacy"
        flip
        eyebrow={t('privacy.eyebrow')}
        title={t('privacy.title')}
        body={t('privacy.body')}
      >
        <Privacy />
      </Section>
      <Section
        id="assistant"
        eyebrow={t('assistant.eyebrow')}
        title={t('assistant.title')}
        body={t('assistant.body')}
      >
        <Assistant picks={picks} />
      </Section>
      <Section
        id="start"
        wide
        eyebrow={t('start.eyebrow')}
        title={t('start.title')}
        body={t('start.body')}
      >
        <StartSteps />
      </Section>
      <Closing />
    </div>
  )
}
