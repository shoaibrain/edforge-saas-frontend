/** The score cards a classroom stream carries for staff: one per assessment. */

import { useContext } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ABACContext } from '@edforge/abac'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolTime } from '@edforge/date-utils'
import { useOnlineStatus } from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useCourse } from '../../../hooks/useCourses'
import { useGradingPolicies, useSectionGrades } from '../../../hooks/useGrades'
import { useSectionRoster } from '../../../hooks/useSections'
import { getOwnStaffId } from '../../../services/staff.service'
import { staffKeys } from '../../../hooks/useStaff'
import { teachesHere } from '../../../lib/school/classrooms'
import { isPrePrimaryCourse, passMark } from '../../../lib/school/policy'
import { ScoreCard } from './ScoreCard'
import type { StreamExtra } from './useFamilyScoreCards'
import { scoreCards } from './scores'
import { useScoreSharing } from './useScoreSharing'

export function useStaffScoreCards(section: SectionResponseDto, schoolId: string): StreamExtra[] {
  const { t, i18n } = useTranslation('portal')
  const online = useOnlineStatus()
  const userId = useContext(ABACContext)?.user?.id
  const gradebook = useSectionGrades(section.sectionId, { schoolId }, !!schoolId)
  const roster = useSectionRoster({ sectionId: section.sectionId, schoolId, enabled: !!schoolId })
  const course = useCourse({ courseId: section.courseId ?? '', schoolId, enabled: !!section.courseId })
  const policies = useGradingPolicies(schoolId)
  const staff = useQuery({
    queryKey: staffKeys.own(userId ?? ''),
    queryFn: () => getOwnStaffId(userId!),
    enabled: !!userId,
    staleTime: Infinity,
    retry: false,
  })
  const name = section.sectionName ?? section.courseName ?? ''
  const sharing = useScoreSharing(schoolId, section.sectionId, {
    shared: t('classroom.scores.toastShared', { name }),
    stopped: t('classroom.scores.toastStopped'),
  })

  if (!roster.data || !gradebook.data) return []
  const own = !!staff.data && teachesHere({ teacherId: section.primaryTeacherId, coTeacherIds: section.coTeacherIds ?? [] }, staff.data)
  const policy = policies.data?.find((p) => p.isDefault) ?? policies.data?.[0]
  const percent = isPrePrimaryCourse(course.data?.gradeLevels) ? null : passMark(policy)

  return scoreCards(gradebook.data.grades ?? [], roster.data.students ?? []).map((card) => ({
    key: `scores:${card.assignmentId}`,
    at: card.at,
    node: (
      <ScoreCard
        key={card.assignmentId}
        card={card}
        time={formatSchoolTime(card.at, { language: i18n.language })}
        author={section.primaryTeacherName || section.courseName || ''}
        course={section.courseName ?? ''}
        sectionName={name}
        teacherName={section.primaryTeacherName}
        passing={percent === null ? null : Math.round(percent * card.possible) / 100}
        share={sharing.ready ? sharing.stateOf(card.assignmentId) : undefined}
        own={own}
        online={online}
        onShare={(to) => sharing.set(card.assignmentId, to)}
      />
    ),
  }))
}
