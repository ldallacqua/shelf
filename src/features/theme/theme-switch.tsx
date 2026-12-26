'use client'

import { MonitorIcon, MoonIcon, SunIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { Button } from '@/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/ui/dropdown-menu'
import { Tip } from '@/ui/tooltip'

import { parseThemeChoice, themeChoices, type ThemeChoice } from './theme'
import { useTheme } from './use-theme'

const icons = {
  system: MonitorIcon,
  light: SunIcon,
  dark: MoonIcon,
} satisfies Record<ThemeChoice, unknown>

/** The three choices, in a menu: the header's own, or on a phone the site's. */
export function ThemeChoices() {
  const t = useTranslations('Theme')
  const { choice, setChoice } = useTheme()

  return (
    <DropdownMenuRadioGroup
      aria-label={t('label')}
      value={choice}
      onValueChange={(value) => setChoice(parseThemeChoice(value))}
    >
      {themeChoices.map((option) => {
        const Icon = icons[option]
        return (
          <DropdownMenuRadioItem key={option} value={option}>
            <Icon aria-hidden="true" className="text-muted" />
            {t(option)}
          </DropdownMenuRadioItem>
        )
      })}
    </DropdownMenuRadioGroup>
  )
}

/** The header's theme control: one button that opens the three choices. */
export function ThemeSwitch({ className }: { className?: string }) {
  const t = useTranslations('Theme')

  return (
    <DropdownMenu>
      <Tip label={t('tip')} side="bottom">
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={t('label')} className={className}>
            {/* Which icon shows is decided in CSS from <html data-theme>, so it is
                right on the first paint, before React knows the stored choice. */}
            <SunIcon aria-hidden="true" className="dark:hidden" />
            <MoonIcon aria-hidden="true" className="hidden dark:block" />
          </Button>
        </DropdownMenuTrigger>
      </Tip>
      <DropdownMenuContent>
        <ThemeChoices />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
