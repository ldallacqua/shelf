'use client'

import { useTranslations } from 'next-intl'

import { Button } from '@/ui/button'
import { cn } from '@/ui/cn'

import type { Installing } from './updates'

/** A button that is at work: there, but nothing to press. */
export const WORKING =
  'cursor-default opacity-60 hover:shadow-none motion-safe:active:translate-y-0'

/**
 * Restarts into the update, from the header or from Settings; while that is under way it stays, and
 * keeps the keyboard's focus. A file of its own: taken from the header's, it brought the panel's code
 * into Settings, which split a file every page shares and put 0.7 KB on each.
 */
export function RestartButton({
  installing,
  onInstall,
  className,
}: {
  installing: Installing
  onInstall: () => void
  className?: string
}) {
  const t = useTranslations('AppUpdate')
  const busy = installing === 'yes' || installing === 'waiting'
  return (
    <Button
      variant="primary"
      size="sm"
      aria-disabled={busy || undefined}
      onClick={busy ? undefined : onInstall}
      className={cn(busy && WORKING, className)}
    >
      {busy ? t('restarting') : t(installing === 'failed' ? 'again' : 'restart')}
    </Button>
  )
}
