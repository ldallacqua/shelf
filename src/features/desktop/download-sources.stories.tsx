import type { Meta, StoryObj } from '@storybook/nextjs-vite'

import { DownloadSourcesView } from './download-sources'
import { AppPageGhost } from '@/features/settings/app-only'
import type { Source } from './sources'

/**
 * Download sources in Settings, in Shelf for Windows alone (ADR 007, spec 7.10). The cards
 * follow Platforms', on the same page. The warning stands beside the field because that is where the
 * choice is made, and says what a source can do and what to do about it.
 */

const HOUR = 3_600_000
const source = (over: Partial<Source> = {}): Source => ({
  id: 'one',
  name: 'Made-up source',
  url: 'https://files.example.invalid/source.json',
  file: null,
  trouble: null,
  addedAt: Date.now() - 48 * HOUR,
  readAt: Date.now() - 3 * HOUR,
  items: 1240,
  magnets: 1180,
  web: 310,
  leftOut: 0,
  ...over,
})

const meta = {
  title: 'Features/Desktop/DownloadSources',
  component: DownloadSourcesView,
  decorators: [
    (Story) => (
      <div className="max-w-5xl p-6">
        <Story />
      </div>
    ),
  ],
  args: {
    list: [],
    address: '',
    onAddress: () => undefined,
    onAdd: () => undefined,
    onAddFile: () => undefined,
    onReadAgain: () => undefined,
    onRemove: () => undefined,
  },
} satisfies Meta<typeof DownloadSourcesView>

export default meta
type Story = StoryObj<typeof meta>

export const NoneYet: Story = {}

/** Saved by hand, for an address that doesn't answer the app: reading it again means choosing it again. */
export const FromASavedFile: Story = {
  args: { list: [source({ url: 'file:made-up.json', file: 'made-up.json' })] },
}

/** Read by itself once a day. A failure keeps the list, and the card says so until one works. */
export const LastReadingFailed: Story = {
  args: { list: [source({ trouble: 'slow' })] },
}

/** It answered, and not with the file. */
export const AnAddressThatRefuses: Story = {
  args: {
    address: 'https://files.example.invalid/source.json',
    invalid: true,
    said: {
      tone: 'trouble',
      text: 'That address answered without the file. Check it and try again.',
    },
  },
}

/** One click for all of them. What says why it opens windows stands under it, since that is the surprise. */
export const ReadAll: Story = {
  args: {
    canReadAll: true,
    list: [source(), source({ id: 'two', name: 'Another made-up source' })],
  },
}

export const ReadingAllOfThem: Story = {
  args: { ...ReadAll.args, readingAll: { done: 2, total: 12 } },
}

/** Read by itself once a day, it can't open a window, so the card says what will. */
export const OnlyAnswersABrowser: Story = {
  args: { canReadAll: true, list: [source({ trouble: 'browser' })] },
}

export const WithSources: Story = {
  args: {
    list: [
      source(),
      source({
        id: 'two',
        name: 'A source with a very long name that someone wrote by hand, and did not shorten at all',
        url: 'https://files.example.invalid/a/very/long/path/that/goes/on/for/a/while/and/then/some/more/source.json',
        items: 2,
        magnets: 0,
        web: 2,
        leftOut: 14,
      }),
    ],
  },
}

/** A file that has a name and a list, and nothing in it Shelf can use. */
export const NothingUsable: Story = {
  args: { list: [source({ items: 0, magnets: 0, web: 0, leftOut: 37 })] },
}

export const Adding: Story = {
  args: { address: 'https://files.example.invalid/source.json', adding: true },
}

/** Past five seconds the page says the reading goes on, first without a size: an app of before has none. */
export const StillReading: Story = {
  args: { ...Adding.args, list: [source()], slow: {} },
}

export const SlowWithASize: Story = {
  args: {
    ...Adding.args,
    list: [source()],
    slow: { arrived: { done: 470_710, total: null, window: false } },
  },
}

export const SlowOfASize: Story = {
  args: {
    ...Adding.args,
    list: [source()],
    slow: { arrived: { done: 470_710, total: 3_779_412, window: false } },
  },
}

/** Its address only answers a browser, and the window it opened may be waiting for the person. */
export const AWindowIsOpen: Story = {
  args: {
    ...Adding.args,
    list: [source()],
    slow: { arrived: { done: 0, total: null, window: true } },
  },
}

/** An app that can't stop a reading may still finish it, and the page says so. */
export const StoppedWaiting: Story = {
  args: {
    address: 'https://files.example.invalid/source.json',
    list: [source()],
    said: {
      tone: 'done',
      text: 'You stopped waiting. Save State may still finish by itself, and this page shows it if it does.',
    },
  },
}

export const ReadingOneAgainSlowly: Story = {
  args: {
    list: [source(), source({ id: 'two', name: 'Another made-up source' })],
    reading: 'one',
    slow: { arrived: { done: 470_710, total: 3_779_412, window: false } },
  },
}

export const ReadingAllSlowly: Story = {
  args: { ...ReadingAllOfThem.args, canStopAll: true, slow: {} },
}

export const Added: Story = {
  args: {
    list: [source()],
    said: {
      tone: 'done',
      text: 'Added Made-up source, with 1,240 downloads. Nothing was downloaded.',
    },
  },
}

/** The address stays in the field, to be corrected, and the field says it is the one that's wrong. */
export const Refused: Story = {
  args: {
    address: 'https://files.example.invalid/page.html',
    invalid: true,
    said: {
      tone: 'trouble',
      text: 'That address has no source: a source is a JSON file with a name and a list of downloads.',
    },
  },
}

export const ReadingAgain: Story = { args: { list: [source()], reading: 'one' } }

export const AskingTheApp: Story = { args: { list: undefined } }

export const ItsCodeOnTheWay: Story = {
  render: () => <AppPageGhost page="download-sources" />,
}
