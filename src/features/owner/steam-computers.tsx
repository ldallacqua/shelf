'use client'

import { ExternalLinkIcon, UnlinkIcon } from 'lucide-react'
import { useFormatter, useNow, useTranslations } from 'next-intl'
import { type RefObject, useEffect, useId, useRef, useState } from 'react'

import type { SteamComputer } from '@/domain/library/steam-scores'
import { SettingsSection } from '@/features/settings/settings-section'
import { Button } from '@/ui/button'
import { ConfirmInPlace } from '@/ui/confirm'
import { Ghost, Loading } from '@/ui/ghost'

import { callApi } from './call-api'
import { Message, type Said } from './saving'
import { steamOnItsWay } from './steam-on-its-way'

/** Where the plugin is published (ADR 012, decision 5). */
const PLUGIN = 'https://github.com/ldallacqua/save-state-steam'
const COMPUTERS = '/api/v1/me/steam/computers'
const SECTION = 'steam-plugin'
/** Between looks for a computer that was just allowed. */
const LOOK_AGAIN = 2000

/**
 * Brings the section to the top when the address names it. The browser looked for it before the
 * account was drawn, and the cards above are still arriving: it is brought back as they grow, until
 * whoever is reading does something.
 */
function useArrived(ready: boolean, section: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!ready || window.location.hash !== `#${SECTION}`) return
    const bring = () => document.getElementById(SECTION)?.scrollIntoView({ behavior: 'instant' })
    bring()
    if (document.activeElement === document.body) section.current?.focus({ preventScroll: true })
    const growing = new ResizeObserver(bring)
    growing.observe(document.body)
    const over = new AbortController()
    const stop = () => {
      growing.disconnect()
      clearTimeout(late)
      over.abort()
    }
    const late = setTimeout(stop, 10_000)
    for (const does of ['wheel', 'touchstart', 'pointerdown', 'keydown'])
      window.addEventListener(does, stop, { signal: over.signal, passive: true })
    return stop
  }, [ready, section])
}

function ComputerGhosts() {
  return <Ghost className="h-20 max-w-xl rounded-panel" />
}

/** The section while the page asks who is signed in. */
export function SteamComputersGhost() {
  const t = useTranslations('SteamComputers')
  return (
    <SettingsSection title={t('title')} scope="account" id={SECTION}>
      <p className="max-w-xl text-pretty text-muted">{t('intro')}</p>
      <ComputerGhosts />
    </SettingsSection>
  )
}

/** The computers there are, each with the way to disconnect it. */
export function ComputerList({
  computers,
  busy,
  onDisconnect,
}: {
  computers: readonly SteamComputer[]
  /** The one being disconnected, by its id. */
  busy?: string
  onDisconnect: (computer: SteamComputer) => void
}) {
  const t = useTranslations('SteamComputers')
  const format = useFormatter()
  const id = useId()
  // "Last used 3 minutes ago" moves on by itself.
  const now = useNow({ updateInterval: 60_000 })
  if (computers.length === 0) {
    return (
      <div className="grid max-w-xl justify-items-start gap-2">
        <p className="text-pretty">{t('empty')}</p>
        <a
          href={PLUGIN}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-[2px] underline decoration-1 underline-offset-4 hover:decoration-2"
        >
          {t('get')}
          <ExternalLinkIcon aria-hidden="true" className="ml-1 inline size-3.5 align-[-0.125em]" />
        </a>
      </div>
    )
  }
  return (
    <ul className="grid max-w-xl divide-y divide-line rounded-panel border border-line bg-surface">
      {computers.map((computer) => (
        <li
          key={computer.id}
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 p-4"
        >
          <div className="grid min-w-0 flex-1 basis-56 gap-0.5">
            <p className="truncate font-medium">{computer.computer}</p>
            <p id={`${id}-${computer.id}`} className="text-sm text-muted">
              {t('connectedOn', {
                date: format.dateTime(computer.connectedAt, { dateStyle: 'medium' }),
              })}
              {' · '}
              {t('lastUsed', {
                // The server's clock may run a moment ahead of this one: never "in 2 seconds".
                when: format.relativeTime(Math.min(computer.lastUsedAt, now.getTime()), now),
              })}
            </p>
          </div>
          <ConfirmInPlace
            title={t('ask', { name: computer.computer })}
            description={t('askBody')}
            confirm={t('disconnect')}
            cancel={t('keep')}
            onConfirm={() => onDisconnect(computer)}
            className="min-w-0 basis-full wrap-anywhere"
          >
            <Button
              variant="ghost"
              size="sm"
              // Not `disabled`: the focus stays on it, and is still there if it fails.
              aria-disabled={busy === computer.id || undefined}
              className="aria-disabled:pointer-events-none aria-disabled:opacity-50"
              aria-label={t('disconnectOne', { name: computer.computer })}
              // Two may have one name: the dates tell them apart.
              aria-describedby={`${id}-${computer.id}`}
            >
              <UnlinkIcon aria-hidden="true" />
              {t('disconnect')}
            </Button>
          </ConfirmInPlace>
        </li>
      ))}
    </ul>
  )
}

/** Save State for Steam: the computers that keep their scores in step with this account's (ADR 013). */
export function SteamComputers() {
  const t = useTranslations('SteamComputers')
  const [computers, setComputers] = useState<SteamComputer[] | 'failed'>()
  const [busy, setBusy] = useState<string>()
  const [said, setSaid] = useState<Said>()
  const [gone, setGone] = useState('')
  const section = useRef<HTMLDivElement>(null)
  useArrived(computers !== undefined, section)

  const [attempt, setAttempt] = useState(0)
  /** Counts what was disconnected here: a list read before that is out of date. */
  const changes = useRef(0)

  // Read again until a computer just allowed is there, and whenever this tab is come back to: what
  // connects and disconnects a computer is often Steam.
  useEffect(() => {
    const over = new AbortController()
    let next: ReturnType<typeof setTimeout> | undefined
    let reading = false
    const look = async () => {
      if (reading) return
      reading = true
      clearTimeout(next)
      const before = changes.current
      const answer = await callApi<{ computers: SteamComputer[] }>(
        'GET',
        COMPUTERS,
        undefined,
        over.signal,
      )
      reading = false
      if (over.signal.aborted) return
      if (before !== changes.current) {
        void look()
        return
      }
      const list = answer.ok ? answer.value.computers : []
      const coming = steamOnItsWay(list)
      // Still coming, and no other: the page goes on waiting, rather than saying there is none.
      if (answer.ok && !(coming && list.length === 0)) setComputers(list)
      else if (!coming) setComputers((now) => (Array.isArray(now) ? now : 'failed'))
      if (coming) next = setTimeout(() => void look(), LOOK_AGAIN)
    }
    void look()
    const back = () => {
      if (document.visibilityState === 'visible') void look()
    }
    document.addEventListener('visibilitychange', back, { signal: over.signal })
    return () => {
      over.abort()
      clearTimeout(next)
    }
  }, [attempt])

  const disconnect = async ({ id, computer }: SteamComputer) => {
    if (busy) return
    setBusy(id)
    setSaid(undefined)
    setGone('')
    const answer = await callApi('DELETE', `${COMPUTERS}/${id}`)
    setBusy(undefined)
    // Gone already, from Steam or another tab: gone is what was asked.
    if (!answer.ok && answer.reason !== 'not-found') {
      setSaid({ tone: 'trouble', text: t('failed') })
      return
    }
    changes.current += 1
    setComputers((now) => (Array.isArray(now) ? now.filter((each) => each.id !== id) : now))
    setGone(t('disconnected', { name: computer }))
    // The button that was pressed went with its row.
    section.current?.focus()
  }

  return (
    <SettingsSection title={t('title')} scope="account" id={SECTION}>
      <p className="max-w-xl text-pretty text-muted">{t('intro')}</p>
      <div
        ref={section}
        tabIndex={-1}
        role="group"
        aria-labelledby={`${SECTION}-title`}
        className="grid gap-4 outline-none"
      >
        {computers === undefined ? (
          <Loading label={t('loading')}>
            <ComputerGhosts />
          </Loading>
        ) : computers === 'failed' ? (
          <div className="grid max-w-xl justify-items-start gap-3">
            <Message said={{ tone: 'trouble', text: t('unread') }} />
            <Button
              size="sm"
              onClick={() => {
                section.current?.focus()
                setComputers(undefined)
                setAttempt((n) => n + 1)
              }}
            >
              {t('tryAgain')}
            </Button>
          </div>
        ) : (
          <ComputerList
            computers={computers}
            busy={busy}
            onDisconnect={(it) => void disconnect(it)}
          />
        )}
        <Message said={said} />
        {/* Always there: a screen reader misses a status that arrives with its words. */}
        <p role="status" className="text-sm text-muted empty:sr-only">
          {gone}
        </p>
      </div>
    </SettingsSection>
  )
}
