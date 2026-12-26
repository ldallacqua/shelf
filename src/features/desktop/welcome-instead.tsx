'use client'

import { useEffect } from 'react'

import { useAccount } from '@/features/owner/account'
import { useRouter } from '@/i18n/navigation'

import { inDesktopApp } from './tauri'

/**
 * On the landing page: in the app, someone not signed in is taken to the welcome instead. The page
 * is about getting the app they are in; landing.css keeps it from showing on the way.
 */
export function WelcomeInstead() {
  const router = useRouter()
  const { status } = useAccount('checking')
  useEffect(() => {
    if (inDesktopApp() && status === 'visitor') router.replace('/welcome')
  }, [router, status])
  return null
}
