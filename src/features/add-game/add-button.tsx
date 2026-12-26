'use client'

import { PlusIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useParams } from 'next/navigation'
import { Suspense, useEffect, useState } from 'react'

import { shortcutsOn } from '@/features/filters/shortcuts'
import { useIsMine } from '@/features/owner/account'
import { Button } from '@/ui/button'

import type { AddActions } from './actions'
import type { AddGame as AddGameType } from './add-game'

let code: Promise<typeof AddGameType> | undefined

/** The dialog's code, fetched when one first reaches for it. */
const loadDialog = () => (code ??= import('./add-game').then((module) => module.AddGame))

const wanted = new Set<() => void>()

/** Opens the dialog from anywhere: the empty library's "Add your first game". */
export const openAddGame = () => {
  for (const open of wanted) open()
}

/** Whether a key press is someone typing, or meant for something already open. */
const busyElsewhere = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
    Boolean(target.closest('[role="dialog"], [role="menu"]')))

/** Adds to the shelf in the address, when it is one's own. */
function AddToShelf({ actions }: { actions: AddActions }) {
  const t = useTranslations('Add')
  const params = useParams<{ handle?: string }>()
  const owner = useIsMine(typeof params?.handle === 'string' ? params.handle : undefined)
  const [AddGame, setAddGame] = useState<typeof AddGameType>()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!owner) return
    const show = () =>
      void loadDialog().then((dialog) => {
        setAddGame(() => dialog)
        setOpen(true)
      })
    // `A` adds a game (spec 3.11), as long as single letters are on.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'a' && event.key !== 'A') return
      if (event.metaKey || event.ctrlKey || event.altKey || busyElsewhere(event.target)) return
      if (!shortcutsOn()) return
      event.preventDefault()
      show()
    }
    wanted.add(show)
    window.addEventListener('keydown', onKey)
    return () => {
      wanted.delete(show)
      window.removeEventListener('keydown', onKey)
    }
  }, [owner])

  if (!owner) return null
  return (
    <>
      <Button
        variant="primary"
        size="sm"
        // Below lg the header can't hold its word beside the nav links and the account's menu (768, Portuguese).
        className="mr-1 max-lg:px-2.5"
        onPointerEnter={() => void loadDialog()}
        onFocus={() => void loadDialog()}
        onClick={openAddGame}
      >
        <PlusIcon aria-hidden="true" />
        <span data-yields="" className="max-lg:sr-only">
          {t('addButton')}
        </span>
      </Button>
      {AddGame ? <AddGame open={open} onOpenChange={setOpen} actions={actions} /> : null}
    </>
  )
}

/**
 * The header's Add button (spec 2): there on one's own shelf only, once the
 * browser knows whose it is (ADR 004). Until the address is known, nothing.
 */
export function AddButton({ actions }: { actions: AddActions }) {
  return (
    <Suspense fallback={null}>
      <AddToShelf actions={actions} />
    </Suspense>
  )
}
