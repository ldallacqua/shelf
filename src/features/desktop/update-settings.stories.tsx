import type { Meta, StoryObj } from '@storybook/nextjs-vite'

import { AppWords } from './app-words'
import { UpdateSettingsView } from './update-settings'

/**
 * Updates, first on Settings' App page: this version, a look for a newer one now, and the restart
 * into one that waits. Nothing is installed without the button.
 */

const CHECKED = { version: '0.20.0', checkedAt: Date.now() - 12 * 60_000 }

const meta = {
  title: 'Features/Desktop/UpdateSettings',
  component: UpdateSettingsView,
  decorators: [
    (Story) => (
      <AppWords>
        <div className="max-w-3xl p-6">
          <Story />
        </div>
      </AppWords>
    ),
  ],
  args: {
    standing: { ...CHECKED, state: 'rest' },
    onLook: () => undefined,
    onInstall: () => undefined,
    onLater: () => undefined,
  },
} satisfies Meta<typeof UpdateSettingsView>

export default meta
type Story = StoryObj<typeof meta>

const ready = { ...CHECKED, state: 'ready', newer: '0.21.0' } as const

export const Rest: Story = {}
export const Asking: Story = { args: { standing: undefined } }
export const Looking: Story = { args: { standing: { ...CHECKED, state: 'looking' } } }
export const Newest: Story = { args: { asked: 'newest' } }
export const Downloading: Story = {
  args: { standing: { ...CHECKED, state: 'downloading', newer: '0.21.0', percent: 42 } },
}
export const Ready: Story = { args: { standing: ready } }
export const ReadyWithDownloadsUnderWay: Story = { args: { standing: ready, moving: true } }
export const Restarting: Story = { args: { standing: ready, installing: 'yes' } }
export const WaitingForSaves: Story = { args: { standing: ready, installing: 'waiting' } }
export const CouldNotInstall: Story = { args: { standing: ready, installing: 'failed' } }
export const CouldNotLook: Story = { args: { asked: 'failed' } }
export const OldApp: Story = { args: { standing: { state: 'old', version: '0.19.1' } } }
export const OldAppWithNoVersion: Story = { args: { standing: { state: 'old', version: null } } }
