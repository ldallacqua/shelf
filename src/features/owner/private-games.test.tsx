import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { renderWithIntl } from '@/test/render'

import { accountChanged, forgetAccount, useAccount, useOwnView, type SignedIn } from './account'
import { setHideWaits } from './hide-memory'
import { hideWaits } from './hide-waits'
import type * as LibraryChange from './library-change'
import { PrivateGames } from './private-games'

/**
 * Hiding one's private games from oneself too (spec 11.1): the account's, so it is saved on the
 * server, and holds on every device.
 */

const announced = vi.hoisted(() => vi.fn())
vi.mock('./library-change', async (actual) => ({
  ...(await actual<typeof LibraryChange>()),
  announceChange: announced,
}))

const ANA = { handle: 'ana', name: 'Ana', shelfPublic: true, waiting: 4 }

function Setting() {
  const account = useAccount()
  const view = useOwnView()
  if (account.status !== 'signed-in') return null
  return (
    <>
      <PrivateGames account={account as SignedIn} />
      <p>{`view ${view}, ${account.waiting ?? 'none'} waiting`}</p>
    </>
  )
}

const LABEL = 'Hide private games on your own shelf'
const fetching = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal('fetch', fetching)
  act(() => accountChanged(ANA))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  setHideWaits(null)
  act(() => forgetAccount())
})

describe('PrivateGames', () => {
  it('is off at first, and says what it hides, where, and that nothing is deleted', () => {
    renderWithIntl(<Setting />)
    const toggle = screen.getByRole('switch', { name: LABEL })
    expect(toggle).not.toBeChecked()
    expect(toggle).toHaveAccessibleDescription(/on every device.*Nothing is deleted/)
  })

  it('is saved at once, and everything of mine is read again', async () => {
    let answer = (_: Response) => {}
    fetching.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    renderWithIntl(<Setting />)
    const before = screen.getByText(/^view/).textContent
    const toggle = screen.getByRole('switch', { name: LABEL })
    await userEvent.click(toggle)
    expect(fetching).toHaveBeenCalledWith(
      '/api/v1/me',
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ hidePrivate: true }) }),
    )
    expect(toggle).toBeChecked()
    expect(screen.getByRole('status')).toHaveTextContent('Saving…')

    // A press while it saves waits: nothing more is sent, and the keyboard keeps its place.
    await userEvent.click(toggle)
    expect(fetching).toHaveBeenCalledTimes(1)
    expect(toggle).toHaveFocus()

    await act(async () =>
      answer(Response.json({ ...ANA, hidePrivate: true, waiting: 3, version: 12 })),
    )
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Saved.'))
    expect(screen.getByRole('switch', { name: LABEL })).toBeChecked()
    expect(announced).toHaveBeenCalledWith({ version: 12 })
    expect(screen.getByText(/^view/).textContent).not.toBe(before)
    expect(screen.getByText(/3 waiting$/)).toBeInTheDocument()
  })

  it('goes back, saying so, when it cannot be saved', async () => {
    fetching.mockResolvedValueOnce(Response.json({ error: {} }, { status: 500 }))
    renderWithIntl(<Setting />)
    const toggle = screen.getByRole('switch', { name: LABEL })
    await userEvent.click(toggle)
    expect(await screen.findByRole('alert')).toHaveTextContent('That did not work. Try again.')
    expect(toggle).not.toBeChecked()
    expect(announced).not.toHaveBeenCalled()
  })

  it('says here alone that "Hide now" is not saved yet, and showing them again takes its place', async () => {
    setHideWaits('ana')
    act(() => accountChanged({ ...ANA, hideFailed: true }))
    renderWithIntl(<Setting />)
    const toggle = screen.getByRole('switch', { name: LABEL })
    expect(toggle).toBeChecked()
    expect(screen.getByRole('status')).toHaveTextContent(
      'Not saved to your account yet. It will be retried.',
    )

    // Not saved either: the press still waits.
    fetching.mockRejectedValueOnce(new TypeError('offline'))
    await userEvent.click(toggle)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(hideWaits()).toBe('ana')

    fetching.mockResolvedValueOnce(Response.json({ ...ANA, hidePrivate: false, version: 13 }))
    await userEvent.click(toggle)
    await waitFor(() => expect(toggle).not.toBeChecked())
    expect(hideWaits()).toBeNull()
  })

  it('is in Portuguese too', () => {
    renderWithIntl(<Setting />, 'pt-BR')
    expect(
      screen.getByRole('switch', { name: 'Esconder jogos privados na sua própria estante' }),
    ).toBeInTheDocument()
  })
})
