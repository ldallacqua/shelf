'use client'

import { type ReactNode, useEffect, useState } from 'react'

import { useAccount } from './account'

/**
 * "Hide now" in the header, its code fetched only once somebody is signed in: every visitor's page
 * carries this file. By hand, as `InAppHeader` is, for the same reason.
 */
export function HideNowLater() {
  const signedIn = useAccount().status === 'signed-in'
  const [drawn, setDrawn] = useState<ReactNode>()
  useEffect(() => {
    if (signedIn)
      import('./hide-now-button').then(
        ({ HideNow }) => setDrawn(<HideNow />),
        () => undefined,
      )
  }, [signedIn])
  return drawn
}
