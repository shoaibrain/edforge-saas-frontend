/** The timetable wall (CL-4): periods across, classes down by grade, a quiet cell for a lesson as planned. */
import { Fragment, useLayoutEffect, useRef, type ReactNode } from 'react'
import { cn } from '@edforge/ui'
import { clock } from '../../today/model/words'
import { findsLesson, shortSubject, type DayPlan, type Lesson } from './model'

export interface Picked {
  cls: string
  period: number
}

/** A day of more periods than fit keeps each one readable and scrolls, the classes and periods staying in view. */
const crowded = (plan: DayPlan) => plan.periods.length > 10
const PERIOD_MIN = 96

export function gridOf(plan: DayPlan) {
  const min = crowded(plan) ? PERIOD_MIN : 0
  const wide = plan.classes.some((c) => c.name.length > 5)
  const label = wide ? 96 : 56
  const tracks = plan.periods.map((_, i) => `minmax(${min}px,1fr)${plan.lunch?.after === i ? ' 48px' : ''}`)
  const lunch = plan.lunch ? 1 : 0
  return {
    gridTemplateColumns: `${label}px ${tracks.join(' ')}`,
    // Rows and their rules span the whole scrolled width: 4px gaps and 12px at each side.
    ...(min && { minWidth: label + plan.periods.length * (min + 4) + lunch * 52 + 24 }),
  }
}

export const wallBox = (plan: DayPlan) => (crowded(plan) ? 'max-h-[75vh] min-h-96 overflow-auto print:max-h-none print:overflow-visible' : '')
/** The class column stays put only where the wall scrolls sideways. */
const pinned = (plan: DayPlan) => (crowded(plan) ? 'sticky left-0 z-[1] -ml-3 self-stretch bg-background-secondary pl-3' : '')

export function PeriodHead({ plan }: { plan: DayPlan }) {
  return (
    <div
      aria-hidden="true"
      style={gridOf(plan)}
      className={cn('sticky z-10 grid gap-x-1 rounded-t-2xl border-b-[0.5px] border-separator bg-background-secondary px-3 pb-2 pt-3', crowded(plan) ? 'top-0' : 'top-14')}
    >
      <span className={pinned(plan)} />
      {plan.periods.map((p, i) => (
        <Fragment key={p.id}>
          <span className="text-phone-footnote font-semibold leading-4.5 text-text-primary">
            Period {p.number}
            <small className="block text-xs font-normal leading-4 tabular-nums text-text-tertiary">{p.start && clock(p.start).replace(/ [AP]M$/, '')}</small>
          </span>
          {plan.lunch?.after === i && (
            <span className="text-center text-phone-footnote font-semibold leading-4.5 text-text-primary">
              Lunch
              <small className="block text-xs font-normal leading-4 tabular-nums text-text-tertiary">{clock(plan.lunch.start).replace(/ [AP]M$/, '')}</small>
            </span>
          )}
        </Fragment>
      ))}
    </div>
  )
}

const CELL =
  'min-w-0 truncate rounded-lg border-0 bg-transparent px-2 text-left text-xs leading-8 text-text-tertiary hover:bg-background-primary aria-pressed:ring-[1.5px] aria-pressed:ring-inset aria-pressed:ring-tint-ink'
const NAME = 'text-sm font-semibold leading-8 text-text-primary'
const INK: Record<NonNullable<Lesson['exception']>['kind'], string> = {
  no: 'bg-state-danger-mark font-semibold text-on-state-danger-mark hover:bg-state-danger-mark',
  two: 'bg-state-warning-mark font-semibold text-on-state-warning-mark hover:bg-state-warning-mark',
  room: 'font-semibold text-text-primary',
  exam: 'font-semibold text-text-primary',
}

export function Wall({
  plan,
  label,
  find,
  picked,
  onPick,
  onWeek,
  children,
}: {
  plan: DayPlan
  label: string
  find: string
  picked: Picked | null
  onPick: (picked: Picked) => void
  /** Left out where a class's week can't be read. */
  onWeek?: (cls: string) => void
  /** The quick look, placed beside the picked cell. */
  children?: ReactNode
}) {
  const wall = useRef<HTMLElement>(null)
  // Beside the cell, on whichever side has room, and never past the wall's foot.
  useLayoutEffect(() => {
    const box = wall.current
    const pop = box?.querySelector<HTMLElement>('[data-quicklook]')
    const cell = box?.querySelector<HTMLElement>('button[aria-pressed="true"]')
    if (!box || !pop || !cell) return
    const right = cell.offsetLeft + cell.offsetWidth + 8
    pop.style.left = `${Math.max(box.scrollLeft + 8, right + pop.offsetWidth < box.scrollLeft + box.clientWidth ? right : cell.offsetLeft - pop.offsetWidth - 8)}px`
    pop.style.top = `${Math.max(box.scrollTop + 8, Math.min(cell.offsetTop - 24, box.scrollTop + box.clientHeight - pop.offsetHeight - 8))}px`
  })
  const finding = find.trim() !== ''
  return (
    <section ref={wall} aria-label={label} className={cn('relative rounded-2xl bg-background-secondary pb-2', wallBox(plan))}>
      <PeriodHead plan={plan} />
      {plan.classes.map((c, ci) => (
        <div
          key={c.name}
          style={gridOf(plan)}
          className={cn('grid min-h-8 gap-x-1 px-3', ci > 0 && plan.classes[ci - 1].grade !== c.grade && 'mt-1 border-t-[0.5px] border-separator pt-1')}
        >
          {onWeek ? (
            <button type="button" title={c.name} className={cn(NAME, 'truncate border-0 bg-transparent p-0 text-left', pinned(plan))} onClick={() => onWeek(c.name)}>
              {c.name}
            </button>
          ) : (
            <span title={c.name} className={cn(NAME, 'truncate', pinned(plan))}>{c.name}</span>
          )}
          {c.lessons.map((lesson, i) => {
            const hit = !!lesson && findsLesson(find, c.name, lesson)
            return (
              <Fragment key={plan.periods[i].id}>
                {lesson ? (
                  <button
                    type="button"
                    className={cn(
                      CELL,
                      // A long name takes two lines where the day scrolls anyway.
                      crowded(plan) && 'line-clamp-2 whitespace-normal py-0 leading-4',
                      lesson.exception && INK[lesson.exception.kind],
                      hit && 'bg-tint-soft font-semibold text-tint-ink ring-[1.5px] ring-inset ring-tint-ink',
                      finding && !hit && 'opacity-35',
                    )}
                    aria-pressed={picked?.cls === c.name && picked.period === i}
                    aria-label={`${c.name}, Period ${plan.periods[i].number}, ${lesson.subject}${lesson.exception ? `, ${lesson.exception.word}` : ''}`}
                    title={lesson.subject}
                    onClick={() => onPick({ cls: c.name, period: i })}
                  >
                    {(lesson.exception?.kind === 'room' || lesson.exception?.kind === 'exam') && (
                      <i
                        aria-hidden="true"
                        className={cn(
                          'mr-1.5 inline-block h-1.75 w-1.75 rounded-full align-[1px]',
                          lesson.exception.kind === 'exam' ? 'bg-[rgb(var(--area-academics-mark))]' : 'bg-text-secondary',
                        )}
                      />
                    )}
                    {lesson.exception ? lesson.exception.word : hit ? `${c.name} · ${shortSubject(lesson.subject)}` : shortSubject(lesson.subject)}
                  </button>
                ) : (
                  <span />
                )}
                {plan.lunch?.after === i && <span aria-hidden="true" />}
              </Fragment>
            )
          })}
        </div>
      ))}
      {children}
    </section>
  )
}
