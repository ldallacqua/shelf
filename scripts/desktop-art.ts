/**
 * pnpm desktop:art
 *
 * Writes the pictures the splash and the installer open with, `desktop/splash/art/`: the lit mark
 * (`src/ui/lit-mark.tsx`) on no wall, in the light and the dark, at the scales Windows draws at. It
 * photographs the component's Asset story, so the app's pictures are the site's own drawing. It
 * starts Storybook for itself, or uses the one at `STORYBOOK_URL`. Run it again when the mark, the
 * shelf or the default colors change, and look at the pictures before committing them.
 */
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { chromium } from '@playwright/test'

const OUT = resolve('desktop/splash/art')
const SCALES = [1, 1.5, 2, 3]
const PORT = 6107
const url = process.env.STORYBOOK_URL ?? `http://localhost:${PORT}`

const answers = () => fetch(`${url}/index.json`).then(({ ok }) => ok, () => false) // prettier-ignore
const storybook = process.env.STORYBOOK_URL
  ? undefined
  : spawn(
      process.execPath,
      [
        resolve('node_modules/storybook/dist/bin/dispatcher.js'),
        'dev',
        '--ci',
        '--port',
        `${PORT}`,
      ],
      { stdio: 'ignore' },
    )
try {
  for (let waited = 0; !(await answers()); waited += 1) {
    if (waited > 90) throw new Error(`No Storybook at ${url} after 90 seconds`)
    await new Promise((done) => setTimeout(done, 1000))
  }

  mkdirSync(OUT, { recursive: true })
  const browser = await chromium.launch()
  for (const theme of ['light', 'dark'] as const) {
    for (const deviceScaleFactor of SCALES) {
      const page = await browser.newPage({ deviceScaleFactor, colorScheme: theme })
      await page.goto(`${url}/iframe.html?id=ui-litmark--asset&globals=theme:${theme}`)
      // No wall, so each surface's own shows; and the box on a whole pixel.
      await page.addStyleTag({
        content: `
          html, body, #storybook-root { background: transparent !important; margin: 0; padding: 0 !important; }
          body::before, body::after { display: none !important; }
        `,
      })
      const mark = page.locator('[data-slot="lit-mark"]')
      await mark.waitFor()
      // The lights change with a transition: photographed once it has ended.
      await page.evaluate(() => Promise.all(document.getAnimations().map((each) => each.finished)))
      const file = `lit-mark-${theme}@${deviceScaleFactor}x.png`
      await mark.screenshot({ path: join(OUT, file), omitBackground: true })
      console.log(`Wrote ${file}`)
      await page.close()
    }
  }
  await browser.close()
} finally {
  storybook?.kill()
}
