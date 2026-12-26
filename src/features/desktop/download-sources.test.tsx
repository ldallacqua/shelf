import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { renderWithIntl } from '@/test/render'
import en from '@messages/en.json'
import ptBR from '@messages/pt-BR.json'

import DownloadSources from './download-sources'
import { AppOnly } from '@/features/settings/app-only'
import type { Source } from './sources'
import { setBridgeForTests } from './tauri'

vi.mock('@/i18n/navigation', () => import('@/test/navigation'))
// This computer's name is its own section, with its own tests (`this-computer.test.tsx`).
vi.mock('./this-computer', () => ({ ThisComputer: () => null }))

/** Download sources, with the app's commands faked (ADR 007). */

const SOURCE: Source = {
  id: 'one',
  name: 'Made-up source',
  url: 'https://files.example.invalid/source.json',
  file: null,
  trouble: null,
  addedAt: 1,
  readAt: Date.now(),
  items: 3,
  magnets: 2,
  web: 2,
  leftOut: 5,
}

/** A promise the test settles when it likes. */
function later<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

let kept: Source[]
let refuse: string | undefined
let picked: Source | null
let going: { done: number; total: number } | null
let tooOld: boolean
let ended: { read: number; failed: number; stopped: boolean }
let arrived: { done: number; total: number | null; window: boolean } | null
/** Holds what is being read until the test lets it go, with what it found or why not. */
let held: ReturnType<typeof later<Source>> | undefined
const WINDOW = 'Save State is reading a source. If this asks you something, answer here.'

const app = vi.fn(async (command: string, args?: Record<string, unknown>) => {
  if (refuse && command !== 'download_sources') throw refuse
  if (command === 'download_sources') return kept
  if (command === 'downloads_now') return []
  if (command === 'real_debrid_account') return { state: 'out' }
  if (command === 'reading_source' || command === 'stop_reading_source') {
    if (tooOld) throw 'not allowed'
    return command === 'reading_source' ? arrived : undefined
  }
  if (held && (command === 'add_source' || command === 'read_source_again')) return held.promise
  if (command === 'add_source') return { ...SOURCE, url: args?.url }
  if (command === 'read_source_again') return { ...SOURCE, items: 4 }
  if (command === 'reading_all_sources') {
    if (tooOld) throw 'not allowed'
    return going
  }
  if (command === 'read_all_sources') return ended
  if (command === 'add_source_file') return picked
  return undefined
})

beforeEach(() => {
  kept = []
  refuse = undefined
  picked = null
  going = null
  tooOld = false
  arrived = null
  held = undefined
  ended = { read: 1, failed: 0, stopped: false }
  app.mockClear()
  setBridgeForTests(app)
})

afterEach(() => {
  setBridgeForTests(undefined)
})

const field = () => screen.getByLabelText('Source address')

describe('download sources', () => {
  it('says there are none, and warns beside the field', async () => {
    renderWithIntl(<DownloadSources />)
    expect(await screen.findByText('No sources yet.')).toBeInTheDocument()
    expect(field()).toHaveAccessibleDescription(/can’t check where its links lead/)
    expect(screen.getByRole('button', { name: 'Add source' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
  })

  it('adds what was pasted, says nothing was downloaded, and clears the field', async () => {
    const user = userEvent.setup()
    renderWithIntl(<DownloadSources />)
    await screen.findByText('No sources yet.')
    await user.type(field(), SOURCE.url)
    await user.click(screen.getByRole('button', { name: 'Add source' }))

    expect(await screen.findByRole('heading', { name: 'Made-up source' })).toBeInTheDocument()
    expect(app).toHaveBeenCalledWith('add_source', { url: SOURCE.url, ask: WINDOW })
    expect(screen.getByRole('status')).toHaveTextContent(/3 downloads.*Nothing was downloaded/)
    expect(field()).toHaveValue('')
    expect(screen.queryByText('No sources yet.')).not.toBeInTheDocument()
  })

  it.each([
    ['invalid', /https address/],
    ['duplicate', /already here/],
    ['unreachable', /couldn’t connect/],
    ['name', /couldn’t find that address/],
    ['secure', /secure connection/],
    ['slow', /too long to answer/],
    ['refused', /answered without the file/],
    ['closed', /window closed/],
    ['large', /too large/],
    ['unsupported', /no source/],
    ['failed', /couldn’t keep/],
    ['something the app never says', /couldn’t keep/],
  ])('says why when it refuses: %s, keeping the address', async (refusal, words) => {
    const user = userEvent.setup()
    renderWithIntl(<DownloadSources />)
    await screen.findByText('No sources yet.')
    refuse = refusal
    await user.type(field(), SOURCE.url)
    await user.click(screen.getByRole('button', { name: 'Add source' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(words)
    expect(field()).toHaveValue(SOURCE.url)
    expect(field()).toBeInvalid()
    await user.type(field(), 'x')
    expect(field()).toBeValid()
  })

  it('shows what a source has, and what was left out', async () => {
    kept = [SOURCE]
    renderWithIntl(<DownloadSources />)
    const card = (await screen.findByRole('heading', { name: 'Made-up source' })).closest(
      'article',
    )!
    expect(within(card).getByText(SOURCE.url)).toBeInTheDocument()
    expect(within(card).getByText('3 downloads')).toBeInTheDocument()
    expect(within(card).getByText('2 by magnet link, 2 by web link')).toBeInTheDocument()
    expect(within(card).getByText(/5 left out/)).toBeInTheDocument()
  })

  it('reads a source again, and keeps it when that fails', async () => {
    kept = [SOURCE]
    const user = userEvent.setup()
    renderWithIntl(<DownloadSources />)
    await user.click(await screen.findByRole('button', { name: 'Read again' }))
    expect(await screen.findByText('4 downloads')).toBeInTheDocument()
    expect(app).toHaveBeenCalledWith('read_source_again', { id: 'one', ask: WINDOW })

    refuse = 'unreachable'
    await user.click(screen.getByRole('button', { name: 'Read again' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn’t connect/)
    expect(screen.getByText('4 downloads')).toBeInTheDocument()
    // That was about a source, not about the address in the field.
    expect(field()).toBeValid()
  })

  it('says on the card that a reading by itself failed, and that the list stays', async () => {
    kept = [{ ...SOURCE, trouble: 'slow' }]
    renderWithIntl(<DownloadSources />)
    expect(
      await screen.findByText(/The last reading failed, and the list it has stays\. .*too long/),
    ).toBeInTheDocument()
  })

  it('reads them all when asked, saying what it will open', async () => {
    kept = [SOURCE]
    const user = userEvent.setup()
    renderWithIntl(<DownloadSources />)
    expect(await screen.findByText(/open in a window, one at a time/)).toBeInTheDocument()
    expect(app).not.toHaveBeenCalledWith('read_all_sources', expect.anything())
    await user.click(screen.getByRole('button', { name: 'Read all' }))
    expect(app).toHaveBeenCalledWith('read_all_sources', { ask: WINDOW })
    expect(await screen.findByRole('status')).toHaveTextContent('Read 1.')
  })

  it.each([
    [{ read: 3, failed: 2, stopped: false }, 'Read 3. 2 failed: their cards say why.'],
    [{ read: 1, failed: 1, stopped: false }, 'Read 1. 1 failed: its card says why.'],
    [{ read: 0, failed: 0, stopped: true }, 'None read. You stopped, so the rest stay'],
    [{ read: 2, failed: 0, stopped: true }, 'Read 2. You stopped, so the rest stay'],
  ])('says how it ended: %o', async (how, words) => {
    kept = [SOURCE]
    ended = how
    const user = userEvent.setup()
    renderWithIntl(<DownloadSources />)
    await user.click(await screen.findByRole('button', { name: 'Read all' }))
    expect(await screen.findByRole('status')).toHaveTextContent(words)
  })

  it('shows one going when the page opens, and offers nothing else meanwhile', async () => {
    kept = [SOURCE]
    going = { done: 2, total: 12 }
    renderWithIntl(<DownloadSources />)
    const button = await screen.findByRole('button', { name: 'Reading 3 of 12…' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('button', { name: 'Read again' })).toBeDisabled()
    going = null
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(await screen.findByText(/^Stopped\. The rest stay/)).toBeInTheDocument()
    expect(app).toHaveBeenCalledWith('stop_reading_source', {})
  })

  describe('with an address that is slow', () => {
    const startAdding = async () => {
      held = later()
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      renderWithIntl(<DownloadSources />)
      await screen.findByRole('button', { name: 'From a saved file' })
      await user.type(field(), SOURCE.url)
      await user.click(screen.getByRole('button', { name: 'Add source' }))
      return user
    }
    const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
    })
    afterEach(() => {
      vi.useRealTimers()
    })

    it('says after a while that it goes on, and how much is here', async () => {
      await startAdding()
      expect(screen.queryByText(/Still reading/)).not.toBeInTheDocument()
      expect(screen.getByRole('status')).toHaveTextContent('Reading…')
      await pass(5100)
      expect(screen.getByRole('status')).toHaveTextContent('Still reading. Some addresses')

      arrived = { done: 470_710, total: null, window: false }
      await pass(1100)
      expect(screen.getByText(/still sending its list: 460 kB so far/)).toBeInTheDocument()
      arrived = { done: 1_048_576, total: 3_779_412, window: false }
      await pass(1100)
      expect(screen.getByText(/list: 1 MB of 3\.6 MB so far/)).toBeInTheDocument()
      // Read out once, and not at each number.
      expect(screen.getByRole('status')).toHaveTextContent('Still reading. Some addresses')

      held?.resolve(SOURCE)
      expect(await screen.findByRole('heading', { name: SOURCE.name })).toBeInTheDocument()
      expect(screen.getByRole('status')).toHaveTextContent(/^Added Made-up source/)
    })

    it('gives the page back at once on Cancel, keeping the address', async () => {
      const user = await startAdding()
      await user.click(screen.getByRole('button', { name: 'Cancel' }))
      expect(app).toHaveBeenCalledWith('stop_reading_source', {})
      expect(await screen.findByText('Stopped. Nothing was added.')).toBeInTheDocument()
      expect(field()).toHaveValue(SOURCE.url)
      expect(field()).toHaveFocus()
      expect(screen.getByRole('button', { name: 'Add source' })).toBeEnabled()

      // The app's own word that it stopped comes after, and says nothing new.
      held?.reject('closed')
      await pass(100)
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('says an app that can’t stop may still finish, and shows it when it does', async () => {
      tooOld = true
      const user = await startAdding()
      await pass(6000)
      expect(screen.getByRole('status')).toHaveTextContent('Still reading. Some addresses')
      await user.click(screen.getByRole('button', { name: 'Cancel' }))
      expect(await screen.findByText(/may still finish by itself/)).toBeInTheDocument()

      kept = [SOURCE]
      held?.resolve(SOURCE)
      expect(await screen.findByRole('heading', { name: SOURCE.name })).toBeInTheDocument()
      expect(screen.getByRole('status')).toHaveTextContent(/^Added Made-up source/)
      expect(field()).toHaveValue('')
    })

    it('says why, when an app that can’t stop fails after all', async () => {
      tooOld = true
      const user = await startAdding()
      await user.click(screen.getByRole('button', { name: 'Cancel' }))
      await screen.findByText(/may still finish by itself/)
      held?.reject('refused')
      expect(await screen.findByRole('alert')).toHaveTextContent(/answered without the file/)
      expect(screen.queryByText(/may still finish/)).not.toBeInTheDocument()
      expect(field()).toBeInvalid()
    })

    it('ends the wait for an address asked for twice, when the first one arrives', async () => {
      tooOld = true
      const user = await startAdding()
      const first = held
      await user.click(screen.getByRole('button', { name: 'Cancel' }))
      await pass(600)
      held = later()
      await user.click(screen.getByRole('button', { name: 'Add source' }))
      kept = [SOURCE]
      first?.resolve(SOURCE)
      expect(await screen.findByRole('heading', { name: SOURCE.name })).toBeInTheDocument()
      expect(screen.getByRole('status')).toHaveTextContent(/^Added Made-up source/)
      expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument()

      held.reject('duplicate')
      await pass(100)
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(field()).toBeValid()
    })

    it('takes a second press on Cancel for the same one, and not for what is there next', async () => {
      const user = await startAdding()
      await user.dblClick(screen.getByRole('button', { name: 'Cancel' }))
      await user.click(screen.getByRole('button', { name: 'From a saved file' }))
      await user.type(field(), '{Enter}')
      expect(app).not.toHaveBeenCalledWith('add_source_file', expect.anything())
      expect(app.mock.calls.filter(([command]) => command === 'add_source')).toHaveLength(1)
      await pass(600)
      await user.click(screen.getByRole('button', { name: 'From a saved file' }))
      expect(app).toHaveBeenCalledWith('add_source_file', expect.anything())
    })

    it('takes a press right after Cancel for what it is on, anywhere but where Cancel stood', async () => {
      const user = await startAdding()
      const cancel = screen.getByRole('button', { name: 'Cancel' })
      vi.spyOn(cancel, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 100, 80, 40))
      await user.click(cancel)
      const file = screen.getByRole('button', { name: 'From a saved file' })
      await user.pointer({
        keys: '[MouseLeft]',
        target: file,
        coords: { clientX: 120, clientY: 110 },
      })
      expect(app).not.toHaveBeenCalledWith('add_source_file', expect.anything())
      await user.pointer({
        keys: '[MouseLeft]',
        target: file,
        coords: { clientX: 300, clientY: 110 },
      })
      expect(app).toHaveBeenCalledWith('add_source_file', expect.anything())
    })

    it('says where the answer is awaited, when a window has it', async () => {
      arrived = { done: 0, total: null, window: true }
      await startAdding()
      await pass(5100)
      expect(screen.getByRole('status')).toHaveTextContent(/A window is open for this address/)
    })

    it('says it of a Read all too, and never how much of one source is here', async () => {
      kept = [SOURCE]
      going = { done: 0, total: 1 }
      arrived = { done: 470_710, total: null, window: false }
      renderWithIntl(<DownloadSources />)
      await screen.findByRole('button', { name: 'Reading 1 of 1…' })
      await pass(6100)
      expect(screen.getByRole('status')).toHaveTextContent(/^Still reading/)
      expect(screen.queryByText(/so far/)).not.toBeInTheDocument()
      arrived = { done: 0, total: null, window: true }
      await pass(1100)
      expect(screen.getByRole('status')).toHaveTextContent(/A window is open/)
    })

    it('stops reading one again, whose card is as it was', async () => {
      kept = [SOURCE]
      held = later()
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      renderWithIntl(<DownloadSources />)
      await user.click(await screen.findByRole('button', { name: 'Read again' }))
      await pass(5100)
      const card = screen.getByRole('heading', { name: SOURCE.name }).closest('article')!
      expect(within(card).getByText(/Still reading/)).toBeInTheDocument()
      await user.click(within(card).getByRole('button', { name: 'Cancel' }))
      expect(within(card).getByRole('button', { name: 'Read again' })).toHaveFocus()
      expect(within(card).getByRole('button', { name: 'Remove' })).toBeEnabled()
      expect(within(card).queryByText(/Still reading/)).not.toBeInTheDocument()
    })
  })

  it('has no Cancel for Windows’ picker, which has its own', async () => {
    const user = userEvent.setup()
    renderWithIntl(<DownloadSources />)
    const button = await screen.findByRole('button', { name: 'From a saved file' })
    const open = later<null>()
    app.mockReturnValueOnce(open.promise as never)
    await user.click(button)
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument()
    open.resolve(null)
    await waitFor(() => expect(button).toBeEnabled())
  })

  it('doesn’t offer it on an app too old to do it', async () => {
    kept = [SOURCE]
    tooOld = true
    renderWithIntl(<DownloadSources />)
    await screen.findByRole('button', { name: 'Read again' })
    expect(screen.queryByRole('button', { name: 'Read all' })).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('doesn’t offer it when every source is a saved file', async () => {
    kept = [{ ...SOURCE, url: 'file:a.json', file: 'a.json' }]
    renderWithIntl(<DownloadSources />)
    await screen.findByRole('button', { name: 'Choose the file again' })
    expect(screen.queryByRole('button', { name: 'Read all' })).not.toBeInTheDocument()
  })

  const FROM_FILE: Source = { ...SOURCE, url: 'file:saved.json', file: 'saved.json' }
  const ASKED = { ask: 'A source you saved', files: 'Sources (JSON or text)' }

  it('adds a source from a saved file, through Windows’ picker, with no address', async () => {
    picked = FROM_FILE
    const user = userEvent.setup()
    renderWithIntl(<DownloadSources />)
    await user.click(await screen.findByRole('button', { name: 'From a saved file' }))
    expect(app).toHaveBeenCalledWith('add_source_file', { ...ASKED, replacing: null })
    const card = (await screen.findByRole('heading', { name: SOURCE.name })).closest('article')!
    expect(within(card).getByText('From a file: saved.json')).toBeInTheDocument()
    expect(within(card).queryByText('file:saved.json')).not.toBeInTheDocument()
  })

  it('changes nothing when the picker is closed', async () => {
    const user = userEvent.setup()
    renderWithIntl(<DownloadSources />)
    await user.click(await screen.findByRole('button', { name: 'From a saved file' }))
    expect(screen.getByText('No sources yet.')).toBeInTheDocument()
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says a file that isn’t a source is the file’s fault, not an address’s', async () => {
    const user = userEvent.setup()
    renderWithIntl(<DownloadSources />)
    const button = await screen.findByRole('button', { name: 'From a saved file' })
    refuse = 'unsupported'
    await user.click(button)
    expect(await screen.findByRole('alert')).toHaveTextContent(/That file isn’t a source/)
  })

  it('reads one from a file again by choosing the file, not by an address', async () => {
    kept = [FROM_FILE]
    picked = { ...FROM_FILE, items: 9 }
    const user = userEvent.setup()
    renderWithIntl(<DownloadSources />)
    await user.click(await screen.findByRole('button', { name: 'Choose the file again' }))
    expect(app).toHaveBeenCalledWith('add_source_file', { ...ASKED, replacing: 'one' })
    expect(app).not.toHaveBeenCalledWith('read_source_again', expect.anything())
    expect(await screen.findByText('9 downloads')).toBeInTheDocument()
  })

  it('asks before removing, and removes only on yes', async () => {
    kept = [SOURCE]
    const user = userEvent.setup()
    renderWithIntl(<DownloadSources />)
    await user.click(await screen.findByRole('button', { name: 'Remove' }))
    await user.click(await screen.findByRole('button', { name: 'Keep it' }))
    expect(app).not.toHaveBeenCalledWith('remove_source', { id: 'one' })

    await user.click(screen.getByRole('button', { name: 'Remove' }))
    await user.click(await screen.findByRole('button', { name: 'Remove source' }))
    await waitFor(() => expect(screen.getByText('No sources yet.')).toBeInTheDocument())
    expect(app).toHaveBeenCalledWith('remove_source', { id: 'one' })
  })

  it('says so when the app cannot be asked', async () => {
    app.mockRejectedValueOnce('failed')
    renderWithIntl(<DownloadSources />)
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn’t keep/)
  })

  it('never draws a link from a source as one to follow', async () => {
    kept = [SOURCE]
    renderWithIntl(<DownloadSources />)
    await screen.findByRole('heading', { name: 'Made-up source' })
    expect(screen.queryByRole('link', { name: SOURCE.url })).not.toBeInTheDocument()
  })
})

describe('outside the app', () => {
  it('leaves its words out of what the layout hands every visitor', () => {
    expect(en).not.toHaveProperty('DownloadSources')
    expect(ptBR).not.toHaveProperty('DownloadSources')
  })

  it('says whose page it is, and shows nothing of the app’s', () => {
    setBridgeForTests(null)
    const { container } = renderWithIntl(<AppOnly page="download-sources" />)
    expect(
      screen.getByRole('heading', { name: 'Part of Save State for Windows' }),
    ).toBeInTheDocument()
    // Alive in a browser, nothing holds the app's place: a page is done when its ghosts are gone.
    expect(container.querySelector('.ghost')).toBeNull()
    expect(screen.getByRole('link', { name: 'All settings' })).toHaveAttribute(
      'href',
      '/en/settings',
    )
    expect(screen.queryByRole('heading', { name: 'Your sources' })).not.toBeInTheDocument()
  })

  it('in the app, brings its own words, in the page’s language', async () => {
    const { container } = renderWithIntl(<AppOnly page="download-sources" />, 'pt-BR')
    await screen.findByRole('heading', { level: 1, name: 'Fontes de download' })
    expect(screen.getByRole('heading', { name: 'Suas fontes' })).toBeInTheDocument()
    expect(screen.getByText('Este aparelho')).toBeInTheDocument()
    expect(container.querySelector('[data-device]')).not.toBeNull()
  })
})
