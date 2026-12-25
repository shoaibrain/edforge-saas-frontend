/**
 * A decision made on the panel. It waits six seconds for Undo (R-18), then goes
 * into the shared save queue, which keeps it on this device until it is sent
 * (FR-2). Leaving the page sends it to the queue at once, so none is lost.
 */
import { useSyncExternalStore } from 'react'
import { apiPatch, apiPost } from '@edforge/api-client'
import { enqueueSave, queuedSaves, registerSaveHandler, useWaitingSaves, type WaitingSave } from '@edforge/api-client/save-queue'
import type { Row, Send } from './model'

export const DECISION_KIND = 'ApprovalDecision'
export const UNDO_MS = 6000

const staff = { meta: { roleContext: 'Staff' as const } }

registerSaveHandler<Send, unknown>(DECISION_KIND, {
  send: ({ method, path, body }) => (method === 'POST' ? apiPost(path, body, staff) : apiPatch(path, body, staff)),
  rows: () => 1,
})

export interface Decision {
  row: Row
  /** The folded row's line. */
  done: string
  verb: 'approve' | 'decline'
  /** Set while Undo is still open. */
  holding: boolean
  saveId?: string
}

interface Held extends Decision {
  send: Send
  schoolId: string
  timer?: ReturnType<typeof setTimeout>
}

let held: ReadonlyMap<string, Held> = new Map()
const listeners = new Set<() => void>()

function put(id: string, next: Held | null) {
  const map = new Map(held)
  if (next) map.set(id, next)
  else map.delete(id)
  held = map
  listeners.forEach((l) => l())
}

function commit(id: string) {
  const d = held.get(id)
  if (!d?.holding) return
  clearTimeout(d.timer)
  const saveId = enqueueSave({ kind: DECISION_KIND, payload: d.send, subject: { schoolId: d.schoolId, approvalId: id }, label: d.row.title })
  put(id, { ...d, holding: false, saveId })
}

const commitAll = () => [...held.keys()].forEach(commit)
if (typeof window !== 'undefined') window.addEventListener('pagehide', commitAll)

export function decide(schoolId: string, row: Row, verb: 'approve' | 'decline', send: Send, done: string) {
  put(row.id, { schoolId, row, verb, send, done, holding: true, timer: setTimeout(() => commit(row.id), UNDO_MS) })
}

export function undo(id: string) {
  const d = held.get(id)
  if (!d?.holding) return
  clearTimeout(d.timer)
  put(id, null)
}

/** Forget what the server has, when the panel closes. */
export function forgetSent() {
  const open = new Set(queuedSaves().map((s) => s.id))
  for (const [id, d] of held) if (!d.holding && d.saveId && !open.has(d.saveId)) put(id, null)
}

export function resetDecisionsForTests() {
  held.forEach((d) => clearTimeout(d.timer))
  held = new Map()
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export interface Decisions {
  /** Made in this visit, by item id. */
  made: ReadonlyMap<string, Decision>
  /** The queue's save for an item, also after a reload. */
  saveOf: (approvalId: string) => WaitingSave | undefined
}

export function useDecisions(): Decisions {
  const made = useSyncExternalStore(subscribe, () => held, () => held)
  const saves = useWaitingSaves()
  return { made, saveOf: (approvalId) => saves.find((s) => s.kind === DECISION_KIND && s.subject?.approvalId === approvalId) }
}
