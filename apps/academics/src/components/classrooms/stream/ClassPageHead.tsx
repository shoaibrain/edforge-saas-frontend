/**
 * The classroom page's head with the stream on: the class by name and who
 * takes it where. On a desktop the two daily jobs sit beside it; on a phone or
 * a tablet in the hand they are the dock's, and a leader's are under More.
 */

import { PenLine, Sheet, UserCheck } from 'lucide-react'
import { useNavigate } from '@tanstack/react-router'
import { useAcadFlag, useIsSchoolLead, useIsTenantAdmin, usePermission } from '@edforge/abac'
import { useDockPlace, type DockMoreItem } from '@edforge/config/dock-place'
import { useTranslation } from '@edforge/i18n'
import { Button, PageHead, PageSchoolLine, useIsPhone, useShellTaskBarShown } from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { scoresDue, useScoring } from '../../school/classes/useScoresDue'
import { useClassroomGlance } from '../classroom-page/useClassroomGlance'
import { useEnterMarks } from '../classroom-page/useEnterMarks'
import { useClassGroup } from './useClassGroup'
import { usePostKinds } from './usePostKinds'

/** Who takes the class, where, and how many: the line under its name. */
export function useClassLine(section: SectionResponseDto | undefined) {
  const { t } = useTranslation('portal')
  if (!section) return ''
  const teacher = section.primaryTeacherName
  const room = section.roomNumber || section.locationRoomNumber
  return [
    teacher && t(section.keepsDailyRegister ? 'classroom.homeroomBy' : 'classroom.takenBy', { name: teacher }),
    // A room kept as a number is named as one; a name ("Science lab") stands alone.
    room && (/^\d/.test(room) ? t('classroom.room', { room }) : room),
    t('classroom.students', { count: section.currentEnrollment }),
  ].filter(Boolean).join(' · ')
}

/** The head in the hand. On a phone the shell's header draws the name and the school. */
export function ClassHandheldHead({ name, about }: { name: string; about: string }) {
  const isPhone = useIsPhone()
  return (
    <header>
      {!isPhone && (
        <>
          <h1 className="large-title m-0 tracking-[-0.005em] md:touch:text-2xl md:touch:leading-7.5">{name}</h1>
          <PageSchoolLine className="[&>button]:mt-0.5" />
        </>
      )}
      <p className="m-0 max-md:-mt-2 md:mt-0.75 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))] md:text-sm md:leading-[1.45]">{about}</p>
    </header>
  )
}

export function ClassPageHead({ section, schoolId, closed, markable, refused = false, state, more = [], onTakeAttendance, onPost }: {
  section: SectionResponseDto
  schoolId: string
  closed: boolean
  markable: boolean
  /** The server keeps this class's students from this reader, so the head reads nothing about them. */
  refused?: boolean
  /** "Closed" or "Inactive", said in place of the line about the class. */
  state?: string
  /** The classroom's actions for the dock's More. */
  more?: readonly DockMoreItem[]
  /** Left out when the person can't take attendance here. */
  onTakeAttendance?: () => void
  onPost: () => void
}) {
  const { t } = useTranslation('portal')
  const { name, ids } = useClassGroup(section)
  const handheld = useShellTaskBarShown()
  const isPhone = useIsPhone()
  const navigate = useNavigate()
  const lead = useIsSchoolLead(schoolId)
  const admin = useIsTenantAdmin()
  const leader = lead || admin
  // No school, no read: a refused roster read again on every mount would flip the page back and forth.
  const glance = useClassroomGlance(section, refused ? '' : schoolId)
  const enterMarks = useEnterMarks(section.sectionId, glance)
  const canPost = usePostKinds(section).length > 0 && !closed
  const line = useClassLine(section)
  const about = state ?? line

  // An exam being scored with marks still to enter: Enter scores opens that sheet.
  const canScore = usePermission('edit', 'exam-scores')
  const sheetsOn = useAcadFlag('acadScoreSheets') && canScore && !refused && !closed
  const due = scoresDue(useScoring(schoolId, section.academicYearId, sheetsOn), [section.sectionId, ...ids])
  const openDue = due && (() => void navigate({ to: '/classrooms/$sectionId/marks', params: { sectionId: due.sectionId }, search: { exam: due.examId } }))

  const attendance = onTakeAttendance && { label: t('classroom.takeAttendance'), icon: UserCheck, onPress: onTakeAttendance }
  const scores = (markable || openDue) && { label: t('classroom.enterScores'), icon: Sheet, onPress: openDue || enterMarks }
  const post = canPost && { label: t('classroom.newPost'), icon: PenLine, onPress: onPost }

  useDockPlace(
    handheld
      ? {
          shape: 'record',
          kind: 'Section (class)',
          // A teacher's jobs are in the dock (a tablet posts from the stream), and scores that are due take it over; a leader's are under More.
          state: !leader && openDue ? 'scores-due' : undefined,
          jobs: leader
            ? {}
            : openDue
              ? { 'Enter scores': { label: t('classroom.enterScores'), icon: Sheet, onPress: openDue, style: 'filled' as const } }
              : {
                ...(attendance && { 'Take attendance': { ...attendance, style: 'quiet' as const } }),
                ...(isPhone && post && { 'New post': { ...post, style: 'filled' as const } }),
              },
          more: leader ? [...[post, attendance, scores].flatMap((a) => (a ? [a] : [])), ...more] : [],
          back: { label: t('classroom.classes'), onPress: () => void navigate({ to: '/classrooms', search: { tab: undefined } as never }) },
        }
      : null,
  )

  if (handheld) {
    return (
      <ClassHandheldHead name={name} about={about} />
    )
  }
  return (
    <PageHead
      title={name}
      sub={about}
      actions={
        <>
          {[attendance, scores].map(
            (a) =>
              a && (
                <Button key={a.label} variant="plain" onClick={a.onPress}>
                  <a.icon aria-hidden="true" />
                  {a.label}
                </Button>
              ),
          )}
        </>
      }
      className="[&>div]:mt-0 [&>div]:mb-0 [&_h1]:tracking-[-0.005em]"
    />
  )
}
