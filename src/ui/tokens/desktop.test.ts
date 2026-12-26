import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { contrast } from './contrast'
import { readColorway } from './read-tokens'

/**
 * The desktop app's splash is a page of its own that can't load the site's tokens, so it writes
 * their values out: these must stay the default colorway's, or the app opens in other colors than
 * the page it opens (ADR 005, section 9).
 */
const css = readFileSync(join(process.cwd(), 'desktop/splash/style.css'), 'utf8')
const [light, dark] = [...css.matchAll(/:root\s*\{([^}]*)\}/g)].map(
  ([, body = '']) =>
    new Map(
      [...body.matchAll(/(--[\w-]+):\s*(#[\da-f]{6});/g)].map(([, name = '', value = '']) => [
        name,
        value,
      ]),
    ),
)

describe.each([
  ['light', light!],
  ['dark', dark!],
] as const)("the splash's colors, %s", (theme, splash) => {
  const site = readColorway('violet', theme)

  it('are the site’s', () => {
    expect(splash.size).toBe(7)
    for (const [name, value] of splash) expect(value, name).toBe(site.get(name))
  })

  it('can be read', () => {
    const on = (front: string, back: string) => contrast(splash.get(front)!, splash.get(back)!)
    expect(on('--text', '--wall')).toBeGreaterThanOrEqual(4.5)
    expect(on('--text-muted', '--wall')).toBeGreaterThanOrEqual(4.5)
    expect(on('--on-accent', '--accent')).toBeGreaterThanOrEqual(4.5)
    // Shapes: the bar's fill on its track, a button's border and the focus ring on the wall.
    expect(on('--accent', '--line')).toBeGreaterThanOrEqual(3)
    expect(on('--line-strong', '--wall')).toBeGreaterThanOrEqual(3)
    expect(on('--accent', '--wall')).toBeGreaterThanOrEqual(3)
  })
})
