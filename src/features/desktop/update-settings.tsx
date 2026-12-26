'use client'

import { useFormatter, useNow, useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'

import { SettingsSection } from '@/features/settings/settings-section'
import { Button } from '@/ui/button'
import { Ghost, GhostText } from '@/ui/ghost'
import { Progress } from '@/ui/progress'

import { desktop } from './bridge'
import { RestartButton } from './restart-button'
import {
  callOffRestart,
  downloadsMoving,
  restartAndUpdate,
  updates,
  UPDATES_EVENT,
  useInstalling,
  type Installing,
  type Standing,
} from './updates'

/** What came of the look asked for here: nothing asked, no newer version, or it could not find out. */
export type Asked = 'no' | 'newest' | 'failed'

/** An app too old to say where updates stand (before 0.20.0), and its version if it gave that. */
export type Old = { state: 'old'; version: string | null }

/** As wide as its longest words, so it keeps its place from one state to the next. */
const WIDTH = 'min-w-44'
const ROW = 'grid max-w-xl gap-x-6 gap-y-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start'

/**
 * Updates of Shelf for Windows (ADR 005, section 9): this version, looking for a newer one now
 * rather than at the next hour, and the restart into one that waits, which the header offers too.
 */
export function UpdateSettingsView({
  standing,
  asked = 'no',
  installing = 'no',
  moving = false,
  onLook,
  onInstall,
  onLater,
}: {
  /** What the app said, or that it is too old to say. */
  standing: Standing | Old | undefined
  asked?: Asked
  installing?: Installing
  /** Whether a download or an extraction is under way, which the restart pauses. */
  moving?: boolean
  onLook: () => void
  onInstall: () => void
  onLater: () => void
}) {
  const t = useTranslations('AppSettings.updates')
  const update = useTranslations('AppUpdate')
  const format = useFormatter()
  const now = useNow({ updateInterval: 60_000 })
  const button = useRef<HTMLButtonElement>(null)

  if (standing === undefined) {
    return (
      <SettingsSection title={t('title')} scope="device">
        <div aria-hidden="true" className={ROW}>
          <div className="grid gap-1">
            <GhostText className="w-56 max-w-full" />
            <div className="text-sm">
              <GhostText className="w-full" />
              <GhostText className="w-2/3" />
            </div>
          </div>
          <Ghost className="h-9 w-44" />
        </div>
      </SettingsSection>
    )
  }
  if (standing.state === 'old') {
    return (
      <SettingsSection title={t('title')} scope="device">
        <div className="grid max-w-xl gap-1">
          {standing.version === null ? null : (
            <p className="font-medium tabular-nums">
              {t('version', { version: standing.version })}
            </p>
          )}
          <p className="text-sm text-pretty text-muted">{t('old')}</p>
        </div>
      </SettingsSection>
    )
  }

  const working = standing.state === 'looking' || standing.state === 'downloading'
  const ready = standing.state === 'ready'
  const failed = asked === 'failed' && standing.state === 'rest'
  const said = () => {
    switch (standing.state) {
      case 'looking':
        return t('looking')
      case 'downloading':
        return t('downloading', { version: standing.newer })
      case 'ready':
        return installing === 'waiting'
          ? update('waiting')
          : `${t('ready', { version: standing.newer })} ${update('body')}`
      case 'rest':
        return asked === 'newest' ? t('newest') : t('body')
    }
  }

  return (
    <SettingsSection title={t('title')} scope="device">
      <div className={ROW}>
        <div className="grid gap-1">
          <p className="font-medium">
            {t('version', { version: standing.version })}
            {standing.checkedAt === null ? null : (
              <span className="font-normal text-muted">
                {' · '}
                {t('checked', {
                  // The page's minute may be behind the app's look.
                  when: format.relativeTime(
                    new Date(Math.min(standing.checkedAt, now.getTime())),
                    now,
                  ),
                })}
              </span>
            )}
          </p>
          {/* A download's percent is beside what is read out: read too, it would never stop. */}
          <div className="text-sm text-pretty text-muted tabular-nums">
            <span role="status">{failed ? null : said()}</span>
            {standing.state === 'downloading' && standing.percent !== null ? (
              <span aria-hidden="true">
                {' · '}
                {format.number(standing.percent / 100, { style: 'percent' })}
              </span>
            ) : null}
          </div>
          {ready && moving && installing !== 'waiting' ? (
            <p className="text-sm text-pretty text-muted">{update('downloads')}</p>
          ) : null}
          {standing.state === 'downloading' ? (
            <Progress
              value={standing.percent ?? undefined}
              max={standing.percent === null ? undefined : 100}
              aria-label={t('downloading', { version: standing.newer })}
              className="mt-2"
            />
          ) : null}
          {failed || installing === 'failed' ? (
            <p role="alert" className="text-sm text-pretty">
              {failed ? t('failed') : update('failed')}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-stretch gap-2 sm:flex-col">
          <RestartButton
            ref={button}
            installing={installing}
            onInstall={onInstall}
            look={ready ? undefined : { words: failed ? t('again') : t('check'), working, onLook }}
            className={WIDTH}
          />
          {ready && installing === 'waiting' ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                // This button goes with the wait it calls off.
                button.current?.focus()
                onLater()
              }}
            >
              {update('later')}
            </Button>
          ) : null}
        </div>
      </div>
    </SettingsSection>
  )
}

export function UpdateSettings() {
  const [standing, setStanding] = useState<Standing | Old>()
  const [asked, setAsked] = useState<Asked>('no')
  const [moving, setMoving] = useState(false)
  const installing = useInstalling()
  const checked = useRef<number | null>(null)

  useEffect(() => {
    let current = true
    const read = async () => {
      try {
        const answer = await updates.now()
        if (!current) return
        setStanding(answer)
        // A look of the app's own found out since: what failed before it is over.
        if (answer.checkedAt !== checked.current) {
          checked.current = answer.checkedAt
          setAsked((before) => (before === 'failed' ? 'no' : before))
        }
        if (answer.state !== 'ready') return
        const under = await downloadsMoving()
        if (current) setMoving(under)
      } catch {
        // Only an app that never answered is too old to. Its version it can still say, and both are
        // drawn at once, so the one doesn't push the other down.
        const version = await desktop.info().then(
          (info) => info.version,
          () => null,
        )
        if (current) setStanding((before) => before ?? { state: 'old', version })
      }
    }
    const reading = () => void read()
    reading()
    window.addEventListener(UPDATES_EVENT, reading)
    document.addEventListener('visibilitychange', reading)
    return () => {
      current = false
      window.removeEventListener(UPDATES_EVENT, reading)
      document.removeEventListener('visibilitychange', reading)
    }
  }, [])

  return (
    <UpdateSettingsView
      standing={standing}
      asked={asked}
      installing={installing}
      moving={moving}
      onLook={async () => {
        setAsked('no')
        try {
          const found = await updates.look()
          checked.current = found.checkedAt
          setStanding(found)
          setAsked('newest')
        } catch {
          setAsked('failed')
        }
      }}
      onInstall={restartAndUpdate}
      onLater={callOffRestart}
    />
  )
}
