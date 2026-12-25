import { cn } from '../../../utils'

const SWATCH = {
  closed: 'h-3 w-4 rounded bg-background-tertiary',
  exam: 'h-0.75 w-4 rounded-xs bg-area-academics-mark',
  today: 'h-3 w-3 rounded-full bg-tint',
}

export interface MarkWords {
  closed: string
  exam: string
  today: string
}

export const MARK_WORDS: MarkWords = { closed: 'No school', exam: 'Exams', today: 'Today' }

/** The three marks the Term and the Year share, named once under them. */
export function DayLegend({ words = MARK_WORDS }: { words?: MarkWords }) {
  return (
    <p className="col-span-full m-0 flex flex-wrap gap-4 px-3 py-1 text-xs leading-4 text-text-secondary">
      {(['closed', 'exam', 'today'] as const).map((mark) => (
        <span key={mark} className="inline-flex items-center gap-1.5">
          <i aria-hidden="true" className={SWATCH[mark]} />
          {words[mark]}
        </span>
      ))}
    </p>
  )
}

/** The straight line under a week's exam days; `first` and `last` are its ends. */
export function ExamRule({ first, last, className }: { first: boolean; last: boolean; className?: string }) {
  return <i data-exam="" className={cn('absolute -bottom-0.5 h-0.75 bg-area-academics-mark', first ? 'left-1 rounded-l-xs' : 'left-0', last ? 'right-1 rounded-r-xs' : 'right-0', className)} />
}
