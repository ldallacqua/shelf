'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'

import type { AddedGame } from '@/domain/library/adding'
import { MAX_ADDITIONS } from '@/domain/library/bulk'
import { announceChange } from '@/features/owner/library-change'
import { notify } from '@/features/shell/notices'
import { useRouter } from '@/i18n/navigation'
import { Dialog, DialogContent } from '@/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/ui/tabs'

import type { AddActions } from './actions'
import { AddList, type AddedMany } from './add-list'
import { AddOne } from './add-one'
import { undoGames } from './list-client'

type Tab = 'one' | 'list'

type AddGameProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  actions: AddActions
  /** The tab it opens on: one game, or a pasted list, as setting a shelf up offers both. */
  startOn?: Tab
}

/**
 * Adding games (spec 4), for the owner: the dialog the Add button, `A` and
 * the empty library open. One game, or a pasted list. After an add the
 * library moves to the new game, and a notice offers Undo. For a game the
 * library does not show its own account (spec 11.1), the notice names none.
 */
export function AddGame({ open, onOpenChange, actions, startOn = 'one' }: AddGameProps) {
  const t = useTranslations('Add')
  const router = useRouter()
  const [tab, setTab] = useState<Tab>(startOn)

  const onAdded = (added: AddedGame, again: boolean) => {
    const { quiet } = added
    const undo = async () => {
      const result = await actions.undo(added.undo)
      if (!result.ok) {
        notify({ message: t(`errors.${result.reason}`) })
        return
      }
      announceChange({ version: result.value })
      notify({ message: quiet ? t('savedUndone') : t('undone', { title: added.title }) })
      router.refresh()
    }
    notify({
      message: quiet ? t('saved') : t('added', { title: added.title }),
      actions: [{ label: t('undo'), run: undo }],
    })
    announceChange({
      version: added.version,
      undo,
      ...(quiet ? {} : { slug: added.slug, title: added.title }),
    })
    // Every page built from the library, this one included, draws it afresh.
    router.refresh()
    if (!again) onOpenChange(false)
  }

  const onAddedMany = ({ count, undo, version, quiet }: AddedMany, all: boolean) => {
    const takeBack = async () => {
      let after = version
      // Last added first, as many at a time as the API takes.
      for (let end = undo.length; end > 0; end -= MAX_ADDITIONS) {
        const result = await undoGames(undo.slice(Math.max(0, end - MAX_ADDITIONS), end))
        if (!result.ok) {
          notify({ message: t(`errors.${result.reason}`) })
          return
        }
        after = result.value.version
      }
      announceChange({ version: after })
      notify({ message: quiet ? t('savedUndone') : t('list.undone', { count }) })
      router.refresh()
    }
    notify({
      message: quiet ? t('saved') : t('list.added', { count }),
      actions: [{ label: t('undo'), run: takeBack }],
    })
    announceChange({ version })
    router.refresh()
    if (all) onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t('title')}
        description={t('help')}
        closeLabel={t('close')}
        // As wide as a list's review needs, a row being a game and three choices, and one height for
        // both tabs, so changing tab or typing a search moves nothing.
        size="xl"
        className="sm:h-[min(calc(100dvh-2rem),60rem)]"
        onOpenAutoFocus={(event) => {
          // Straight to the field: typing is the first thing to do.
          const field = (event.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>(
            '[role="tabpanel"][data-state="active"] [data-add-search]',
          )
          if (field) {
            event.preventDefault()
            field.focus()
          }
        }}
      >
        <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)}>
          <TabsList aria-label={t('tabs')}>
            <TabsTrigger value="one">{t('one')}</TabsTrigger>
            <TabsTrigger value="list">{t('list.tab')}</TabsTrigger>
          </TabsList>
          {/* Both stay mounted, so switching tabs loses nothing typed. */}
          <TabsContent value="one" forceMount className="mt-4 data-[state=inactive]:hidden">
            <AddOne actions={actions} onAdded={onAdded} onOpenOwned={() => onOpenChange(false)} />
          </TabsContent>
          <TabsContent value="list" forceMount className="mt-4 data-[state=inactive]:hidden">
            <AddList onAdded={onAddedMany} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
