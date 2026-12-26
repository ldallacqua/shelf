'use client'

import { ArrowRightIcon, HardDriveIcon, PlayIcon, TimerIcon, type LucideIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect } from 'react'

import { useAccount } from '@/features/owner/account'
import { Eyebrow } from '@/features/shell/page'
import { useRouter, Link } from '@/i18n/navigation'
import { Button } from '@/ui/button'
import { LitMark } from '@/ui/lit-mark'

import { inDesktopApp } from './tauri'

const CARDS = [
  ['play', PlayIcon],
  ['hours', TimerIcon],
  ['saves', HardDriveIcon],
] as const satisfies readonly (readonly [string, LucideIcon])[]

/**
 * The app's first page for someone not signed in: what it is, the two ways in, and what it does
 * that the site can't. Setting a shelf up stays where it is for everyone, after signing up.
 */
export function Welcome() {
  const t = useTranslations('Welcome')
  const landing = useTranslations('Landing')
  const account = useTranslations('Account')
  return (
    <>
      <div className="flex flex-col items-center pt-8 text-center">
        <LitMark />
        <Eyebrow className="mt-6">{t('eyebrow')}</Eyebrow>
        <h1 className="mt-2 title text-4xl text-balance sm:text-5xl">{t('title')}</h1>
        <p className="mt-4 max-w-160 text-lg text-pretty text-muted">{t('lead')}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3 max-sm:w-full max-sm:flex-col">
          <Button variant="primary" asChild>
            <Link href="/sign-up">
              {landing('create')}
              <ArrowRightIcon aria-hidden="true" />
            </Link>
          </Button>
          <Button variant="secondary" asChild>
            <Link href="/sign-in">{account('signIn')}</Link>
          </Button>
        </div>
        <p className="mt-3 text-sm text-muted">{t('same')}</p>
      </div>
      <section aria-labelledby="welcome-cards" className="mx-auto mt-12 max-w-5xl">
        <h2 id="welcome-cards" className="readout text-[0.6875rem] text-muted">
          {t('cardsHeading')}
        </h2>
        <ul className="mt-4 grid gap-4 md:grid-cols-3">
          {CARDS.map(([card, Icon]) => (
            <li
              key={card}
              className="grid content-start gap-3 rounded-panel border border-line bg-surface p-5"
            >
              <span
                aria-hidden="true"
                className="grid size-10 place-items-center rounded-control bg-accent/15 [&_svg]:size-5"
              >
                <Icon />
              </span>
              <h3 className="title text-lg">{t(`cards.${card}.title`)}</h3>
              <p className="text-sm text-pretty text-muted">{t(`cards.${card}.body`)}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

/**
 * The page, in the app and signed out alone. Built ahead for everyone, so the marks on `<html>`
 * keep it from showing anywhere else before the first paint; a browser, or someone signed in, is
 * taken home.
 */
export function WelcomeInApp() {
  const router = useRouter()
  const { status } = useAccount('checking')
  useEffect(() => {
    if (!inDesktopApp() || status === 'signed-in') router.replace('/')
  }, [router, status])
  return (
    <div className="hidden frameless:block hinted:hidden">
      <Welcome />
    </div>
  )
}
