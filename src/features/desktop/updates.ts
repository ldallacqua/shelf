import { useSyncExternalStore } from 'react'
import { z } from 'zod'

import { downloads } from './sources'
import { call, refusalOf } from './tauri'

const readySchema = z.object({ version: z.string() }).nullable()

/** A newer Shelf for Windows, downloaded while the app ran and waiting to go in. */
export type Ready = NonNullable<z.infer<typeof readySchema>>

const standingSchema = z.intersection(
  z.object({ version: z.string(), checkedAt: z.number().nullable() }),
  z.discriminatedUnion('state', [
    z.object({ state: z.literal('rest') }),
    z.object({ state: z.literal('looking') }),
    z.object({
      state: z.literal('downloading'),
      newer: z.string(),
      percent: z.number().nullable(),
    }),
    z.object({ state: z.literal('ready'), newer: z.string() }),
  ]),
)

/** This version, when a newer one was last looked for, and where that stands. */
export type Standing = z.infer<typeof standingSchema>

/** What the app says on the page when any of that changes (`desktop/src/updates.rs`). */
export const UPDATES_EVENT = 'shelf:updates'
/** What it says when an update asked for from the tray could not go in. */
export const UPDATE_FAILED_EVENT = 'shelf:update-failed'

/** Whether a download or an extraction is under way, which a restart pauses. */
export const downloadsMoving = async (): Promise<boolean> =>
  (await downloads.list()).some(
    (each) =>
      each.state === 'downloading' ||
      each.state === 'queued' ||
      each.state === 'remote' ||
      each.extraction?.state === 'waiting' ||
      each.extraction?.state === 'working',
  )

/**
 * Updates found while the app runs (ADR 005, section 9, `desktop/src/updates.rs`): the app looks
 * now and then and downloads what it finds; the page offers it, and the owner says when.
 */
export const updates = {
  /** The version waiting, or null. An app older than 0.16.0 has no such command, and refuses. */
  ready: async (): Promise<Ready | null> => readySchema.parse(await call('update_ready')),
  /** Where updates stand. An app older than 0.20.0 has no such command, and refuses. */
  now: async (): Promise<Standing> => standingSchema.parse(await call('updates_now')),
  /** Looks now, and downloads what it finds: refused when it could not find out. */
  look: async (): Promise<Standing> => standingSchema.parse(await call('look_for_updates')),
  /** Ends the app, installs the update and opens Shelf again: it returns only when it could not. */
  install: async (): Promise<void> => {
    await call('install_update')
  },
}

/**
 * Where a restart stands: not asked, under way, waiting for a game's saves to be written, which the
 * installer would cut short, or failed.
 */
export type Installing = 'no' | 'yes' | 'waiting' | 'failed'

/** How often a restart that waits for saves asks again. */
const ASK_AGAIN = 2000

let installing: Installing = 'no'
let again: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

const now = (next: Installing) => {
  installing = next
  for (const listener of listeners) listener()
}

const ask = async () => {
  try {
    await updates.install()
    // The app ends as the installer starts: coming back means it could not.
    now('failed')
  } catch (error) {
    if (refusalOf(error) !== 'busy') return now('failed')
    // Called off while it was being asked.
    if (installing === 'no') return
    now('waiting')
    again = setTimeout(() => void ask(), ASK_AGAIN)
  }
}

/** Restarts into the update, at once or as soon as no game's saves are being written. */
export const restartAndUpdate = () => {
  if (installing === 'yes' || installing === 'waiting') return
  now('yes')
  void ask()
}

/** The tray asked, and it could not. */
export const updateFailed = () => {
  if (installing === 'no') now('failed')
}

/** Calls off a restart that waits, and forgets one that failed. */
export const callOffRestart = () => {
  if (installing === 'yes') return
  clearTimeout(again)
  now('no')
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The one restart, for the header's button and Settings alike: whichever asked, both say it. */
export const useInstalling = (): Installing =>
  useSyncExternalStore(
    subscribe,
    () => installing,
    () => 'no',
  )
