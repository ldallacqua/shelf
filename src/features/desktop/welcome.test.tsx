import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { afterSignOut } from '@/features/owner/account'
import { messages, renderWithIntl } from '@/test/render'

import { setBridgeForTests } from './tauri'
import { Welcome, WelcomeInApp } from './welcome'
import { WelcomeInstead } from './welcome-instead'

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }))
const account = vi.hoisted(() => ({ status: 'visitor' as 'visitor' | 'checking' | 'signed-in' }))
vi.mock('@/i18n/navigation', async () => ({
  ...(await import('@/test/navigation')),
  useRouter: () => router,
}))
vi.mock('@/features/owner/account', async (actual) => ({
  ...(await actual<object>()),
  useAccount: () => account,
}))

const inApp = () => setBridgeForTests(async () => undefined)

beforeEach(() => {
  account.status = 'visitor'
  vi.clearAllMocks()
})
afterEach(() => setBridgeForTests(undefined))

describe('the welcome', () => {
  it.each(['en', 'pt-BR'] as const)('says what the app is, and the two ways in (%s)', (locale) => {
    renderWithIntl(<Welcome />, locale)
    const { Welcome: words, Landing, Account } = messages[locale]
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(words.title)
    const [create, signIn] = screen.getAllByRole('link')
    expect(create).toHaveAccessibleName(Landing.create)
    expect(create).toHaveAttribute('href', expect.stringContaining('/sign-up'))
    expect(signIn).toHaveAccessibleName(Account.signIn)
    expect(signIn).toHaveAttribute('href', expect.stringContaining('/sign-in'))
    const cards = within(screen.getByRole('region', { name: words.cardsHeading }))
    expect(cards.getAllByRole('listitem')).toHaveLength(3)
    expect(cards.getAllByRole('heading', { level: 3 })).toHaveLength(3)
  })

  it('stays for someone signed out in the app', () => {
    inApp()
    renderWithIntl(<WelcomeInApp />)
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('goes home in a browser', () => {
    renderWithIntl(<WelcomeInApp />)
    expect(router.replace).toHaveBeenCalledWith('/')
  })

  it('waits to know who is there, and goes home for someone signed in', () => {
    inApp()
    account.status = 'checking'
    renderWithIntl(<WelcomeInApp />)
    expect(router.replace).not.toHaveBeenCalled()
    account.status = 'signed-in'
    renderWithIntl(<WelcomeInApp />)
    expect(router.replace).toHaveBeenCalledWith('/')
  })
})

describe('the landing page, in the app', () => {
  it('gives way to the welcome for someone signed out', () => {
    inApp()
    renderWithIntl(<WelcomeInstead />)
    expect(router.replace).toHaveBeenCalledWith('/welcome')
  })

  it('stays for someone signed in, while that is not known, and in a browser', () => {
    renderWithIntl(<WelcomeInstead />)
    inApp()
    account.status = 'checking'
    renderWithIntl(<WelcomeInstead />)
    account.status = 'signed-in'
    renderWithIntl(<WelcomeInstead />)
    expect(router.replace).not.toHaveBeenCalled()
  })
})

describe('signing out', () => {
  it('leads to the welcome in the app, and nowhere in a browser', () => {
    afterSignOut(router)
    expect(router.refresh).toHaveBeenCalledOnce()
    expect(router.replace).not.toHaveBeenCalled()
    inApp()
    afterSignOut(router)
    expect(router.replace).toHaveBeenCalledWith('/welcome')
    expect(router.refresh).toHaveBeenCalledOnce()
  })
})
