'use client'

import { DownloadIcon, FileUpIcon, PlusIcon, RefreshCwIcon, Trash2Icon, XIcon } from 'lucide-react'
import { useFormatter, useNow, useTranslations } from 'next-intl'
import {
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'

import { SECTIONS, SectionHead, titleClass } from '@/features/settings/settings-section'
import { Link } from '@/i18n/navigation'
import { Button } from '@/ui/button'
import { cn } from '@/ui/cn'
import { Confirm } from '@/ui/confirm'
import { Input } from '@/ui/field'
import { Loading } from '@/ui/ghost'

import { AppWords } from './app-words'
import { SourceCardGhost } from './download-sources-ghost'
import { sizeOf } from './size'
import {
  type Arrived,
  type ReadingAll,
  type Source,
  type SourceRefusal,
  sourceRefusalOf,
  sources,
} from './sources'

/** How often a page asks how far along Read all is. */
const LOOK_EVERY = 1000
/** How long a reading goes before the page says it is still at it: most take a second or two. */
const SLOW_AFTER = 5000
/** How soon after Cancel leaves a press was still meant for it, and not for what took its place. */
const SAME_PRESS = 500

/** Said after an action, in the section it belongs to. */
export type SourcesSaid = { tone: 'done' | 'trouble'; text: string }

/** A reading that is taking long, and how much of it is here, from an app that says. */
export type Slow = { arrived?: Arrived | undefined }

/** At work, a button keeps the keyboard's focus and does nothing. */
const WORKING = 'aria-disabled:pointer-events-none aria-disabled:opacity-50'

/** That a reading goes on: no bar, as an app of before can't fill one. */
function useSlowWords(slow: Slow | undefined) {
  const t = useTranslations('DownloadSources')
  const format = useFormatter()
  if (!slow) return null
  if (slow.arrived?.window) return t('window')
  if (!slow.arrived?.done) return t('still')
  const done = sizeOf(format, slow.arrived.done)
  return slow.arrived.total === null
    ? t('arrived', { done })
    : t('arrivedOf', { done, total: sizeOf(format, slow.arrived.total) })
}

/** Goes with the reading it ends, however that ends, and hands the keyboard's focus to `back`. */
function Cancel({
  size,
  back,
  onLeave,
  onCancel,
}: {
  size?: 'sm'
  back: RefObject<HTMLElement | null>
  /** It leaves from under the person's hand, under the pointer or with the focus: where it stood. */
  onLeave: (stood: DOMRect) => void
  onCancel: () => void
}) {
  const t = useTranslations('DownloadSources')
  const button = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    const drawn = button.current
    const next = back.current
    return () => {
      if (!drawn) return
      const focused = document.activeElement === drawn
      if (focused || drawn.matches(':hover')) onLeave(drawn.getBoundingClientRect())
      if (focused) next?.focus()
    }
  }, [back, onLeave])
  return (
    <Button ref={button} variant="secondary" size={size} onClick={onCancel}>
      <XIcon aria-hidden="true" />
      {t('cancel')}
    </Button>
  )
}

function SourceCard({
  source,
  reading,
  slow,
  disabled,
  onReadAgain,
  onRemove,
  onCancel,
  onCancelLeave,
}: {
  source: Source
  reading: boolean
  slow: Slow | undefined
  disabled: boolean
  onReadAgain: () => void
  onRemove: () => void
  /** Offered while it is read from its address. */
  onCancel: (() => void) | undefined
  onCancelLeave: (stood: DOMRect) => void
}) {
  const t = useTranslations('DownloadSources')
  const format = useFormatter()
  const now = useNow({ updateInterval: 60_000 })
  const again = useRef<HTMLButtonElement>(null)
  const slowWords = useSlowWords(slow)

  return (
    <article className="grid gap-4 rounded-panel border border-line bg-surface p-5">
      <div className="grid min-w-0 gap-1">
        <h3 className="title text-lg wrap-anywhere">{source.name}</h3>
        <p className="text-sm wrap-anywhere text-muted">
          {source.file !== null ? t('fromFile', { name: source.file }) : source.url}
        </p>
      </div>
      <dl className="grid gap-1 text-sm">
        <div className="flex flex-wrap gap-x-1.5">
          <dt className="sr-only">{t('downloadsLabel')}</dt>
          <dd>{t('downloads', { count: source.items })}</dd>
          {source.items > 0 ? (
            <dd className="text-muted">
              {t('links', { magnets: source.magnets, web: source.web })}
            </dd>
          ) : null}
        </div>
        {source.leftOut > 0 ? (
          <div>
            <dt className="sr-only">{t('leftOutLabel')}</dt>
            <dd className="text-muted">{t('leftOut', { count: source.leftOut })}</dd>
          </div>
        ) : null}
        <div>
          <dt className="sr-only">{t('readLabel')}</dt>
          <dd className={cn('text-muted tabular-nums', onCancel && 'min-h-[2lh]')}>
            {slowWords ?? t('read', { when: format.relativeTime(new Date(source.readAt), now) })}
          </dd>
          {source.trouble ? (
            <dd className="mt-1 text-pretty">
              {t('lastReadFailed', { why: t(`errors.${source.trouble}`) })}
            </dd>
          ) : null}
        </div>
      </dl>
      <div className="flex flex-wrap gap-3">
        <Button
          ref={again}
          size="sm"
          variant="secondary"
          disabled={disabled && !reading}
          aria-disabled={reading || undefined}
          className={WORKING}
          onClick={reading ? undefined : onReadAgain}
        >
          <RefreshCwIcon aria-hidden="true" />
          {reading ? t('reading') : source.file !== null ? t('chooseAgain') : t('readAgain')}
        </Button>
        {onCancel ? (
          <Cancel key="cancel" size="sm" back={again} onLeave={onCancelLeave} onCancel={onCancel} />
        ) : (
          <Confirm
            key="remove"
            title={t('removeTitle', { name: source.name })}
            description={t('removeBody')}
            confirm={t('removeConfirm')}
            cancel={t('removeCancel')}
            onConfirm={onRemove}
          >
            <Button size="sm" variant="ghost" disabled={disabled}>
              <Trash2Icon aria-hidden="true" />
              {t('remove')}
            </Button>
          </Confirm>
        )}
      </div>
    </article>
  )
}

/** The section, drawn from what it is given: every state of it, for Storybook too. */
export function DownloadSourcesView({
  list,
  address,
  adding = false,
  picking = false,
  reading,
  slow,
  said,
  invalid = false,
  readingAll,
  canReadAll = false,
  canStopAll = false,
  onReadAll = () => undefined,
  onCancel = () => undefined,
  onAddress,
  onAdd,
  onAddFile,
  onReadAgain,
  onRemove,
}: {
  /** What this computer keeps; undefined while the app is asked. */
  list: readonly Source[] | undefined
  address: string
  adding?: boolean
  /** Windows' picker is open: closing it is the way out. */
  picking?: boolean
  /** The source being read again. */
  reading?: string | undefined
  /** What is being read is taking long. */
  slow?: Slow | undefined
  said?: SourcesSaid | undefined
  /** What was said is about the address in the field. */
  invalid?: boolean
  /** How far along Read all is, while it is going. */
  readingAll?: ReadingAll | undefined
  /** Whether this app can do it, and has an address to read. */
  canReadAll?: boolean
  /** Whether this app can stop one going. */
  canStopAll?: boolean
  onReadAll?: () => void
  /** Ends the reading there is. */
  onCancel?: () => void
  onAddress: (address: string) => void
  onAdd: () => void
  onAddFile: () => void
  onReadAgain: (id: string) => void
  onRemove: (id: string) => void
}) {
  const t = useTranslations('DownloadSources')
  const warningId = useId()
  const saidId = useId()
  const field = useRef<HTMLInputElement>(null)
  const allButton = useRef<HTMLButtonElement>(null)
  const slowWords = useSlowWords(slow)
  const cancellable = adding && !picking
  const done = said?.tone === 'done'
  const busy = adding || reading !== undefined || readingAll !== undefined
  const nothingToAdd = address.trim() === ''
  const heard = slow
    ? t(slow.arrived?.window ? 'window' : 'still')
    : busy && !picking
      ? t('adding')
      : null
  const left = useRef<{ at: number; stood: DOMRect }>(undefined)
  const cancelLeft = useCallback((stood: DOMRect) => {
    left.current = { at: performance.now(), stood }
  }, [])
  // A second click, or a key held down, lands on whatever stands there next. Enter in the field is a
  // click on Add, so it is heard here too. A click anywhere else is meant: only a key has no place.
  const notTwice = (event: MouseEvent) => {
    if (!left.current || performance.now() - left.current.at > SAME_PRESS) return
    const { stood } = left.current
    const { clientX: x, clientY: y, detail } = event
    const there = x >= stood.left && x <= stood.right && y >= stood.top && y <= stood.bottom
    if (detail > 0 && !there) return
    cancelLeft(stood)
    event.preventDefault()
    event.stopPropagation()
  }
  // Held down, Enter would press what comes next, over and over.
  const notHeld = (event: KeyboardEvent) => {
    if (event.repeat && event.key === 'Enter') event.preventDefault()
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!busy && !nothingToAdd) onAdd()
  }

  return (
    <section
      className="grid gap-5 border-t border-line pt-8"
      onClickCapture={notTwice}
      onKeyDownCapture={notHeld}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <SectionHead title={t('title')} scope="device" />
        <Button asChild size="sm" variant="ghost">
          <Link href="/downloads">
            <DownloadIcon aria-hidden="true" />
            {t('seeDownloads')}
          </Link>
        </Button>
      </div>
      <p className="max-w-xl text-pretty text-muted">{t('intro')}</p>
      <form className="grid max-w-xl gap-3" onSubmit={submit}>
        <label className="grid gap-1.5 text-sm font-medium">
          {t('address')}
          <Input
            ref={field}
            name="source"
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder={t('addressHint')}
            value={address}
            readOnly={adding}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? `${saidId} ${warningId}` : warningId}
            onChange={(event) => onAddress(event.target.value)}
            className="font-normal"
          />
        </label>
        <p id={warningId} className="text-sm text-pretty text-muted">
          {t('warning')}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button
            type="submit"
            variant="secondary"
            disabled={busy && !cancellable}
            // Not `disabled`: the field empties as one is added, and the focus here would be lost.
            aria-disabled={cancellable || nothingToAdd || undefined}
            className={WORKING}
          >
            <PlusIcon aria-hidden="true" />
            {adding ? t('adding') : t('add')}
          </Button>
          {cancellable ? (
            <Cancel key="cancel" back={field} onLeave={cancelLeft} onCancel={onCancel} />
          ) : (
            <Button key="file" type="button" variant="ghost" disabled={busy} onClick={onAddFile}>
              <FileUpIcon aria-hidden="true" />
              {t('addFile')}
            </Button>
          )}
        </div>
      </form>
      {/* A line's room is always here, so the cards stay where they are when it has words. */}
      <div className="min-h-[2lh] text-sm text-pretty text-muted tabular-nums sm:min-h-[1lh]">
        {said?.tone === 'trouble' ? (
          <p
            id={saidId}
            role="alert"
            className="max-w-xl rounded-control border border-line-strong px-4 py-3 text-text"
          >
            {said.text}
          </p>
        ) : null}
        {!said && reading === undefined && slowWords ? <p>{slowWords}</p> : null}
        {/* Always there, so its words are read out: that it reads, once that it goes on, and never each number. */}
        <p role="status" className={done ? undefined : 'sr-only'}>
          {done ? said.text : heard}
        </p>
      </div>
      {list === undefined ? (
        <Loading label={t('loading')} className="contents">
          <SourceCardGhost />
        </Loading>
      ) : list.length === 0 ? (
        <p className="text-sm text-muted">{t('empty')}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {canReadAll ? (
            <div className="grid gap-2 md:col-span-2">
              <div className="flex flex-wrap gap-3">
                <Button
                  ref={allButton}
                  variant="secondary"
                  disabled={busy && !readingAll}
                  aria-disabled={readingAll ? true : undefined}
                  className={WORKING}
                  onClick={busy ? undefined : onReadAll}
                >
                  <RefreshCwIcon aria-hidden="true" />
                  {readingAll
                    ? t('readingAll', { done: readingAll.done + 1, total: readingAll.total })
                    : t('readAll')}
                </Button>
                {readingAll && canStopAll ? (
                  <Cancel back={allButton} onLeave={cancelLeft} onCancel={onCancel} />
                ) : null}
              </div>
              <p className="max-w-xl text-sm text-pretty text-muted">{t('readAllHelp')}</p>
            </div>
          ) : null}
          {list.map((source) => (
            <SourceCard
              key={source.id}
              source={source}
              reading={reading === source.id}
              slow={reading === source.id ? slow : undefined}
              disabled={busy}
              onReadAgain={() => onReadAgain(source.id)}
              onRemove={() => onRemove(source.id)}
              onCancel={reading === source.id && !picking ? onCancel : undefined}
              onCancelLeave={cancelLeft}
            />
          ))}
        </div>
      )}
    </section>
  )
}

/**
 * While `what` is being read: nothing at first, then that it goes on, and what has arrived. Of a Read all
 * only whether a window waits is worth telling: how much of one source has come says little of them all.
 */
function useSlow(what: string | undefined, all: 'stops' | 'old' | undefined): Slow | undefined {
  const [slow, setSlow] = useState<Slow>()
  useEffect(() => {
    if (what === undefined) return
    let current = true
    let timer: ReturnType<typeof setTimeout>
    const look = async () => {
      // An app too old to say how much has arrived refuses, and the words do without.
      const arrived = all === 'old' ? null : await sources.arrived().catch(() => null)
      if (!current) return
      setSlow({ arrived: (all && !arrived?.window ? null : arrived) ?? undefined })
      if (all !== 'old') timer = setTimeout(() => void look(), LOOK_EVERY)
    }
    timer = setTimeout(() => void look(), SLOW_AFTER)
    return () => {
      current = false
      clearTimeout(timer)
      setSlow(undefined)
    }
  }, [what, all])
  return slow
}

/**
 * Download sources on this computer (ADR 007, spec 7.10), in Settings and in the app
 * alone: an address pasted, read and kept, read again, removed. Adding one downloads nothing, so it
 * asks nothing first; removing it can't be undone and does.
 */
function Sources() {
  const t = useTranslations('DownloadSources')
  const [list, setList] = useState<Source[]>()
  const [address, setAddress] = useState('')
  const [adding, setAdding] = useState(false)
  const [picking, setPicking] = useState(false)
  const [reading, setReading] = useState<string>()
  const [said, setSaid] = useState<SourcesSaid>()
  const [invalid, setInvalid] = useState(false)
  const [readingAll, setReadingAll] = useState<ReadingAll>()
  // An app too old for it says so by not answering: then the button isn't offered.
  const [canReadAll, setCanReadAll] = useState(false)
  const [canStopAll, setCanStopAll] = useState(false)
  /** The reading the page waits for: one given up on has another number, and is late. */
  const waitingFor = useRef(0)
  /** The address the page waits for, while it does. */
  const awaited = useRef<string>(undefined)
  /** What the field holds now, for what comes late. */
  const inField = useRef('')
  useEffect(() => {
    inField.current = address
  }, [address])
  /** The page says it stopped waiting, which what comes late may replace. */
  const saidStopped = useRef(false)
  /** The Read all going is one this page began, and so will say how it ended. */
  const beganAll = useRef(false)
  const slow = useSlow(
    picking ? undefined : adding ? 'add' : (reading ?? (readingAll ? 'all' : undefined)),
    readingAll ? (canStopAll ? 'stops' : 'old') : undefined,
  )

  const say = useCallback((next: SourcesSaid | undefined) => {
    saidStopped.current = false
    setSaid(next)
  }, [])
  const refused = (refusal: SourceRefusal) => say({ tone: 'trouble', text: t(`errors.${refusal}`) })
  // What the same refusal means of a file, which has no address to check.
  const refusedFile = (refusal: SourceRefusal) =>
    refusal === 'unsupported'
      ? say({ tone: 'trouble', text: t('errors.fileUnsupported') })
      : refused(refusal)

  useEffect(() => {
    let current = true
    sources
      .list()
      .then((kept) => {
        if (current) setList(kept)
      })
      .catch(() => {
        if (!current) return
        setList([])
        say({ tone: 'trouble', text: t('errors.failed') })
      })
    return () => {
      current = false
    }
  }, [t, say])

  const look = useCallback(async () => {
    const now = await sources.readingAll()
    setCanReadAll(true)
    setReadingAll(now ?? undefined)
    if (now) setList(await sources.list())
  }, [])

  // A page opened while one is going shows it too.
  useEffect(() => {
    void Promise.resolve()
      .then(look)
      .catch(() => setCanReadAll(false))
    void sources.arrived().then(
      () => setCanStopAll(true),
      () => undefined,
    )
  }, [look])

  const going = readingAll !== undefined
  useEffect(() => {
    if (!going) return
    const timer = setInterval(() => void look().catch(() => undefined), LOOK_EVERY)
    return () => clearInterval(timer)
  }, [going, look])

  const readAll = async () => {
    say(undefined)
    setInvalid(false)
    const count = list?.filter((each) => each.file === null).length ?? 0
    setReadingAll({ done: 0, total: count })
    beganAll.current = true
    try {
      const ended = await sources.readAll(t('windowTitle'))
      say({
        tone: 'done',
        text: ended.stopped
          ? t('readAllStopped', { read: ended.read })
          : t('readAllDone', { read: ended.read, failed: ended.failed }),
      })
    } catch (error) {
      refused(sourceRefusalOf(error))
    }
    beganAll.current = false
    setReadingAll(undefined)
    setList(await sources.list().catch(() => list ?? []))
  }

  /** What the app keeps now: it may have finished what the page stopped waiting for. */
  const listAgain = async () => {
    const kept = await sources.list().catch(() => undefined)
    if (kept) setList(kept)
  }

  const add = async () => {
    const mine = ++waitingFor.current
    const late = () => mine !== waitingFor.current
    awaited.current = address
    setAdding(true)
    say(undefined)
    setInvalid(false)
    try {
      const source = await sources.add(address, t('windowTitle'))
      const added: SourcesSaid = {
        tone: 'done',
        text: t('added', { name: source.name, count: source.items }),
      }
      if (late()) {
        await listAgain()
        setAddress((now) => (now === address ? '' : now))
        // Asked for again meanwhile, that wait is over too: its own end would call this one a double.
        if (awaited.current === address) {
          waitingFor.current++
          awaited.current = undefined
          setAdding(false)
          say(added)
        } else if (saidStopped.current) say(added)
        return
      }
      setList((kept) => [...(kept ?? []), source])
      setAddress('')
      say(added)
    } catch (error) {
      const refusal = sourceRefusalOf(error)
      if (late()) {
        // The app's word that it stopped is no news; that it couldn't is.
        if (saidStopped.current && refusal !== 'closed') {
          refused(refusal)
          setInvalid(inField.current === address)
        }
        return
      }
      if (refusal === 'duplicate') await listAgain()
      // The address stays in the field, to be corrected.
      refused(refusal)
      setInvalid(true)
    }
    awaited.current = undefined
    setAdding(false)
  }

  /** Gives the page back at once. An app of 0.19.1 or before can't stop, and may still finish. */
  const cancel = async () => {
    if (readingAll) {
      const began = beganAll.current
      await sources.stop().catch(() => undefined)
      if (!began) say({ tone: 'done', text: t('stoppedAll') })
      return
    }
    const mine = ++waitingFor.current
    const wasAdding = adding
    awaited.current = undefined
    setAdding(false)
    setReading(undefined)
    const stopped = await sources.stop().then(
      () => true,
      () => false,
    )
    if (mine !== waitingFor.current || (stopped && !wasAdding)) return
    say({ tone: 'done', text: t(stopped ? 'stopped' : 'stoppedWaiting') })
    saidStopped.current = true
  }

  const addFile = async () => {
    setAdding(true)
    setPicking(true)
    say(undefined)
    setInvalid(false)
    try {
      const source = await sources.addFile(t('fileTitle'), t('fileKinds'))
      // Closed without a file: nothing changes.
      if (source) {
        setList((kept) => [...(kept ?? []), source])
        say({ tone: 'done', text: t('added', { name: source.name, count: source.items }) })
      }
    } catch (error) {
      refusedFile(sourceRefusalOf(error))
    }
    setPicking(false)
    setAdding(false)
  }

  const chooseAgain = async (id: string) => {
    setReading(id)
    setPicking(true)
    say(undefined)
    setInvalid(false)
    try {
      const source = await sources.addFile(t('fileTitle'), t('fileKinds'), id)
      if (source) {
        setList((kept) => kept?.map((each) => (each.id === id ? source : each)))
        say({ tone: 'done', text: t('readDone', { name: source.name, count: source.items }) })
      }
    } catch (error) {
      refusedFile(sourceRefusalOf(error))
    }
    setPicking(false)
    setReading(undefined)
  }

  const readAgain = async (id: string) => {
    if (list?.find((each) => each.id === id)?.file != null) return chooseAgain(id)
    const mine = ++waitingFor.current
    const late = () => mine !== waitingFor.current
    setReading(id)
    say(undefined)
    setInvalid(false)
    try {
      const source = await sources.readAgain(id, t('windowTitle'))
      const done: SourcesSaid = {
        tone: 'done',
        text: t('readDone', { name: source.name, count: source.items }),
      }
      setList((kept) => kept?.map((each) => (each.id === id ? source : each)))
      if (late()) {
        if (saidStopped.current) say(done)
        return
      }
      say(done)
    } catch (error) {
      const refusal = sourceRefusalOf(error)
      if (late()) {
        if (saidStopped.current && refusal !== 'closed') refused(refusal)
        return
      }
      refused(refusal)
    }
    setReading(undefined)
  }

  const remove = async (id: string) => {
    say(undefined)
    setInvalid(false)
    try {
      await sources.remove(id)
      setList((kept) => kept?.filter((each) => each.id !== id))
    } catch (error) {
      refused(sourceRefusalOf(error))
    }
  }

  return (
    <DownloadSourcesView
      list={list}
      address={address}
      adding={adding}
      picking={picking}
      reading={reading}
      slow={slow}
      said={said}
      invalid={invalid}
      readingAll={readingAll}
      canReadAll={canReadAll && (list ?? []).some((each) => each.file === null)}
      canStopAll={canStopAll}
      onReadAll={() => void readAll()}
      onCancel={() => void cancel()}
      onAddress={(next) => {
        setAddress(next)
        setInvalid(false)
      }}
      onAdd={() => void add()}
      onAddFile={() => void addFile()}
      onReadAgain={(id) => void readAgain(id)}
      onRemove={(id) => void remove(id)}
    />
  )
}

/**
 * This computer's name, sources and Real-Debrid with their own words, which come with this code and not with the page
 * (`app-words.tsx`).
 */
function Page() {
  const t = useTranslations('AppSettings')
  return (
    <>
      <h1 className={titleClass}>{t('pages.download-sources.title')}</h1>
      <div className={cn('mt-8', SECTIONS)}>
        <Sources />
      </div>
    </>
  )
}

/** Download sources' page in Settings (ADR 007, issue 152). Fetched only in the app. */
export default function DownloadSources() {
  return (
    <AppWords>
      <Page />
    </AppWords>
  )
}
