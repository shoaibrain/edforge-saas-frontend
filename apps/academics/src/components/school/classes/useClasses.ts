/**
 * The Classes list's rows: the year's grade sections from the one sections
 * read and the day's attendance overview (`usePhoneClasses`, the read the
 * Overview and Students share), named and grouped as the school says them.
 * The register classroom gives the room and the seats. Leaders also read the
 * grade mismatches, which make the To fix preset.
 */
import { useContext, useMemo } from 'react'
import { ABACContext, useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import { localDigits } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../../lib/i18n'
import { useGradingPeriods } from '../../../hooks/useSchool'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useSectionGradeMismatches } from '../../../hooks/useSectionRules'
import { useSectionsSummary } from '../../../hooks/useSections'
import { pickTerm, periodId, sortPeriods, type ProgressPeriod } from '../../../lib/progress'
import { usePhoneClasses, type PhoneClasses } from '../classrooms/usePhoneClasses'
import { useAttendanceDue } from '../../../hooks/useAttendanceDue'
import { classNames, earlyGrades, sortClasses, type ClassRow } from './classes-model'

type ClassesPersona = 'lead' | 'counselor' | 'teacher'

/** A student whose enrolled grade isn't the grade of the class they sit in (R-4, leaders only). */
export interface GradeMismatch {
  classId: string
  studentId: string
  name: string
  number?: string
  enrolledGrade: string
}

export interface Classes {
  data: PhoneClasses
  rows: ClassRow[]
  persona: ClassesPersona
  /** Leaders, before the school's first period has ended: a class not marked yet isn't called that. */
  early: boolean
  /** The principal or a tenant admin: the vice-principal reads the same list but adds no section. */
  adds: boolean
  termName: string | null
  mismatches: GradeMismatch[]
  /** Classes holding a classroom with no classwork this term (leaders only), each with those classrooms' subjects. */
  noWork: ReadonlyMap<string, readonly string[]>
  /** Those classrooms, counted over the year as Today counts them. */
  noWorkRooms: number
  noWorkPending: boolean
  noWorkFailed: boolean
  /** A number in the UI language's digits. */
  num: (n: number) => string
  digits: (s: string) => string
}

export function useClasses(): Classes {
  const { t, i18n, formatNumber } = useAcademicsI18n()
  const language = i18n.language
  const schoolId = useActiveSchoolId() || ''
  const lead = useIsSchoolLead(schoolId)
  const admin = useIsTenantAdmin()
  const user = useContext(ABACContext)?.user
  const roles = [...(user?.schoolRoles?.[schoolId] ?? []), user?.assignments?.[schoolId]]
  const persona: ClassesPersona = lead || admin ? 'lead' : roles.includes('Counselor') ? 'counselor' : 'teacher'
  const adds = admin || roles.includes('Principal')
  const data = usePhoneClasses({ ownClasses: persona === 'teacher' })

  const digits = useMemo(() => (s: string) => localDigits(s, language), [language])
  const num = useMemo(() => (n: number) => localDigits(formatNumber(n), language), [formatNumber, language])

  const periods = useGradingPeriods(data.schoolId, data.yearId, !!data.yearId && persona !== 'teacher')
  const termName = useMemo(() => {
    const list = sortPeriods((periods.data ?? []) as ProgressPeriod[])
    const id = pickTerm(list, data.today)
    // A school with no terms set up still gets the line under the title: its year.
    return list.find((p) => periodId(p) === id)?.name ?? (data.yearLabel || null)
  }, [periods.data, data.today, data.yearLabel])

  const waiting = persona === 'lead' && data.sections.some((s) => s.today === 'notTaken')
  const registers = useAttendanceDue(data.schoolId, waiting)
  const early = waiting && !registers.due

  const rows = useMemo(() => {
    const byId = new Map(data.rows.map((r) => [r.id, r]))
    const perGrade = new Map<string, number>()
    for (const s of data.sections) if (s.grade) perGrade.set(s.grade, (perGrade.get(s.grade) ?? 0) + 1)
    // A teacher's list holds only their own classrooms, so one section of a grade in it isn't the grade's only one.
    const whole = persona !== 'teacher'
    const earlyOnes = whole ? earlyGrades(perGrade) : new Set<string>()
    return sortClasses(
      data.sections.map((s) => {
        const open = byId.get(s.openId)
        const pre = earlyOnes.has(s.grade)
        const names = s.grade ? classNames(s.grade, s.letter, whole && (perGrade.get(s.grade) ?? 0) <= 1, pre, t, digits, language) : { code: s.title ?? '', name: s.title ?? '' }
        return {
          id: s.openId,
          grade: s.grade,
          letter: s.letter,
          pre,
          ...names,
          group: !s.grade ? 'other' : pre ? 'pre' : s.grade,
          teacherId: s.classTeacherId,
          teacherName: s.classTeacher,
          students: s.students,
          register: !!open?.register,
          capacity: open?.capacity ?? null,
          room: open?.room ?? null,
          today: early && s.today === 'notTaken' ? null : s.today,
          ...(data.dayKnown && s.today === null && { noneDue: true }),
          ...(s.present !== undefined && { present: s.present }),
          classroomIds: s.classroomIds,
        }
      }),
    )
  }, [data.rows, data.sections, data.dayKnown, early, persona, t, digits, language])

  const report = useSectionGradeMismatches(persona === 'lead' ? data.schoolId : '', data.yearId || undefined)
  const mismatches = useMemo<GradeMismatch[]>(() => {
    const classOf = new Map(rows.flatMap((r) => r.classroomIds.map((id) => [id, r.id] as const)))
    const seen = new Set<string>()
    const out: GradeMismatch[] = []
    for (const s of report.data?.sections ?? []) {
      const classId = classOf.get(s.sectionId)
      if (!classId) continue
      for (const st of s.students) {
        const key = `${classId}:${st.studentId}`
        if (seen.has(key) || !st.gradeLevel) continue
        seen.add(key)
        out.push({ classId, studentId: st.studentId, name: st.studentName ?? '', number: st.studentNumber, enrolledGrade: st.gradeLevel })
      }
    }
    return out
  }, [report.data, rows])

  // Today's "classrooms have no classwork this term" line opens this preset, so both count the same way:
  // each of the year's open classrooms the server says has none. An unknown one is not "none".
  const summary = useSectionsSummary({ schoolId: data.schoolId, academicYearId: data.yearId, include: 'classwork' }, persona === 'lead' && !!data.yearId)
  const { noWork, noWorkRooms } = useMemo(() => {
    const lacking = new Map((summary.data?.items ?? []).filter((i) => i.classwork?.hasAnyThisTerm === false).map((i) => [i.sectionId, i.courseName || i.sectionName || '']))
    const byClass = new Map<string, readonly string[]>()
    for (const r of rows) {
      const mine = r.classroomIds.filter((id) => lacking.has(id))
      if (mine.length > 0) byClass.set(r.id, [...new Set(mine.map((id) => lacking.get(id)!).filter(Boolean))].sort((a, b) => a.localeCompare(b)))
    }
    return { noWork: byClass, noWorkRooms: lacking.size }
  }, [summary.data, rows])

  return { data, rows, persona, early, adds, termName, mismatches, noWork, noWorkRooms, noWorkPending: summary.isLoading, noWorkFailed: summary.isError, num, digits }
}
