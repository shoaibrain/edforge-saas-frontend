/**
 * Which state a list is in (#790 S6-09). One answer for every list, so a
 * list never shows a blank table: loading, empty, error, filtered-empty or no
 * permission, or `null` when it has rows to show.
 */

export type ListStateKind = 'loading' | 'empty' | 'error' | 'filtered' | 'denied'

export interface ListStateInput {
  /** The first read is in flight (a refetch over shown rows is not loading). */
  loading?: boolean
  /** The read failed. */
  error?: unknown
  /** The read was refused (`isRefusal(error)` from @edforge/api-client) or the role cannot see the list. */
  denied?: boolean
  /** Rows the list has to show now. */
  count: number
  /** A search or filter narrows the list. */
  filtered?: boolean
}

/** No permission first, then the error, then loading; rows always win over both. */
export function listStateOf({ loading, error, denied, count, filtered }: ListStateInput): ListStateKind | null {
  if (denied) return 'denied'
  if (count > 0) return null
  if (error) return 'error'
  if (loading) return 'loading'
  return filtered ? 'filtered' : 'empty'
}
