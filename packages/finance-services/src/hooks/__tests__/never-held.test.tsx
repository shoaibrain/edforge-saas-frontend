/** A money write is never held to send later: with no internet it fails at once. */
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, expect, afterEach, vi } from 'vitest'
import { renderHook, waitFor, cleanup, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useKindWrite } from '@edforge/api-client/hooks'

const hooks = join(dirname(fileURLToPath(import.meta.url)), '..')

afterEach(() => {
  cleanup()
  onlineManager.setOnline(true)
})

describe('finance writes with no internet', () => {
  it('fail now instead of waiting for the connection', async () => {
    onlineManager.setOnline(false)
    const write = vi.fn(() => Promise.reject(new Error('no connection')))
    const client = new QueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    const { result } = renderHook(() => useKindWrite(write, [], { neverHeld: true }), { wrapper })
    act(() => result.current.mutate(undefined))
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(write).toHaveBeenCalledTimes(1)
  })

  it('is asked for by every write in this package', () => {
    const missing = readdirSync(hooks)
      // A PDF export moves no money and tells nobody anything.
      .filter((file) => file.endsWith('.ts') && !/^useBulk\w+PdfExport/.test(file))
      .flatMap((file) => {
        const source = readFileSync(join(hooks, file), 'utf8')
        const writes = (source.match(/\buseMutation\b(<[^(]*>)?\(|\buseKindWrite\(/g) ?? []).length
        const kept = (source.match(/networkMode: 'always'|neverHeld: true/g) ?? []).length
        return kept < writes ? [`${file}: ${writes - kept}`] : []
      })
    expect(missing).toEqual([])
  })
})
