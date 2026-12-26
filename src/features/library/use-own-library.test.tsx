import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { emptyLibrary } from '@/domain/library/library'
import { encodeLibrary } from '@/domain/library/snapshot'

import type { LibraryFiles } from './shelf-address'
import { useLibrary } from './use-library'

afterEach(() => vi.restoreAllMocks())

/**
 * A public shelf's own account reads its own file, with the games only it sees (spec 11.1). The
 * page may have asked for the public one first, before the browser knew whose shelf it is.
 */
it('reads the account’s own file once the shelf turns out to be its own, at the same version', async () => {
  const fetched = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async () => Response.json(encodeLibrary(emptyLibrary(3))))
  const { result, rerender } = renderHook(
    ({ files }: { files: LibraryFiles }) => useLibrary(files, 3),
    { initialProps: { files: { kind: 'public', key: 'late' } as LibraryFiles } },
  )
  await waitFor(() => expect(result.current.status).toBe('ready'))
  rerender({ files: { kind: 'mine' } })
  await waitFor(() => expect(fetched).toHaveBeenCalledTimes(2))
  expect(String(fetched.mock.calls[1]?.[0])).toBe('/api/v1/me/library')
  // The shelf keeps what it has until its own file is here, never its ghosts again.
  expect(result.current.status).toBe('ready')
})
