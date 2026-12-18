/**
 * Term strip: every day of a term at a glance, one line per month and one
 * mark per day (the review's `.tstrip`). The ink is neutral; only an absence
 * and a late arrival carry a status colour, so the exceptions stand out.
 * Weekly days off are drawn narrow, holidays as an outline, today in full
 * ink and the days still to come as faint outlines.
 *
 * The strip is one picture with one sentence for assistive tech (`label`);
 * the figure, the key and the note are read as text. The page decides what
 * the days are from its reads; the strip only draws them.
 */
import type { ReactNode } from 'react'
import { cn } from '../../utils'

export type TermStripDay = 'present' | 'absent' | 'late' | 'holiday' | 'off' | 'today' | 'future' | 'unmarked' | 'outside'

export interface TermStripMonth {
  key: string
  /** The month's name in the school's calendar: "Mangsir". */
  label: string
  days: readonly TermStripDay[]
}

export interface TermStripKey {
  present: string
  absent: string
  late: string
  holiday: string
}

export interface TermStripProps {
  months: readonly TermStripMonth[]
  /** The whole strip in one sentence: "At school 95% of 64 school days this term: absent 3 days …". */
  label: string
  /** The lead figure, already formatted: "95%". */
  figure?: ReactNode
  /** Beside the figure: "at school this term". */
  caption?: ReactNode
  keyLabels: TermStripKey
  /** One line under the key that says what the strip shows. */
  note?: ReactNode
  className?: string
}

const DAY: Record<TermStripDay, string> = {
  present: 'bg-state-neutral-mark opacity-55',
  absent: 'bg-state-danger-mark',
  late: 'bg-state-warning-mark',
  holiday: 'shadow-[inset_0_0_0_1px_rgb(var(--separator))]',
  off: 'flex-[0.35]',
  today: 'bg-text-primary',
  future: 'opacity-60 shadow-[inset_0_0_0_1px_rgb(var(--track))]',
  unmarked: 'bg-track',
  outside: '',
}

function Swatch({ className }: { className: string }) {
  return <i aria-hidden="true" className={cn('inline-block h-3.5 w-2 flex-none rounded-[2px]', className)} />
}

export function TermStrip({ months, label, figure, caption, keyLabels, note, className }: TermStripProps) {
  return (
    <div className={cn('flex flex-col', className)} data-term-strip="">
      {(figure !== undefined || caption) && (
        <div className="mb-3.5 flex items-end gap-4">
          {figure !== undefined && <span className="text-[1.625rem] font-bold leading-none tracking-[-0.02em] text-text-primary tabular-nums">{figure}</span>}
          {caption && <span className="pb-0.5 text-[0.8125rem] leading-[1.125rem] text-text-secondary">{caption}</span>}
        </div>
      )}
      <div role="img" aria-label={label} className="grid grid-cols-[4rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2">
        {months.map((m) => (
          <div key={m.key} className="contents" data-month={m.key}>
            <span aria-hidden="true" className="truncate text-xs font-semibold leading-4 text-text-secondary">
              {m.label}
            </span>
            <span aria-hidden="true" className="flex h-6 items-stretch gap-0.5">
              {m.days.map((d, i) => (
                <i key={i} data-day={d} className={cn('min-w-0 flex-1 rounded-[3px]', DAY[d])} />
              ))}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-3 sm:ps-19">
        <div className="flex flex-wrap gap-x-3.5 gap-y-1 text-xs leading-4 text-text-secondary">
          <span className="inline-flex items-center gap-1.5">
            <Swatch className="bg-state-neutral-mark opacity-55" />
            {keyLabels.present}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Swatch className="bg-state-danger-mark" />
            {keyLabels.absent}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Swatch className="bg-state-warning-mark" />
            {keyLabels.late}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Swatch className="shadow-[inset_0_0_0_1px_rgb(var(--separator))]" />
            {keyLabels.holiday}
          </span>
        </div>
        {note && <p className="m-0 mt-3.5 text-[0.8125rem] leading-[1.125rem] text-text-secondary">{note}</p>}
      </div>
    </div>
  )
}
