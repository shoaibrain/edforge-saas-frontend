/**
 * The one way to draw what a page reads: loading, failed (with Try again),
 * refused, then the content. Empty is the content's own case, so "none" can only
 * be said after every read answered. Pass only reads that are switched on.
 */
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ErrorState, type ErrorStateProps } from './ErrorState'
import { LoadingState } from './LoadingState'

/** A query result, or anything shaped like one. */
export interface Read {
  data: unknown
  isError: boolean
  error: unknown
  refetch: () => unknown
}

export interface ReadStateProps {
  reads: readonly Read[]
  /** What didn't load: "Couldn't load the bills". */
  title?: ReactNode
  /** Drawn when the server refused the caller; a plain line by default. */
  refused?: ReactNode
  /** The skeleton in the content's final shape. */
  loading?: ReactNode
  size?: ErrorStateProps['size']
  /** A function is called only once every read has data. */
  children: ReactNode | (() => ReactNode)
}

const isRefused = (error: unknown) => (error as { response?: { status?: number } } | null | undefined)?.response?.status === 403

export function ReadState({ reads, title, refused, loading, size = 'inline', children }: ReadStateProps) {
  const { t } = useTranslation('common')
  // A read that failed while it still has its last answer keeps showing it.
  const failed = reads.filter((read) => read.isError && read.data === undefined)
  if (failed.some((read) => isRefused(read.error))) {
    return <>{refused ?? <ErrorState size="inline" title={t('states.refused', { defaultValue: "Your role can't see this." })} />}</>
  }
  if (failed.length > 0) {
    return <ErrorState size={size} title={title} onRetry={() => failed.forEach((read) => void read.refetch())} />
  }
  if (reads.some((read) => read.data === undefined)) return <LoadingState size={size}>{loading}</LoadingState>
  return <>{typeof children === 'function' ? children() : children}</>
}
