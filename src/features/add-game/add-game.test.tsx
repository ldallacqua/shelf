import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { AddedGame } from '@/domain/library/adding'
import { renderWithIntl } from '@/test/render'

import type { AddActions } from './actions'
import { AddGame } from './add-game'

vi.mock('@/i18n/navigation', () => import('@/test/navigation'))
vi.mock('@/features/owner/account', () => ({
  signedInAccount: () => ({ handle: 'sample', name: 'Sample' }),
}))

type Notice = { message: string; actions?: { label: string; run: () => Promise<void> }[] }
const said = vi.hoisted(() => ({ notices: [] as unknown[], changes: [] as unknown[] }))
vi.mock('@/features/shell/notices', () => ({
  notify: (notice: unknown) => said.notices.push(notice),
}))
vi.mock('@/features/owner/library-change', () => ({
  announceChange: (change: unknown) => said.changes.push(change),
}))

/** What adding says afterwards (spec 4.1), and what it does not for a game I hide (spec 11.1). */

const added = (over: Partial<AddedGame> = {}): AddedGame => ({
  slug: 'hades',
  title: 'Hades',
  version: 5,
  undo: { entryId: 'e', gameId: 'g', newEntry: false, newVersion: false, copyIds: [] },
  ...over,
})

const actions = (answer: AddedGame): AddActions => ({
  search: async () => ({
    ok: true,
    value: {
      results: [
        {
          igdbId: 113112,
          slug: 'hades',
          title: 'Hades',
          kind: 'main',
          platforms: [],
          alsoOn: [],
          ports: [],
        },
      ],
      platforms: [],
      habits: { order: [], formats: {} },
    },
  }),
  grouping: async () => ({ ok: true, value: { action: 'new' } }),
  add: async () => ({ ok: true, value: answer }),
  undo: async () => ({ ok: true, value: 6 }),
  steamLink: async () => ({ ok: false, reason: 'not-allowed' }),
  addSteam: async () => ({ ok: false, reason: 'not-allowed' }),
})

const add = async (answer: AddedGame) => {
  renderWithIntl(<AddGame open onOpenChange={vi.fn()} actions={actions(answer)} />)
  await userEvent.type(screen.getByRole('combobox', { name: 'Search IGDB' }), 'hades')
  await userEvent.click(await screen.findByRole('option', { name: /Hades/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Add' }))
  await waitFor(() => expect(said.notices).toHaveLength(1))
  await (said.notices[0] as Notice).actions?.[0]?.run()
  return (said.notices as Notice[]).map((notice) => notice.message)
}

beforeEach(() => {
  said.notices.length = 0
  said.changes.length = 0
})

describe('AddGame, once a game is added', () => {
  it('names it, brings it into view, and undoes it by name', async () => {
    expect(await add(added())).toEqual(['Added Hades.', 'Took Hades back off the shelf.'])
    expect(said.changes[0]).toMatchObject({ version: 5, slug: 'hades', title: 'Hades' })
  })

  it('names nothing when my library does not show it', async () => {
    expect(await add(added({ quiet: true }))).toEqual(['Saved.', 'Undone.'])
    expect(said.changes[0]).toMatchObject({ version: 5 })
    expect(said.changes[0]).not.toHaveProperty('slug')
    expect(said.changes[0]).not.toHaveProperty('title')
  })
})
