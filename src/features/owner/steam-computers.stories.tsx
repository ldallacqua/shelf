import type { Meta, StoryObj } from '@storybook/nextjs-vite'

import { ComputerList } from './steam-computers'

/** The computers with Save State for Steam connected, in Settings > Platforms (ADR 013). */

const DAY = 86_400_000
const meta = {
  title: 'Features/Owner/SteamComputers',
  component: ComputerList,
  decorators: [
    (Story) => (
      <div className="p-6">
        <Story />
      </div>
    ),
  ],
  args: {
    onDisconnect: () => undefined,
    computers: [
      {
        id: 'one',
        computer: 'DESKTOP-7Q2LK9',
        connectedAt: Date.now() - 9 * DAY,
        lastUsedAt: Date.now() - 180_000,
      },
      {
        id: 'two',
        computer: 'LIVING-ROOM-COMPUTER-WITH-A-LONG-NAME-THAT-GOES-ON-AND-ON',
        connectedAt: Date.now() - 60 * DAY,
        lastUsedAt: Date.now() - 20 * DAY,
      },
    ],
  },
} satisfies Meta<typeof ComputerList>

export default meta
type Story = StoryObj<typeof meta>

export const Two: Story = {}

export const Disconnecting: Story = { args: { busy: 'one' } }

export const None: Story = { args: { computers: [] } }
