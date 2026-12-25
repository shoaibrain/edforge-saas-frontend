/**
 * The class's Progress view, beside its stream: what the register and the
 * scores already say. Who needs a look, how full each school day was and how
 * each subject's last two tests went. The scores table and the register open
 * from here.
 */

import { useMemo, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { ChevronRight, ChartNoAxesColumn, UserCheck } from 'lucide-react'
import { addIsoDays, bsMonthName, bsOf, formatSchoolDate, formatSchoolTime, weekdayName } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { Avatar, JobChip, StreamError, StreamLoading, cn } from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { railMore } from '../rail'
import { classAverage, dayRates, mean, needsALook, weekdayOf, weekdayRates, type DayRate, type LookItem, type SubjectTests } from './classProgress'
import { useClassProgress } from './useClassProgress'

/** A day counts as thin, and its bar is marked, below this share of the class. */
const THIN_DAY = 90
/** Points under the best weekday before a weekday is named. */
const SLIP_DAY = 3
/** Points a class average falls between two tests before the subject is named. */
const SLIP_SUBJECT = 4

const card = 'mb-5 rounded-[16px] bg-[rgb(var(--background-secondary))] px-5 py-4.5 shadow-raised'
const cardTitle = 'ef-display m-0 mb-1 text-lg leading-6.5 font-semibold'
const hint = 'm-0 mb-3.5 text-phone-footnote text-[rgb(var(--text-secondary))]'

export function ClassProgress({ section, schoolId }: { section: SectionResponseDto; schoolId: string }) {
  const { t, i18n } = useTranslation('portal')
  const navigate = useNavigate()
  const data = useClassProgress(section, schoolId)
  const { days, subjects, name } = data
  const language = i18n.language

  const rates = useMemo(() => dayRates(days, data.countingPolicy), [days, data.countingPolicy])
  const look = useMemo(
    () => needsALook({ students: data.students, days, subjects, policy: data.countingPolicy, linePct: data.linePct, lateSince: data.lateSince }),
    [data.students, days, subjects, data.countingPolicy, data.linePct, data.lateSince],
  )

  if (data.loading) return <StreamLoading aside={false} />
  if (data.failed) return <StreamError title={t('classroom.progress.failed')} onRetry={data.retry} />

  const whole = mean(rates.map((r) => r.rate))
  const week = weekdayRates(rates)
  const low = week.reduce<(typeof week)[number] | null>((a, b) => (!a || b.rate < a.rate ? b : a), null)
  const high = week.reduce<(typeof week)[number] | null>((a, b) => (!a || b.rate > a.rate ? b : a), null)
  const slipDay = low && high && high.rate - low.rate >= SLIP_DAY ? weekdayName(low.weekday, language) : undefined
  const slipSubject = subjects
    .flatMap((s) => {
      const [before, last] = [s.tests.at(-2), s.tests.at(-1)]
      return before && last ? [{ subject: s.subject, fall: classAverage(before) - classAverage(last) }] : []
    })
    .filter((s) => s.fall >= SLIP_SUBJECT)
    .sort((a, b) => b.fall - a.fall)[0]?.subject

  const headline =
    whole === null
      ? t('classroom.progress.headlineNone', { name })
      : [
          t('classroom.progress.headline', { name, rate: Math.round(whole) }),
          slipDay && slipSubject
            ? t('classroom.progress.slipBoth', { day: slipDay, subject: slipSubject })
            : slipDay
              ? t('classroom.progress.slipDay', { day: slipDay })
              : slipSubject
                ? t('classroom.progress.slipSubject', { subject: slipSubject })
                : undefined,
        ]
          .filter(Boolean)
          .join(' ')
  const time = formatSchoolTime(new Date(data.readAt), { language })
  const toProgress = (extra: Record<string, string>) => navigate({ search: { tab: 'progress', ...extra } as never })
  const open = (studentId: string) => navigate({ search: { tab: 'people', student: studentId } as never })

  return (
    <div className="w-full max-w-190">
      <div className="mb-6">
        <h2 className="ef-display m-0 text-2xl leading-7.5 font-semibold text-balance md:text-phone-title1 md:leading-8.5">{headline}</h2>
        <p className="m-0 mt-1.5 text-xs leading-4 text-[rgb(var(--text-tertiary))]">
          {rates.length === 0 ? t('classroom.progress.asOfNone', { time }) : t('classroom.progress.asOf', { time, count: rates.length })}
        </p>
      </div>

      <section className="mb-6" aria-label={t('classroom.progress.look')}>
        <h3 className="ef-display m-0 mb-2 ms-1 text-lg leading-6.5 font-semibold">{t('classroom.progress.look')}</h3>
        {look.length === 0 ? (
          <p className="m-0 mx-1 text-phone-footnote text-[rgb(var(--text-secondary))]">
            {t(rates.length === 0 ? 'classroom.progress.lookEmpty' : 'classroom.progress.lookNone')}
          </p>
        ) : (
          <>
            <ul className="m-0 list-none divide-y divide-[rgb(var(--separator))] overflow-hidden rounded-[16px] bg-[rgb(var(--background-secondary))] p-0 shadow-raised">
              {look.map((item) => (
                <LookRow key={item.studentId} item={item} onOpen={() => open(item.studentId)} />
              ))}
            </ul>
            {data.students.length > look.length && (
              <p className="m-0 mx-1 mt-2 text-xs leading-4 text-[rgb(var(--text-tertiary))]">
                {t('classroom.progress.rest', { count: data.students.length - look.length, shown: look.length, total: data.students.length })}
              </p>
            )}
          </>
        )}
      </section>

      <section className={card} aria-label={t('classroom.progress.present')}>
        <h3 className={cardTitle}>{t('classroom.progress.present')}</h3>
        <p className={hint}>{t(rates.length === 0 ? 'classroom.progress.presentEmpty' : 'classroom.progress.presentHint')}</p>
        <DayStrip from={data.from} to={data.to} today={data.today} rates={rates} calendar={data.calendar} bs={data.calendarSystem === 'bikram_sambat'} />
        {rates.length > 0 && (
          <div className="mt-5.5 grid items-end gap-3 border-t border-[rgb(var(--separator))] pt-4.5 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)] md:gap-6">
            <Weekdays week={week} low={slipDay ? low!.weekday : undefined} label={low ? t('classroom.progress.weekdayLabel', { day: weekdayName(low.weekday, language), rate: low.rate }) : ''} />
            <p className="m-0 text-phone-footnote text-[rgb(var(--text-secondary))]">
              {[
                slipDay ? t('classroom.progress.weekdaySay', { low: slipDay, high: weekdayName(high!.weekday, language), count: high!.rate - low!.rate }) : undefined,
                t('classroom.progress.lowest', { date: formatSchoolDate(rates.reduce((a, b) => (b.rate < a.rate ? b : a)).date, 'monthDay') }),
              ]
                .filter(Boolean)
                .join(' ')}
            </p>
          </div>
        )}
        <button type="button" className={railMore} onClick={() => toProgress({ lens: 'register' })}>
          {t('classroom.progress.register')}
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </section>

      <section className={card} aria-label={t('classroom.progress.subjects')}>
        <h3 className={cardTitle}>{t('classroom.progress.subjects')}</h3>
        <p className={hint}>{t(subjects.length === 0 ? 'classroom.progress.subjectsEmpty' : 'classroom.progress.subjectsHint')}</p>
        {subjects.length > 0 && <Subjects subjects={subjects} />}
        <button type="button" className={railMore} onClick={() => toProgress({ lens: 'marks' })}>
          {t('classroom.progress.scores')}
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </section>
    </div>
  )
}

function LookRow({ item, onOpen }: { item: LookItem; onOpen: () => void }) {
  const { t, i18n } = useTranslation('portal')
  const { reason } = item
  let said: string
  let trail: ReactNode = null
  if (reason.kind === 'away') {
    said = reason.weekday
      ? t('classroom.progress.awayOn', { count: reason.days, days: reason.weekday.days, day: weekdayName(reason.weekday.weekday, i18n.language) })
      : t('classroom.progress.away', { count: reason.days })
  } else if (reason.kind === 'late') {
    said = t('classroom.progress.lates', { count: reason.times })
  } else {
    const [a, b, c] = reason.scores.map((n) => (reason.percent ? `${n}%` : String(n)))
    said = t('classroom.progress.fell', { subject: reason.subject, a, b, c })
    trail = (
      <span className="mt-0.5 text-phone-footnote text-[rgb(var(--text-secondary))] tabular-nums" aria-hidden="true">
        {a} › {b} › <b className="text-[rgb(var(--state-warning-fg))]">{c}</b>
      </span>
    )
  }
  const falling = reason.kind === 'falling'
  return (
    <li className="flex items-center gap-3 px-4 py-3.5">
      <Avatar name={item.name} decorative className="self-start" />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-phone-subhead font-semibold">{item.name}</span>
        <span className="text-phone-footnote text-[rgb(var(--text-secondary))]">{said}</span>
        {trail}
      </span>
      <JobChip
        icon={falling ? <ChartNoAxesColumn aria-hidden="true" /> : <UserCheck aria-hidden="true" />}
        label={t(falling ? 'classroom.progress.seeScoresFor' : 'classroom.progress.seeAttendanceFor', { name: item.name })}
        onSelect={onOpen}
      >
        {t(falling ? 'classroom.progress.seeScores' : 'classroom.progress.seeAttendance')}
      </JobChip>
    </li>
  )
}

/** One row per month of the term, one bar per school day. */
function DayStrip({ from, to, today, rates, calendar, bs }: { from: string; to: string; today: string; rates: readonly DayRate[]; calendar: readonly { date: string; isInstructionalDay: boolean }[]; bs: boolean }) {
  const { i18n } = useTranslation('portal')
  const byDay = new Map(rates.map((r) => [r.date, r.rate]))
  const open = new Map(calendar.map((d) => [d.date.slice(0, 10), d.isInstructionalDay]))
  const monthName = (day: string) => {
    const b = bs ? bsOf(day) : null
    return b ? bsMonthName(b.month, i18n.language) : new Intl.DateTimeFormat(i18n.language, { month: 'long', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))
  }
  const months: { name: string; days: string[] }[] = []
  for (let day = from; from && day <= to; day = addIsoDays(day, 1)) {
    const month = monthName(day)
    if (months.at(-1)?.name !== month) months.push({ name: month, days: [] })
    months.at(-1)!.days.push(day)
  }
  return (
    <div className="grid grid-cols-[64px_minmax(0,1fr)] items-end gap-x-3 gap-y-2.5" aria-hidden="true">
      {months.map((m) => (
        <div key={m.days[0]} className="contents">
          <span className="text-xs leading-4 font-semibold text-[rgb(var(--text-secondary))]">{m.name}</span>
          <span className="grid h-8.5 grid-cols-[repeat(32,minmax(0,1fr))] items-end gap-0.5">
            {m.days.map((day) => {
              const rate = byDay.get(day)
              const weekend = weekdayOf(day) === 0 || weekdayOf(day) === 6
              const instructional = open.get(day) ?? !weekend
              if (rate !== undefined) {
                return (
                  <i
                    key={day}
                    data-day={day}
                    className={cn('min-w-0 rounded-[2px]', day === today ? 'bg-[rgb(var(--text-primary))]' : rate < THIN_DAY ? 'bg-[rgb(var(--state-warning-fg))]' : 'bg-[rgb(var(--text-tertiary))] opacity-60')}
                    style={{ height: `${Math.min(100, Math.max(12, (rate - 80) * 5))}%` }}
                  />
                )
              }
              // A closed weekday is a thin line; a weekend and a day nobody marked are a gap.
              return <i key={day} className={cn('min-w-0 rounded-[2px]', !instructional && !weekend && 'h-0.75 bg-[rgb(var(--separator))]')} />
            })}
          </span>
        </div>
      ))}
    </div>
  )
}

function Weekdays({ week, low, label }: { week: { weekday: number; rate: number }[]; low: number | undefined; label: string }) {
  const { i18n } = useTranslation('portal')
  return (
    <div className="flex justify-start gap-4" role="img" aria-label={label}>
      {week.map((d) => (
        <span key={d.weekday} className="flex flex-col items-center gap-1">
          <span className="flex h-12 w-5.5 items-end">
            <i
              className={cn('block w-full rounded-[3px]', d.weekday === low ? 'bg-[rgb(var(--state-warning-fg))]' : 'bg-[rgb(var(--text-tertiary))] opacity-60')}
              style={{ height: `${Math.min(100, Math.max(12, (d.rate - 80) * 5))}%` }}
            />
          </span>
          <b className={cn('text-xs leading-4 font-semibold tabular-nums', d.weekday === low && 'text-[rgb(var(--state-warning-fg))]')}>{d.rate}%</b>
          <small className="text-xs leading-3.5 text-[rgb(var(--text-secondary))]">{weekdayName(d.weekday, i18n.language, 'short')}</small>
        </span>
      ))}
    </div>
  )
}

function Subjects({ subjects }: { subjects: readonly SubjectTests[] }) {
  const { t } = useTranslation('portal')
  // The two tests are named where every subject calls them the same.
  const shared = (at: number) => {
    const names = new Set(subjects.map((s) => s.tests.at(at)?.name))
    const [only] = names
    return names.size === 1 ? only : undefined
  }
  const compared = subjects.some((s) => s.tests.length > 1)
  return (
    <>
      <div className="grid grid-cols-[minmax(80px,140px)_minmax(0,1fr)_44px_40px] items-center gap-x-2 gap-y-3 md:gap-x-3">
        {subjects.map((s) => {
          const last = classAverage(s.tests.at(-1)!)
          const before = s.tests.length > 1 ? classAverage(s.tests.at(-2)!) : null
          const change = before === null ? null : last - before
          const low = change !== null && change <= -SLIP_SUBJECT
          return (
            <div key={s.subject} className="contents">
              <span className="truncate text-phone-footnote font-medium">{s.subject}</span>
              <span
                className="relative h-5"
                role="img"
                aria-label={before === null ? t('classroom.progress.subjectLabelOne', { subject: s.subject, now: last }) : t('classroom.progress.subjectLabel', { subject: s.subject, now: last, was: before })}
              >
                <span className="absolute inset-x-0 top-2.25 h-0.5 rounded-[2px] bg-[rgb(var(--background-tertiary))]" />
                <span className={cn('absolute top-1.75 left-0 h-1.5 rounded-full', low ? 'bg-[rgb(var(--state-warning-fg))]' : 'bg-[rgb(var(--text-primary))]')} style={{ width: `${last}%` }} />
                {before !== null && (
                  <span className="absolute top-1.25 -ms-1.25 size-2.5 rounded-full bg-[rgb(var(--background-secondary))] ring-2 ring-[rgb(var(--text-tertiary))] ring-inset" style={{ left: `${before}%` }} />
                )}
              </span>
              <span className="text-end text-phone-footnote font-semibold tabular-nums">{last}%</span>
              <span className={cn('text-end text-xs tabular-nums', low ? 'font-semibold text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--text-secondary))]')}>
                {change === null ? '' : change === 0 ? t('classroom.progress.same') : `${change > 0 ? '+' : '−'}${Math.abs(change)}`}
              </span>
            </div>
          )
        })}
      </div>
      <p className="m-0 mt-3 flex flex-wrap items-center gap-4 text-xs text-[rgb(var(--text-secondary))]">
        <span className="inline-flex items-center gap-1">
          <i className="h-1.5 w-3.5 rounded-[3px] bg-[rgb(var(--text-primary))]" aria-hidden="true" />
          {shared(-1) ?? t('classroom.progress.latest')}
        </span>
        {compared && (
          <span className="inline-flex items-center gap-1">
            <i className="size-2.5 rounded-full ring-2 ring-[rgb(var(--text-tertiary))] ring-inset" aria-hidden="true" />
            {shared(-2) ?? t('classroom.progress.before')}
          </span>
        )}
      </p>
    </>
  )
}
