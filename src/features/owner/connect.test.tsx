import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { renderWithIntl } from '@/test/render'

import type { AccountState } from './account'
import { Connect } from './connect'
import { SteamComputers } from './steam-computers'
import { steamAllowed, steamOnItsWay } from './steam-on-its-way'

vi.mock('@/i18n/navigation', () => import('@/test/navigation'))
let address = ''
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(address) }))

let who: AccountState
vi.mock('./account', async (actual) => ({
  ...(await actual<object>()),
  useAccount: () => who,
}))

const asked: { method: string; path: string; body?: unknown }[] = []
let answers: Record<string, { status: number; json: unknown }>

beforeEach(() => {
  address = 'code=bcdf-ghjk'
  who = { status: 'signed-in', handle: 'ana', name: 'Ana', shelfPublic: true }
  asked.length = 0
  answers = {}
  // What another test allowed came: nothing is on its way.
  steamOnItsWay([{ id: '', computer: 'DESKTOP-1', connectedAt: Date.now(), lastUsedAt: 0 }])
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const method = init?.method ?? 'GET'
    const path = String(input)
    asked.push({
      method,
      path,
      ...(init?.body ? { body: JSON.parse(String(init.body)) as unknown } : {}),
    })
    const answer = answers[method] ?? { status: 500, json: {} }
    return Response.json(answer.json, { status: answer.status })
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

const CODE = '/api/v1/me/steam/codes/'
const REQUEST = {
  status: 200,
  json: { code: 'BCDF-GHJK', computer: 'DESKTOP-1', privateGames: false },
}
const refusal = (status: number, code: string) => ({
  status,
  json: { error: { code, message: '' } },
})

describe('connecting Steam', () => {
  it('shows whose computer asks and the warning before anything is allowed', async () => {
    answers.GET = REQUEST
    renderWithIntl(<Connect />)
    expect(await screen.findByText('DESKTOP-1')).toBeInTheDocument()
    expect(screen.getByText('B C D F, G H J K')).toHaveClass('sr-only')
    expect(screen.getByText(/If someone sent you this link/)).toBeInTheDocument()
    // Nothing is said yes to by the page opening, nor by a key pressed as it does.
    expect(document.body).toHaveFocus()
    expect(asked).toEqual([{ method: 'GET', path: `${CODE}BCDFGHJK` }])
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
  })

  it('says what a PC that asks for private games too may do, and no more', async () => {
    const json = { ...REQUEST.json, privateGames: true }
    answers = { GET: { status: 200, json }, POST: { status: 200, json } }
    renderWithIntl(<Connect />)
    await screen.findByText('DESKTOP-1')
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Read your games’ scores',
      'Change those scores',
      'See which of your games are private or archived',
      'Make games private',
      'Be told when you press “Hide now”',
    ])
    expect(screen.getByText(/it can’t make a game public/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Allow' }))
    expect(await screen.findByText(/No games change until you confirm there/)).toBeInTheDocument()
  })

  it('allows it, and moves to what came of that', async () => {
    answers = { GET: REQUEST, POST: REQUEST }
    renderWithIntl(<Connect />)
    await userEvent.click(await screen.findByRole('button', { name: 'Allow' }))
    expect(await screen.findByRole('heading', { name: 'PC connected' })).toHaveFocus()
    expect(asked[1]).toEqual({ method: 'POST', path: `${CODE}BCDF-GHJK`, body: { allow: true } })
    expect(steamOnItsWay([])).toBe(true)
  })

  it('refuses it', async () => {
    answers = { GET: REQUEST, POST: REQUEST }
    renderWithIntl(<Connect />)
    await userEvent.click(await screen.findByRole('button', { name: 'Don’t allow' }))
    expect(await screen.findByRole('heading', { name: 'Not connected' })).toHaveFocus()
    expect(asked[1]?.body).toEqual({ allow: false })
  })

  it('keeps the question when the answer did not get through', async () => {
    answers = { GET: REQUEST }
    renderWithIntl(<Connect />)
    await userEvent.click(await screen.findByRole('button', { name: 'Allow' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('That didn’t work.')
    expect(screen.getByRole('button', { name: 'Allow' })).toHaveFocus()
  })

  it('asks for another code when this one is over', async () => {
    answers.GET = refusal(404, 'not-found')
    renderWithIntl(<Connect />)
    expect(await screen.findByRole('heading', { name: 'This code doesn’t work' })).toBeVisible()
    answers.GET = REQUEST
    await userEvent.type(screen.getByLabelText('Code from Steam'), 'bcdf ghjl{Enter}')
    expect(await screen.findByText('DESKTOP-1')).toBeInTheDocument()
    expect(asked.at(-1)?.path).toBe(`${CODE}BCDFGHJL`)
  })

  it('says a code is not whole, and asks nobody about it', async () => {
    address = ''
    renderWithIntl(<Connect />)
    const field = screen.getByLabelText('Code from Steam')
    await userEvent.type(field, 'BCD{Enter}')
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(field).toHaveAccessibleDescription(
      'That doesn’t match. Check the 8 letters Steam shows.',
    )
    expect(field).toHaveFocus()
    expect(asked).toEqual([])
  })

  it('says when there were too many tries', async () => {
    answers.GET = refusal(429, 'too-many')
    renderWithIntl(<Connect />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many tries.')
    // In an hour this code is over: nothing to press.
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('looks again when it could not, and keeps the focus in place', async () => {
    renderWithIntl(<Connect />)
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Couldn’t check the code' })).toHaveFocus()
    expect(asked).toHaveLength(2)
  })

  it('says so when the address holds no code Steam could have given', () => {
    address = 'code=nonsense'
    renderWithIntl(<Connect />)
    expect(screen.getByRole('heading', { name: 'This code doesn’t work' })).toBeInTheDocument()
    expect(asked).toEqual([])
  })

  it('sends someone signed out to sign in, and back with the code', () => {
    who = { status: 'visitor' }
    renderWithIntl(<Connect />)
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      expect.stringContaining(encodeURIComponent('/en/connect?code=BCDF-GHJK')),
    )
    expect(asked).toEqual([])
  })
})

describe('the computers with Steam connected', () => {
  const computers = [{ id: 'one', computer: 'DESKTOP-1', connectedAt: 1, lastUsedAt: 2 }]

  it('disconnects one, only once asked again', async () => {
    answers = {
      GET: { status: 200, json: { computers } },
      DELETE: { status: 200, json: { disconnected: true } },
    }
    renderWithIntl(<SteamComputers />)
    await userEvent.click(await screen.findByRole('button', { name: 'Disconnect DESKTOP-1' }))
    expect(screen.getByRole('button', { name: 'Keep it' })).toHaveFocus()
    expect(asked).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Disconnect' }))
    expect(await screen.findByText('DESKTOP-1 disconnected.')).toBeInTheDocument()
    expect(asked[1]).toMatchObject({ method: 'DELETE', path: '/api/v1/me/steam/computers/one' })
    expect(screen.getByText(/No PC connected/)).toBeInTheDocument()
    await waitFor(() => expect(document.body).not.toHaveFocus())
  })

  it('keeps it when that failed, and says so', async () => {
    answers = { GET: { status: 200, json: { computers } } }
    renderWithIntl(<SteamComputers />)
    await userEvent.click(await screen.findByRole('button', { name: 'Disconnect DESKTOP-1' }))
    await userEvent.click(screen.getByRole('button', { name: 'Disconnect' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t disconnect.')
    const button = screen.getByRole('button', { name: 'Disconnect DESKTOP-1' })
    await waitFor(() => expect(button).toHaveFocus())
  })

  describe('just allowed', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())
    const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
    const came = () => [
      { id: 'two', computer: 'DESKTOP-2', connectedAt: Date.now(), lastUsedAt: 2 },
    ]

    it('waits for the computer to come for its answer', async () => {
      answers.GET = { status: 200, json: { computers: [] } }
      steamAllowed('DESKTOP-2')
      renderWithIntl(<SteamComputers />)
      await pass(3000)
      expect(screen.queryByText(/No PC connected/)).not.toBeInTheDocument()
      answers.GET.json = { computers: came() }
      await pass(2000)
      expect(screen.getByText('DESKTOP-2')).toBeInTheDocument()
      const reads = asked.length
      await pass(30_000)
      expect(asked).toHaveLength(reads)
    })

    it('says there is none when it never came', async () => {
      answers.GET = { status: 200, json: { computers: [] } }
      steamAllowed('DESKTOP-2')
      renderWithIntl(<SteamComputers />)
      await pass(30_000)
      expect(screen.getByText(/No PC connected/)).toBeInTheDocument()
      const reads = asked.length
      await pass(30_000)
      expect(asked).toHaveLength(reads)
    })

    it('shows the others meanwhile', async () => {
      answers.GET = { status: 200, json: { computers } }
      steamAllowed('DESKTOP-2')
      renderWithIntl(<SteamComputers />)
      await pass(100)
      expect(screen.getByText('DESKTOP-1')).toBeInTheDocument()
      answers.GET.json = { computers: [...came(), ...computers] }
      await pass(2000)
      expect(screen.getByText('DESKTOP-2')).toBeInTheDocument()
    })
  })

  it('reads them again when the tab is come back to, and keeps them if that fails', async () => {
    answers.GET = { status: 200, json: { computers: [] } }
    renderWithIntl(<SteamComputers />)
    expect(await screen.findByText(/No PC connected/)).toBeInTheDocument()
    answers.GET.json = { computers }
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    expect(await screen.findByText('DESKTOP-1')).toBeInTheDocument()
    answers = {}
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    await waitFor(() => expect(asked).toHaveLength(3))
    expect(screen.getByText('DESKTOP-1')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('offers to read them again', async () => {
    renderWithIntl(<SteamComputers />)
    // There before anything is said in it.
    expect(screen.getAllByRole('status').some((each) => each.textContent === '')).toBe(true)
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t load your PCs.')
    answers.GET = { status: 200, json: { computers } }
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('DESKTOP-1')).toBeInTheDocument()
    expect(document.body).not.toHaveFocus()
  })
})
