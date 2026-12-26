import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { renderWithIntl } from '@/test/render'

import AppUpdate from './app-update'
import type { Download } from './sources'
import { setBridgeForTests } from './tauri'
import { callOffRestart } from './updates'

/** A newer Save State for Windows, offered in the header once the app has it, with its commands faked. */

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

let ready: { version: string } | null
let kept: Download[]
let install: () => Promise<unknown>

const app = vi.fn(async (command: string) => {
  if (command === 'update_ready') return ready
  if (command === 'downloads_now') return kept
  if (command === 'install_update') return install()
  return undefined
})

beforeEach(() => {
  ready = { version: '0.16.0' }
  kept = []
  install = () => Promise.resolve()
  app.mockClear()
  setBridgeForTests(app)
})

afterEach(() => {
  callOffRestart()
  vi.useRealTimers()
  setBridgeForTests(undefined)
})

const opened = async () => {
  const user = userEvent.setup()
  renderWithIntl(<AppUpdate />)
  await user.click(await screen.findByRole('button', { name: 'Update' }))
  return user
}

describe('an update, ready in the app', () => {
  it('draws nothing while none waits', async () => {
    ready = null
    const { container } = renderWithIntl(<AppUpdate />)
    await vi.waitFor(() => expect(app).toHaveBeenCalledWith('update_ready', {}))
    expect(container).toBeEmptyDOMElement()
  })

  it('draws nothing in an app too old to say', async () => {
    app.mockImplementationOnce(() => Promise.reject(new Error('unknown command')))
    const { container } = renderWithIntl(<AppUpdate />)
    await vi.waitFor(() => expect(app).toHaveBeenCalledWith('update_ready', {}))
    expect(container).toBeEmptyDOMElement()
  })

  it('names the version, and restarts the app only when asked', async () => {
    const user = await opened()
    expect(screen.getByText('Save State 0.16.0 is ready')).toBeVisible()
    expect(screen.queryByText(/Downloads under way/)).toBeNull()
    expect(app).not.toHaveBeenCalledWith('install_update', {})
    await user.click(screen.getByRole('button', { name: 'Restart and update' }))
    expect(app).toHaveBeenCalledWith('install_update', {})
  })

  it('says downloads under way pause', async () => {
    kept = [MOVING]
    await opened()
    expect(screen.getByText(/Downloads under way pause/)).toBeVisible()
  })

  it('waits for saves being backed up, then restarts by itself', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    install = () => Promise.reject('busy')
    const user = await opened()
    await user.click(screen.getByRole('button', { name: 'Restart and update' }))
    expect(await screen.findByText(/restarts as soon as that’s done/)).toBeVisible()
    const asked = () => app.mock.calls.filter(([command]) => command === 'install_update').length
    const before = asked()
    await act(() => vi.advanceTimersByTimeAsync(2100))
    expect(asked()).toBeGreaterThan(before)
  })

  it('says on the button that it waits, once the panel is closed', async () => {
    install = () => Promise.reject('busy')
    const user = await opened()
    expect(screen.getByRole('dialog', { name: 'Save State 0.16.0 is ready' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Restart and update' }))
    await screen.findByText(/restarts as soon as that’s done/)
    await user.keyboard('{Escape}')
    expect(await screen.findByRole('button', { name: 'Restarting soon' })).toBeVisible()
  })

  it('opens to say why, when the tray was asked and it could not', async () => {
    renderWithIntl(<AppUpdate />)
    await screen.findByRole('button', { name: 'Update' })
    act(() => void window.dispatchEvent(new Event('shelf:update-failed')))
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn’t update/)
  })

  it('stays shut on the page that says it by itself', async () => {
    window.history.replaceState(null, '', '/en/settings/app')
    renderWithIntl(<AppUpdate />)
    await screen.findByRole('button', { name: 'Update' })
    act(() => void window.dispatchEvent(new Event('shelf:update-failed')))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    window.history.replaceState(null, '', '/')
  })

  it('calls the wait off with Later', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    install = () => Promise.reject('busy')
    const user = await opened()
    await user.click(screen.getByRole('button', { name: 'Restart and update' }))
    await screen.findByText(/restarts as soon as that’s done/)
    await user.click(screen.getByRole('button', { name: 'Later' }))
    app.mockClear()
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(app).not.toHaveBeenCalledWith('install_update', {})
  })

  it('says when it could not, and offers it again', async () => {
    install = () => Promise.reject('failed')
    const user = await opened()
    await user.click(screen.getByRole('button', { name: 'Restart and update' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn’t update/)
    expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible()
  })

  it('shows the moment the app says one is ready', async () => {
    ready = null
    renderWithIntl(<AppUpdate />)
    await vi.waitFor(() => expect(app).toHaveBeenCalledWith('update_ready', {}))
    ready = { version: '0.16.0' }
    act(() => void window.dispatchEvent(new Event('shelf:updates')))
    expect(await screen.findByRole('button', { name: 'Update' })).toBeVisible()
  })
})
