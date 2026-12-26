'use client'

import { useLayoutEffect } from 'react'

import { signedInAccount } from '@/features/owner/account'

/**
 * Titles the tab from the browser, where only the browser knows what the page shows: a private
 * game's own address is titled by the server before it knows who asks (spec 11.1). Nothing given
 * leaves the server's title.
 *
 * The router reads the title out to a screen reader in an effect, so it is set before those. And
 * a page the router kept comes back as it stood for a moment, never drawn, before it learns that
 * private games are hidden since: a private game's name is asked about as it is about to be set.
 */
export const usePageTitle = (title: string | undefined, isPrivate = false): void => {
  useLayoutEffect(() => {
    if (title === undefined || (isPrivate && signedInAccount()?.hidePrivate)) return
    document.title = `${title} · Save State`
  }, [title, isPrivate])
}
