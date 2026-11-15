/**
 * Sprint 11 Phase 3: a statement PDF over the server's line cap comes back as
 * a 422 STATEMENT_TOO_LONG. The download rejects with a typed error carrying
 * the counts, and skips the generic toast so the statement bar can explain it
 * in place.
 *
 * The transport is mocked at `@edforge/api-client`, as in the other PDF
 * download specs: axios's blob response type does not run under jsdom + MSW.
 * The error arrives as axios delivers it on a blob request, a JSON body inside
 * a Blob.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ReactNode } from 'react'
import { renderHook, waitFor, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }))
vi.mock('sonner', () => ({ toast }))
vi.mock('@edforge/api-client', () => ({ apiGet: vi.fn(), api: { get: vi.fn() } }))

import { api } from '@edforge/api-client'
import { useDownloadStatementPdf } from '../hooks/usePayments'
import { downloadStatementPdf, StatementTooLongError } from '../services/invoices.service'

const mockGet = vi.mocked(api.get)

const TOO_LONG = {
  statusCode: 422,
  errorCode: 'UNPROCESSABLE_ENTITY',
  code: 'STATEMENT_TOO_LONG',
  message: 'This statement has 1240 lines; a PDF can hold at most 1000. Choose a shorter period.',
  lineCount: 1240,
  maxLines: 1000,
}

const rejectWith = (status: number, body: object) =>
  mockGet.mockRejectedValueOnce({ response: { status, data: new Blob([JSON.stringify(body)]) } })

function wrapper() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe('statement PDF over the line cap', () => {
  beforeEach(() => {
    mockGet.mockReset()
    toast.error.mockReset()
  })

  it('rejects with StatementTooLongError carrying the line count and the cap', async () => {
    rejectWith(422, TOO_LONG)

    const error = await downloadStatementPdf('s-1', 'acc-1', { from: '2020-01-01', to: '2026-11-15' }).catch((e) => e)

    expect(error).toBeInstanceOf(StatementTooLongError)
    expect(error).toMatchObject({ lineCount: 1240, maxLines: 1000, message: TOO_LONG.message })
  })

  it('keeps other failures as plain errors with the server message', async () => {
    rejectWith(500, { statusCode: 500, message: 'PDF rendering failed' })

    const error = await downloadStatementPdf('s-1', 'acc-1').catch((e) => e)

    expect(error).not.toBeInstanceOf(StatementTooLongError)
    expect(error.message).toBe('PDF rendering failed')
  })

  it('does not raise the generic download-failed toast for a statement that is too long', async () => {
    rejectWith(422, TOO_LONG)
    const { result } = renderHook(() => useDownloadStatementPdf(), { wrapper: wrapper() })

    await act(() => result.current.mutateAsync({ schoolId: 's-1', accountId: 'acc-1', from: '2020-01-01', to: '2026-11-15' }).catch(() => undefined))

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error).toBeInstanceOf(StatementTooLongError)
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('still toasts any other statement download failure', async () => {
    rejectWith(500, { statusCode: 500, message: 'PDF rendering failed' })
    const { result } = renderHook(() => useDownloadStatementPdf(), { wrapper: wrapper() })

    await act(() => result.current.mutateAsync({ schoolId: 's-1', accountId: 'acc-1' }).catch(() => undefined))

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(toast.error).toHaveBeenCalledTimes(1)
  })
})
