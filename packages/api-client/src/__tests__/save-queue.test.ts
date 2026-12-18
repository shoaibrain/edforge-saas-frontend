/**
 * The shared save queue (FS-12, edforge#1659, #1669): one mutationId per save
 * kept on every retry, backoff on network/5xx only, 4xx parked with Retry or
 * Discard, bulk answers reconciled row by row, everything wiped on sign-out and
 * on a switch of user, and kept per tenant + user.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  purgeForeignDrafts,
  purgeUserScopedStorage,
  saveQueueKey,
  sendUnsentDrafts,
  setStorageOwnerSource,
  type StorageOwner,
} from '@edforge/config/user-storage'
import { getWaitingSaveCounts, getWaitingSaves } from '@edforge/config/waiting-saves'
import {
  SENT_VISIBLE_MS,
  backoffDelay,
  discardSave,
  enqueueSave,
  queuedSaves,
  registerSaveHandler,
  resetSaveQueueForTests,
  retrySave,
  sectionAttendanceSaveHandler,
  SECTION_ATTENDANCE_KIND,
  type SectionAttendancePayload,
} from '../save-queue'

const ASHA: StorageOwner = { userId: 'u-asha', tenantId: 't-scoggins' }
const BEN: StorageOwner = { userId: 'u-ben', tenantId: 't-scoggins' }
let who: StorageOwner | null = ASHA

const KIND = 'StudentSectionAttendanceEvent'
const http = (status: number, code?: string) => ({ response: { status, data: { statusCode: status, code, message: code ?? 'refused' } } })
const networkError = () => new Error('Network Error')

function setOnline(online: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { value: online, configurable: true })
  window.dispatchEvent(new Event(online ? 'online' : 'offline'))
}

const settle = () => vi.advanceTimersByTimeAsync(0)

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  who = ASHA
  setStorageOwnerSource(() => who)
  Object.defineProperty(window.navigator, 'onLine', { value: true, configurable: true })
  resetSaveQueueForTests()
})

afterEach(() => {
  resetSaveQueueForTests()
  setStorageOwnerSource(() => null)
  vi.useRealTimers()
})

describe('mutationId and retries', () => {
  it('keeps one mutationId on every retry of a save that failed in passing', async () => {
    const send = vi.fn().mockRejectedValueOnce(networkError()).mockRejectedValueOnce(http(503)).mockResolvedValue({ ok: true })
    registerSaveHandler(KIND, { send })
    enqueueSave({ kind: KIND, payload: { a: 1 } })
    await settle()
    expect(send).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(3_000)
    expect(send).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(6_000)
    expect(send).toHaveBeenCalledTimes(3)
    const ids = send.mock.calls.map((c) => c[1])
    expect(new Set(ids).size).toBe(1)
    expect(ids[0]).toMatch(/^[0-9a-f-]{36}$/)
    expect(queuedSaves()).toEqual([])
  })

  it('keeps the mutationId across a reload', async () => {
    const failing = vi.fn().mockRejectedValue(networkError())
    registerSaveHandler(KIND, { send: failing })
    enqueueSave({ kind: KIND, payload: { a: 1 } })
    await settle()
    const first = failing.mock.calls[0][1]
    expect(JSON.parse(localStorage.getItem(saveQueueKey(ASHA)) ?? '{}').items[0].mutationId).toBe(first)

    resetSaveQueueForTests() // a reload: memory gone, storage kept
    const send = vi.fn().mockResolvedValue({ outcomes: [], replayed: true })
    registerSaveHandler(KIND, { send })
    await settle()
    expect(send).toHaveBeenCalledWith({ a: 1 }, first)
  })

  it('backs off 2 s, 4 s, 8 s … and stops growing at 5 minutes', () => {
    const mid = () => 0.5
    expect([1, 2, 3, 4].map((n) => backoffDelay(n, mid))).toEqual([2000, 4000, 8000, 16000])
    expect(backoffDelay(30, mid)).toBe(300_000)
  })

  it('a new deliberate save gets a new mutationId', async () => {
    const send = vi.fn().mockResolvedValue({})
    registerSaveHandler(KIND, { send })
    enqueueSave({ kind: KIND, payload: { a: 1 } })
    enqueueSave({ kind: KIND, payload: { a: 1 } })
    await settle()
    expect(send.mock.calls[0][1]).not.toBe(send.mock.calls[1][1])
  })
})

describe('4xx answers are parked', () => {
  it('parks a 4xx, never retries it on its own, and shows it as parked with the reason', async () => {
    const send = vi.fn().mockRejectedValue(http(422, 'SECTION_CLOSED'))
    registerSaveHandler(KIND, { send })
    const id = enqueueSave({ kind: KIND, payload: { a: 1 } })
    await settle()
    await vi.advanceTimersByTimeAsync(30 * 60_000)
    setOnline(true)
    await settle()
    expect(send).toHaveBeenCalledTimes(1)
    const save = getWaitingSaves().find((s) => s.id === id)
    expect(save?.status).toBe('parked')
    expect(save?.reason).toMatchObject({ status: 422, code: 'SECTION_CLOSED' })
    expect(getWaitingSaveCounts()).toEqual({ waiting: 0, parked: 1, total: 1 })
  })

  it('parks IDEMPOTENCY_CONFLICT instead of retrying it forever', async () => {
    const send = vi.fn().mockRejectedValue(http(409, 'IDEMPOTENCY_CONFLICT'))
    registerSaveHandler(KIND, { send })
    enqueueSave({ kind: KIND, payload: { a: 1 } })
    await vi.advanceTimersByTimeAsync(10 * 60_000)
    expect(send).toHaveBeenCalledTimes(1)
    expect(queuedSaves()[0]).toMatchObject({ status: 'parked', reason: { code: 'IDEMPOTENCY_CONFLICT' } })
  })

  it('Retry sends the same save again as a new save (new mutationId), keeping its place', async () => {
    const send = vi.fn().mockRejectedValueOnce(http(403)).mockResolvedValue({})
    registerSaveHandler(KIND, { send })
    const id = enqueueSave({ kind: KIND, payload: { a: 1 } })
    await settle()
    retrySave(id)
    await settle()
    expect(send).toHaveBeenCalledTimes(2)
    expect(send.mock.calls[1][1]).not.toBe(send.mock.calls[0][1])
    expect(getWaitingSaves().find((s) => s.id === id)?.status).toBe('sent')
  })

  it('Discard is the only way a parked save leaves', async () => {
    registerSaveHandler(KIND, { send: vi.fn().mockRejectedValue(http(400)) })
    const id = enqueueSave({ kind: KIND, payload: { a: 1 } })
    await settle()
    expect(queuedSaves()).toHaveLength(1)
    discardSave(id)
    expect(queuedSaves()).toEqual([])
    expect(localStorage.getItem(saveQueueKey(ASHA))).toBeNull()
  })
})

describe('bulk attendance: outcomes reconcile row by row', () => {
  const payload: SectionAttendancePayload = {
    schoolId: 'sch-1',
    sectionId: 'sec-7b',
    date: '2026-12-16',
    records: [
      { studentId: 's1', status: 'present' },
      { studentId: 's2', status: 'absent', expectedVersion: 3 },
      { studentId: 's3', status: 'late' },
      { studentId: 's4', status: 'present' },
    ],
  }

  it('drops committed rows, resends failed and missing rows under the same id, parks conflicts', async () => {
    const post = vi
      .fn()
      .mockResolvedValueOnce({
        errors: [],
        outcomes: [
          { studentId: 's1', result: 'created' },
          { studentId: 's2', result: 'conflict', code: 'ATTENDANCE_VERSION_CONFLICT', currentVersion: 4 },
          { studentId: 's3', result: 'failed', code: 'INTERNAL' },
        ],
      })
      .mockResolvedValueOnce({
        errors: [],
        outcomes: [
          { studentId: 's3', result: 'created', replayed: false },
          { studentId: 's4', result: 'unchanged', replayed: true },
        ],
      })
    registerSaveHandler(SECTION_ATTENDANCE_KIND, sectionAttendanceSaveHandler(post))
    const id = enqueueSave({ kind: SECTION_ATTENDANCE_KIND, payload, subject: { sectionId: 'sec-7b', date: '2026-12-16' } })
    await settle()

    const first = post.mock.calls[0][0]
    expect(first.mutationId).toMatch(/^[0-9a-f-]{36}$/)
    expect(first.records).toHaveLength(4)

    const items = queuedSaves()
    expect(items).toHaveLength(2)
    const retry = items.find((s) => s.id === id)!
    expect(retry.status).toBe('waiting')
    expect((retry.payload as SectionAttendancePayload).records.map((r) => r.studentId)).toEqual(['s3', 's4'])
    const parked = items.find((s) => s.id !== id)!
    expect(parked.status).toBe('parked')
    expect((parked.payload as SectionAttendancePayload).records).toEqual([{ studentId: 's2', status: 'absent', expectedVersion: 3 }])
    expect(parked.reason).toEqual({ code: 'ATTENDANCE_VERSION_CONFLICT', rows: [{ id: 's2', code: 'ATTENDANCE_VERSION_CONFLICT' }] })

    await vi.advanceTimersByTimeAsync(3_000)
    const second = post.mock.calls[1][0]
    expect(second.mutationId).toBe(first.mutationId)
    expect(second.records).toEqual([first.records[2], first.records[3]])
    expect(queuedSaves().map((s) => s.status)).toEqual(['parked'])
    expect(getWaitingSaves().find((s) => s.id === id)?.status).toBe('sent')
  })

  it('an answer without outcomes resends only the rows listed in errors', async () => {
    const post = vi.fn().mockResolvedValueOnce({ errors: [{ studentId: 's4', error: 'timeout' }] }).mockResolvedValue({ errors: [] })
    registerSaveHandler(SECTION_ATTENDANCE_KIND, sectionAttendanceSaveHandler(post))
    enqueueSave({ kind: SECTION_ATTENDANCE_KIND, payload })
    await settle()
    await vi.advanceTimersByTimeAsync(3_000)
    expect(post.mock.calls[1][0].records.map((r: { studentId: string }) => r.studentId)).toEqual(['s4'])
    expect(queuedSaves()).toEqual([])
  })
})

describe('offline and online', () => {
  it('sends nothing offline, counts the save as waiting, and sends it once when the connection is back', async () => {
    const send = vi.fn().mockResolvedValue({})
    registerSaveHandler(KIND, { send })
    setOnline(false)
    enqueueSave({ kind: KIND, payload: { a: 1 } })
    enqueueSave({ kind: KIND, payload: { a: 2 } })
    await vi.advanceTimersByTimeAsync(10 * 60_000)
    expect(send).not.toHaveBeenCalled()
    expect(getWaitingSaveCounts()).toEqual({ waiting: 2, parked: 0, total: 2 })

    setOnline(true)
    setOnline(true)
    await settle()
    expect(send).toHaveBeenCalledTimes(2)
    expect(getWaitingSaveCounts().total).toBe(0)
  })

  it('a reconnect sends a backed-off save at once', async () => {
    const send = vi.fn().mockRejectedValueOnce(networkError()).mockRejectedValueOnce(networkError()).mockRejectedValueOnce(networkError()).mockResolvedValue({})
    registerSaveHandler(KIND, { send })
    enqueueSave({ kind: KIND, payload: { a: 1 } })
    await vi.advanceTimersByTimeAsync(7_500)
    expect(send).toHaveBeenCalledTimes(3)
    setOnline(true)
    await settle()
    expect(send).toHaveBeenCalledTimes(4)
  })

  it('"Sent" shows for a moment after the server confirms, then goes', async () => {
    registerSaveHandler(KIND, { send: vi.fn().mockResolvedValue({}) })
    const id = enqueueSave({ kind: KIND, payload: { a: 1 } })
    await settle()
    expect(getWaitingSaves().find((s) => s.id === id)).toMatchObject({ status: 'sent', sentAt: expect.any(Number) })
    await vi.advanceTimersByTimeAsync(SENT_VISIBLE_MS)
    expect(getWaitingSaves().find((s) => s.id === id)).toBeUndefined()
  })
})

describe('one person never sees another person\'s queue', () => {
  it('keeps each queue under its own tenant + user key', async () => {
    setOnline(false)
    registerSaveHandler(KIND, { send: vi.fn().mockResolvedValue({}) })
    enqueueSave({ kind: KIND, payload: { mine: 'asha' } })
    expect(Object.keys(localStorage)).toEqual(['edforge-save-queue:t-scoggins:u-asha'])
    who = BEN
    expect(queuedSaves()).toEqual([])
    expect(getWaitingSaveCounts().total).toBe(0)
  })

  it('a switch of user wipes the previous person\'s queue from storage and memory', async () => {
    setOnline(false)
    registerSaveHandler(KIND, { send: vi.fn() })
    enqueueSave({ kind: KIND, payload: { a: 1 } })
    who = BEN
    purgeForeignDrafts(BEN)
    who = ASHA
    expect(localStorage.getItem(saveQueueKey(ASHA))).toBeNull()
    expect(queuedSaves()).toEqual([])
  })

  it('sign-out wipes the queue, and a save that was on the way is not written back', async () => {
    let answer: (v: unknown) => void = () => {}
    registerSaveHandler(KIND, { send: () => new Promise((r) => (answer = r)) })
    enqueueSave({ kind: KIND, payload: { a: 1 } })
    enqueueSave({ kind: KIND, payload: { a: 2 } })
    await settle()
    who = null
    purgeUserScopedStorage()
    answer({})
    await settle()
    expect(Object.keys(localStorage)).toEqual([])
    who = ASHA
    expect(queuedSaves()).toEqual([])
    expect(getWaitingSaveCounts().total).toBe(0)
  })

  it('sign-out counts queued saves as not sent, after trying them once', async () => {
    const send = vi.fn().mockRejectedValue(networkError())
    registerSaveHandler(KIND, { send })
    enqueueSave({ kind: KIND, payload: { a: 1 } })
    await settle()
    expect(send).toHaveBeenCalledTimes(1)
    const left = sendUnsentDrafts(1000)
    await settle()
    await expect(left).resolves.toBe(1)
    expect(send).toHaveBeenCalledTimes(2)
  })
})
