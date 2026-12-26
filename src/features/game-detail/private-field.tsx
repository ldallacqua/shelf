'use client'

import { useTranslations } from 'next-intl'

import { Switch } from '@/ui/checkbox'

/** Only I see it (spec 11.1); on a private shelf every game already is, and this waits for it to go public. */
export function PrivateField({
  checked,
  hides,
  leaving,
  onChange,
}: {
  checked: boolean
  /** My private games are hidden from me too, so one made private here leaves. */
  hides: boolean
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
        <span className="text-pretty text-muted">
          {t(hides ? 'privateHintHidden' : 'privateHint')}
        </span>
      </span>
    </label>
  )
}
