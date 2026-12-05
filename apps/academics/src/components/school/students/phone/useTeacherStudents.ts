/**
 * A teacher's Students on an upright phone (#756 §6.2, P5, board A6): one
 * section per class they teach, their class-teacher section first, from the
 * classes' rosters; "Absent today" from today's marks of the classes marked
 * today.
 *
 * Reads: the classes come from `usePhoneClasses` (the all-pages keys Classes
 * and the classroom pages use, and Today's attendance overview). Each roster
 * and each day's marks use the classroom page's own keys, so a class opened
 * before is not read again, and marks saved there refresh this list. Marks
 * are read only for the classes the overview says hold marks today.
 */
import { useMemo } from 'react'
import { useQueries, type UseQueryResult } from '@tanstack/react-query'
import { sectionKeys } from '../../../../hooks/useSections'
import { sectionAttendanceKeys } from '../../../../hooks/useSectionAttendance'
import { getSectionAttendanceByDate, getSectionRoster } from '../../../../services/academics.service'
import { studentSections, taughtStudents, type TaughtStudent } from '../../../../lib/teacher-classes'
import type { PhoneClasses, PhoneClassRow } from '../../classrooms/usePhoneClasses'

// Stable, so each set of reads is combined again only when one of them changes.
function combine<D>(results: Array<UseQueryResult<D, Error>>) {
  return {
    data: results.map((r) => r.data),
    loading: results.some((r) => r.isLoading),
    error: results.some((r) => r.isError),
    retry: () => {
      for (const r of results) if (r.isError) void r.refetch()
    },
  }
}

export interface TaughtSection {
  /** The classroom whose roster it lists. */
  id: string
  sectionKey: string
  classTeacher: boolean
  row: PhoneClassRow
  letter: string
  students: TaughtStudent[]
}

export interface TeacherStudents {
  sections: TaughtSection[]
  /** The person teaches no class this year (or is not on the staff list). */
  none: boolean
  /** Some class's marks for today are read, so "Absent today" can be said. */
  marksToday: boolean
  loading: boolean
  error: boolean
  retry: () => void
}

export function useTeacherStudents(data: PhoneClasses): TeacherStudents {
  const { schoolId, today, staffId } = data

  const taught = useMemo(() => {
    const sectionOf = new Map(data.sections.flatMap((s) => s.classroomIds.map((id) => [id, s] as const)))
    const rank = new Map(data.grades.map((g, i) => [g, i]))
    const place = (r: PhoneClassRow) => rank.get(r.grade) ?? Number.MAX_SAFE_INTEGER
    const mine = data.rows
      .filter((r) => r.mine)
      .map((row) => {
        const section = sectionOf.get(row.id)
        return { id: row.id, sectionKey: section?.key ?? row.id, classTeacher: !!staffId && section?.classTeacherId === staffId, row, letter: section?.letter ?? '' }
      })
      // By grade and section; within a section the register classroom first, so it is the one a class teacher's section lists.
      .sort(
        (a, b) =>
          place(a.row) - place(b.row) ||
          a.letter.localeCompare(b.letter) ||
          Number(b.row.register) - Number(a.row.register) ||
          a.row.title.localeCompare(b.row.title, undefined, { numeric: true }),
      )
    return studentSections(mine)
  }, [data.rows, data.sections, data.grades, staffId])

  const rosters = useQueries({
    queries: taught.map((c) => ({
      queryKey: sectionKeys.roster(c.id),
      queryFn: () => getSectionRoster(c.id, schoolId),
      enabled: !!schoolId,
      staleTime: 2 * 60 * 1000,
    })),
    combine,
  })
  const marked = useMemo(() => taught.filter((c) => (c.row.recorded ?? 0) > 0), [taught])
  const marks = useQueries({
    queries: marked.map((c) => ({
      queryKey: sectionAttendanceKeys.records(c.id, schoolId, today),
      queryFn: async () => (await getSectionAttendanceByDate(c.id, schoolId, today)).items,
      enabled: !!schoolId && !!today,
      staleTime: 30 * 1000,
    })),
    combine,
  })

  const sections = useMemo<TaughtSection[]>(() => {
    const marksOf = new Map(marked.map((c, i) => [c.id, marks.data[i]]))
    return taught.map((c, i) => ({ ...c, students: taughtStudents(c.id, rosters.data[i]?.students ?? [], marksOf.get(c.id)) }))
  }, [taught, marked, rosters.data, marks.data])

  const classesLoading = data.loading || data.staffLoading
  return {
    sections,
    none: !classesLoading && taught.length === 0,
    marksToday: marks.data.some((m) => m !== undefined),
    loading: classesLoading || rosters.loading,
    error: rosters.error,
    retry: rosters.retry,
  }
}
