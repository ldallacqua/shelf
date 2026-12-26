import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'

import { adultPreference, writePreference } from '@/features/library/preferences'
import { Header } from '@/features/shell/header'

import { accountChanged, forgetAccount } from './account'
import { setHideWaits } from './hide-memory'
import { HideNow } from './hide-now-button'

/**
 * "Hide now" (spec 11.1), first on the right of the header: one press hides my private and adult
 * games everywhere. It is there only while there is something to hide, so nothing hints at it.
 */
const signedIn = (holds: { private: boolean; adult: boolean }) => () => {
  setHideWaits(null)
  accountChanged({ handle: 'sample', name: 'Sample', shelfPublic: true, hidePrivate: false, holds })
  return () => {
    setHideWaits(null)
    writePreference(adultPreference, 'shown')
    forgetAccount()
  }
}

const meta = {
  title: 'Features/Hide now',
  component: HideNow,
  beforeEach: signedIn({ private: true, adult: false }),
} satisfies Meta<typeof HideNow>

export default meta
type Story = StoryObj<typeof meta>

export const Offered: Story = {}

/** Nothing of mine is private or adult: there is no button, and no room kept for one. */
export const NothingToHide: Story = { beforeEach: signedIn({ private: false, adult: false }) }

/** Pressed: it goes at once, and a screen reader hears "Done.". Here no server answers. */
export const Pressed: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: 'Hide now' }))
    await waitFor(() => expect(canvas.queryByRole('button')).not.toBeInTheDocument())
    await expect(canvas.getByRole('status')).toHaveTextContent('Done.')
  },
}

const onMyShelf = {
  layout: 'fullscreen',
  nextjs: {
    navigation: {
      pathname: '/en/u/sample',
      segments: [
        ['locale', 'en'],
        ['handle', 'sample'],
      ],
    },
  },
}

export const InTheHeader: Story = { render: () => <Header />, parameters: onMyShelf }

export const InTheHeaderOnAPhone: Story = {
  globals: { viewport: { value: 'mobile1', isRotated: false } },
  render: () => <Header />,
  parameters: onMyShelf,
}
