'use client'

import { CheckIcon, LogInIcon, TriangleAlertIcon, XIcon } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { type ReactNode, useEffect, useId, useRef, useState } from 'react'

import { readCode, showCode, type SteamRequest } from '@/domain/library/steam-scores'
import { Link } from '@/i18n/navigation'
import { Button } from '@/ui/button'
import { Input } from '@/ui/field'
import { Ghost, GhostText, Loading } from '@/ui/ghost'

import { useAccount } from './account'
import { callApi } from './call-api'
import { Message } from './saving'
import { steamAllowed } from './steam-on-its-way'

/** The question on its way: which computer, its code, and the two answers. */
export function ConnectGhosts() {
  const t = useTranslations('SteamConnect')
  return (
    <Loading label={t('checking')} className="mt-6 grid max-w-xl gap-6">
      <span className="title text-xl sm:text-2xl">
        <GhostText className="w-4/5" />
      </span>
      <Ghost order={1} className="h-36 rounded-panel" />
      <Ghost order={2} className="h-24 rounded-control" />
      <span className="grid gap-2">
        <GhostText order={3} className="w-3/5" />
        <GhostText order={3} className="w-2/3" />
      </span>
      <span className="flex flex-wrap gap-3">
        <Ghost order={4} className="h-10 w-28 rounded-control pointer-coarse:h-11" />
        <Ghost order={4} className="h-10 w-36 rounded-control pointer-coarse:h-11" />
      </span>
    </Loading>
  )
}

/** A step's title. One that replaced what was pressed takes the focus that went with it. */
function StepTitle({ focused, children }: { focused: boolean; children: ReactNode }) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (focused) title.current?.focus()
  }, [focused])
  return (
    <h2 ref={title} tabIndex={-1} className="title text-xl text-balance outline-none sm:text-2xl">
      {children}
    </h2>
  )
}

/** A code, letter by letter for a screen reader, which would try to say it as a word. */
export function CodeShown({ code }: { code: string }) {
  return (
    <>
      <span aria-hidden="true">{code}</span>
      <span className="sr-only">
        {code
          .split('-')
          .map((half) => [...half].join(' '))
          .join(', ')}
      </span>
    </>
  )
}

/** Said while it works, and still holding the focus, which a disabled button would drop. */
const WORKING = 'aria-disabled:pointer-events-none aria-disabled:opacity-50'

/** Typing the code Steam shows, for whoever came without it in the address. */
export function CodeForm({ onCode }: { onCode: (code: string) => void }) {
  const t = useTranslations('SteamConnect')
  const id = useId()
  const [wrong, setWrong] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  return (
    <form
      noValidate
      className="grid max-w-sm gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        const code = readCode(input.current?.value ?? '')
        setWrong(!code)
        if (code) onCode(code)
        else input.current?.focus()
      }}
    >
      <div className="grid gap-1.5">
        <label htmlFor={id} className="text-sm font-medium">
          {t('code.label')}
        </label>
        <Input
          ref={input}
          id={id}
          name="code"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          maxLength={20}
          aria-invalid={wrong || undefined}
          aria-describedby={`${id}-hint`}
          className="uppercase"
        />
        <p id={`${id}-hint`} className="text-sm" aria-live="polite">
          {wrong ? (
            <span className="flex gap-1.5 font-medium">
              <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 flex-none" />
              {t('code.incomplete')}
            </span>
          ) : (
            <span className="text-muted">{t('code.hint')}</span>
          )}
        </p>
      </div>
      <div>
        <Button type="submit" variant="primary">
          {t('code.continue')}
        </Button>
      </div>
    </form>
  )
}

/** The question itself: what asks, how to know it is one's own, what it may do, and yes or no. */
export function ConnectQuestion({
  request,
  account,
  busy,
  trouble,
  focused,
  onAnswer,
}: {
  request: SteamRequest
  /** Whose shelf it would be connected to, by name. */
  account: string
  /** The answer on its way: the button pressed is the one that says so. */
  busy?: 'allow' | 'deny'
  trouble?: string
  focused: boolean
  onAnswer: (allow: boolean) => void
}) {
  const t = useTranslations('SteamConnect')
  const answer = (allow: boolean) => {
    if (!busy) onAnswer(allow)
  }
  return (
    <div className="mt-6 grid max-w-xl gap-6">
      <StepTitle focused={focused}>{t('ask.title')}</StepTitle>
      <dl className="grid gap-4 rounded-panel border border-line bg-surface p-5">
        <div className="grid min-w-0 gap-1">
          <dt className="text-sm text-muted">{t('ask.computer')}</dt>
          {/* Its own words, from outside: one line, whatever they are. */}
          <dd className="truncate font-medium">{request.computer}</dd>
        </div>
        <div className="grid gap-1">
          <dt className="text-sm text-muted">{t('ask.code')}</dt>
          <dd className="readout text-3xl tracking-widest sm:text-4xl">
            <CodeShown code={request.code} />
          </dd>
        </div>
      </dl>
      <p className="flex gap-3 rounded-control border border-line-strong px-4 py-3 text-pretty">
        <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-5 flex-none" />
        <span>{t('ask.warning')}</span>
      </p>
      <div className="grid gap-2">
        <p>{t('ask.able')}</p>
        <ul className="grid list-disc gap-1 pl-5">
          <li>{t('ask.read')}</li>
          <li>{t('ask.change')}</li>
          {request.privateGames ? (
            <>
              <li>{t('ask.readPrivate')}</li>
              <li>{t('ask.changePrivate')}</li>
              <li>{t('ask.hearHide')}</li>
            </>
          ) : null}
        </ul>
        <p className="text-pretty text-muted">
          {t(request.privateGames ? 'ask.onlyPrivate' : 'ask.only')}
        </p>
      </div>
      <p className="text-sm text-muted">{t('ask.signedInAs', { name: account })}</p>
      {trouble ? <Message said={{ tone: 'trouble', text: trouble }} /> : null}
      <div className="flex flex-wrap gap-3">
        <Button
          variant="primary"
          aria-disabled={busy ? true : undefined}
          className={WORKING}
          onClick={() => answer(true)}
        >
          <CheckIcon aria-hidden="true" />
          {busy === 'allow' ? t('ask.connecting') : t('ask.allow')}
        </Button>
        <Button
          variant="secondary"
          aria-disabled={busy ? true : undefined}
          className={WORKING}
          onClick={() => answer(false)}
        >
          <XIcon aria-hidden="true" />
          {busy === 'deny' ? t('ask.connecting') : t('ask.deny')}
        </Button>
      </div>
    </div>
  )
}

type Step =
  | { at: 'typing' }
  | { at: 'looking'; code: string }
  | { at: 'asking'; request: SteamRequest; trouble?: 'tooMany' | 'failed'; busy?: 'allow' | 'deny' }
  /** The code is unknown, over, or answered already: which, is not said. */
  | { at: 'unknown' }
  | { at: 'unread'; code: string; why: 'tooMany' | 'failed' }
  | { at: 'done'; allowed: false }
  | { at: 'done'; allowed: true; privateGames: boolean }

/**
 * Connecting a computer's Steam to the account signed in (ADR 013): Save State for Steam shows a
 * code and opens this page with it. The answer is given here; the key goes to that computer alone.
 */
export function Connect() {
  const t = useTranslations('SteamConnect')
  const locale = useLocale()
  const params = useSearchParams()
  const account = useAccount('checking')
  const given = params.get('code') ?? ''
  const [step, setStep] = useState<Step>(() => {
    const code = readCode(given)
    if (code) return { at: 'looking', code }
    return { at: given ? 'unknown' : 'typing' }
  })
  /** Whether something was pressed: until then, no title takes the focus. */
  const [pressed, setPressed] = useState(false)
  const signedIn = account.status === 'signed-in'
  const looking = step.at === 'looking' ? step.code : undefined

  useEffect(() => {
    if (!signedIn || !looking) return
    const asking = new AbortController()
    void callApi<SteamRequest>(
      'GET',
      `/api/v1/me/steam/codes/${looking}`,
      undefined,
      asking.signal,
    ).then((answer) => {
      if (asking.signal.aborted) return
      if (answer.ok) setStep({ at: 'asking', request: answer.value })
      else if (answer.reason === 'not-found') setStep({ at: 'unknown' })
      else {
        const why = answer.reason === 'too-many' ? 'tooMany' : 'failed'
        setStep({ at: 'unread', code: looking, why })
      }
    })
    return () => asking.abort()
  }, [signedIn, looking])

  const look = (code: string) => {
    setPressed(true)
    setStep({ at: 'looking', code })
  }

  if (account.status === 'checking') return <ConnectGhosts />
  if (!signedIn) {
    const code = readCode(given)
    const from = `/${locale}/connect${code ? `?code=${showCode(code)}` : ''}`
    return (
      <div className="mt-6 grid max-w-xl justify-items-start gap-6">
        <p className="text-pretty">{t('signIn.body')}</p>
        <Button variant="primary" asChild>
          <Link href={{ pathname: '/sign-in', query: { from } }}>
            <LogInIcon aria-hidden="true" />
            {t('signIn.button')}
          </Link>
        </Button>
        <p className="text-sm text-pretty text-muted">
          {t.rich('signIn.noAccount', {
            link: (chunks) => (
              <Link
                href="/sign-up"
                className="rounded-[2px] text-text underline decoration-1 underline-offset-4 hover:decoration-2"
              >
                {chunks}
              </Link>
            ),
          })}
        </p>
      </div>
    )
  }

  switch (step.at) {
    case 'looking':
      return <ConnectGhosts />
    case 'typing':
      return (
        <div className="mt-6">
          <CodeForm onCode={look} />
        </div>
      )
    case 'unknown':
      return (
        <div className="mt-6 grid max-w-xl gap-6">
          <StepTitle focused={pressed}>{t('unknown.title')}</StepTitle>
          <p className="text-pretty">{t('unknown.body')}</p>
          <CodeForm onCode={look} />
        </div>
      )
    case 'unread':
      return (
        <div className="mt-6 grid max-w-xl justify-items-start gap-6">
          <StepTitle focused={pressed}>{t('unread')}</StepTitle>
          <Message said={{ tone: 'trouble', text: t(step.why) }} />
          {/* Too many: in an hour this code is long over, so there is nothing to try again. */}
          {step.why === 'failed' ? (
            <Button variant="primary" onClick={() => look(step.code)}>
              {t('tryAgain')}
            </Button>
          ) : null}
        </div>
      )
    case 'done':
      return (
        <div className="mt-6 grid max-w-xl justify-items-start gap-6">
          <StepTitle focused>{t(step.allowed ? 'allowed.title' : 'denied.title')}</StepTitle>
          <p className="text-pretty">
            {!step.allowed
              ? t('denied.body')
              : t(step.privateGames ? 'allowed.bodyPrivate' : 'allowed.body')}
          </p>
          {step.allowed ? (
            <Button asChild>
              <Link href={{ pathname: '/settings/platforms', hash: 'steam-plugin' }}>
                {t('allowed.see')}
              </Link>
            </Button>
          ) : null}
        </div>
      )
    case 'asking': {
      const { request } = step
      const answer = async (allow: boolean) => {
        setPressed(true)
        setStep({ at: 'asking', request, busy: allow ? 'allow' : 'deny' })
        const result = await callApi('POST', `/api/v1/me/steam/codes/${request.code}`, { allow })
        if (result.ok) {
          if (allow) steamAllowed(request.computer)
          setStep(
            allow
              ? { at: 'done', allowed: true, privateGames: request.privateGames }
              : { at: 'done', allowed: false },
          )
        } else if (result.reason === 'not-found') setStep({ at: 'unknown' })
        else {
          const trouble = result.reason === 'too-many' ? 'tooMany' : 'failed'
          setStep({ at: 'asking', request, trouble })
        }
      }
      return (
        <ConnectQuestion
          request={request}
          account={account.name}
          busy={step.busy}
          trouble={step.trouble ? t(step.trouble) : undefined}
          focused={pressed && !step.trouble && !step.busy}
          onAnswer={(allow) => void answer(allow)}
        />
      )
    }
  }
}
