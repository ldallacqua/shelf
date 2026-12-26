import { act, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { adultPreference, writePreference } from '@/features/library/preferences'
import { ShelfProvider } from '@/features/library/shelf'
import { renderWithIntl } from '@/test/render'

import { UnlessHidden } from './unless-hidden'

vi.mock('@/i18n/navigation', () => import('@/test/navigation'))

/** An adult game's page, on a device that hides them: no such game (spec 3.13). */

const page = (adult: boolean) =>
  renderWithIntl(
    <ShelfProvider
      shelf={{ handle: 'ana', name: 'Ana', public: true, files: { kind: 'public', key: 'k' } }}
    >
      <UnlessHidden handle="ana" slug="lula" title="Lula" adult={adult}>
        <p>The whole game</p>
      </UnlessHidden>
    </ShelfProvider>,
  )

afterEach(() => act(() => writePreference(adultPreference, 'shown')))

describe('a game’s page, on a device that hides adult games', () => {
  it('is that of a game that is not there, in the tab too, until they are shown again', () => {
    page(true)
    expect(screen.getByText('The whole game')).toBeInTheDocument()

    act(() => writePreference(adultPreference, 'hidden'))
    expect(screen.queryByText('The whole game')).not.toBeInTheDocument()
    expect(document.title).toBe('Game not found · Save State')
    expect(document.body).not.toHaveTextContent(/adult|hidden|Lula/i)

    act(() => writePreference(adultPreference, 'shown'))
    expect(screen.getByText('The whole game')).toBeInTheDocument()
    expect(document.title).toContain('Lula')
  })

  it('stays, for any other game', () => {
    page(false)
    act(() => writePreference(adultPreference, 'hidden'))
    expect(screen.getByText('The whole game')).toBeInTheDocument()
  })
})
