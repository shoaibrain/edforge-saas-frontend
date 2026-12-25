/**
 * The classroom page's head with the stream on: the class by name, who takes
 * it and where, and the two daily jobs as plain actions.
 */

import { Check, PenLine } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { BandAction, PageHero, useIsPhone } from '@edforge/ui'
import type { ReactNode } from 'react'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { EnterMarksAction } from '../classroom-page/EnterMarksAction'
import { useClassGroup } from './useClassGroup'
import { usePostKinds } from './usePostKinds'

export function ClassPageHead({ section, schoolId, closed, markable, state, menu, onTakeAttendance, onPost }: {
  section: SectionResponseDto
  schoolId: string
  closed: boolean
  markable: boolean
  /** "Closed" or "Inactive", said in place of the line about the class. */
  state?: string
  menu?: ReactNode
  /** Left out when the person can't take attendance here. */
  onTakeAttendance?: () => void
  onPost: () => void
}) {
  const { t } = useTranslation('portal')
  const { name } = useClassGroup(section)
  const isPhone = useIsPhone()
  const canPost = usePostKinds(section).length > 0 && !closed
  const teacher = section.primaryTeacherName
  const room = section.roomNumber || section.locationRoomNumber
  const about = [
    teacher && t(section.keepsDailyRegister ? 'classroom.homeroomTeacher' : 'classroom.takenBy', { name: teacher }),
    room && t('classroom.room', { room }),
    t('classroom.students', { count: section.currentEnrollment }),
  ].filter(Boolean).join(' · ')

  return (
    <PageHero
      variant="page"
      title={name}
      description={state ?? about}
      primary={isPhone && canPost ? { label: t('classroom.newPost'), icon: <PenLine className="h-4 w-4" />, onClick: onPost } : undefined}
      secondary={
        <>
          {onTakeAttendance && (
            <BandAction tone="neutral" icon={<Check className="h-4 w-4" />} onClick={onTakeAttendance}>
              {t('classroom.takeAttendance')}
            </BandAction>
          )}
          {markable && <EnterMarksAction section={section} schoolId={schoolId} label={t('classroom.enterScores')} />}
        </>
      }
      menu={menu}
      className="pb-0 md:pb-0"
    />
  )
}
