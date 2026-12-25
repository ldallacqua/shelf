'use client'

import { ArrowDownCircleIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useCallback, useEffect, useId, useState } from 'react'

import { useAccount } from '@/features/owner/account'
import { Button } from '@/ui/button'
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from '@/ui/popover'

import { AppWords } from './app-words'
import { RestartButton } from './restart-button'
import {
  callOffRestart,
  downloadsMoving,
  restartAndUpdate,
  updateFailed,
  updates,
  UPDATE_FAILED_EVENT,
  UPDATES_EVENT,
  useInstalling,
  type Installing,
  type Ready,
} from './updates'

/** How often the header asks whether an update is waiting, in case it missed the app's word. */
const LOOK_EVERY = 60 * 1000

/** The button and what it opens, drawn from what it is given. */
export function AppUpdateView({
  ready,
  downloading,
  installing,
  quiet = false,
  open,
  onOpenChange,
  onInstall,
  onLater,
}: {
  ready: Ready
  /** Whether a download or an extraction is under way, which the restart pauses. */
  downloading: boolean
  installing: Installing
  /** Beside a page's own main action, which stays the one that stands out: signed out. */
  quiet?: boolean
  open?: boolean
  onOpenChange?: (open: boolean) => void
  onInstall: () => void
  onLater: () => void
}) {
  const t = useTranslations('AppUpdate')
  const title = useId()
  // Closed by Escape, the panel no longer says that the app is about to close: the button does.
  const soon = installing === 'yes' || installing === 'waiting'
  return (
    <Popover {...(open === undefined ? {} : { open })} {...(onOpenChange ? { onOpenChange } : {})}>
      <PopoverTrigger asChild>
        <Button
          variant={quiet ? 'secondary' : 'primary'}
          size="sm"
          data-asks={soon ? 'soon' : ''}
          className="mx-1 self-center"
        >
          <ArrowDownCircleIcon aria-hidden="true" />
          {t(soon ? 'restartingSoon' : 'button')}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-labelledby={title} className="grid w-80 gap-3">
        <div className="grid gap-1">
          <p id={title} className="font-medium">
            {t('title', { version: ready.version })}
          </p>
          <p className="text-sm text-pretty text-muted">{t('body')}</p>
          {downloading ? <p className="text-sm text-pretty text-muted">{t('downloads')}</p> : null}
          {/* There before it has words: one that comes with them is not read out. */}
          <p role="status" className="text-sm text-pretty empty:-mt-1">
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
  const [open, setOpen] = useState(false)
  const installing = useInstalling()
  const signedOut = useAccount().status === 'visitor'

  const look = useCallback(async () => {
    if (document.hidden) return
    const found = await updates.ready()
    setReady(found)
    if (found) {
      setDownloading(await downloadsMoving())
    }
  }, [])

  useEffect(() => {
    // An app older than this button refuses the question: nothing is drawn.
    const quietly = () => void look().catch(() => undefined)
    quietly()
    const timer = setInterval(quietly, LOOK_EVERY)
    // Asked from the tray, where nothing can say why it did not go in.
    const failed = () => {
      updateFailed()
      // Settings' own Updates says it already, and twice is once too many to hear.
      if (!location.pathname.endsWith('/settings/app')) setOpen(true)
    }
    window.addEventListener(UPDATES_EVENT, quietly)
    window.addEventListener(UPDATE_FAILED_EVENT, failed)
    document.addEventListener('visibilitychange', quietly)
    return () => {
      clearInterval(timer)
      window.removeEventListener(UPDATES_EVENT, quietly)
      window.removeEventListener(UPDATE_FAILED_EVENT, failed)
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
      open={open}
      onOpenChange={setOpen}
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
