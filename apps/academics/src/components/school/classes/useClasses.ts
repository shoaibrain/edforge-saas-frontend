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
  /** The principal or a tenant admin: the vice-principal reads the same list but adds no section. */
  adds: boolean
  termName: string | null
  mismatches: GradeMismatch[]
  /** Classes where no classroom has had any classwork this term (leaders only). */
  noWork: ReadonlySet<string>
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

  const rows = useMemo(() => {
    const byId = new Map(data.rows.map((r) => [r.id, r]))
    const perGrade = new Map<string, number>()
    for (const s of data.sections) if (s.grade) perGrade.set(s.grade, (perGrade.get(s.grade) ?? 0) + 1)
    const early = earlyGrades(perGrade)
    return sortClasses(
      data.sections.map((s) => {
        const open = byId.get(s.openId)
        const pre = early.has(s.grade)
        const names = s.grade ? classNames(s.grade, s.letter, (perGrade.get(s.grade) ?? 0) <= 1, pre, t, digits, language) : { code: s.title ?? '', name: s.title ?? '' }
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
          capacity: open?.capacity ?? null,
          room: open?.room ?? null,
          today: s.today,
          ...(s.present !== undefined && { present: s.present }),
          classroomIds: s.classroomIds,
        }
      }),
    )
  }, [data.rows, data.sections, t, digits, language])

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

  // A class counts only when the server says so for each of its classrooms: an unknown one is not "none".
  const summary = useSectionsSummary({ schoolId: data.schoolId, academicYearId: data.yearId, include: 'classwork' }, persona === 'lead' && !!data.yearId)
  const noWork = useMemo(() => {
    const has = new Map((summary.data?.items ?? []).map((i) => [i.sectionId, i.classwork?.hasAnyThisTerm]))
    return new Set(rows.filter((r) => r.classroomIds.length > 0 && r.classroomIds.every((id) => has.get(id) === false)).map((r) => r.id))
  }, [summary.data, rows])

  return { data, rows, persona, adds, termName, mismatches, noWork, num, digits }
}
