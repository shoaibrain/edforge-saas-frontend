/**
 * Papers on their way in. They live outside the page, so sending goes on while
 * the person opens another one: announced, sent, checked, and only once the
 * check has passed does the paper it renews come off the file.
 */
import { useSyncExternalStore } from 'react'
import type { QueryClient } from '@tanstack/react-query'
import { readSchoolDocuments, removeSchoolDocument, schoolDocumentKeys, sendSchoolDocument, type DocumentDetails } from '@edforge/api-client/hooks'
import type { SendStep } from '@edforge/ui'

export interface PaperSend {
  id: number
  schoolId: string
  staffId: string
  file: File
  /** The picture itself, when the file is one. */
  picture?: string
  details: DocumentDetails
  /** Papers that come off the file once this one has passed the check. */
  replaces: string[]
  step: SendStep
  pct: number
  /** Known once the server has the file. */
  documentId?: string
}

export type NewPaper = Pick<PaperSend, 'schoolId' | 'staffId' | 'file' | 'details' | 'replaces'>

const CHECK_EVERY_MS = 4_000
/** After a minute the page stops saying "about 20 seconds". */
const SLOW_AFTER_MS = 60_000

let sends: readonly PaperSend[] = []
const stops = new Map<number, AbortController>()
const listeners = new Set<() => void>()
let last = 0

const publish = (next: readonly PaperSend[]) => {
  sends = next
  listeners.forEach((listener) => listener())
}
const change = (id: number, to: Partial<PaperSend>) => publish(sends.map((s) => (s.id === id ? { ...s, ...to } : s)))
const held = (id: number) => sends.find((s) => s.id === id)

function drop(id: number) {
  const send = held(id)
  if (send?.picture) URL.revokeObjectURL(send.picture)
  stops.delete(id)
  publish(sends.filter((s) => s.id !== id))
}

/** Waits `ms`, or until the connection is back when `ms` is not given. */
const pause = (signal: AbortSignal, ms?: number) =>
  new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer)
      removeEventListener('online', done)
      signal.removeEventListener('abort', done)
      resolve()
    }
    const timer = ms === undefined ? undefined : setTimeout(done, ms)
    if (ms === undefined) addEventListener('online', done)
    signal.addEventListener('abort', done)
  })

async function run(id: number, client: QueryClient) {
  const stop = new AbortController()
  stops.set(id, stop)
  const { schoolId, staffId, file, details, replaces } = held(id)!
  const owner = { staffId }
  const refresh = () => client.invalidateQueries({ queryKey: ['record-documents', schoolId] })

  for (;;) {
    if (!navigator.onLine) {
      change(id, { step: 'waiting' })
      await pause(stop.signal)
      if (stop.signal.aborted) return
      continue
    }
    change(id, { step: 'sending', pct: 0 })
    // A lost connection can leave a send hanging, so it ends the try at once and the paper waits.
    const attempt = new AbortController()
    const end = () => attempt.abort()
    stop.signal.addEventListener('abort', end)
    addEventListener('offline', end)
    try {
      const document = await sendSchoolDocument(schoolId, owner, { file, details }, { onProgress: (pct) => change(id, { pct }), signal: attempt.signal })
      change(id, { step: 'checking', documentId: document.documentId })
      break
    } catch {
      if (stop.signal.aborted) return
      if (attempt.signal.aborted || !navigator.onLine) continue
      return change(id, { step: 'failed' })
    } finally {
      stop.signal.removeEventListener('abort', end)
      removeEventListener('offline', end)
    }
  }

  const since = Date.now()
  for (;;) {
    const list = await readSchoolDocuments(schoolId, owner).catch(() => undefined)
    const document = list?.items.find((d) => d.documentId === held(id)?.documentId)
    if (list && document?.status !== 'scanning' && document?.status !== 'pending') {
      // A copy that failed the check, or was deleted meanwhile, takes nothing off the file.
      if (document?.status === 'ready') await Promise.all(replaces.map((old) => removeSchoolDocument(schoolId, owner, old).catch(() => undefined)))
      else if (document) client.setQueryData(schoolDocumentKeys.list(schoolId, owner), list)
      await refresh()
      return drop(id)
    }
    if (Date.now() - since > SLOW_AFTER_MS) change(id, { step: 'slow' })
    await pause(stop.signal, CHECK_EVERY_MS)
  }
}

export function sendPaper(paper: NewPaper, client: QueryClient) {
  const id = ++last
  const picture = paper.file.type.startsWith('image/') ? URL.createObjectURL(paper.file) : undefined
  publish([{ ...paper, id, picture, step: 'sending', pct: 0 }, ...sends])
  void run(id, client)
}

export const sendAgain = (id: number, client: QueryClient) => void run(id, client)

/** Stops a send that has not reached the school; nothing of it is kept. */
export function stopSending(id: number) {
  stops.get(id)?.abort()
  drop(id)
}

/** Forgets every send, for a sign-out or a test. */
export function forgetSends() {
  sends.forEach((s) => stopSending(s.id))
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export function usePaperSends(schoolId: string | null, staffId: string): PaperSend[] {
  return useSyncExternalStore(subscribe, () => sends).filter((s) => s.schoolId === schoolId && s.staffId === staffId)
}
