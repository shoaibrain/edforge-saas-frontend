/**
 * Says which part of a page did not load, with Try again, so a failed read is
 * never drawn as empty, zero or "none". Draws nothing while every read is well.
 */
import type { ReactNode } from 'react'
import { ErrorState, type Read } from '@edforge/ui'

/** Failed with nothing to show; a read that kept its last answer is not. */
export const readFailed = (read: Pick<Read, 'data' | 'isError'>) => read.isError && read.data === undefined

/** A finance-services "kind" read, which names its own state, in the same shape. */
export const asRead = (read: { state?: string; error?: unknown; refetch?: () => void }): Read => ({
  data: read.state === 'failed' ? undefined : true,
  isError: read.state === 'failed',
  error: read.error,
  refetch: () => read.refetch?.(),
})

export function ReadFailed({ reads, title }: { reads: readonly Read[]; title: ReactNode }) {
  const failed = reads.filter(readFailed)
  if (failed.length === 0) return null
  return <ErrorState size="inline" title={title} onRetry={() => failed.forEach((read) => void read.refetch())} />
}
