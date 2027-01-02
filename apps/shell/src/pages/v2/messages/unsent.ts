/**
 * What a person typed and has not sent yet, and what failed to send. It is kept
 * above the panes, so opening another conversation or closing the sheet loses
 * nothing, and a send that fails after they leave is still shown. Memory only.
 * Keys carry the person's id, so nobody else on the device sees them.
 */
import { useCallback, useSyncExternalStore } from 'react'
import type { RoleContext } from '@edforge/api-client'
import type { ConversationPage } from '@edforge/api-client/hooks'

const kept = new Map<string, unknown>()
let version = 0
const listeners = new Set<() => void>()

const changed = () => {
  version++
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const unsentKey = (...parts: string[]) => parts.join('|')

export const readUnsent = <T,>(key: string): T | undefined => kept.get(key) as T | undefined

/** `empty` must be the same object on every call: it is what an untouched key reads as. */
function keep<T>(key: string, empty: T, change: (now: T) => T) {
  kept.set(key, change(readUnsent<T>(key) ?? empty))
  changed()
}

export function forget(key: string) {
  if (kept.delete(key)) changed()
}

export const forgetAllUnsent = () => {
  kept.clear()
  changed()
}

export function useUnsent<T>(key: string, empty: T): [T, (change: (now: T) => T) => void] {
  const value = useSyncExternalStore(subscribe, () => readUnsent<T>(key) ?? empty)
  const set = useCallback((change: (now: T) => T) => keep(key, empty, change), [key, empty])
  return [value, set]
}

/** Draws again when anything kept changes, for a list that marks its rows. */
export function useUnsentChanges() {
  useSyncExternalStore(subscribe, () => version)
}

export interface Outgoing {
  clientMessageId: string
  text: string
  replyToSeq?: number
  attachmentIds?: string[]
  status: 'sending' | 'failed'
}

/** A photo or PDF on its way to being sent: waiting for a connection, uploading, being checked, or refused. */
export interface DraftFile {
  key: string
  name: string
  type: string
  size: number
  status: 'waiting' | 'uploading' | 'checking' | 'ready' | 'rejected' | 'failed' | 'wrongType' | 'tooBig'
  /** Gone once uploaded. */
  file?: File
  /** How much of it has reached storage, once the browser says. */
  percent?: number
  /** The chosen file, kept for its small picture above the message box. */
  preview?: Blob
  attachmentId?: string
}

export interface ThreadUnsent {
  draft: string
  replyTo: ConversationPage['items'][number] | null
  outbox: Outgoing[]
  files: DraftFile[]
}

export const NOTHING_UNSENT: ThreadUnsent = { draft: '', replyTo: null, outbox: [], files: [] }

export const threadKey = (schoolId: string, role: RoleContext, me: string, conversationId: string) => unsentKey('thread', schoolId, role, me, conversationId)
