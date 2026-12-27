/** A phone's period, opened: its classes, what is wrong first. A class opens its own week. */
import { ChevronRight } from 'lucide-react'
import { cn, focusRingInset, Sheet } from '@edforge/ui'
import type { DayPlan } from './model'

export function PeriodSheet({ plan, index, onClose, onWeek }: { plan: DayPlan; index: number | null; onClose: () => void; onWeek?: (cls: string) => void }) {
  const period = index === null ? null : plan.periods[index]
  const rows =
    index === null
      ? []
      : plan.classes
          .flatMap((c) => (c.lessons[index] ? [{ cls: c.name, lesson: c.lessons[index] }] : []))
          .sort((a, b) => Number(!a.lesson.exception) - Number(!b.lesson.exception))
  return (
    <Sheet open={period !== null} onClose={onClose} title={period ? `Period ${period.number}` : ''} padded={false} closeOnBack>
      <ul className="m-0 list-none divide-y-[0.5px] divide-separator p-0">
        {rows.map(({ cls, lesson }) => {
          const who =
            lesson.exception?.word ??
            lesson.teachers
              .map((t) => t.name)
              .filter(Boolean)
              .join(', ')
          const body = (
            <>
              <span className="w-12 flex-none text-subhead font-semibold">{cls}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-phone-body leading-5.5">{lesson.subject}</span>
                {who && (
                  <span
                    className={cn(
                      'block text-phone-footnote',
                      lesson.exception && lesson.exception.kind !== 'room' ? 'text-state-warning-fg' : 'text-text-secondary',
                    )}
                  >
                    {who}
                  </span>
                )}
              </span>
            </>
          )
          return (
            <li key={cls}>
              {onWeek ? (
                <button
                  type="button"
                  onClick={() => onWeek(cls)}
                  className={cn(
                    'flex min-h-15 w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-4 py-2 text-left text-text-primary',
                    focusRingInset,
                  )}
                >
                  {body}
                  <ChevronRight aria-hidden="true" className="h-4.5 w-4.5 flex-none text-text-tertiary" />
                </button>
              ) : (
                <div className="flex min-h-15 items-center gap-3 px-4 py-2">{body}</div>
              )}
            </li>
          )
        })}
      </ul>
    </Sheet>
  )
}
