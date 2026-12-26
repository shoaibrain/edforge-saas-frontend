/** A family's score cards on the classroom stream: their own child's shared scores, and nothing about the others. */

import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiGet, type RoleContext } from '@edforge/api-client'
import { useFeature } from '@edforge/api-client/features'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolTime } from '@edforge/date-utils'
import { StreamCard, StreamEvent, StreamFooter } from '@edforge/ui'

/** One entry the stream places among its posts by time. */
export interface StreamExtra {
  key: string
  at: string
  node: ReactNode
}

interface SharedScore {
  sectionId: string
  assignmentId: string
  sharedAt: string
  name: string
  earnedPoints?: number
  possiblePoints: number
  isMissing?: boolean
  isExcused?: boolean
}

export interface ScoreReader {
  studentId: string
  academicYearId?: string
  /** The child's name when a parent reads; absent for the student themselves. */
  childName?: string
}

export function useFamilyScoreCards(schoolId: string, sectionId: string, teacher: { teacherName?: string; courseName: string }, role?: RoleContext, reader?: ScoreReader): StreamExtra[] {
  const { t, i18n } = useTranslation('portal')
  const on = useFeature('acadScoreSharing')
  const scores = useQuery({
    queryKey: ['shared-scores', schoolId, reader?.studentId, reader?.academicYearId, role],
    queryFn: () =>
      apiGet<{ items: SharedScore[] }>(
        '/academics/grades/shared-scores',
        { schoolId, studentId: reader!.studentId, academicYearId: reader!.academicYearId },
        role && { meta: { roleContext: role } },
      ),
    enabled: on && !!schoolId && !!reader?.studentId && !!reader.academicYearId,
    retry: false,
  })

  return (scores.data?.items ?? [])
    .filter((s) => s.sectionId === sectionId && s.earnedPoints !== undefined && !s.isMissing && !s.isExcused)
    .map((s) => {
      const time = formatSchoolTime(s.sharedAt, { language: i18n.language })
      const values = { name: reader!.childName, score: s.earnedPoints, possible: s.possiblePoints, title: s.name }
      return {
        key: `scores:${s.assignmentId}`,
        at: s.sharedAt,
        node: (
          <StreamEvent key={s.assignmentId} timeLabel={time}>
            <StreamCard
              author={{ name: teacher.teacherName || teacher.courseName, role: t('classroom.scores.role', { course: teacher.courseName, name: s.name }) }}
              timeLabel={time}
              footer={<StreamFooter>{reader!.childName ? t('classroom.scores.onlyParent', { name: reader!.childName }) : t('classroom.scores.onlyStudent')}</StreamFooter>}
            >
              <p className="m-0 mt-3">{reader!.childName ? t('classroom.scores.child', values) : t('classroom.scores.you', values)}</p>
            </StreamCard>
          </StreamEvent>
        ),
      }
    })
}
