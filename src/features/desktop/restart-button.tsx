'use client'

import { useTranslations } from 'next-intl'
import type { Ref } from 'react'

import { Button } from '@/ui/button'
import { cn } from '@/ui/cn'

import type { Installing } from './updates'

/** A button that is at work: there, but nothing to press. */
export const WORKING =
  'cursor-default opacity-60 hover:shadow-none motion-safe:active:translate-y-0'

/**
 * Restarts into the update, or, in Settings (`look`), looks for one: one button from state to state,
 * so it keeps the keyboard's focus, at work and after. A file of its own: taken from the header's, it
 * brought the panel's code into Settings, which split a file every page shares and put 0.7 KB on each.
 */
export function RestartButton({
  installing,
  onInstall,
  look,
  className,
  ref,
}: {
  installing: Installing
  onInstall: () => void
  /** While none is ready: what the button says and does instead. */
  look?: { words: string; working: boolean; onLook: () => void } | undefined
  className?: string
  ref?: Ref<HTMLButtonElement>
}) {
  const t = useTranslations('AppUpdate')
  const busy = look ? look.working : installing === 'yes' || installing === 'waiting'
  const restart = busy ? t('restarting') : t(installing === 'failed' ? 'again' : 'restart')
  return (
    <Button
      ref={ref}
      variant={look ? 'secondary' : 'primary'}
      size="sm"
      aria-disabled={busy || undefined}
      onClick={busy ? undefined : (look?.onLook ?? onInstall)}
      className={cn(busy && WORKING, className)}
    >
      {look ? look.words : restart}
    </Button>
  )
}
