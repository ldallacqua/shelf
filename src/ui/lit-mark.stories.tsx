import type { Meta, StoryObj } from '@storybook/nextjs-vite'

import { LitMark } from './lit-mark'

const meta = {
  title: 'UI/LitMark',
  component: LitMark,
} satisfies Meta<typeof LitMark>

export default meta
type Story = StoryObj<typeof meta>

/** Lights off: the LED glows on the wall behind the S. */
export const Dark: Story = { globals: { theme: 'dark' } }

/** Lights on: the same shelf in daylight. */
export const Light: Story = { globals: { theme: 'light' } }

/** Exactly what `pnpm desktop:art` photographs for the splash and the installer, on no wall. */
export const Asset: Story = { parameters: { layout: 'fullscreen' } }
