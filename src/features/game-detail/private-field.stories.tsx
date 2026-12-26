import type { Meta, StoryObj } from '@storybook/nextjs-vite'

import { PrivateField } from './private-field'

/** The editor's Private switch (spec 11.1), which says what turning it on does to my own shelf. */
const meta = {
  title: 'Features/Game/Private',
  component: PrivateField,
  args: { checked: false, onChange: () => undefined },
  decorators: [
    (Story) => (
      <div className="max-w-sm p-6">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PrivateField>

export default meta
type Story = StoryObj<typeof meta>

export const Off: Story = {}
export const On: Story = { args: { checked: true } }
/** Being saved, before it leaves, while my private games are hidden from me too. */
export const Leaving: Story = { args: { checked: true, leaving: true } }
