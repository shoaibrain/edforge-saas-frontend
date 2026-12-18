/**
 * A student's or parent's Today (SET-B10, C1): the day the server resolved for
 * the child's grade, from `GET /shift-profile`. The timetable route is
 * staff-only, so this is the one read that can say what today looks like.
 *
 * The list is the bell's own blocks in order: each course where a class meets,
 * a free period where an academic block has no class, and the breaks between.
 * A block is matched by `classPeriodId`, never by a period name. The "Results
 * in N days" line appears only when the server gives a report card date.
 * With `classTo`, each class opens that class's page under the family's Today.
 */
import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { schoolToday, localDigits } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { ContentSection, DashedDivider, Skeleton } from '@edforge/ui'
import type { ShiftProfileResponseDto } from '@edforge/types/scheduling'
import { clockIn, weekdayOf } from '../../lib/teacher-day'
import { nextReportCard, shiftDay, type ShiftDayRow } from '../../lib/shift-day'
import { useSettings } from '../../lib/shell-context'
import type { StudentSection } from '../../hooks/useStudentSections'

export interface TodayTimelineProps {
  profile: ShiftProfileResponseDto | null
  sections?: StudentSection[]
  loading?: boolean
  error?: boolean
  onRetry?: () => void
  /** "HH:MM" in the school's zone; tests pass it, the page reads the clock. */
  now?: string
  /** AD day, YYYY-MM-DD; defaults to the profile's date. */
  today?: string
  /** The next report card date the server gives, or null. */
  resultDate?: string | null
  staggerIndex?: number
  heading?: string
  emptyMessage?: { line1: string; line2?: string }
  /** The family's class route, e.g. `/parent-portal/class/$sectionId`. */
  classTo?: '/parent-portal/class/$sectionId' | '/student-portal/class/$sectionId'
}

function subOf(row: ShiftDayRow): string | null {
  if (row.kind === 'class') {
    return [row.teacherName, row.room].filter(Boolean).join(' · ') || null
  }
  return row.kind === 'free' ? row.name : null
}

export function TodayTimeline({
  profile,
  sections = [],
  loading = false,
  error = false,
  onRetry,
  now: nowProp,
  today: todayProp,
  resultDate,
  staggerIndex = 2,
  heading,
  emptyMessage,
  classTo,
}: TodayTimelineProps) {
  const { t, i18n } = useTranslation('portal')
  const settings = useSettings()
  const today = todayProp ?? profile?.date ?? schoolToday(settings.timezone)
  const now = nowProp ?? clockIn(settings.timezone)
  const rows = profile?.bell
    ? shiftDay({
        periods: profile.bell.periods,
        weekday: weekdayOf(today),
        now,
        sections: sections.map((s) => ({
          sectionId: s.sectionId,
          name: s.sectionName,
          courseName: s.courseName,
          courseCode: s.courseCode,
          room: s.room ?? s.roomNumber ?? null,
          teacherName: s.teacherName ?? null,
          meetings: s.meetings,
          classPeriodId: s.periodId ?? null,
        })),
      })
    : []
  const report = resultDate ? nextReportCard([{ reportCardDate: resultDate }], today) : null
  const digits = (n: number) => localDigits(n, i18n.language)
  const title = heading ?? t('schedule.today')
  const source = profile?.bell ? t(`schedule.bellSource.${profile.bell.source}`) : undefined

  if (loading) {
    return (
      <ContentSection staggerIndex={staggerIndex}>
        <Skeleton className="h-5 w-40 mb-3" />
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </div>
      </ContentSection>
    )
  }

  if (error) {
    return (
      <ContentSection heading={title} staggerIndex={staggerIndex}>
        <div className="mt-4 rounded-[22px] border border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))] p-8 text-center shadow-[var(--elevation-raised)]">
          <p className="text-sm text-[rgb(var(--text-secondary))]">{t('schedule.loadFailed')}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 min-h-11 rounded-full border border-[rgb(var(--border-primary)/0.4)] px-5 text-sm font-medium text-[rgb(var(--text-primary))]"
            >
              {t('empty.retry')}
            </button>
          )}
        </div>
      </ContentSection>
    )
  }

  if (!profile?.bell) {
    const line1 = !profile
      ? t('schedule.noTimetable')
      : profile.reason || emptyMessage?.line1 || t('schedule.noClassesToday')
    return (
      <ContentSection heading={title} subheading={source} staggerIndex={staggerIndex}>
        <EmptyCard line1={line1} line2={emptyMessage?.line2} />
      </ContentSection>
    )
  }

  const shiftName = profile.bell.name
  const subheading: ReactNode = (
    <>
      {shiftName && <span className="font-medium text-[rgb(var(--text-secondary))]">{shiftName}</span>}
      {shiftName && source && ' · '}
      {source}
    </>
  )

  if (rows.length === 0) {
    return (
      <ContentSection heading={title} subheading={subheading} staggerIndex={staggerIndex}>
        <EmptyCard line1={emptyMessage?.line1 ?? t('schedule.noClassesToday')} line2={emptyMessage?.line2} />
      </ContentSection>
    )
  }

  return (
    <ContentSection
      heading={title}
      subheading={subheading}
      staggerIndex={staggerIndex}
    >
      {report && (
        <p className="mt-2 text-xs text-[rgb(var(--text-tertiary))]">
          {report.days === 0 ? t('schedule.resultsToday') : t('schedule.resultsIn', { count: report.days, n: digits(report.days) })}
        </p>
      )}
      <div className="mt-4 rounded-[22px] border border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))] px-8 py-7 shadow-[var(--elevation-raised)]">
        <ol className="m-0 list-none p-0">
          {rows.map((row, i) => {
            const sub = subOf(row)
            const isClass = row.kind === 'class'
            return (
              <li key={row.key} className={row.status === 'done' ? 'opacity-50' : undefined}>
                {i > 0 && <DashedDivider className="my-0" />}
                <div className="grid items-center gap-4 py-4" style={{ gridTemplateColumns: '100px 1fr auto' }}>
                  <span className="font-mono text-xs tabular-nums tracking-[0.02em] text-[rgb(var(--text-tertiary))]">
                    {row.start.slice(0, 5)} – {row.end.slice(0, 5)}
                  </span>
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span
                      aria-hidden="true"
                      className={
                        row.status === 'now'
                          ? 'h-2.5 w-2.5 shrink-0 rounded-full bg-[rgb(var(--state-success-fg))] ring-[3px] ring-[rgb(var(--state-success-bg))]'
                          : `h-2.5 w-2.5 shrink-0 rounded-full ${isClass ? 'bg-[rgb(var(--text-tertiary))]' : 'border border-[rgb(var(--text-tertiary))]'}`
                      }
                    />
                    <div className="min-w-0">
                      <p
                        className={
                          isClass
                            ? 'm-0 truncate font-display text-xl font-medium tracking-[-0.01em] text-[rgb(var(--text-primary))]'
                            : 'm-0 truncate text-sm font-medium text-[rgb(var(--text-secondary))]'
                        }
                      >
                        {isClass && classTo && row.sectionId ? (
                          <Link to={classTo} params={{ sectionId: row.sectionId }} data-class-link="" className="text-inherit underline-offset-4 hover:underline focus-visible:underline">
                            {row.courseName || row.name}
                          </Link>
                        ) : isClass ? (
                          row.courseName || row.name
                        ) : row.kind === 'free' ? (
                          t('schedule.free')
                        ) : (
                          row.name
                        )}
                      </p>
                      {sub && (
                        <p className="mt-0.5 text-xs text-[rgb(var(--text-tertiary))]">{sub}</p>
                      )}
                    </div>
                  </div>
                  <div>
                    {row.status === 'now' && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[rgb(var(--background-tertiary))] px-2.5 py-1 font-mono text-xs font-medium uppercase tracking-[0.1em] text-[rgb(var(--state-success-fg))]">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[rgb(var(--state-success-fg))]" />
                        {t('schedule.now')}
                      </span>
                    )}
                    {row.status === 'done' && (
                      <span className="font-mono text-xs uppercase tracking-[0.1em] text-[rgb(var(--text-tertiary))]">
                        {t('schedule.done')}
                      </span>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
      </div>
    </ContentSection>
  )
}

function EmptyCard({ line1, line2 }: { line1: string; line2?: string }) {
  return (
    <div className="mt-4 rounded-[22px] border border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))] px-8 py-10 text-center shadow-[var(--elevation-raised)]">
      <p className="mb-1.5 font-display text-lg font-normal italic text-[rgb(var(--text-secondary))]">{line1}</p>
      {line2 && <p className="text-xs text-[rgb(var(--text-tertiary))]">{line2}</p>}
    </div>
  )
}
