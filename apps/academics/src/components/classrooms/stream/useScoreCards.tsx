/** The score cards a class's stream carries for staff: one per assessment, from this classroom and its siblings. */

import { useContext } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { ABACContext } from '@edforge/abac'
import { readApiError } from '@edforge/api-client/errors'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolTime } from '@edforge/date-utils'
import { useOnlineStatus } from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useCourse } from '../../../hooks/useCourses'
import { gradeKeys, useGradingPolicies } from '../../../hooks/useGrades'
import { useSectionRoster } from '../../../hooks/useSections'
import { getSectionGrades } from '../../../services/academics.service'
import { getOwnStaffId } from '../../../services/staff.service'
import { staffKeys } from '../../../hooks/useStaff'
import { teachesHere } from '../../../lib/school/classrooms'
import { isPrePrimaryCourse, passMark } from '../../../lib/school/policy'
import { ScoreCard, type ScoreCardProps } from './ScoreCard'
import type { StreamExtra } from './useFamilyScoreCards'
import { scoreCards } from './scores'
import { useClassGroup } from './useClassGroup'
import { useScoreSharing } from './useScoreSharing'

/** A subject classroom of the class, beside the page's own. */
export interface SiblingClass {
  sectionId: string
  courseName: string
  teacherId: string
  teacherName?: string
  coTeacherIds: string[]
}

export function useStaffScoreCards(section: SectionResponseDto, schoolId: string, siblings: readonly SiblingClass[] = []): { extras: StreamExtra[]; failed: boolean; retry: () => void } {
  const { t, i18n } = useTranslation('portal')
  const online = useOnlineStatus()
  const userId = useContext(ABACContext)?.user?.id
  const classes: SiblingClass[] = [
    { sectionId: section.sectionId, courseName: section.courseName ?? '', teacherId: section.primaryTeacherId ?? '', teacherName: section.primaryTeacherName, coTeacherIds: section.coTeacherIds ?? [] },
    ...siblings,
  ]
  const gradebooks = useQueries({
    queries: classes.map((c) => ({
      queryKey: gradeKeys.sectionGrade(c.sectionId, { schoolId }),
      queryFn: () => getSectionGrades(c.sectionId, { schoolId }),
      enabled: !!schoolId,
      staleTime: 60 * 1000,
    })),
  })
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
  // The class as it is said to it: "8 B".
  const name = useClassGroup(section).shortName ?? section.sectionName ?? section.courseName ?? ''
  // A classroom the server refuses is not this reader's; any other miss is said.
  const lost = gradebooks.filter((g) => g.isError && readApiError(g.error).status !== 403)
  const retry = () => lost.forEach((g) => void g.refetch())

  if (!roster.data) return { extras: [], failed: lost.length > 0, retry }
  const policy = policies.data?.find((p) => p.isDefault) ?? policies.data?.[0]
  const percent = isPrePrimaryCourse(course.data?.gradeLevels) ? null : passMark(policy)

  const extras = classes.flatMap((c, i) =>
    scoreCards(gradebooks[i]?.data?.grades ?? [], roster.data.students ?? []).map((card) => ({
      key: `scores:${c.sectionId}:${card.assignmentId}`,
      at: card.at,
      node: (
        <SharedScoreCard
          key={`${c.sectionId}:${card.assignmentId}`}
          schoolId={schoolId}
          sectionId={c.sectionId}
          toasts={{ shared: t('classroom.scores.toastShared', { name }), stopped: t('classroom.scores.toastStopped') }}
          card={card}
          time={formatSchoolTime(card.at, { language: i18n.language })}
          author={c.teacherName || c.courseName}
          course={c.courseName}
          sectionName={name}
          teacherName={c.teacherName}
          passing={percent === null ? null : Math.round(percent * card.possible) / 100}
          own={!!staff.data && teachesHere(c, staff.data)}
          online={online}
        />
      ),
    })),
  )
  return { extras, failed: lost.length > 0, retry }
}

function SharedScoreCard({ schoolId, sectionId, toasts, ...card }: Omit<ScoreCardProps, 'share' | 'onShare'> & { schoolId: string; sectionId: string; toasts: { shared: string; stopped: string } }) {
  const sharing = useScoreSharing(schoolId, sectionId, toasts)
  const id = card.card.assignmentId
  return <ScoreCard {...card} sectionId={sectionId} share={sharing.ready ? sharing.stateOf(id) : undefined} onShare={(to) => sharing.set(id, to)} />
}
