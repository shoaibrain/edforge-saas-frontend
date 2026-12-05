/**
 * The classroom list on a phone (/classrooms, #717 spec §5.3): one row per
 * open classroom, grouped by grade, with the class teacher, how many students
 * and today's attendance, tapping through to the classroom. A teacher's own
 * classrooms come first.
 *
 * No per-classroom reads (P6): today's counts come from the one attendance
 * overview read the attendance board uses. The tiles, the list grid and the
 * quick look stay on larger screens.
 *
 * Upright it is the one data view (#756 §6.5): search and filters run on the
 * loaded classrooms, so the sheet's count is the rows it then shows. A lead
 * filters by Attendance and Grade, a teacher by When and Needs.
 */
import { useContext, useEffect, useMemo } from 'react'
import { useNavigate, useRouter, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ABACContext, useIsSchoolLead } from '@edforge/abac'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { schoolToday } from '@edforge/date-utils'
import {
  FilterSheet,
  GroupedList,
  ListFilterEmpty,
  ListToolbar,
  MobileCardList,
  MobileCardRow,
  MobilePageFrame,
  StatusBadge,
  decodeFilters,
  encodeFilters,
  useIsPhonePortrait,
  useListFilters,
} from '@edforge/ui'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { sortGradeCodes } from '../../../schemas/course.form'
import { useAcademicYears } from '../../../hooks/useSchool'
import { flattenSectionPages, useSections } from '../../../hooks/useSections'
import { flattenCoursePages, useCourses } from '../../../hooks/useCourses'
import { useAttendanceOverview } from '../../../hooks/useAttendance'
import { staffKeys } from '../../../hooks/useStaff'
import { getOwnStaffId } from '../../../services/staff.service'
import { classLeadGroups, classTeacherGroups, timetableDays, whenItMeets } from '../../../lib/phone-list-filters'
import { useSchoolDays } from '../../../hooks/useSchoolDays'
import { DAY_IDS } from '../../../lib/classroom-rules'
import type { SectionWave1 } from '../../../types/wave1'
import type { ClassroomsModuleSearch } from '../../../lib/school/classrooms-search'
import { gradeName } from '../curriculum/labels'

interface Row {
  id: string
  title: string
  teacher: string
  grade: string
  students: number
  recorded: number | null
  meetsToday: boolean
  meetsLater: boolean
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
  const search = useSearch({ strict: false }) as ClassroomsModuleSearch
  const schoolId = useActiveSchoolId() || ''
  const portrait = useIsPhonePortrait()
  const lead = useIsSchoolLead(schoolId)
  const today = schoolToday(getSchoolContext().resolvedSettings?.timezone)
  const userId = useContext(ABACContext)?.user?.id
  const query = search.q ?? ''

  const years = useAcademicYears(schoolId)
  const yearId = (years.data ?? []).find((y) => y.isCurrent)?.yearId ?? ''
  const sectionsQuery = useSections({ schoolId, filters: { academicYearId: yearId }, limit: 200, enabled: !!yearId })
  useEveryPage(sectionsQuery)
  const coursesQuery = useCourses({ schoolId, limit: 100 })
  useEveryPage(coursesQuery)
  const overview = useAttendanceOverview({ schoolId, academicYearId: yearId, date: today, enabled: !!yearId })
  const own = useQuery({ queryKey: staffKeys.own(userId ?? ''), queryFn: () => getOwnStaffId(userId!), enabled: !!userId, staleTime: Infinity, retry: false })
  const staffId = own.data ?? null

  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay()
  // A classroom saved with one period and no days meets on the school's days: read them only then.
  const onePeriod = flattenSectionPages(sectionsQuery.data).some((s) => !(s as SectionWave1).meetings?.length && !!s.classPeriodId)
  const schoolDays = useSchoolDays(schoolId, onePeriod)
  const dayNumbers = useMemo(() => schoolDays.days.map((d) => DAY_IDS.indexOf(d)), [schoolDays.days])
  const rows = useMemo<Row[]>(() => {
    const courses = new Map(flattenCoursePages(coursesQuery.data).map((c) => [c.courseId, c]))
    const day = overview.data ? new Map(overview.data.sectionCompletion.sections.map((s) => [s.sectionId, s])) : null
    return flattenSectionPages(sectionsQuery.data)
      .filter((s) => s.isActive)
      .map((s) => ({
        id: s.sectionId,
        title: s.sectionName || `${s.courseName || s.courseCode || ''} ${s.sectionNumber}`.trim(),
        teacher: s.primaryTeacherName ?? '',
        grade: sortGradeCodes(courses.get(s.courseId ?? '')?.gradeLevels ?? [])[0] ?? '',
        students: s.currentEnrollment ?? 0,
        recorded: day ? day.get(s.sectionId)?.recordedCount ?? 0 : null,
        ...whenItMeets(timetableDays(s as SectionWave1, dayNumbers), weekday),
        mine: !!staffId && (s.primaryTeacherId === staffId || (s.coTeacherIds ?? []).includes(staffId)),
      }))
  }, [sectionsQuery.data, coursesQuery.data, overview.data, staffId, weekday, dayNumbers])

  const gradesHere = useMemo(() => sortGradeCodes([...new Set(rows.map((r) => r.grade).filter(Boolean))]), [rows])
  const groupsDef = useMemo(
    () => (lead ? classLeadGroups(t, rows, gradesHere, (g) => gradeName(g, t)) : classTeacherGroups(t, rows)),
    [lead, t, rows, gradesHere],
  )
  const set = (patch: Partial<ClassroomsModuleSearch>) => void navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never, replace: true })
  const value = useMemo(() => decodeFilters(search.filters), [search.filters])
  const filters = useListFilters(groupsDef, value, (next) => set({ filters: encodeFilters(next) }))
  const q = query.trim().toLowerCase()
  const searched = rows.filter((r) => !q || r.title.toLowerCase().includes(q) || r.teacher.toLowerCase().includes(q))
  const shown = filters.filter(searched)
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

  const open = (id: string) => {
    const to = { to: '/classrooms/$sectionId', params: { sectionId: id } } as const
    return { href: router.buildLocation(to as never).publicHref, onPress: () => void navigate(to as never) }
  }
  const loading = years.isLoading || sectionsQuery.isLoading
  const n = (v: number) => formatNumber(v)

  const listName = t('phoneLists.classes.list')

  return (
    <MobilePageFrame
      title={t('classrooms.phone.listTitle')}
      chrome={portrait ? 'root' : undefined}
      titleDisplay="hidden"
      accessory={
        <ListToolbar
          listName={listName}
          search={query}
          onSearch={(next) => set({ q: next || undefined })}
          debounceMs={0}
          minChars={1}
          chips={filters.chips}
          onRemoveChip={filters.remove}
          onOpenFilters={filters.openSheet}
        />
      }
    >
      {!loading && rows.length > 0 && shown.length === 0 ? (
        <ListFilterEmpty listName={listName} onClear={() => set({ q: undefined, filters: undefined })} />
      ) : loading || shown.length === 0 ? (
        <MobileCardList
          items={[]}
          getKey={() => ''}
          renderRow={() => <MobileCardRow title="" />}
          state={loading ? 'loading' : 'empty'}
          empty={{ title: t('school.gradebook.noClassrooms') }}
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
                  // A classroom that does not meet today owes no register, so it is not "Not taken".
                  r.recorded === null || (r.recorded === 0 && !r.meetsToday) ? undefined : r.recorded > 0 ? (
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
        open={filters.open}
        onClose={filters.closeSheet}
        sections={filters.sections}
        value={filters.value}
        onApply={filters.apply}
        resultCount={(draft) => filters.filter(searched, draft).length}
      />
    </MobilePageFrame>
  )
}
