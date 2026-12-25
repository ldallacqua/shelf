'use client'

import { useFormatter, useNow, useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'

import { SettingsSection } from '@/features/settings/settings-section'
import { Button } from '@/ui/button'
import { cn } from '@/ui/cn'
import { GhostText } from '@/ui/ghost'
import { Progress } from '@/ui/progress'

import { RestartButton, WORKING } from './restart-button'
import {
  callOffRestart,
  restartAndUpdate,
  updates,
  UPDATES_EVENT,
  useInstalling,
  type Installing,
  type Standing,
} from './updates'

/** What came of the look asked for here: nothing asked, no newer version, or it could not find out. */
export type Asked = 'no' | 'newest' | 'failed'

/** As wide as its longest words, so it keeps its place from one state to the next. */
const WIDTH = 'min-w-44 max-sm:justify-self-start'

/**
 * Updates of Shelf for Windows (ADR 005, section 9): this version, looking for a newer one now
 * rather than at the next hour, and the restart into one that waits, which the header offers too.
 */
export function UpdateSettingsView({
  standing,
  asked = 'no',
  installing = 'no',
  onLook,
  onInstall,
  onLater,
}: {
  /** What the app said, or that it is too old to say (before 0.20.0). */
  standing: Standing | 'old' | undefined
  asked?: Asked
  installing?: Installing
  onLook: () => void
  onInstall: () => void
  onLater: () => void
}) {
  const t = useTranslations('AppSettings.updates')
  const update = useTranslations('AppUpdate')
  const format = useFormatter()
  const now = useNow({ updateInterval: 60_000 })

  if (standing === undefined) {
    return (
      <SettingsSection title={t('title')} scope="device">
        <div aria-hidden="true" className="grid max-w-xl gap-1">
          <GhostText className="w-56 max-w-full" />
          <GhostText className="w-80 max-w-full text-sm" />
        </div>
      </SettingsSection>
    )
  }
  if (standing === 'old') {
    return (
      <SettingsSection title={t('title')} scope="device">
        <p className="max-w-xl text-pretty">{t('old')}</p>
      </SettingsSection>
    )
  }

  const working = standing.state === 'looking' || standing.state === 'downloading'
  const failed = asked === 'failed' && standing.state === 'rest'
  const said = () => {
    switch (standing.state) {
      case 'looking':
        return t('looking')
      case 'downloading':
        return standing.percent === null
          ? t('downloading', { version: standing.newer })
          : t('downloadingShare', { version: standing.newer, percent: standing.percent })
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
      <div className="grid max-w-xl gap-x-6 gap-y-4 sm:grid-cols-[1fr_auto] sm:items-start">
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
          {/* Said once as it changes; a download's every percent would never stop. */}
          <p
            role="status"
            aria-live={standing.state === 'downloading' ? 'off' : 'polite'}
            className="text-sm text-pretty text-muted tabular-nums"
          >
            {failed ? null : said()}
          </p>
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
        {standing.state === 'ready' ? (
          <div className="flex flex-wrap gap-2 sm:flex-col">
            <RestartButton installing={installing} onInstall={onInstall} className={WIDTH} />
            {installing === 'waiting' ? (
              <Button variant="ghost" size="sm" onClick={onLater}>
                {update('later')}
              </Button>
            ) : null}
          </div>
        ) : (
          <Button
            size="sm"
            aria-disabled={working || undefined}
            onClick={working ? undefined : onLook}
            className={cn(WIDTH, working && WORKING)}
          >
            {failed ? t('again') : t('check')}
          </Button>
        )}
      </div>
    </SettingsSection>
  )
}

export function UpdateSettings() {
  const [standing, setStanding] = useState<Standing | 'old'>()
  const [asked, setAsked] = useState<Asked>('no')
  const installing = useInstalling()

  useEffect(() => {
    let current = true
    const read = () => {
      updates
        .now()
        .then((answer) => current && setStanding(answer))
        .catch(() => current && setStanding('old'))
    }
    read()
    window.addEventListener(UPDATES_EVENT, read)
    document.addEventListener('visibilitychange', read)
    return () => {
      current = false
      window.removeEventListener(UPDATES_EVENT, read)
      document.removeEventListener('visibilitychange', read)
    }
  }, [])

  return (
    <UpdateSettingsView
      standing={standing}
      asked={asked}
      installing={installing}
      onLook={async () => {
        setAsked('no')
        try {
          setStanding(await updates.look())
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
