import { describe, expect, it, vi } from 'vitest'

vi.mock('@/i18n/navigation', () => import('@/test/navigation'))

import { destination } from './sign-in'

describe('where signing in leads', () => {
  it('goes back to the page it was asked from, or to one’s own shelf', () => {
    expect(destination('/en/u/sample/settings', 'en', 'sample')).toBe('/en/u/sample/settings')
    expect(destination(null, 'en', 'sample')).toBe('/en/u/sample')
    expect(destination(null, 'en', undefined)).toBe('/en')
  })

  it('goes to one’s own shelf from the app’s welcome, which is for someone signed out', () => {
    expect(destination('/en/welcome', 'en', 'sample')).toBe('/en/u/sample')
    expect(destination('/pt-BR/welcome', 'pt-BR', 'sample')).toBe('/pt-BR/u/sample')
  })

  it('never leaves the site', () => {
    expect(destination('//example.com', 'en', 'sample')).toBe('/en/u/sample')
    expect(destination('https://example.com', 'en', 'sample')).toBe('/en/u/sample')
  })
})
