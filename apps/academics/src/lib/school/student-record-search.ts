/** The student record's tabs, in order; the router validates `?tab=` against them without loading the record's chunk. */
export const RECORD_TABS = ['overview', 'attendance', 'results', 'family'] as const
export type RecordTab = (typeof RECORD_TABS)[number]
