import { useTranslation } from 'react-i18next'
import { cn, focusRingInset } from '../../utils'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { Avatar } from '../Avatar'
import { Modal } from '../Modal'
import { muted } from './styles'
import { useLocalNumber } from './number'
import type { ClassPeriod, WeekCourse, WeekDay } from './types'

export interface TodayPeriodsProps {
  classPeriods: ClassPeriod[]
  nowMinutes: number | null
}

/** Today's teaching periods as rows: start, teacher (or the cover), and "now" on the current one. */
export function TodayPeriods({ classPeriods, nowMinutes }: TodayPeriodsProps) {
  const { t } = useTranslation('common')
  const taught = classPeriods.filter((p) => p.courseTitle)
  return (
    <ul className="m-0 list-none overflow-hidden rounded-[14px] bg-[rgb(var(--background-secondary))] p-0">
      {taught.map((p, i) => {
        const isCurrent = nowMinutes != null && nowMinutes >= p.beginMinutes && nowMinutes < p.endMinutes
        const who = p.substitute ?? (p.staffName ? { staffName: p.staffName, staffAvatarSrc: p.staffAvatarSrc } : null)
        return (
          <li
            key={p.classPeriodName + p.beginMinutes}
            aria-current={isCurrent ? 'time' : undefined}
            className={cn(
              'flex min-h-14 items-center gap-3 px-4 py-2.5',
              i > 0 && 'border-t-[0.5px] border-[rgb(var(--separator))]',
              isCurrent && 'bg-[rgb(var(--tint-soft))]',
            )}
          >
            <span className="w-17 shrink-0 text-sm font-semibold tabular-nums">{p.startTimeLabel}</span>
            {who && <Avatar size="sm" name={who.staffName} src={who.staffAvatarSrc} decorative />}
            <span className="min-w-0 flex-1">
              <span className="block text-phone-subhead leading-5 font-semibold">{p.courseTitle}</span>
              <span className={cn('block text-phone-footnote leading-4.5', muted)}>
                {p.substitute
                  ? t('streamKit.week.covering', { staff: p.substitute.staffName, absent: p.substitute.forStaffName })
                  : p.staffName}
                {isCurrent && t('streamKit.week.nowSuffix')}
              </span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}

export interface WeekCourseGridProps {
  courses: WeekCourse[]
  days: WeekDay[]
  /** Light: no teacher faces or names (the empty stream's week card). */
  lite?: boolean
  className?: string
}

/**
 * Each course against the school days, a dot per period, today's column inked, the week's count at the end.
 * A list: each row is read as one sentence, and the drawn cells are hidden from screen readers.
 */
export function WeekCourseGrid({ courses, days, lite, className }: WeekCourseGridProps) {
  const { t } = useTranslation('common')
  const n = useLocalNumber()
  const row = cn(
    'grid items-center',
    lite
      ? 'grid-cols-[minmax(0,1fr)_repeat(var(--days),minmax(26px,48px))_28px] gap-x-2'
      : 'grid-cols-[32px_minmax(0,1fr)_repeat(var(--days),26px)_28px] gap-x-1.5',
  )
  const periods = (count: number) => t('streamKit.week.periods', { count, n: n(count) })
  return (
    <div
      // allow-presentation-style: the number of school days sets the grid's columns
      style={{ ['--days' as string]: days.length }}
      className={cn('flex flex-col', lite ? 'gap-3.5' : 'gap-2.5', className)}
    >
      <div aria-hidden="true" className={row}>
        {!lite && <span />}
        <span />
        {days.map((d) => (
          <span key={d.label} className={cn('text-center text-2xs leading-3.5', d.isToday ? 'font-bold text-[rgb(var(--text-primary))]' : muted)}>
            {d.label}
          </span>
        ))}
        <span />
      </div>
      <ul aria-label={t('streamKit.week.gridLabel')} className={cn('m-0 flex list-none flex-col p-0', lite ? 'gap-3.5' : 'gap-2.5')}>
        {courses.map((c) => {
          const total = c.periodsPerDay.reduce((a, b) => a + b, 0)
          return (
            <li key={c.courseTitle}>
              <span className="sr-only">
                {[
                  lite ? c.courseTitle : `${c.courseTitle}, ${c.staffName}`,
                  ...c.periodsPerDay.map((count, i) => `${days[i]?.name ?? days[i]?.label}: ${periods(count)}`),
                  `${t('streamKit.week.perWeek')}: ${n(total)}`,
                ].join('. ')}
              </span>
              <span aria-hidden="true" className={row}>
                {!lite && (
                  <span>
                    <Avatar size="sm" name={c.staffName} src={c.staffAvatarSrc} decorative />
                  </span>
                )}
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-phone-subhead leading-5 font-semibold">{c.courseTitle}</span>
                  {!lite && <span className={cn('truncate text-xs leading-4', muted)}>{c.staffName}</span>}
                </span>
                {c.periodsPerDay.map((count, i) => (
                  <span key={days[i]?.label ?? i} className="flex justify-center gap-0.75">
                    {Array.from({ length: count }, (_, k) => (
                      <i key={k} className={cn('size-1.75 rounded-full', days[i]?.isToday ? 'bg-[rgb(var(--tint))]' : 'bg-[rgb(var(--text-secondary))]')} />
                    ))}
                  </span>
                ))}
                <span className="text-end text-phone-subhead font-semibold tabular-nums">{n(total)}</span>
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export interface WeekSheetProps extends WeekCourseGridProps, TodayPeriodsProps {
  open: boolean
  onClose: () => void
  /** "Grade 7 B, week by week". */
  title: string
  /** "44 periods a week. Friday is a half day; Saturday is off." */
  summary?: string
  /** "Today, Wednesday 1 Poush". */
  todayTitle: string
}

/** The Week sheet: today's periods, then each course's periods per day with its teacher. Dialog on desktop, sheet on phone. */
export function WeekSheet({ open, onClose, title, summary, todayTitle, classPeriods, nowMinutes, courses, days }: WeekSheetProps) {
  const { t } = useTranslation('common')
  const isPhone = useBreakpoint() === 'phone'
  const h3 = cn('mx-1 mt-0 mb-2 text-phone-footnote leading-4.5 font-semibold', muted)
  return (
    <Modal open={open} onClose={onClose} title={title} description={summary} presentation="auto" size="lg">
      {/* The dialog keeps its title in view and scrolls the week under it; the phone sheet scrolls itself,
          so the region takes focus on both for the keyboard to scroll it. */}
      <div
        tabIndex={0}
        aria-label={title}
        role="region"
        className={cn(!isPhone && '-mx-6 -my-4 max-h-[68dvh] overflow-y-auto px-6 py-4', focusRingInset)}
      >
        <h3 className={h3}>{todayTitle}</h3>
        <div className="mb-5">
          <TodayPeriods classPeriods={classPeriods} nowMinutes={nowMinutes} />
        </div>
        <h3 className={h3}>{t('streamKit.week.eachCourse')}</h3>
        <WeekCourseGrid courses={courses} days={days} />
      </div>
    </Modal>
  )
}
