import type { Read } from '@edforge/ui'

/** The reads that failed with nothing to show: a page that drew them would say "none". */
export const failedReads = (reads: readonly Read[]) => reads.filter((r) => r.isError && r.data === undefined)
