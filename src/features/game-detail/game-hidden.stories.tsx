import type { Meta, StoryObj } from '@storybook/nextjs-vite'

import { ShelfProvider } from '@/features/library/shelf'

import { GameHidden } from './game-hidden'

/** A private game's address, for the account that hides its private games from itself (spec 11.1). */
const meta = {
  title: 'Features/Game/Hidden',
  component: GameHidden,
  decorators: [
    (Story) => (
      <ShelfProvider
        shelf={{ handle: 'ana', name: 'Ana', public: true, files: { kind: 'public', key: 'k' } }}
      >
        <Story />
      </ShelfProvider>
    ),
  ],
} satisfies Meta<typeof GameHidden>

export default meta
type Story = StoryObj<typeof meta>

export const Hidden: Story = {}
