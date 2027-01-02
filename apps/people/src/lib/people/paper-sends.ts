/**
 * Papers on their way in. They live outside the page, so sending goes on while
 * the person opens another one: announced, sent, checked, and only once the
 * check has passed does the paper it renews come off the file.
 */
import { useSyncExternalStore } from 'react'
import type { QueryClient } from '@tanstack/react-query'
import { readSchoolDocuments, removeSchoolDocument, schoolDocumentKeys, sendSchoolDocument, type DocumentDetails } from '@edforge/api-client/hooks'
import { PAPER_RENEWALS_KEY } from '@edforge/config/user-storage'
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

/** How often taking the old paper off is tried before the page has to say it is still there. */
const TAKE_OFF_TRIES = 3

/**
 * Which papers each new one takes the place of, by document id. Kept on this
 * device until sign-out, so a check that ends after EdForge was closed still
 * clears the old paper the next time the same person opens these papers.
 */
type Renewals = Record<string, string[]>
function renewals(): Renewals {
  try {
    return (JSON.parse(localStorage.getItem(PAPER_RENEWALS_KEY) ?? '{}') ?? {}) as Renewals
  } catch {
    return {}
  }
}
function remember(documentId: string, replaces: string[] | undefined) {
  const { [documentId]: _, ...rest } = renewals()
  try {
    localStorage.setItem(PAPER_RENEWALS_KEY, JSON.stringify(replaces?.length ? { ...rest, [documentId]: replaces } : rest))
  } catch {
    // Without storage the open page still finishes the job itself.
  }
}
/** The papers on file `documentId` was sent to take the place of, as far as this device knows. */
export const replacedBy = (documentId: string): readonly string[] => renewals()[documentId] ?? []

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

/** Takes the old papers off the file, and says whether they all went. What did not go is remembered. */
async function takeOff(schoolId: string, staffId: string, documentId: string, old: readonly string[], tries = TAKE_OFF_TRIES): Promise<boolean> {
  let left = [...old]
  for (let i = 0; i < tries && left.length > 0; i++) {
    if (i > 0) await new Promise((resolve) => setTimeout(resolve, CHECK_EVERY_MS))
    const gone = await Promise.all(left.map((id) => removeSchoolDocument(schoolId, { staffId }, id).then(() => true, () => false)))
    left = left.filter((_, n) => !gone[n])
  }
  remember(documentId, left)
  return left.length === 0
}

/** New papers whose old one is being taken off right now: a reread meanwhile doesn't ask twice. */
const finishing = new Set<string>()

/**
 * Finishes renewals whose check ended while nobody here was watching: the new
 * paper is on file and the old one still beside it. False when an old one
 * could not be taken off.
 */
export async function finishRenewals(schoolId: string, staffId: string, papers: readonly { documentId: string; status: string }[], client: QueryClient): Promise<boolean> {
  const onFile = new Set(papers.map((p) => p.documentId))
  const done = papers.filter((p) => p.status !== 'scanning' && p.status !== 'pending' && !finishing.has(p.documentId) && !sends.some((s) => s.documentId === p.documentId) && replacedBy(p.documentId).length > 0)
  let all = true
  for (const p of done) {
    const old = replacedBy(p.documentId).filter((id) => onFile.has(id))
    if (p.status !== 'ready' || old.length === 0) remember(p.documentId, undefined)
    else {
      finishing.add(p.documentId)
      const gone = await takeOff(schoolId, staffId, p.documentId, old, 1).finally(() => finishing.delete(p.documentId))
      // Read again only when something went, or a paper that won't go would be asked for without end.
      if (gone) await client.invalidateQueries({ queryKey: ['record-documents', schoolId] })
      all = gone && all
    }
  }
  return all
}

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
      // Stopped just as it arrived: it comes off again, since nothing of a stopped paper is kept.
      if (stop.signal.aborted) return void removeSchoolDocument(schoolId, owner, document.documentId).catch(() => undefined)
      remember(document.documentId, replaces)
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
      if (document?.status === 'ready') await takeOff(schoolId, staffId, document.documentId, replaces)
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
