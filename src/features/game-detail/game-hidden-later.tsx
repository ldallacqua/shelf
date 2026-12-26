'use client'

import dynamic from 'next/dynamic'

/**
 * That a game is hidden, its code fetched only when it is said: a visitor's page of a game never
 * says it. Until it is here the page is empty, never the game.
 */
export const GameHiddenLater = dynamic(
  () => import('./game-hidden').then((module) => module.GameHidden),
  { ssr: false },
)
