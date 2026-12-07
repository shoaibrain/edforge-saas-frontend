import type { MarksTone } from '../../../lib/school/classrooms'

export const MARK_TONE: Record<MarksTone, string> = {
  plain: 'font-semibold text-[rgb(var(--text-primary))]',
  warn: 'font-semibold text-[rgb(var(--state-warning-fg))]',
  dim: 'font-medium text-[rgb(var(--text-tertiary))]',
}

export const CARD_ACTION =
  'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'

export const ICON_BUTTON =
  'grid h-8 w-8 flex-none place-items-center rounded-lg text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'

/** A tablet (768–1023 px) drops the term's marks column (P-4 Classrooms, `tb: false`; S7-03). */
export const LIST_COLUMNS = 'grid grid-cols-[28px_minmax(220px,2fr)_110px_minmax(140px,1fr)_140px_150px_36px] md:max-lg:grid-cols-[28px_minmax(200px,2fr)_110px_minmax(140px,1fr)_140px_36px] items-center gap-3'

/** Beside the quick look: grade and term marks move into the panel. */
export const LIST_COLUMNS_COMPACT = 'grid grid-cols-[28px_minmax(200px,2fr)_minmax(120px,1fr)_130px_36px] items-center gap-3'
