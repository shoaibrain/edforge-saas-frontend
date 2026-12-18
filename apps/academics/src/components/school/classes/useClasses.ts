/**
 * The Classes list's rows (AC-07): the year's grade sections from the one
 * sections read and the day's attendance overview (`usePhoneClasses`, the
 * read the Overview and Students share), named and grouped as the school
 * says them. The register classroom gives the room and the seats.
 */
import { useContext, useMemo } from 'react'
import { ABACContext, useIsSchoolLead } from '@edforge/abac'
import { localDigits } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../../lib/i18n'
import { useGradingPeriods } from '../../../hooks/useSchool'
import { pickTerm, periodId, sortPeriods, type ProgressPeriod } from '../../../lib/progress'
import { useActiveSchoolId } from '../../../stores/app.store'
import { usePhoneClasses, type PhoneClasses } from '../classrooms/usePhoneClasses'
import { classNames, isPrePrimaryGrade, sortClasses, type ClassRow } from './classes-model'

export type ClassesPersona = 'lead' | 'counselor' | 'teacher'

export interface Classes {
  data: PhoneClasses
  rows: ClassRow[]
  persona: ClassesPersona
  termName: string | null
  /** A number in the UI language's digits. */
  num: (n: number) => string
  digits: (s: string) => string
}

export function useClasses(): Classes {
  const { t, i18n, formatNumber } = useAcademicsI18n()
  const language = i18n.language
  const schoolId = useActiveSchoolId() || ''
  const lead = useIsSchoolLead(schoolId)
  const user = useContext(ABACContext)?.user
  const roles = [...(user?.schoolRoles?.[schoolId] ?? []), user?.assignments?.[schoolId]]
  const persona: ClassesPersona = lead ? 'lead' : roles.includes('Counselor') ? 'counselor' : 'teacher'
  // Only a teacher's cards need their staff link; the table never reads it.
  const data = usePhoneClasses({ ownStaff: persona === 'teacher' })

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
    return sortClasses(
      data.sections.map((s) => {
        const open = byId.get(s.openId)
        const pre = !!s.grade && isPrePrimaryGrade(s.grade)
        const names = s.grade ? classNames(s.grade, s.letter, (perGrade.get(s.grade) ?? 0) <= 1, t, digits, language) : { code: s.title ?? '', name: s.title ?? '' }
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

  return { data, rows, persona, termName, num, digits }
}
