import type { Meta, StoryObj } from '@storybook/nextjs-vite'

import { PrivateField } from './private-field'

/** The editor's Private switch (spec 11.1), which says what turning it on does to my own shelf. */
const meta = {
  title: 'Features/Game/Private',
  component: PrivateField,
  args: { checked: false, hides: false, onChange: () => undefined },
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
/** My private games are hidden from me too: turned on, this one leaves. */
export const HiddenFromMeToo: Story = { args: { hides: true } }
/** Being saved, before it leaves. */
export const Leaving: Story = { args: { hides: true, checked: true, leaving: true } }
