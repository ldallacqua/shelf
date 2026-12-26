import type { Meta, StoryObj } from '@storybook/nextjs-vite'

import { CodeForm, ConnectQuestion } from './connect'

/** Connecting Save State for Steam to one's account (ADR 013): the question, and typing its code. */

const meta = {
  title: 'Features/Owner/Connect',
  component: ConnectQuestion,
  decorators: [
    (Story) => (
      <div className="p-6">
        <Story />
      </div>
    ),
  ],
  args: {
    request: { code: 'BCDF-GHJK', computer: 'DESKTOP-7Q2LK9', privateGames: true },
    account: 'Ana',
    focused: false,
    onAnswer: () => undefined,
  },
} satisfies Meta<typeof ConnectQuestion>

export default meta
type Story = StoryObj<typeof meta>

export const Question: Story = {}

/** The plugin before 0.4 asks for the scores alone. */
export const ScoresOnly: Story = {
  args: { request: { code: 'BCDF-GHJK', computer: 'DESKTOP-7Q2LK9', privateGames: false } },
}

export const Allowing: Story = { args: { busy: 'allow' } }

export const Refusing: Story = { args: { busy: 'deny' } }

export const DidNotWork: Story = {
  args: { trouble: 'That didn’t work. Check your connection and try again.' },
}

/** The computer names itself: whatever it says stays on its one line. */
export const LongName: Story = {
  args: { request: { code: 'BCDF-GHJK', computer: 'W'.repeat(60), privateGames: true } },
}

/** Opened without a code: it is typed. */
export const TypingTheCode: Story = { render: () => <CodeForm onCode={() => undefined} /> }
