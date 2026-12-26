import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { adultPreference, readPreference, writePreference } from '@/features/library/preferences'
import { MAIN_ID } from '@/features/shell/skip-link'
import { renderWithIntl } from '@/test/render'

import { accountChanged, forgetAccount, signedInAccount, useOwnGames } from './account'
import { setPrivateNow } from './hidden-now'
import { setHideWaits } from './hide-memory'
import { hideWaits } from './hide-waits'
import { HideNow } from './hide-now-button'
import type * as LibraryChange from './library-change'

/** "Hide now" (spec 11.1): one press hides everywhere, and nothing on the screen tells of it. */

const announced = vi.hoisted(() => vi.fn())
vi.mock('./library-change', async (actual) => ({
  ...(await actual<typeof LibraryChange>()),
  announceChange: announced,
}))
const { replace, router } = vi.hoisted(() => {
  const replace = vi.fn()
  return { replace, router: { replace } }
})
vi.mock('@/i18n/navigation', async () => ({
  ...(await import('@/test/navigation')),
  useRouter: () => router,
}))

const ANA = { handle: 'ana', name: 'Ana', shelfPublic: true, waiting: 4 }
const PRIVATE = { ...ANA, holds: { private: true, adult: false } }
const ADULT = { ...ANA, holds: { private: false, adult: true } }

const fetching = vi.fn<typeof fetch>()
/** The server's clock: every press is later than the one before, as this browser remembers them. */
let clock = 1_000
const pressedAt = () => (clock += 1_000)
const answers = (json: object) => fetching.mockImplementation(async () => Response.json(json))
const patches = () => fetching.mock.calls.filter(([, init]) => init?.method === 'PATCH')

function Page() {
  const own = useOwnGames()
  return (
    <>
      <HideNow />
      <main id={MAIN_ID} tabIndex={-1}>
        {own.status}
      </main>
    </>
  )
}
const button = () => screen.queryByRole('button', { name: 'Hide now' })
const comeBack = () => act(async () => void window.dispatchEvent(new Event('online')))

beforeEach(() => {
  vi.stubGlobal('fetch', fetching)
  vi.useFakeTimers({ toFake: ['Date'] })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  fetching.mockReset()
  vi.clearAllMocks()
  setHideWaits(null)
  act(() => {
    forgetAccount()
    writePreference(adultPreference, 'shown')
  })
})

describe('what was pressed elsewhere', () => {
  // First: this browser knows of no press yet.
  it('is not followed by a new browser once private games were shown again', async () => {
    act(() => accountChanged({ ...ADULT, hidePrivate: false, hiddenAt: pressedAt() }))
    renderWithIntl(<Page />)
    expect(readPreference(adultPreference)).toBe('shown')
    expect(button()).toBeInTheDocument()
  })

  it('hides here too, adult games included, when the page is looked at again', async () => {
    act(() => accountChanged({ ...ANA, holds: { private: true, adult: true } }))
    renderWithIntl(<Page />)
    expect(button()).toBeInTheDocument()
    answers({ signedIn: true, ...PRIVATE, hidePrivate: true, hiddenAt: pressedAt() })
    await comeBack()
    await waitFor(() => expect(button()).not.toBeInTheDocument())
    expect(readPreference(adultPreference)).toBe('hidden')
    expect(signedInAccount()?.hidePrivate).toBe(true)
    expect(patches()).toHaveLength(0)
    // It came from elsewhere: nothing is said of it.
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('shows nothing again by itself when they are shown elsewhere', async () => {
    act(() => accountChanged({ ...PRIVATE, hidePrivate: true }))
    renderWithIntl(<Page />)
    answers({ signedIn: true, ...PRIVATE, hidePrivate: false })
    await comeBack()
    expect(fetching).toHaveBeenCalledTimes(1)
    expect(signedInAccount()?.hidePrivate).toBe(true)
  })
})

describe('the button', () => {
  it.each([
    ['nothing private or adult', ANA],
    ['private games that are hidden already', { ...PRIVATE, hidePrivate: true }],
  ])('is not there with %s', (_, account) => {
    act(() => accountChanged(account))
    renderWithIntl(<Page />)
    expect(button()).not.toBeInTheDocument()
  })

  it('is not there with adult games this device hides, and comes back with them', () => {
    act(() => accountChanged(ADULT))
    act(() => writePreference(adultPreference, 'hidden'))
    renderWithIntl(<Page />)
    expect(button()).not.toBeInTheDocument()
    act(() => writePreference(adultPreference, 'shown'))
    expect(button()).toBeInTheDocument()
  })

  it('comes with the first game made private', () => {
    act(() => accountChanged({ ...ANA, holds: { private: false, adult: false } }))
    renderWithIntl(<Page />)
    act(() => setPrivateNow('hades', true))
    expect(button()).toBeInTheDocument()
  })

  it('is in Portuguese too', () => {
    act(() => accountChanged(PRIVATE))
    renderWithIntl(<Page />, 'pt-BR')
    expect(screen.getByRole('button', { name: 'Esconder agora' })).toBeInTheDocument()
  })
})

describe('pressed', () => {
  it('hides before the server answers, then takes its word', async () => {
    let answer = (_: Response) => {}
    fetching.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    act(() => accountChanged({ ...ANA, holds: { private: true, adult: true } }))
    renderWithIntl(<Page />)
    await userEvent.click(button()!)

    expect(button()).not.toBeInTheDocument()
    expect(readPreference(adultPreference)).toBe('hidden')
    expect(signedInAccount()?.hidePrivate).toBe(true)
    // A page that asks the server for my games waits: it does not know yet.
    expect(screen.getByRole('main')).toHaveTextContent('checking')
    expect(screen.getByRole('main')).toHaveFocus()
    expect(screen.getByRole('status')).toHaveTextContent('Done.')
    expect(fetching).toHaveBeenCalledWith(
      '/api/v1/me',
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ hideEverywhere: true }) }),
    )

    await act(async () =>
      answer(Response.json({ ...PRIVATE, hidePrivate: true, hiddenAt: pressedAt(), version: 12 })),
    )
    await waitFor(() => expect(screen.getByRole('main')).toHaveTextContent('signed-in'))
    expect(hideWaits()).toBeNull()
    expect(announced).toHaveBeenCalledWith({ version: 12 })
  })

  it('stays hidden offline, says nothing of it, and is told again until it is heard', async () => {
    fetching.mockRejectedValueOnce(new TypeError('offline'))
    act(() => accountChanged(PRIVATE))
    renderWithIntl(<Page />)
    await userEvent.click(button()!)
    await waitFor(() => expect(signedInAccount()?.hideFailed).toBe(true))
    expect(hideWaits()).toBe('ana')
    expect(button()).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    answers({ ...PRIVATE, hidePrivate: true, hiddenAt: pressedAt(), version: 13 })
    await comeBack()
    await waitFor(() => expect(hideWaits()).toBeNull())
    expect(patches()).toHaveLength(2)
    expect(signedInAccount()).toMatchObject({ hidePrivate: true, hiding: false })
  })

  it('is still hidden, and told, after a reload', async () => {
    setHideWaits('ana')
    // The server has not heard: it says they are shown.
    act(() => accountChanged({ ...PRIVATE, hidePrivate: false }))
    answers({ ...PRIVATE, hidePrivate: true, hiddenAt: pressedAt(), version: 14 })
    renderWithIntl(<Page />)
    expect(button()).not.toBeInTheDocument()
    await waitFor(() => expect(hideWaits()).toBeNull())
    expect(patches()).toHaveLength(1)
  })

  it('is one account’s: another that signs in here is as it left itself', () => {
    setHideWaits('bia')
    act(() => accountChanged(PRIVATE))
    renderWithIntl(<Page />)
    expect(button()).toBeInTheDocument()
    expect(fetching).not.toHaveBeenCalled()
  })

  it.each([
    ['data-adult', 1],
    ['data-private', 1],
    ['data-other', 0],
  ])('leaves the page of a game marked %s for the shelf %i times', async (mark, times) => {
    answers({ ...PRIVATE, hidePrivate: true, hiddenAt: pressedAt(), version: 15 })
    act(() => accountChanged(PRIVATE))
    renderWithIntl(
      <>
        <HideNow />
        <main id={MAIN_ID}>
          <article className="game" data-game="lula" {...{ [mark]: '' }} />
        </main>
      </>,
    )
    await userEvent.click(button()!)
    expect(replace).toHaveBeenCalledTimes(times)
    await waitFor(() => expect(hideWaits()).toBeNull())
  })

  it('in another tab, hides in this one at once', async () => {
    act(() => accountChanged(PRIVATE))
    renderWithIntl(<Page />)
    setHideWaits('ana')
    act(
      () =>
        void window.dispatchEvent(
          new StorageEvent('storage', { key: 'shelf:hide-waits', newValue: 'ana' }),
        ),
    )
    expect(button()).not.toBeInTheDocument()
    expect(fetching).not.toHaveBeenCalled()
  })
})
