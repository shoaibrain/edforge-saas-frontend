/**
 * The classroom on a phone held upright (P-5 `classroom`, S11-01).
 * "‹ Classrooms" and the title show from the first frame (SH-5); the title is
 * the classroom's name with grade and class teacher under it (L-16). The body
 * is the same band as the desktop Overview tab (ClassroomBand): today, the
 * class, four figures, then the first students by roll. The dock carries
 * back, "Take attendance" while it is still to take, and "Enter marks".
 * A phone on its side keeps the grouped screen in PhoneClassroom (§6.8).
 */
import type { ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useEnterMarks } from './useEnterMarks'
import { Check, PenLine } from 'lucide-react'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { usePermission, useResourcePermissions } from '@edforge/abac'
import { MobilePageFrame, cn } from '@edforge/ui'
import type { PhoneChromeAction } from '@edforge/config/phone-chrome'
import { useAcademicsI18n, usePhoneDigits } from '../../../lib/i18n'
import { classroomSubtitle, classroomTitle } from '../../../lib/classroom-title'
import { offersEnterMarks, offersTakeAttendance } from '../../../lib/classroom-glance'
import { useClassroomStaffWrite } from '../../../hooks/useClassroomStaffWrite'
import { gradeName } from '../../school/curriculum/labels'
import { ClosedClassroomBanner } from '../ClosedClassroomBanner'
import { useClassroomGlance } from './useClassroomGlance'
import { ClassroomBand } from './ClassroomBand'

/** A value still loading: a bar where the words will be. */
function Pending({ wide = false }: { wide?: boolean }) {
  return <span aria-hidden="true" data-pending="" className={cn('block h-4 animate-pulse rounded bg-[rgb(var(--background-tertiary))]', wide ? 'w-40' : 'w-16')} />
}

function useBackToClasses() {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  return { label: t('classrooms.pushed.back'), onPress: () => void navigate({ to: '/classrooms', search: { tab: undefined } as never }) }
}

/** Before the section is known (a link opened cold): the bar, a title placeholder and skeleton rows. */
export function PushedClassroomLoading() {
  const back = useBackToClasses()
  return (
    <MobilePageFrame chrome="pushed" title="" back={back} state="loading">
      {null}
    </MobilePageFrame>
  )
}

export interface PushedClassroomProps {
  section: SectionResponseDto
  schoolId: string
  closed: boolean
  canReopen: boolean
  /** The classroom's actions menu, for people who may edit it. */
  trailing?: ReactNode
}

export function PushedClassroom({ section, schoolId, closed, canReopen, trailing }: PushedClassroomProps) {
  const { t } = useAcademicsI18n()
  const digits = usePhoneDigits()
  const navigate = useNavigate()
  const back = useBackToClasses()
  const glance = useClassroomGlance(section, schoolId)
  const canTakeAttendance = usePermission('create', 'attendance')
  const gradePerms = useResourcePermissions('grades')
  const isOnStaff = useClassroomStaffWrite()
  const onStaff = isOnStaff({ teacherId: section.primaryTeacherId, coTeacherIds: section.coTeacherIds ?? [] })

  const enterMarks = useEnterMarks(section.sectionId, glance)
  const go = (search: Record<string, unknown>) => void navigate({ search: search as never })
  const subject = section.courseName?.trim() || section.courseCode || ''
  // One title rule (L-16, S3-20): the classroom's name, as on the desktop and every back link.
  const title = classroomTitle(section)
  const grade = glance.grade

  // The dock (§4.2): "Take attendance" only while it may be taken and is not; "Enter marks" beside it.
  const take: PhoneChromeAction | undefined = offersTakeAttendance({ canTake: canTakeAttendance, closed, taken: glance.taken })
    ? { label: t('classrooms.pushed.takeAttendance'), icon: Check, onPress: () => go({ tab: 'progress', mode: 'attendance' }) }
    : undefined
  const marks: PhoneChromeAction | undefined = offersEnterMarks({
    canEnter: gradePerms.create || onStaff,
    closed,
    termId: glance.term?.id ?? null,
    // Not offered until the term's marks are read: a finalized term takes no marks.
    allFinal: glance.marks ? glance.marks.allFinal : true,
    courseId: section.courseId,
    teacherId: section.primaryTeacherId,
  })
    ? { label: t('classrooms.pushed.enterMarks'), icon: PenLine, onPress: enterMarks }
    : undefined

  // Grade · class teacher, the same line as every width; pending until the course is read.
  const subtitle =
    grade === undefined ? (
      <Pending wide />
    ) : (
      classroomSubtitle({ grade: grade ? digits(gradeName(grade, t)) : null, subject, teacher: section.primaryTeacherName }, t('classrooms.pushed.noTeacher'))
    )

  return (
    <MobilePageFrame
      chrome="pushed"
      title={title}
      subtitle={subtitle}
      back={back}
      trailing={trailing}
      primaryAction={take ?? marks}
      secondaryAction={take ? marks : undefined}
    >
      {closed && <ClosedClassroomBanner section={section} schoolId={schoolId} canReopen={canReopen} />}
      <ClassroomBand section={section} schoolId={schoolId} glance={glance} go={go} canTake={canTakeAttendance && !closed} canMark={!!marks} />
    </MobilePageFrame>
  )
}
