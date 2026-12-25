'use client'

import { ArrowDownCircleIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useCallback, useEffect, useState } from 'react'

import { useAccount } from '@/features/owner/account'
import { Button } from '@/ui/button'
import { cn } from '@/ui/cn'
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from '@/ui/popover'

import { AppWords } from './app-words'
import { downloads } from './sources'
import {
  callOffRestart,
  restartAndUpdate,
  updates,
  UPDATES_EVENT,
  useInstalling,
  type Installing,
  type Ready,
} from './updates'

/** How often the header asks whether an update is waiting, in case it missed the app's word. */
const LOOK_EVERY = 60 * 1000

/** A button that is at work: there, but nothing to press. */
export const WORKING =
  'cursor-default opacity-60 hover:shadow-none motion-safe:active:translate-y-0'

/** Restarts into the update; while that is under way it stays, and keeps the keyboard's focus. */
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

/** The button and what it opens, drawn from what it is given. */
export function AppUpdateView({
  ready,
  downloading,
  installing,
  quiet = false,
  onInstall,
  onLater,
}: {
  ready: Ready
  /** Whether a download or an extraction is under way, which the restart pauses. */
  downloading: boolean
  installing: Installing
  /** Beside a page's own main action, which stays the one that stands out: signed out. */
  quiet?: boolean
  onInstall: () => void
  onLater: () => void
}) {
  const t = useTranslations('AppUpdate')
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant={quiet ? 'secondary' : 'primary'} size="sm" className="mx-1 self-center">
          <ArrowDownCircleIcon aria-hidden="true" />
          {t('button')}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="grid w-80 gap-3">
        <div className="grid gap-1">
          <p className="font-medium">{t('title', { version: ready.version })}</p>
          <p className="text-sm text-pretty text-muted">{t('body')}</p>
          {downloading ? <p className="text-sm text-pretty text-muted">{t('downloads')}</p> : null}
          <p role="status" className="text-sm text-pretty empty:hidden">
            {installing === 'waiting' ? t('waiting') : null}
          </p>
          {installing === 'failed' ? (
            <p role="alert" className="text-sm text-pretty">
              {t('failed')}
            </p>
          ) : null}
        </div>
        <div className="flex justify-end gap-2">
          <PopoverClose asChild>
            <Button variant="ghost" size="sm" onClick={onLater}>
              {t('later')}
            </Button>
          </PopoverClose>
          <RestartButton installing={installing} onInstall={onInstall} />
        </div>
      </PopoverContent>
    </Popover>
  )
}

function Asking() {
  const [ready, setReady] = useState<Ready | null>(null)
  const [downloading, setDownloading] = useState(false)
  const installing = useInstalling()
  const signedOut = useAccount().status === 'visitor'

  const look = useCallback(async () => {
    if (document.hidden) return
    const found = await updates.ready()
    setReady(found)
    if (found) {
      setDownloading(
        (await downloads.list()).some(
          (each) =>
            each.state === 'downloading' ||
            each.state === 'queued' ||
            each.state === 'remote' ||
            each.extraction?.state === 'waiting' ||
            each.extraction?.state === 'working',
        ),
      )
    }
  }, [])

  useEffect(() => {
    // An app older than this button refuses the question: nothing is drawn.
    const quietly = () => void look().catch(() => undefined)
    quietly()
    const timer = setInterval(quietly, LOOK_EVERY)
    window.addEventListener(UPDATES_EVENT, quietly)
    document.addEventListener('visibilitychange', quietly)
    return () => {
      clearInterval(timer)
      window.removeEventListener(UPDATES_EVENT, quietly)
      document.removeEventListener('visibilitychange', quietly)
    }
  }, [look])

  if (!ready) return null
  return (
    <AppUpdateView
      ready={ready}
      downloading={downloading}
      installing={installing}
      quiet={signedOut}
      onInstall={restartAndUpdate}
      onLater={callOffRestart}
    />
  )
}

/** A newer Shelf for Windows, ready: in the header, in the app alone, until the owner restarts it. */
export default function AppUpdate() {
  return (
    <AppWords>
      <Asking />
    </AppWords>
  )
}
