/**
 * What a school that has not had its first day yet already holds, read step by
 * step (design shell/today/new-school). Every read stands still once the school
 * year has begun, so an open school asks for nothing more.
 */
import { formatSchoolDate } from '@edforge/date-utils'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { countKeys, figureValue, useFamiliesEnrolled, useSectionsSummary, useStaffSummary, useStudentsEnrolled } from '@edforge/api-client/hooks'
import { schoolConfigurationKey } from '@edforge/api-client/school-reads'
import { useFeeStructures } from '@edforge/finance-services'
import { useClassPeriods } from '../../../hooks/useClassPeriods'
import { useHomeAcademicYear } from '../../../hooks/useHomeData'
import { useSchoolTimetable } from '../../../hooks/useSchoolTimetable'
import { tenantService } from '../../../services/tenant.service'
import { newSchoolView, weekWords, type NewSchoolView, type SetupStep } from './model/new-school'
import { clock, plural } from './model/words'

interface Homeroom {
  name: string
  grade: string
  teacherId: string
  teacher: string
}

interface SetUp {
  step: SetupStep
  title: string
  line: string
}

export type NewSchool =
  | { state: 'ordinary' }
  | { state: 'loading' }
  | { state: 'failed'; retry: () => void }
  | {
      state: 'setup'
      view: Extract<NewSchoolView, { next: SetupStep }>
      school: string
      /** The classrooms, as "3 A" under grade "3". */
      classes: readonly { name: string; grade: string; teacher: string }[]
      done: readonly SetUp[]
    }
  | {
      state: 'countdown'
      firstDay: string
      /** "09:30", the first bell, when the school day is read. */
      firstBell: string | null
      students: number
      homerooms: readonly Homeroom[]
    }
  | { state: 'first-morning' }

const longDate = (day: string) => formatSchoolDate(day.slice(0, 10), 'long')

export function useNewSchool(schoolId: string, today: string): NewSchool {
  const queries = useQueryClient()
  const current = useHomeAcademicYear(schoolId)
  // An open school: its year began before today. Nothing below is read for it.
  const begun = !!current.data?.startDate && current.data.startDate.slice(0, 10) < today
  // Only a year that was read says whether the school is new (null: it has none). A read that failed or
  // waits for the connection says nothing.
  const candidate = current.data !== undefined && !begun
  const id = candidate ? schoolId : ''

  const years = useQuery({ queryKey: ['new-school-years', schoolId], queryFn: () => tenantService.getAcademicYears(schoolId), enabled: candidate })
  const first = [...(years.data ?? [])].sort((a, b) => a.startDate.localeCompare(b.startDate))[0]
  const ranBefore = (years.data ?? []).some((y) => y.endDate.slice(0, 10) < today)
  const firstDay = first?.startDate.slice(0, 10) ?? null
  const before = candidate && years.isSuccess && !ranBefore && (!firstDay || today < firstDay)
  const opening = candidate && years.isSuccess && !ranBefore && firstDay === today
  const on = before ? schoolId : ''
  const yearId = before ? (first?.id ?? '') : ''

  const school = useQuery({ queryKey: ['new-school-details', schoolId], queryFn: () => tenantService.getSchool(schoolId), enabled: before })
  const config = useQuery({ queryKey: schoolConfigurationKey(on), queryFn: () => tenantService.getSchoolConfiguration(on), enabled: before })
  const terms = useQuery({ queryKey: ['new-school-terms', on, yearId], queryFn: () => tenantService.getGradingPeriods(on, yearId), enabled: before && !!yearId })
  const sections = useSectionsSummary(on, {}, { canRead: before })
  const bell = useClassPeriods(on, before)
  const staff = useStaffSummary(on, { canRead: before })
  const students = useStudentsEnrolled(on, yearId, { canRead: before && !!yearId })
  const families = useFamiliesEnrolled(on, yearId, { canRead: before && !!yearId })
  const timetable = useSchoolTimetable(on, firstDay ?? '', before && !!firstDay)
  const fees = useFeeStructures(on)

  if (current.isLoading) return { state: 'loading' }
  if (!candidate || !id) return { state: 'ordinary' }
  if (years.isError) return { state: 'ordinary' }
  if (!years.isSuccess) return { state: 'loading' }
  if (opening) return { state: 'first-morning' }
  if (!before) return { state: 'ordinary' }

  const retry = () => void Promise.all([school.refetch(), config.refetch(), terms.refetch(), sections.refetch(), bell.refetch(), staff.refetch(), queries.refetchQueries({ queryKey: countKeys.enrollment(on, yearId) }), timetable.refetch(), fees.refetch()])
  if (school.isError || bell.isError || fees.isError || (firstDay && timetable.isError) || sections.state === 'failed' || staff.state === 'failed' || students.state === 'unavailable') return { state: 'failed', retry }
  const waiting = school.isLoading || config.isLoading || terms.isLoading || sections.state === 'loading' || bell.isLoading || staff.state === 'loading' || students.state === 'loading' || (!!firstDay && timetable.isLoading) || fees.isLoading
  if (waiting || !school.data) return { state: 'loading' }
  // "No classes", and "no staff" are said only of lists that were read.
  if (sections.state !== 'ready' || staff.state !== 'ready') return { state: 'failed', retry }

  // A register classroom has no course; the subject classrooms stand on top of it.
  const registers = (sections.data?.items ?? []).filter((s) => !s.courseId)
  const periods = [...(bell.data?.items ?? [])].sort((a, b) => a.startTime.localeCompare(b.startTime))
  const lessons = periods.filter((p) => p.isAcademic)
  const staffTotal = staff.data?.total ?? 0
  const enrolled = figureValue(students) ?? 0
  const feeCount = fees.data?.length ?? 0
  const has: Record<SetupStep, boolean> = {
    details: true,
    year: !!first,
    classes: registers.length > 0,
    day: periods.length > 0,
    staff: staffTotal > 0,
    students: enrolled > 0,
    timetable: timetable.periods.length > 0,
    fees: feeCount > 0,
  }
  const view = newSchoolView({ today, firstDay, ranBefore, has })
  if (!view) return { state: 'ordinary' }
  const homeroomList = registers.map((s) => ({ name: (s.sectionName ?? '').replace(/^Grade (?=\d)/, '').replace(/^Kindergarten/, 'K'), grade: s.gradeLevel ?? '', teacherId: s.primaryTeacherId ?? '', teacher: s.primaryTeacherName ?? '' }))
  if (!('next' in view)) return { state: 'countdown', firstDay: firstDay!, firstBell: periods[0]?.startTime ?? null, students: enrolled, homerooms: homeroomList }

  const address = school.data.address
  const grades = [...new Set(registers.flatMap((s) => (s.gradeLevel ? [s.gradeLevel] : [])))]
  const homerooms = registers.filter((s) => s.primaryTeacherId).length
  const familyCount = figureValue(families)
  const lines: Partial<Record<SetupStep, [string, string]>> = {
    details: ['School details', [[address?.city, address?.state].filter(Boolean).join(', '), weekWords(config.data?.schoolDays ?? [])].filter(Boolean).join('. ')],
    year: ['School year', first ? [`${longDate(first.startDate)} to ${longDate(first.endDate)}`, terms.data?.length ? plural(terms.data.length, 'term') : ''].filter(Boolean).join('. ') : ''],
    classes: ['Grades and classes', [grades.length === 1 ? `Grade ${grades[0]}` : '', plural(registers.length, 'class', 'classes')].filter(Boolean).join('. ')],
    day: ['School day', periods.length ? `${clock(periods[0]!.startTime)} to ${clock(periods.at(-1)!.endTime)}. ${plural(lessons.length, 'period')}` : ''],
    staff: ['Staff', [plural(staffTotal, 'person', 'people'), homerooms ? plural(homerooms, 'homeroom teacher') : ''].filter(Boolean).join('. ')],
    students: ['Students', familyCount ? `${plural(enrolled, 'student')} from ${plural(familyCount, 'family', 'families')}` : plural(enrolled, 'student')],
    timetable: ['Timetable', `${plural(lessons.length, 'period')} a day`],
    fees: ['Fees', `${plural(feeCount, 'fee plan')}${first ? ` for ${first.name}` : ''}`],
  }
  return {
    state: 'setup',
    view,
    school: school.data.name.replace(/\s+School$/i, ''),
    classes: homeroomList,
    done: view.done.flatMap((step) => (lines[step] ? [{ step, title: lines[step]![0], line: lines[step]![1] }] : [])),
  }
}
