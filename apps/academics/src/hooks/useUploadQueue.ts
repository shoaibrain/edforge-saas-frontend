import { useCallback, useState } from 'react'
import type { UploadProgress } from '../lib/presigned-upload'

export type UploadStatus = 'waiting' | 'running' | 'done' | 'failed' | 'rejected'

export interface QueuedUpload {
  id: string
  file: File
  status: UploadStatus
  progress: UploadProgress | null
  /** Why it failed or was rejected, in plain words. */
  error: string | null
  /** What the caller filed it under, such as a document type. */
  tag?: string
}

export type UploadOne = (file: File, onProgress: (p: UploadProgress) => void, tag?: string) => Promise<unknown>

let seq = 0

/**
 * Files on their way up, one at a time, each with its progress and failure.
 * `add` checks every file first (a refused file stays in the list, rejected,
 * until removed); `run` uploads the given waiting or failed ones and resolves
 * with how many failed.
 */
export function useUploadQueue(describe: (err: unknown) => string) {
  const [items, setItems] = useState<QueuedUpload[]>([])
  const patch = useCallback((id: string, p: Partial<QueuedUpload>) => setItems((list) => list.map((i) => (i.id === id ? { ...i, ...p } : i))), [])

  const add = useCallback((files: readonly File[], check?: (file: File) => string | null, tag?: string): QueuedUpload[] => {
    const added = files.map((file): QueuedUpload => {
      const problem = check?.(file) ?? null
      return { id: `upload-${++seq}`, file, status: problem ? 'rejected' : 'waiting', progress: null, error: problem, tag }
    })
    setItems((list) => [...list, ...added])
    return added
  }, [])

  const run = useCallback(async (targets: readonly QueuedUpload[], upload: UploadOne): Promise<number> => {
    let failed = 0
    for (const item of targets) {
      if (item.status !== 'waiting' && item.status !== 'failed') continue
      patch(item.id, { status: 'running', progress: null, error: null })
      try {
        await upload(item.file, (progress) => patch(item.id, { progress }), item.tag)
        patch(item.id, { status: 'done' })
      } catch (err) {
        failed += 1
        patch(item.id, { status: 'failed', error: describe(err) })
      }
    }
    return failed
  }, [describe, patch])

  const remove = useCallback((id: string) => setItems((list) => list.filter((i) => i.id !== id)), [])
  const clear = useCallback(() => setItems([]), [])

  return { items, add, run, remove, clear }
}
