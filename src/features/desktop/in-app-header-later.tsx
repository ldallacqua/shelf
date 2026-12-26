'use client'

import { type ReactNode, useEffect, useState } from 'react'

import type * as InAppHeaderModule from './in-app-header'
import { inDesktopApp } from './tauri'

type InAppHeaderFile = typeof InAppHeaderModule

/**
 * What the header draws in Shelf for Windows alone, once it is here; nothing anywhere else. The code
 * and words are fetched only there (ADR 007, decision 4), as one file. Fetched by hand, as every
 * visitor's header carries this file, and `next/dynamic` would have the landing page pay for what it
 * never draws.
 */
function useInApp(draw: (file: InAppHeaderFile) => ReactNode | Promise<ReactNode>): ReactNode {
  const [drawn, setDrawn] = useState<ReactNode>()
  useEffect(() => {
    // What can't be fetched or answered is not drawn, and the header is as it is in a browser.
    if (inDesktopApp()) import('./in-app-header').then(draw).then(setDrawn, () => undefined)
  }, [draw])
  return drawn
}

const header = ({ default: Fetched }: InAppHeaderFile) => <Fetched />
const version = ({ appVersion }: InAppHeaderFile) => appVersion()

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

/**
 * The installed version, as the account's menu says it. Asked for as the header is drawn and not as
 * the menu opens, so it is normally there the first time. The menu draws the line around it: with the
 * line in the fetched file, the menu's own code split a file every page shares and put over 1 KB on
 * each.
 */
export const useAppVersion = (): ReactNode => useInApp(version)
