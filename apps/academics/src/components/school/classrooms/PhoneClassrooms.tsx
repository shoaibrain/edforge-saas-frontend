/**
 * The classroom list on a phone (/classrooms, #717 spec §5.3): one row per
 * open classroom, grouped by grade, with the class teacher, how many students
 * and today's attendance, tapping through to the classroom. A teacher's own
 * classrooms come first.
 *
 * No per-classroom reads (P6): today's counts come from the one attendance
 * overview read the attendance board uses. The tiles, the list grid and the
 * quick look stay on larger screens.
 */
import { useContext, useEffect, useMemo, useState } from 'react'
import { useNavigate, useRouter, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ABACContext } from '@edforge/abac'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { schoolToday } from '@edforge/date-utils'
import { FilterSheet, GroupedList, MobileCardList, MobileCardRow, MobilePageFrame, SearchBar, StatusBadge, type FilterValue } from '@edforge/ui'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { sortGradeCodes } from '../../../schemas/course.form'
import { useAcademicYears } from '../../../hooks/useSchool'
import { flattenSectionPages, useSections } from '../../../hooks/useSections'
import { flattenCoursePages, useCourses } from '../../../hooks/useCourses'
import { useAttendanceOverview } from '../../../hooks/useAttendance'
import { staffKeys } from '../../../hooks/useStaff'
import { getOwnStaffId } from '../../../services/staff.service'
import { gradeName } from '../curriculum/labels'

const SEARCH_FROM = 25

interface Row {
  id: string
  title: string
  teacher: string
  grade: string
  students: number
  recorded: number | null
  mine: boolean
}

function useEveryPage(query: { hasNextPage?: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown }) {
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])
}

export function PhoneClassrooms() {
  const { t, formatNumber } = useAcademicsI18n()
  const navigate = useNavigate()
  const router = useRouter()
  const search = useSearch({ strict: false }) as { grade?: string }
  const schoolId = useActiveSchoolId() || ''
  const today = schoolToday(getSchoolContext().resolvedSettings?.timezone)
  const userId = useContext(ABACContext)?.user?.id
  const [query, setQuery] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const grade = search.grade ?? null

  const years = useAcademicYears(schoolId)
  const yearId = (years.data ?? []).find((y) => y.isCurrent)?.yearId ?? ''
  const sectionsQuery = useSections({ schoolId, filters: { academicYearId: yearId }, limit: 200, enabled: !!yearId })
  useEveryPage(sectionsQuery)
  const coursesQuery = useCourses({ schoolId, limit: 100 })
  useEveryPage(coursesQuery)
  const overview = useAttendanceOverview({ schoolId, academicYearId: yearId, date: today, enabled: !!yearId })
  const own = useQuery({ queryKey: staffKeys.own(userId ?? ''), queryFn: () => getOwnStaffId(userId!), enabled: !!userId, staleTime: Infinity, retry: false })
  const staffId = own.data ?? null

  const rows = useMemo<Row[]>(() => {
    const courses = new Map(flattenCoursePages(coursesQuery.data).map((c) => [c.courseId, c]))
    const counts = overview.data ? new Map(overview.data.sectionCompletion.sections.map((s) => [s.sectionId, s.recordedCount])) : null
    return flattenSectionPages(sectionsQuery.data)
      .filter((s) => s.isActive)
      .map((s) => ({
        id: s.sectionId,
        title: s.sectionName || `${s.courseName || s.courseCode || ''} ${s.sectionNumber}`.trim(),
        teacher: s.primaryTeacherName ?? '',
        grade: sortGradeCodes(courses.get(s.courseId ?? '')?.gradeLevels ?? [])[0] ?? '',
        students: s.currentEnrollment ?? 0,
        recorded: counts ? counts.get(s.sectionId) ?? 0 : null,
        mine: !!staffId && (s.primaryTeacherId === staffId || (s.coTeacherIds ?? []).includes(staffId)),
      }))
  }, [sectionsQuery.data, coursesQuery.data, overview.data, staffId])

  const q = query.trim().toLowerCase()
  const shown = rows.filter((r) => (!grade || r.grade === grade) && (!q || r.title.toLowerCase().includes(q) || r.teacher.toLowerCase().includes(q)))
  const byTitle = (a: Row, b: Row) => a.title.localeCompare(b.title, undefined, { numeric: true })
  const groups = (() => {
    const out: Array<{ key: string; label: string; rows: Row[] }> = []
    const mine = shown.filter((r) => r.mine).sort(byTitle)
    if (mine.length > 0) out.push({ key: 'mine', label: t('classrooms.phone.yours'), rows: mine })
    const rest = shown.filter((r) => !r.mine)
    const by = new Map<string, Row[]>()
    for (const r of rest) by.set(r.grade, [...(by.get(r.grade) ?? []), r])
    const order = sortGradeCodes([...by.keys()].filter(Boolean))
    if (by.has('')) order.push('')
    for (const g of order) out.push({ key: g || 'none', label: g ? gradeName(g, t) : t('classrooms.phone.noGrade'), rows: (by.get(g) ?? []).sort(byTitle) })
    return out
  })()

  const gradesHere = sortGradeCodes([...new Set(rows.map((r) => r.grade).filter(Boolean))])
  const open = (id: string) => {
    const to = { to: '/classrooms/$sectionId', params: { sectionId: id } } as const
    return { href: router.buildLocation(to as never).publicHref, onPress: () => void navigate(to as never) }
  }
  const loading = years.isLoading || sectionsQuery.isLoading
  const n = (v: number) => formatNumber(v)

  return (
    <MobilePageFrame
      title={t('classrooms.phone.listTitle')}
      titleDisplay="hidden"
      accessory={
        rows.length > SEARCH_FROM || gradesHere.length > 1 ? (
          <SearchBar
            value={query}
            onChange={setQuery}
            placeholder={t('classrooms.phone.listSearch')}
            debounceMs={0}
            minChars={1}
            filterCount={grade ? 1 : 0}
            onOpenFilters={gradesHere.length > 1 ? () => setFiltersOpen(true) : undefined}
          />
        ) : undefined
      }
    >
      {loading || shown.length === 0 ? (
        <MobileCardList
          items={[]}
          getKey={() => ''}
          renderRow={() => <MobileCardRow title="" />}
          state={loading ? 'loading' : 'empty'}
          empty={{ title: rows.length === 0 ? t('school.gradebook.noClassrooms') : t('classrooms.phone.noMatch') }}
        />
      ) : (
        groups.map((g) => (
          <GroupedList key={g.key} header={g.label}>
            {g.rows.map((r) => (
              <MobileCardRow
                key={r.id}
                title={r.title}
                meta={[r.teacher, t('classrooms.phone.studentsCount', { count: r.students, value: n(r.students) })].filter(Boolean).join(' · ')}
                trailing={
                  r.recorded === null ? undefined : r.recorded > 0 ? (
                    <StatusBadge tone={r.recorded >= r.students ? 'success' : 'warning'}>{t('classrooms.phone.ofMarked', { recorded: n(r.recorded), total: n(r.students) })}</StatusBadge>
                  ) : (
                    <StatusBadge tone="warning">{t('classrooms.phone.notTakenShort')}</StatusBadge>
                  )
                }
                {...open(r.id)}
              />
            ))}
          </GroupedList>
        ))
      )}
      <FilterSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        value={{ grade: grade ?? '' }}
        resetValue={{ grade: '' }}
        sections={[{ id: 'grade', label: t('classrooms.phone.gradeFilter'), type: 'single', options: [{ value: '', label: t('classrooms.phone.allGrades') }, ...gradesHere.map((g) => ({ value: g, label: gradeName(g, t) }))] }]}
        onApply={(v: FilterValue) => {
          const next = String(v.grade ?? '')
          void navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, grade: next || undefined })) as never, replace: true })
          setFiltersOpen(false)
        }}
      />
    </MobilePageFrame>
  )
}
