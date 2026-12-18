import { useMemo } from 'react'
import type { SectionResponseDto, StudentProfileResponseDto } from '@aibrains/shared-types'
import { usePermission } from '@edforge/abac'
import { useAllSchoolSections } from '../../../hooks/useSections'
import { useAcademicsI18n } from '../../../lib/i18n'
import { homeClassroom } from '../../../lib/school/studentRecord'
import { classSections, registerSectionOf, sectionsPerGrade } from '../../../lib/school/students-list'
import { gradeName } from '../../school/curriculum/labels'

export interface RecordClass {
  /** "Grade 7 B", or the grade's name when it has one section. */
  name: string
  sectionId: string | null
  teacher: string | null
  room: string | null
  size: number | null
}

/** The student's own class this year: grade plus section, its teacher, room and size. */
export function useRecordClass(student: StudentProfileResponseDto, schoolId: string): RecordClass {
  const { t } = useAcademicsI18n()
  const scheduling = !!usePermission('view', 'scheduling', schoolId)
  const yearId = student.currentEnrollment?.academicYearId
  const { sections } = useAllSchoolSections(schoolId, scheduling ? yearId : undefined)
  return useMemo(() => {
    const grade = student.currentEnrollment?.gradeLevel || student.currentGradeLevel
    const home = homeClassroom(student.classrooms)
    const ids = (student.classrooms ?? []).map((c) => c.classroomId)
    const map = classSections(sections)
    const own = registerSectionOf(ids, grade, map)
    const raw: SectionResponseDto | undefined = own ? sections.find((s) => s.sectionId === own.sectionId) : undefined
    const several = own?.letter && (sectionsPerGrade(map.values()).get(grade) ?? 0) > 1
    return {
      name: several ? `${gradeName(grade, t)} ${own.letter}` : gradeName(grade, t),
      sectionId: own?.sectionId ?? home?.classroomId ?? null,
      teacher: raw?.primaryTeacherName ?? home?.teacherName ?? null,
      room: raw?.locationRoomNumber ?? null,
      size: raw?.currentEnrollment ?? null,
    }
  }, [student, sections, t])
}
