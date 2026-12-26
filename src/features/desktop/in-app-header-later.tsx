'use client'

import { type ReactNode, useEffect, useState } from 'react'

import type * as InAppHeaderModule from './in-app-header'
import { inDesktopApp } from './tauri'

export type InAppHeaderFile = typeof InAppHeaderModule

/**
 * What the header draws in Shelf for Windows alone, once it is here; nothing anywhere else. The code
 * and words are fetched only there (ADR 007, decision 4), as one file. Fetched by hand, as every
 * visitor's header carries this file, and `next/dynamic` would have the landing page pay for what it
 * never draws. Asked for as the header is drawn, so what the account's menu says is normally there the
 * first time it opens. `draw` must be the same function every time.
 */
export function useInApp(
  draw: (file: InAppHeaderFile) => ReactNode | Promise<ReactNode>,
): ReactNode {
  const [drawn, setDrawn] = useState<ReactNode>()
  useEffect(() => {
    // What can't be fetched or answered is not drawn, and the header is as it is in a browser.
    if (inDesktopApp()) import('./in-app-header').then(draw).then(setDrawn, () => undefined)
  }, [draw])
  return drawn
}

const header = ({ default: Fetched }: InAppHeaderFile) => <Fetched />

/**
 * Where the saves go when it needs the person, an update ready to go in, and the way to the
 * downloads. `data-device` leaves it out of what `pnpm desktop:check` compares with a
 * plain browser, and `contents` leaves it out of the header's row.
 */
export function InAppHeader() {
  const drawn = useInApp(header)
  return drawn ? (
    <div data-device className="contents">
      {drawn}
    </div>
  ) : null
}
