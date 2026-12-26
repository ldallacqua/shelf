import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { renderWithIntl } from '@/test/render'

import { AppWords } from './app-words'
import type { Download } from './sources'
import { setBridgeForTests } from './tauri'
import { UpdateSettings } from './update-settings'
import { callOffRestart, UPDATES_EVENT } from './updates'

/** Updates on Settings' App page: this version, a look now, and the restart, in the app alone. */

vi.mock('@/i18n/navigation', () => import('@/test/navigation'))

const REST = { version: '0.20.0', checkedAt: 1, state: 'rest' }
/** A download under way. */
const MOVING: Download = {
  id: 'one',
  entry: null,
  title: 'Made-up Game',
  sourceName: 'Made-up source',
  file: 'made-up.zip',
  folder: 'D:\\Games',
  state: 'downloading',
  why: null,
  done: 25,
  total: 100,
  speed: 10,
  through: 'direct',
  remote: null,
  archives: 0,
  extraction: null,
}
let standing: Record<string, unknown>
let look: () => Promise<unknown>
let install: () => Promise<unknown>
let kept: unknown[]

const app = vi.fn(async (command: string) => {
  if (command === 'updates_now') return standing
  if (command === 'look_for_updates') return look()
  if (command === 'install_update') return install()
  if (command === 'downloads_now') return kept
  if (command === 'desktop_info') return { version: '0.19.1' }
  return undefined
})

beforeEach(() => {
  standing = REST
  look = async () => standing
  install = () => Promise.resolve()
  kept = []
  app.mockClear()
  setBridgeForTests(app)
})

afterEach(() => {
  callOffRestart()
  setBridgeForTests(undefined)
})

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
    expect(await screen.findByText('Downloading 0.21.0')).toBeVisible()
    expect(screen.getByText(/40%/)).toBeVisible()
    // The percent is not read out as it moves.
    expect(screen.getByRole('status')).not.toHaveTextContent('40')
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40')
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveFocus()
    standing = { ...REST, state: 'ready', newer: '0.21.0' }
    act(() => void window.dispatchEvent(new Event(UPDATES_EVENT)))
    expect(await screen.findByRole('button', { name: 'Restart and update' })).toHaveFocus()
  })

  it('keeps the focus when a wait for saves is called off', async () => {
    standing = { ...REST, state: 'ready', newer: '0.21.0' }
    install = () => Promise.reject('busy')
    draw()
    await userEvent.click(await screen.findByRole('button', { name: 'Restart and update' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Later' }))
    expect(screen.getByRole('button', { name: 'Restart and update' })).toHaveFocus()
  })

  it('says downloads under way pause', async () => {
    standing = { ...REST, state: 'ready', newer: '0.21.0' }
    kept = [MOVING]
    draw()
    expect(await screen.findByText(/Downloads under way pause/)).toBeVisible()
  })

  it('forgets a failed look once the app has found out by itself', async () => {
    look = () => Promise.reject('failed')
    draw()
    await userEvent.click(await check())
    expect(await screen.findByRole('alert')).toBeVisible()
    standing = { ...REST, checkedAt: 2 }
    act(() => void window.dispatchEvent(new Event(UPDATES_EVENT)))
    await vi.waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })

  it('does not call a current app old for one answer it could not give', async () => {
    draw()
    await check()
    app.mockImplementationOnce(() => Promise.reject(new Error('busy')))
    await act(async () => void window.dispatchEvent(new Event(UPDATES_EVENT)))
    expect(screen.getByText(/Version 0\.20\.0/)).toBeVisible()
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

  it('says an older app’s version, and that it has to be updated first', async () => {
    app.mockImplementationOnce(() => Promise.reject(new Error('unknown command')))
    draw()
    expect(await screen.findByText(/updates as it starts/)).toBeVisible()
    expect(screen.getByText('Version 0.19.1')).toBeVisible()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('says it without a version when the app gives none', async () => {
    app.mockImplementationOnce(() => Promise.reject(new Error('unknown command')))
    app.mockImplementationOnce(() => Promise.reject(new Error('failed')))
    draw()
    expect(await screen.findByText(/updates as it starts/)).toBeVisible()
    expect(screen.queryByText(/^Version/)).toBeNull()
  })
})
