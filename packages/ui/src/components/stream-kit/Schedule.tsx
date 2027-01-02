import type { ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { CalendarDays, TriangleAlert } from 'lucide-react'
import { Trans, useTranslation } from 'react-i18next'
import { cn } from '../../utils'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { buttons, muted } from './styles'
import { useLocalNumber } from './number'
import type { ClassPeriod } from './types'

const strong = <b className="font-semibold text-[rgb(var(--text-primary))]" />

export interface NowNextProps {
  /** The period in progress. Omit before the first bell and after the last. */
  current?: { classPeriodName: string; courseTitle: string; staffName: string; minutesToBell: number }
  next?: { courseTitle: string; staffName: string }
  /**
   * Replaces the staff sentence for a family reader, e.g.
   * "Aarav is in Science with Sita Gurung, Room 207". Bold the course with <b>.
   */
  sentence?: ReactNode
  /** One more short part after the sentence ("Home time 4:00 PM"). */
  trailing?: ReactNode
  /** Opens the Week sheet. Without it there is no Week button. */
  onOpenWeek?: () => void
}

/** "Now · Period 2, Science with Sita Gurung · bell in 12 min · Next Mathematics, Krishna Yadav". */
export function NowNext({ current, next, sentence, trailing, onOpenWeek }: NowNextProps) {
  const { t } = useTranslation('common')
  const n = useLocalNumber()
  const isPhone = useBreakpoint() === 'phone'
  return (
    <div className={cn('relative flex flex-wrap items-center text-phone-subhead leading-5.5', muted, isPhone ? 'gap-x-2.5 gap-y-0.5 pe-21' : 'gap-x-4.5 gap-y-1')}>
      {(current || sentence) && (
        <span className="inline-flex items-center gap-1.5 font-semibold text-[rgb(var(--text-primary))]">
          <i aria-hidden="true" className="size-2 rounded-full bg-[rgb(var(--state-danger-fg))]" />
          {t('streamKit.schedule.now')}
        </span>
      )}
      {sentence ? (
        <span>{sentence}</span>
      ) : current ? (
        <span>
          <Trans
            i18nKey={current.staffName ? 'streamKit.schedule.current' : 'streamKit.schedule.currentAlone'}
            ns="common"
            values={{ period: current.classPeriodName, course: current.courseTitle, staff: current.staffName, minutes: n(current.minutesToBell) }}
            components={{ b: strong }}
          />
        </span>
      ) : null}
      {trailing ? <span>{trailing}</span> : next ? (
        <span>
          <Trans i18nKey={next.staffName ? 'streamKit.schedule.next' : 'streamKit.schedule.nextAlone'} ns="common" values={{ course: next.courseTitle, staff: next.staffName }} components={{ b: strong }} />
        </span>
      ) : null}
      {onOpenWeek && (
        <>
          <span className="flex-1" />
          <button
            type="button"
            onClick={onOpenWeek}
            className={cn(buttons.plain, 'min-h-9 px-2.5 text-[rgb(var(--tint))]', isPhone && 'absolute -top-2 -end-2.5')}
          >
            <CalendarDays className="size-4.5" aria-hidden="true" />
            {t('streamKit.schedule.week')}
          </button>
        </>
      )}
    </div>
  )
}

export interface BellBarProps {
  classPeriods: ClassPeriod[]
  /** Minutes after midnight now. Outside the school day there is no now line. */
  nowMinutes: number | null
  /** The whole day in one sentence for assistive tech. */
  label: string
  /** Subject and start time under each period. Default: on iPad and desktop, off on phone. */
  showLabels?: boolean
}

/**
 * The day's periods true to time: past grey, the current one filling in tint,
 * a red now mark, Tiffin thin, and a warning dot over a covered period.
 */
export function BellBar({ classPeriods, nowMinutes, label, showLabels }: BellBarProps) {
  const { t } = useTranslation('common')
  const reduced = useReducedMotion()
  const isPhone = useBreakpoint() === 'phone'
  const labels = showLabels ?? !isPhone
  if (classPeriods.length === 0) return null
  const start = classPeriods[0].beginMinutes
  const span = classPeriods[classPeriods.length - 1].endMinutes - start
  const nowAt = nowMinutes != null && nowMinutes >= start && nowMinutes <= start + span ? ((nowMinutes - start) / span) * 100 : null

  return (
    <>
      <div role="img" aria-label={label} className="relative mt-3 flex h-2 items-center gap-0.75">
        {classPeriods.map((p) => {
          const length = p.endMinutes - p.beginMinutes
          const isCurrent = nowMinutes != null && nowMinutes >= p.beginMinutes && nowMinutes < p.endMinutes
          const isPast = nowMinutes != null && nowMinutes >= p.endMinutes
          const fill = isCurrent && nowMinutes != null ? ((nowMinutes - p.beginMinutes) / length) * 100 : isPast ? 100 : 0
          return (
            <span
              key={p.classPeriodName + p.beginMinutes}
              data-period={p.classPeriodName}
              data-state={isCurrent ? 'current' : isPast ? 'past' : 'later'}
              // allow-presentation-style: a period's width is its length in minutes
              style={{ flex: length }}
              className={cn('relative rounded-[4px] bg-[rgb(var(--separator))]', p.courseTitle ? 'h-2' : 'h-1')}
            >
              {fill > 0 && (
                <motion.i
                  aria-hidden="true"
                  initial={isCurrent && !reduced ? { scaleX: 0 } : false}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.45, ease: 'easeOut' }}
                  // allow-presentation-style: the share of the period already gone
                  style={{ width: `${fill}%` }}
                  className={cn(
                    'absolute inset-y-0 start-0 origin-left rtl:origin-right',
                    isCurrent ? 'rounded-s-[4px] bg-[rgb(var(--tint))]' : 'rounded-[4px] bg-[color-mix(in_srgb,rgb(var(--text-tertiary))_70%,transparent)]',
                  )}
                />
              )}
              {p.substitute && (
                <span aria-hidden="true" className="absolute start-1/2 -top-2.75 -ms-0.75 size-1.5 rounded-full bg-[rgb(var(--state-warning-mark))]" />
              )}
            </span>
          )
        })}
        {nowAt != null && (
          <span
            aria-hidden="true"
            // allow-presentation-style: the now line sits at the current minute
            style={{ insetInlineStart: `${nowAt}%` }}
            className="absolute -top-1.25 -ms-px h-4.5 w-0.5 rounded-[1px] bg-[rgb(var(--state-danger-fg))]"
          />
        )}
      </div>
      {labels && (
        <div aria-hidden="true" className="mt-2 flex gap-0.75">
          {classPeriods.map((p) => {
            const isCurrent = nowMinutes != null && nowMinutes >= p.beginMinutes && nowMinutes < p.endMinutes
            const isPast = nowMinutes != null && nowMinutes >= p.endMinutes
            return (
              <span
                key={p.classPeriodName + p.beginMinutes}
                // allow-presentation-style: labels share the periods' widths
                style={{ flex: p.endMinutes - p.beginMinutes }}
                className="min-w-0 text-xs leading-4 tabular-nums text-[rgb(var(--text-tertiary))]"
              >
                <b
                  className={cn(
                    'block truncate text-phone-footnote leading-4.5',
                    isCurrent
                      ? 'font-semibold text-[rgb(var(--tint-ink))]'
                      : isPast
                        ? 'font-medium text-[rgb(var(--text-tertiary))]'
                        : 'font-semibold text-[rgb(var(--text-primary))]',
                  )}
                >
                  {p.courseShortTitle ?? p.courseTitle ?? p.classPeriodName}
                  {p.substitute && <span className="font-semibold text-[rgb(var(--state-warning-fg))]">{t('streamKit.schedule.cover')}</span>}
                </b>
                {p.startTimeLabel}
              </span>
            )
          })}
        </div>
      )}
    </>
  )
}

/** One line for a change to the day: "Sunita Rai is off sick. Bikash Lama takes Health at 1:45 PM." */
export function ScheduleException({ children }: { children: ReactNode }) {
  return (
    <p className="mt-3 mb-0 flex items-center gap-2 text-phone-footnote leading-4.5 text-[rgb(var(--state-warning-fg))]">
      <TriangleAlert className="size-4.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}

export interface SchedulePatternProps extends NowNextProps, Omit<BellBarProps, 'label'> {
  /** The day in one sentence for assistive tech (periods, now, any cover). */
  dayLabel: string
  exception?: ReactNode
  className?: string
}

/**
 * Now and next for the people in one thing (a class, a student, a teacher, a
 * room, an exam day): the sentence, the bell bar and one exception line.
 */
export function SchedulePattern({ dayLabel, exception, classPeriods, nowMinutes, showLabels, className, ...say }: SchedulePatternProps) {
  const { t } = useTranslation('common')
  return (
    <section aria-label={t('streamKit.schedule.region')} className={cn('relative mb-6', className)}>
      <NowNext {...say} />
      <BellBar classPeriods={classPeriods} nowMinutes={nowMinutes} label={dayLabel} showLabels={showLabels} />
      {exception && <ScheduleException>{exception}</ScheduleException>}
    </section>
  )
}
