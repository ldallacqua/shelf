import type { Meta, StoryObj } from '@storybook/nextjs-vite'

import { Page } from '@/features/shell/page'

import { Welcome } from './welcome'

/**
 * Where Save State for Windows opens for someone not signed in: what the app is, Create your shelf
 * and Sign in, and what it does that the site can't. The same for someone with an account already.
 */

const meta = {
  title: 'Features/Desktop/Welcome',
  component: Welcome,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <Page className="pb-12">
        <Story />
      </Page>
    ),
  ],
} satisfies Meta<typeof Welcome>

export default meta
type Story = StoryObj<typeof meta>

export const SignedOut: Story = {}
/** The app's smallest window: the two ways in stay in view, the cards below them. */
export const SmallestWindow: Story = {
  parameters: {
    viewport: {
      options: {
        smallest: { name: 'The app at its smallest', styles: { width: '960px', height: '600px' } },
      },
    },
  },
  globals: { viewport: { value: 'smallest' } },
}
