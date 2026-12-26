'use client'

import { useTranslations } from 'next-intl'

import { Switch } from '@/ui/checkbox'

/**
 * Only I see it (spec 11.1); on a private shelf every game already is, and this waits for it to go
 * public. It says the same while I hide my private games from myself: a word on that here would
 * tell whoever looks at my screen that there is something to look for.
 */
export function PrivateField({
  checked,
  leaving,
  onChange,
}: {
  checked: boolean
  /** It is being made private and leaves once that is saved: a press waits. */
  leaving?: boolean
  onChange: (checked: boolean) => void
}) {
  const t = useTranslations('Edit')
  return (
    <label className="flex cursor-pointer items-start gap-3 text-sm">
      <Switch
        className="mt-0.5"
        checked={checked}
        aria-disabled={leaving || undefined}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="grid gap-0.5">
        <span className="font-medium">{t('privateTitle')}</span>
        <span className="text-pretty text-muted">{t('privateHint')}</span>
      </span>
    </label>
  )
}
