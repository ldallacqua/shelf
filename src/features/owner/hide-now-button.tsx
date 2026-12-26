'use client'

import { EyeOffIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useCallback, useEffect, useRef, useState } from 'react'

import { libraryHref } from '@/features/library/shelf-address'
import { useAdult } from '@/features/library/use-preference'
import { MAIN_ID } from '@/features/shell/skip-link'
import { useRouter } from '@/i18n/navigation'
import { Button } from '@/ui/button'
import { Tip } from '@/ui/tooltip'

import { signedInAccount, useAccount, type SignedIn } from './account'
import { isPrivateNow } from './hidden-now'
import { follow, hideNow } from './hide-now'

/** How long "Done." stays for a screen reader to come across: said, it is over. */
const SAID_MS = 5_000

/** Whether the page in view is a private or an adult game's own. */
const onSuchAGame = (): boolean => {
  const page = document.querySelector<HTMLElement>('main .game[data-game]')
  return Boolean(
    page &&
    ('adult' in page.dataset || 'private' in page.dataset || isPrivateNow(page.dataset.game ?? '')),
  )
}

/** Whether this device now shows the account anything private or adult of its own. */
const showsAny = ({ holds, hidePrivate }: SignedIn, adult: 'shown' | 'hidden'): boolean =>
  Boolean((holds?.private && !hidePrivate) || (holds?.adult && adult === 'shown'))

/**
 * "Hide now" in the header (spec 11.1): one press, and nothing private or adult is on the screen,
 * here or anywhere the account is connected. Only while there is something to hide, so a page
 * with nothing to hide, or with it hidden, has no sign of it.
 */
export function HideNow() {
  const t = useTranslations('Shell')
  const account = useAccount()
  const [adult] = useAdult()
  const router = useRouter()
  const [said, setSaid] = useState(false)
  const timer = useRef<number>(undefined)
  const signedIn = account.status === 'signed-in'

  /** A hidden game's page has nothing left to show: the shelf takes its place, and Back's too. */
  const leave = useCallback(() => {
    const handle = signedInAccount()?.handle
    if (handle && onSuchAGame()) router.replace(libraryHref(handle))
  }, [router])

  useEffect(() => (signedIn ? follow(leave) : undefined), [signedIn, leave])
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const press = () => {
    if (account.status !== 'signed-in') return
    leave()
    hideNow(account)
    // The button goes with what it hid: the page takes the keyboard's place, where it stands.
    document.getElementById(MAIN_ID)?.focus({ preventScroll: true })
    setSaid(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setSaid(false), SAID_MS)
  }

  return (
    <>
      <span role="status" className="sr-only">
        {said ? t('hidden') : null}
      </span>
      {signedIn && showsAny(account, adult) ? (
        <Tip label={t('hideNow')} side="bottom">
          <Button variant="ghost" size="icon" aria-label={t('hideNow')} onClick={press}>
            <EyeOffIcon aria-hidden="true" />
          </Button>
        </Tip>
      ) : null}
    </>
  )
}
