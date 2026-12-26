'use client'

import { useTranslations } from 'next-intl'
import { useId, useState } from 'react'

import { forgetHandedOver } from '@/features/library-beside/store'
import { SettingsSection } from '@/features/settings/settings-section'
import { Switch } from '@/ui/checkbox'
import { Ghost } from '@/ui/ghost'
import { Ghosts } from '@/ui/ghosts'

import { accountChanged, type SignedIn } from './account'
import { setHideWaits } from './hide-memory'
import { hideWaits } from './hide-waits'
import { announceChange } from './library-change'
import { Message, post } from './saving'

/** How a change to the setting stands. */
export type Saving = 'saving' | 'saved' | 'failed'

/**
 * One's own private games, hidden from oneself too (spec 11.1): the account's choice, so it holds
 * wherever I sign in. It is here, not beside the shelf, so nothing on a shelf shows that anything
 * is hidden, and it says no count of them, as hiding adult games doesn't (spec 3.13).
 */
export function PrivateGames({ account }: { account: SignedIn }) {
  const hidden = account.hidePrivate === true
  /** What was just chosen, while it is saved. */
  const [chosen, setChosen] = useState<boolean>()
  const [saving, setSaving] = useState<Saving>()

  const choose = async (hidePrivate: boolean) => {
    if (saving === 'saving') return
    // Chosen here, it takes the place of a "Hide now" that has not reached the account.
    const waited = hideWaits()
    setHideWaits(null)
    setChosen(hidePrivate)
    setSaving('saving')
    try {
      const { response, json } = await post('/api/v1/me', { hidePrivate }, 'PATCH')
      if (response.ok) {
        const { version, ...next } = json as unknown as Omit<SignedIn, 'status'> & {
          version: number
        }
        // Everything drawn from my own files so far goes, so none of it shows what is now hidden.
        forgetHandedOver()
        accountChanged(next)
        announceChange({ version })
      } else setHideWaits(waited)
      setSaving(response.ok ? 'saved' : 'failed')
    } catch {
      setHideWaits(waited)
      setSaving('failed')
    }
    setChosen(undefined)
  }

  return (
    <PrivateGamesView
      hidden={chosen ?? hidden}
      saving={saving}
      waits={account.hiding && account.hideFailed}
      onChange={choose}
    />
  )
}

/** The setting in each of its states, which can be looked at without a server. */
export function PrivateGamesView({
  hidden,
  saving,
  waits = false,
  onChange,
}: {
  hidden: boolean
  saving?: Saving
  /** "Hide now" was pressed here and has not reached the account. */
  waits?: boolean
  onChange: (hidden: boolean) => void
}) {
  const t = useTranslations('AccountPage')
  const switchId = useId()
  const bodyId = useId()

  return (
    <SettingsSection title={t('privateGames.title')} scope="account" id="private-games">
      <p id={bodyId} className="max-w-xl text-pretty text-muted">
        {t('privateGames.body')}
      </p>
      <div className="flex max-w-xl items-center gap-3">
        {/* Not disabled while it saves, which would drop the keyboard's place: a press waits. */}
        <Switch
          id={switchId}
          checked={hidden}
          aria-describedby={bodyId}
          aria-disabled={saving === 'saving' || undefined}
          onChange={(event) => onChange(event.target.checked)}
        />
        <label htmlFor={switchId} className="text-sm font-medium">
          {t('privateGames.label')}
        </label>
      </div>
      {/* Always there, so what it comes to say is announced; empty, it takes no room. */}
      <p role="status" className="text-sm text-muted empty:sr-only">
        {saving === 'saving'
          ? t('saving')
          : waits
            ? t('privateGames.waits')
            : saving === 'saved'
              ? t('saved')
              : null}
      </p>
      <Message
        said={saving === 'failed' ? { tone: 'trouble', text: t('errors.failed') } : undefined}
      />
    </SettingsSection>
  )
}

/** The setting on its way, in its shape. */
export function PrivateGamesGhost() {
  const t = useTranslations('AccountPage.privateGames')
  return (
    <SettingsSection title={t('title')} scope="account" id="private-games">
      <Ghosts lines={2} className="max-w-xl" />
      <Ghost className="h-6 w-64 max-w-full rounded-control" />
    </SettingsSection>
  )
}
