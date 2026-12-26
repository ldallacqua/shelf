import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'

import { HiddenTitleScript } from './hidden-title-script'

/** The tab of an adult game's page, before the page runs (spec 3.13). */

const run = (title: string) => {
  const holder = document.createElement('div')
  holder.innerHTML = renderToStaticMarkup(<HiddenTitleScript title={title} />)
  // As the browser runs it where it stands in the page.
  const script = document.createElement('script')
  script.textContent = holder.querySelector('script')!.textContent
  document.head.append(script)
  script.remove()
}

afterEach(() => {
  delete document.documentElement.dataset.adult
})

describe('an adult game’s tab', () => {
  it('names no game from the start on a device that hides adult games', () => {
    document.title = 'Lula · Save State'
    document.documentElement.dataset.adult = 'hidden'
    run('Game not found')
    expect(document.title).toBe('Game not found · Save State')
  })

  it('keeps the game’s name on any other device', () => {
    document.title = 'Lula · Save State'
    run('Game not found')
    expect(document.title).toBe('Lula · Save State')
  })
})
