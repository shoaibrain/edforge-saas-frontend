/**
 * A section of the student record as a focused screen on a phone (#717 plan
 * §4 B3): the desktop tab's own component under a back to the student, or
 * the student's classes as rows.
 */
import type { ReactNode } from 'react'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { EmptyState, GroupedList, ListRow, MobilePageFrame } from '@edforge/ui'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { usePush } from '../../../school/students/phone/push'

export type PhoneSection = 'classes' | 'profile' | 'enrollment' | 'family' | 'documents' | 'demographics'

export function PhoneStudentSection({ student, section, fromFamily, children }: { student: StudentProfileResponseDto; section: PhoneSection; fromFamily?: string; children?: ReactNode }) {
  const { t } = useAcademicsI18n()
  const push = usePush()
  const k = (key: string, o?: Record<string, unknown>) => t(`studentsModule.phone.student.${key}`, o)
  const classrooms = student.classrooms ?? []
  return (
    <MobilePageFrame
      title={k(`section.${section}`)}
      subtitle={student.fullName}
      chrome="pushed"
      hideTabBar
      back={{ label: student.fullName, ...push({ to: '/students/$studentId', params: { studentId: student.studentId }, search: fromFamily ? { family: fromFamily } : {} }) }}
    >
      {section === 'classes' ? (
        classrooms.length === 0 ? (
          <EmptyState size="card" title={k('noClasses')} />
        ) : (
          <GroupedList aria-label={k('section.classes')}>
            {classrooms.map((c) => (
              <ListRow key={c.classroomId} title={c.name} subtitle={[c.subject, c.teacherName].filter(Boolean).join(' · ') || undefined} />
            ))}
          </GroupedList>
        )
      ) : (
        children
      )}
    </MobilePageFrame>
  )
}
