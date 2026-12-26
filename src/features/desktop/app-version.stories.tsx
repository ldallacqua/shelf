import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { LogOutIcon, SettingsIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { Link } from '@/i18n/navigation'
import { Button } from '@/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/ui/dropdown-menu'

import { AppVersion } from './app-version'

/**
 * Which Shelf for Windows is installed: the last line of the account's menu, in the app alone.
 * `NotKnown` is the menu in a browser, and in the app until it has said its version.
 */
function Menu({ version }: { version?: string }) {
  const t = useTranslations('Account')
  return (
    <DropdownMenu defaultOpen>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" size="sm">
          {t('menuTip')}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuItem>
          <SettingsIcon aria-hidden="true" />
          {t('settings')}
        </DropdownMenuItem>
        <DropdownMenuItem>
          <LogOutIcon aria-hidden="true" />
          {t('signOut')}
        </DropdownMenuItem>
        {version === undefined ? null : (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              asChild
              className="text-muted tabular-nums data-[highlighted]:text-text"
            >
              <Link href="/settings/app">
                <AppVersion version={version} />
              </Link>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const meta = {
  title: 'Features/Desktop/AppVersion',
  component: Menu,
  decorators: [
    (Story) => (
      <div className="flex min-h-72 justify-end p-6">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Menu>

export default meta
type Story = StoryObj<typeof meta>

export const Known: Story = { args: { version: '0.20.1' } }
export const NotKnown: Story = {}
