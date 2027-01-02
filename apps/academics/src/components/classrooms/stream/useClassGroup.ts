/**
 * The class a classroom belongs to: the classrooms Classes groups with it
 * (same grade and section), and the name the class goes by.
 */

import type { SectionResponseDto } from '@aibrains/shared-types'
import { useAllSchoolCourses } from '../../../hooks/useCourses'
import { usePhoneClasses } from '../../school/classrooms/usePhoneClasses'
import { gradeName } from '../../school/curriculum/labels'
import { classroomTitle } from '../../../lib/classroom-title'
import { useAcademicsI18n } from '../../../lib/i18n'

export function useClassGroup(section: SectionResponseDto) {
  const { t } = useAcademicsI18n()
  const classes = usePhoneClasses({ ownClasses: false })
  // Each classroom's subject is named here, whether or not its grade needed the courses read.
  useAllSchoolCourses(classes.schoolId, {}, true)
  const group = classes.sections.find((s) => s.classroomIds.includes(section.sectionId))
  const ids = group?.classroomIds ?? [section.sectionId]
  const letter = group?.letter ?? ''
  return {
    classes,
    ids,
    rows: classes.rows.filter((r) => ids.includes(r.id)),
    grade: group?.grade || undefined,
    name: group?.grade ? `${gradeName(group.grade, t)} ${letter}`.trim() : classroomTitle(section),
    /** "8 B", as it is said to the class; the full name where the grade is a word. */
    shortName: /^\d+$/.test(group?.grade ?? '') && letter ? `${group!.grade} ${letter}` : undefined,
  }
}
