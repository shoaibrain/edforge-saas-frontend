/**
 * The school's attendance board on a phone (/classrooms?tab=attendance):
 * one row per classroom, grouped by grade, saying whether today's roll is
 * taken ("38 of 41 marked") or not, and opening that classroom's Take
 * attendance step. The monthly report and the day's export sit behind the
 * ⋯ menu.
 *
 * Bandwidth (#717 P6): the desktop board reads every classroom's roster and
 * day separately; this one reads the attendance overview once, which already
 * carries each classroom's recorded and enrolled counts, plus the classroom
 * and course lists the rest of Academics shares from the cache.
 */
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useRouter, useSearch } from '@tanstack/react-router'
import { ChevronDown } from 'lucide-react'
import {
  DateInput,
  Figure,
  GroupedList,
  InlineAlert,
  ListRow,
  MobileCardRow,
  MoreMenu,
  Sheet,
  StatusBadge,
  cn,
  figureAttrs,
  focusRingInset,
} from '@edforge/ui'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { csvCell } from '@edforge/ui/csv'
import { formatSchoolDate, schoolToday, addIsoDays } from '@edforge/date-utils'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { sortGradeCodes } from '../../../schemas/course.form'
import { downloadCsv, gradesLabel } from '../../../lib/school/classrooms'
import { classroomsToday, isTaken, schoolMarked } from '../../../lib/school/attendance'
import { useAttendanceOverview, useCalendarDate } from '../../../hooks/useAttendance'
import { flattenSectionPages, useSections } from '../../../hooks/useSections'
import { flattenCoursePages, useCourses } from '../../../hooks/useCourses'
import { useAcademicYears } from '../../../hooks/useSchool'
import { NoCurrentAcademicYearEmptyState } from '../../common'
import { classroomTitle } from '../../../lib/classroom-title'

interface BoardSearch {
  year?: string
  mode?: 'report'
  date?: string
}

interface BoardRow {
  id: string
  title: string
  teacher: string
  grade: string
  recorded: number
  total: number
  taken: boolean
}

function useEveryPage(query: { hasNextPage?: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown }) {
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])
}

export function PhoneAttendanceBoard() {
  const { t, i18n, formatNumber } = useAcademicsI18n()
  const language = i18n.language
  const navigate = useNavigate()
  const router = useRouter()
  const search = useSearch({ strict: false }) as BoardSearch
  const schoolId = useActiveSchoolId() || ''
  const regional = getSchoolContext().resolvedSettings
  const today = schoolToday(regional?.timezone)
  const calendar = regional?.calendarSystem ?? 'gregorian'
  const day = search.date && search.date <= today ? search.date : today
  const [dayOpen, setDayOpen] = useState(false)

  const setSearch = (patch: Partial<BoardSearch>) => navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never, replace: true })

  const years = useAcademicYears(schoolId)
  const year = (years.data ?? []).find((y) => y.yearId === search.year) ?? (years.data ?? []).find((y) => y.isCurrent) ?? null
  const yearId = year?.yearId ?? ''
  const sectionsQuery = useSections({ schoolId, filters: { academicYearId: yearId }, limit: 200, enabled: !!yearId })
  useEveryPage(sectionsQuery)
  const coursesQuery = useCourses({ schoolId, limit: 100 })
  useEveryPage(coursesQuery)
  const overview = useAttendanceOverview({ schoolId, academicYearId: yearId, date: day, enabled: !!yearId })
  const calendarDay = useCalendarDate({ schoolId, date: day, enabled: !!schoolId })
  const noSchool = calendarDay.data != null && !calendarDay.data.isInstructionalDay

  const rows = useMemo<BoardRow[]>(() => {
    const courses = new Map(flattenCoursePages(coursesQuery.data).map((c) => [c.courseId, c]))
    const counts = new Map((overview.data?.sectionCompletion.sections ?? []).map((s) => [s.sectionId, s]))
    return flattenSectionPages(sectionsQuery.data)
      .filter((s) => s.isActive)
      .map((s) => {
        const grades = sortGradeCodes(courses.get(s.courseId ?? '')?.gradeLevels ?? [])
        const c = counts.get(s.sectionId)
        const total = c?.studentCount ?? s.currentEnrollment ?? 0
        const recorded = c?.recordedCount ?? 0
        return {
          id: s.sectionId,
          title: classroomTitle(s),
          teacher: s.primaryTeacherName ?? '',
          grade: grades[0] ?? '',
          recorded,
          total,
          taken: isTaken({ studentCount: total, recordedCount: recorded, isComplete: c?.isComplete }),
        }
      })
  }, [sectionsQuery.data, coursesQuery.data, overview.data])

  const groups = useMemo(() => {
    const by = new Map<string, BoardRow[]>()
    for (const r of rows) by.set(r.grade, [...(by.get(r.grade) ?? []), r])
    const order = sortGradeCodes([...by.keys()].filter(Boolean))
    if (by.has('')) order.push('')
    return order.map((grade) => ({ grade, rows: (by.get(grade) ?? []).sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true })) }))
  }, [rows])

  const loading = years.isLoading || sectionsQuery.isLoading || (!!yearId && overview.isLoading && !overview.data)
  if (!years.isLoading && !year) return <NoCurrentAcademicYearEmptyState />

  const counts = classroomsToday(rows.map((r) => ({ studentCount: r.total, recordedCount: r.recorded, isComplete: r.taken })))
  // Students marked of the school's enrolled students (the same figure as Academics and Students), not a sum of rosters.
  const headline = schoolMarked(overview.data?.todaySummary)
  const dateText = formatSchoolDate(day, 'weekday', { calendar, language })
  const n = (v: number) => formatNumber(v)

  const open = (id: string) => {
    const to = { to: '/classrooms/$sectionId', params: { sectionId: id }, search: { tab: 'progress', mode: 'attendance', date: day === today ? undefined : day } } as const
    return { href: router.buildLocation(to as never).publicHref, onPress: () => void navigate(to as never) }
  }

  const exportDay = () => {
    const header = ['classroom', 'grades', 'teacher', 'recorded', 'students'].map((k) => t(`school.attendance.csv.${k}`))
    const lines = rows.map((r) => [r.title, r.grade ? gradesLabel([r.grade], t) : '', r.teacher, r.recorded, r.total].map(csvCell).join(','))
    downloadCsv([header.map(csvCell).join(','), ...lines].join('\r\n') + '\r\n', `attendance-${day}.csv`)
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setDayOpen(true)}
            aria-label={t('attendance.phone.day.change', { date: dateText })}
            className={cn('-mx-1 inline-flex min-h-11 items-center gap-1 rounded-lg border-0 bg-transparent px-1 text-base font-semibold text-[rgb(var(--tint))]', focusRingInset)}
          >
            {day === today ? t('attendance.phone.day.today', { date: dateText }) : dateText}
            <ChevronDown aria-hidden="true" className="h-4 w-4" />
          </button>
          {!loading && !noSchool && counts.classrooms > 0 && (
            <p className="m-0 text-sm text-[rgb(var(--text-secondary))]" {...(headline ? figureAttrs('marked', `${headline.marked}/${headline.enrolled}`) : {})}>
              <Figure name="classroomsTaken" value={`${counts.classroomsTaken}/${counts.classrooms}`}>
                {headline
                  ? t('attendance.phone.board.summary', { marked: n(headline.marked), enrolled: n(headline.enrolled), taken: n(counts.classroomsTaken), total: n(counts.classrooms) })
                  : t('attendance.phone.board.classroomsTaken', { taken: n(counts.classroomsTaken), total: n(counts.classrooms) })}
              </Figure>
            </p>
          )}
        </div>
        <MoreMenu
          label={t('attendance.phone.more.label')}
          items={[
            { label: t('attendance.phone.board.monthly'), onSelect: () => setSearch({ mode: 'report' }) },
            { label: t('school.attendance.exportDay'), onSelect: exportDay, disabled: rows.length === 0 },
          ]}
        />
      </div>

      {noSchool && <InlineAlert variant="info" title={t('classrooms.progress.roll.holidayTitle')}>{calendarDay.data?.calendarEvents?.[0]?.description || t('attendance.phone.board.noSchool')}</InlineAlert>}

      {loading ? (
        <GroupedList aria-label={t('attendance.phone.board.listLabel')}>
          {Array.from({ length: 5 }, (_, i) => (
            <li key={i} aria-hidden="true" className="flex min-h-15 items-center gap-3 px-4 py-2.5">
              <span className="flex flex-1 flex-col gap-2">
                <span className="h-3.5 w-2/3 animate-pulse rounded bg-[rgb(var(--background-tertiary))]" />
                <span className="h-3 w-1/3 animate-pulse rounded bg-[rgb(var(--background-tertiary))]" />
              </span>
            </li>
          ))}
        </GroupedList>
      ) : rows.length === 0 ? (
        <p className="m-0 rounded-xl bg-[rgb(var(--background-secondary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-secondary))]">{t('school.gradebook.noClassrooms')}</p>
      ) : (
        groups.map((g) => (
          <GroupedList key={g.grade || 'none'} header={g.grade ? gradesLabel([g.grade], t) : t('attendance.phone.board.noGrade')}>
            {g.rows.map((r) => (
              <MobileCardRow
                key={r.id}
                title={r.title}
                meta={r.teacher || undefined}
                trailing={
                  noSchool ? undefined : r.taken ? (
                    <StatusBadge tone="success">{t('attendance.phone.board.marked', { recorded: n(r.recorded), total: n(r.total) })}</StatusBadge>
                  ) : r.recorded > 0 ? (
                    <StatusBadge tone="warning">{t('attendance.phone.board.marked', { recorded: n(r.recorded), total: n(r.total) })}</StatusBadge>
                  ) : (
                    <StatusBadge tone="warning">{t('attendance.phone.board.notTaken')}</StatusBadge>
                  )
                }
                {...open(r.id)}
              />
            ))}
          </GroupedList>
        ))
      )}

      <Sheet open={dayOpen} onClose={() => setDayOpen(false)} closeOnBack title={t('attendance.phone.day.title')} padded={false}>
        <div className="flex flex-col gap-4 pb-3 pt-3">
          <GroupedList variant="plain">
            {[today, addIsoDays(today, -1)].map((d, i) => (
              <ListRow
                key={d}
                title={i === 0 ? t('classrooms.progress.roll.today') : t('attendance.phone.day.yesterday')}
                value={formatSchoolDate(d, 'monthDay', { calendar, language })}
                accessory="check"
                selected={day === d}
                onPress={() => {
                  setDayOpen(false)
                  setSearch({ date: d === today ? undefined : d })
                }}
              />
            ))}
          </GroupedList>
          <div className="px-4">
            <DateInput
              label={t('attendance.phone.day.other')}
              value={day}
              max={today}
              today={today}
              calendarSystem={calendar}
              onChange={(d) => {
                if (!d || d > today) return
                setDayOpen(false)
                setSearch({ date: d === today ? undefined : d })
              }}
            />
          </div>
        </div>
      </Sheet>
    </div>
  )
}
