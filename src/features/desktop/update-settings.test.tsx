import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { renderWithIntl } from '@/test/render'

import { AppWords } from './app-words'
import { setBridgeForTests } from './tauri'
import { UpdateSettings } from './update-settings'
import { UPDATES_EVENT } from './updates'

/** Updates on Settings' App page: this version, a look now, and the restart, in the app alone. */

vi.mock('@/i18n/navigation', () => import('@/test/navigation'))

const REST = { version: '0.20.0', checkedAt: 1, state: 'rest' }
let standing: Record<string, unknown>
let look: () => Promise<unknown>

const app = vi.fn(async (command: string) => {
  if (command === 'updates_now') return standing
  if (command === 'look_for_updates') return look()
  return undefined
})

beforeEach(() => {
  standing = REST
  look = async () => standing
  app.mockClear()
  setBridgeForTests(app)
})

afterEach(() => setBridgeForTests(undefined))

const draw = () =>
  renderWithIntl(
    <AppWords>
      <UpdateSettings />
    </AppWords>,
  )
const check = () => screen.findByRole('button', { name: 'Check for updates' })

describe('updates in Settings', () => {
  it('says this version, and that nothing is installed without a word', async () => {
    draw()
    expect(await screen.findByText(/Version 0\.20\.0/)).toHaveTextContent(/Last checked/)
    expect(screen.getByRole('status')).toHaveTextContent(/installs it only when you say so/)
    expect(app).not.toHaveBeenCalledWith('look_for_updates', {})
  })

  it('looks when asked, and says when this is the newest', async () => {
    draw()
    await userEvent.click(await check())
    expect(await screen.findByText('You have the newest version.')).toBeVisible()
  })

  it('says a look and a download as the app does them, keeping the button', async () => {
    draw()
    const button = await check()
    button.focus()
    standing = { ...REST, state: 'downloading', newer: '0.21.0', percent: 40 }
    act(() => void window.dispatchEvent(new Event(UPDATES_EVENT)))
    expect(await screen.findByText('Downloading 0.21.0 · 40%')).toBeVisible()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40')
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveFocus()
  })

  it('offers the restart once one is ready', async () => {
    standing = { ...REST, state: 'ready', newer: '0.21.0' }
    draw()
    expect(await screen.findByRole('button', { name: 'Restart and update' })).toBeVisible()
    expect(screen.getByRole('status')).toHaveTextContent('Save State 0.21.0 is ready.')
  })

  it('says when it could not look, and offers it again', async () => {
    look = () => Promise.reject('failed')
    draw()
    await userEvent.click(await check())
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn’t look for updates/)
    expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible()
  })

  it('says an older app has to be updated first', async () => {
    app.mockImplementationOnce(() => Promise.reject(new Error('unknown command')))
    draw()
    expect(await screen.findByText(/to check from here/)).toBeVisible()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
