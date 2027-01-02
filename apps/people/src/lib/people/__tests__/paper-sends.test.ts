/** A paper on its way in: what it replaces comes off the file only once the new one has passed the check. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { QueryClient } from '@tanstack/react-query'

const api = vi.hoisted(() => ({ sendSchoolDocument: vi.fn(), readSchoolDocuments: vi.fn(), removeSchoolDocument: vi.fn() }))
vi.mock('@edforge/api-client/hooks', async (orig) => ({ ...(await orig<object>()), ...api }))

import { finishRenewals, forgetSends, sendAgain, sendPaper, stopSending, usePaperSends } from '../paper-sends'

const client = new QueryClient()
const paper = () => ({ schoolId: 's1', staffId: 'p1', file: new File(['x'], 'license.pdf', { type: 'application/pdf' }), details: { documentType: 'licence' as const, expiresOn: '2032-02-23' }, replaces: ['old'] })
const online = (on: boolean) => Object.defineProperty(navigator, 'onLine', { configurable: true, value: on })
const list = (status: string) => ({ items: [{ documentId: 'new', status }, { documentId: 'old', status: 'ready' }] })
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const open = () => renderHook(() => usePaperSends('s1', 'p1')).result

beforeEach(() => {
  vi.useFakeTimers()
  Object.values(api).forEach((f) => f.mockReset())
  api.sendSchoolDocument.mockResolvedValue({ documentId: 'new' })
  api.removeSchoolDocument.mockResolvedValue(undefined)
})
afterEach(() => {
  act(forgetSends)
  localStorage.clear()
  online(true)
  vi.useRealTimers()
})

it('takes the old paper off only after the new one passes', async () => {
  api.readSchoolDocuments.mockResolvedValue(list('scanning'))
  const sends = open()
  act(() => sendPaper(paper(), client))
  await pass(0)
  expect(sends.current[0]?.step).toBe('checking')
  expect(api.removeSchoolDocument).not.toHaveBeenCalled()
  api.readSchoolDocuments.mockResolvedValue(list('ready'))
  await pass(4_000)
  expect(api.removeSchoolDocument).toHaveBeenCalledExactlyOnceWith('s1', { staffId: 'p1' }, 'old')
  expect(sends.current).toEqual([])
})

it('leaves the old paper when the new one fails the check', async () => {
  api.readSchoolDocuments.mockResolvedValue(list('quarantined'))
  const sends = open()
  act(() => sendPaper(paper(), client))
  await pass(0)
  expect(api.removeSchoolDocument).not.toHaveBeenCalled()
  expect(sends.current).toEqual([])
})

it('says it is slow after a minute', async () => {
  api.readSchoolDocuments.mockResolvedValue(list('scanning'))
  const sends = open()
  act(() => sendPaper(paper(), client))
  await pass(66_000)
  expect(sends.current[0]?.step).toBe('slow')
})

it('waits for the connection, then goes by itself', async () => {
  api.readSchoolDocuments.mockResolvedValue(list('scanning'))
  online(false)
  const sends = open()
  act(() => sendPaper(paper(), client))
  await pass(0)
  expect(sends.current[0]?.step).toBe('waiting')
  expect(api.sendSchoolDocument).not.toHaveBeenCalled()
  online(true)
  act(() => void dispatchEvent(new Event('online')))
  await pass(0)
  expect(sends.current[0]?.step).toBe('checking')
})

it('says when it did not go, and sends the same file again when asked', async () => {
  api.sendSchoolDocument.mockRejectedValueOnce(new Error('lost'))
  api.readSchoolDocuments.mockResolvedValue(list('scanning'))
  const sends = open()
  act(() => sendPaper(paper(), client))
  await pass(0)
  expect(sends.current[0]?.step).toBe('failed')
  act(() => sendAgain(sends.current[0]!.id, client))
  await pass(0)
  expect(sends.current[0]?.step).toBe('checking')
  expect(api.sendSchoolDocument).toHaveBeenCalledTimes(2)
})

it('stops a send, and keeps nothing of it', async () => {
  let signal: AbortSignal | undefined
  api.sendSchoolDocument.mockImplementation((_s, _o, _f, options: { signal: AbortSignal }) => {
    signal = options.signal
    return new Promise((_, reject) => signal!.addEventListener('abort', () => reject(new Error('stopped'))))
  })
  const sends = open()
  act(() => sendPaper(paper(), client))
  await pass(0)
  act(() => stopSending(sends.current[0]!.id))
  await pass(0)
  expect(signal?.aborted).toBe(true)
  expect(sends.current).toEqual([])
  expect(api.removeSchoolDocument).not.toHaveBeenCalled()
})

it('tries again when the old paper would not go, and remembers it when it still stays', async () => {
  api.readSchoolDocuments.mockResolvedValue(list('ready'))
  api.removeSchoolDocument.mockRejectedValue(new Error('down'))
  const sends = open()
  act(() => sendPaper(paper(), client))
  await pass(0)
  await pass(8_000)
  expect(api.removeSchoolDocument).toHaveBeenCalledTimes(3)
  expect(sends.current).toEqual([])

  // The next opening finds both on file: it says so while the old one stays, and is done once it went.
  expect(await finishRenewals('s1', 'p1', list('ready').items, client)).toBe(false)
  api.removeSchoolDocument.mockResolvedValue(undefined)
  expect(await finishRenewals('s1', 'p1', list('ready').items, client)).toBe(true)
  api.removeSchoolDocument.mockClear()
  await finishRenewals('s1', 'p1', list('ready').items, client)
  expect(api.removeSchoolDocument).not.toHaveBeenCalled()
})

it('takes off the old paper later when EdForge was closed during the check', async () => {
  api.readSchoolDocuments.mockResolvedValue(list('scanning'))
  open()
  act(() => sendPaper(paper(), client))
  await pass(0)
  act(forgetSends)
  await finishRenewals('s1', 'p1', list('scanning').items, client)
  expect(api.removeSchoolDocument).not.toHaveBeenCalled()
  await finishRenewals('s1', 'p1', list('ready').items, client)
  expect(api.removeSchoolDocument).toHaveBeenCalledExactlyOnceWith('s1', { staffId: 'p1' }, 'old')
})

it('leaves the old paper when the new one failed its check after EdForge was closed', async () => {
  api.readSchoolDocuments.mockResolvedValue(list('scanning'))
  open()
  act(() => sendPaper(paper(), client))
  await pass(0)
  act(forgetSends)
  await finishRenewals('s1', 'p1', list('quarantined').items, client)
  await finishRenewals('s1', 'p1', list('ready').items, client)
  expect(api.removeSchoolDocument).not.toHaveBeenCalled()
})

it('keeps nothing of a paper stopped just as it arrived', async () => {
  let arrive: (d: { documentId: string }) => void = () => undefined
  api.sendSchoolDocument.mockImplementation(() => new Promise((resolve) => (arrive = resolve)))
  const sends = open()
  act(() => sendPaper(paper(), client))
  await pass(0)
  act(() => stopSending(sends.current[0]!.id))
  arrive({ documentId: 'new' })
  await pass(0)
  expect(api.removeSchoolDocument).toHaveBeenCalledExactlyOnceWith('s1', { staffId: 'p1' }, 'new')
})
