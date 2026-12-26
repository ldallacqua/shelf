import { describe, expect, it } from 'vitest'

import { appsOfGames, computerName, readCode, showCode } from './steam-scores'

describe('which game a Steam app is', () => {
  it('is the one a sync found owned, before the one that lists it', () => {
    const games = appsOfGames([
      { app: '10', entryId: 'listed', by: 'game' },
      { app: '10', entryId: 'owned', by: 'owned' },
      { app: '10', entryId: 'edition', by: 'version' },
    ])
    expect([...games]).toEqual([['10', 'owned']])
  })

  it('gives one game all of its apps', () => {
    const games = appsOfGames([
      { app: '10', entryId: 'one', by: 'owned' },
      { app: '20', entryId: 'one', by: 'version' },
    ])
    expect([...games]).toEqual([
      ['10', 'one'],
      ['20', 'one'],
    ])
  })

  it('is nobody’s when two games claim it alike', () => {
    expect(
      appsOfGames([
        { app: '10', entryId: 'one', by: 'version' },
        { app: '10', entryId: 'two', by: 'version' },
      ]).size,
    ).toBe(0)
  })

  it('is still its game’s when claimed twice by it', () => {
    const twice = { app: '10', entryId: 'one', by: 'owned' } as const
    expect([...appsOfGames([twice, twice])]).toEqual([['10', 'one']])
  })

  it('leaves out what is not an app id', () => {
    expect(appsOfGames([{ app: 'sub/99', entryId: 'one', by: 'game' }]).size).toBe(0)
  })
})

describe('a code', () => {
  it('is read however it was typed', () => {
    for (const typed of ['BCDF-GHJK', 'bcdfghjk', ' bcdf ghjk ']) {
      expect(readCode(typed)).toBe('BCDFGHJK')
    }
    expect(showCode('BCDFGHJK')).toBe('BCDF-GHJK')
  })

  it('is refused short, long, or with a letter no code has', () => {
    for (const typed of ['', 'BCDF-GHJ', 'BCDF-GHJKL', 'ABCD-FGHJ', 'BCDF-GHJ1']) {
      expect(readCode(typed)).toBeUndefined()
    }
  })
})

describe('a computer’s name', () => {
  it('loses what nobody sees, and is never empty', () => {
    expect(computerName(' SALA\u202E\u200B\n ')).toBe('SALA')
    expect(computerName('PC da Ação')).toBe('PC da Ação')
    expect(computerName('\u202E')).toBe('PC')
  })
})
