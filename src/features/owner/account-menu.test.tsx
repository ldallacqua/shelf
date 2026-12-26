import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { setBridgeForTests } from '@/features/desktop/tauri'
import { renderWithIntl } from '@/test/render'

import { AccountMenu } from './account-menu'

/** The account's menu, and the installed version it ends with in Shelf for Windows alone. */

vi.mock('@/i18n/navigation', () => import('@/test/navigation'))
vi.mock('./account', async (actual) => ({
  ...(await actual<object>()),
  useAccount: () => ({ status: 'signed-in', handle: 'ana', name: 'Ana', shelfPublic: true }),
}))

afterEach(() => setBridgeForTests(undefined))

const names = () => screen.getAllByRole('menuitem').map((item) => item.textContent)
const open = async () => userEvent.click(screen.getByRole('button', { name: /Ana/ }))

describe('the account’s menu', () => {
  it('says no version in a browser', async () => {
    setBridgeForTests(null)
    renderWithIntl(<AccountMenu />)
    await open()
    expect(names()).toEqual(['My shelf', 'Settings', 'Sign out'])
    expect(screen.getAllByRole('separator')).toHaveLength(2)
  })

  it('ends with the installed version in the app, and leads to its updates', async () => {
    setBridgeForTests(async (command) =>
      command === 'desktop_info' ? { version: '0.19.1' } : undefined,
    )
    renderWithIntl(<AccountMenu />)
    await open()
    const line = await screen.findByRole('menuitem', { name: 'App version 0.19.1' })
    expect(line).toHaveAttribute('href', '/en/settings/app')
    expect(names().at(-1)).toBe('App version 0.19.1')
  })

  it('stays as it is in a browser when the app can’t say', async () => {
    const app = vi.fn(() => Promise.reject(new Error('failed')))
    setBridgeForTests(app)
    renderWithIntl(<AccountMenu />)
    await vi.waitFor(() => expect(app).toHaveBeenCalled())
    await open()
    expect(names()).toEqual(['My shelf', 'Settings', 'Sign out'])
  })
})
