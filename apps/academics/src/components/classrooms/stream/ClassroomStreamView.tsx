/**
 * The classroom page's stream view for staff: the stream, the composer for
 * whoever may post, and beside it the students and the teachers.
 */

import { useNavigate } from '@tanstack/react-router'
import { useContext } from 'react'
import { Bell, BookOpen } from 'lucide-react'
import { ABACContext } from '@edforge/abac'
import { useTranslation } from '@edforge/i18n'
import { ErrorState, StreamComposer, useIsPhone, useOnlineStatus } from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { ClassComingUp } from './ClassComingUp'
import { clock, useNowMinutes } from './ClassSchedule'
import { useClassTimetable } from './useClassTimetable'
import { ClassStream } from './ClassStream'
import { ClassStudents } from './ClassStudents'
import { ClassTeachers } from './ClassTeachers'
import { FirstDay } from './FirstDay'
import { usePostKinds } from './usePostKinds'
import { useStaffScoreCards } from './useScoreCards'
import { useClassGroup } from './useClassGroup'
import { useTodayRegister } from './useTodayRegister'

const JOB_ICON = { homework: BookOpen, notice: Bell }

export function ClassroomStreamView({ section, schoolId, closed }: { section: SectionResponseDto; schoolId: string; closed: boolean }) {
  const { t, i18n } = useTranslation('portal')
  const navigate = useNavigate()
  const user = useContext(ABACContext)?.user
  const isPhone = useIsPhone()
  const online = useOnlineStatus()
  const kinds = usePostKinds(section)
  const open = (tab: 'people') => navigate({ search: { tab } as never })
  const compose = (post?: string) => navigate({ search: { mode: 'post', ...(post && { post }) } as never })
  const jobs = kinds.map((kind) => ({ kind, label: t(`classroom.jobs.${kind}`), icon: JOB_ICON[kind] }))
  const group = useClassGroup(section)
  const others = group.rows.filter((r) => r.id !== section.sectionId)
  const scores = useStaffScoreCards(
    section,
    schoolId,
    others.map((r) => ({ sectionId: r.id, courseName: r.subject, teacherId: r.teacherId, teacherName: r.teacher, coTeacherIds: r.coTeacherIds ?? [] })),
  )
  const day = useClassTimetable(section, schoolId)
  const { shortName } = group
  const courses = new Map(group.rows.map((r) => [r.id, r.subject]))
  const register = useTodayRegister(section, schoolId)
  const minutes = useNowMinutes(day.timeZone)

  return (
    <div className="grid items-start gap-7 md:grid-cols-[minmax(0,1fr)_288px] lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-10">
      <ClassStudents compact section={section} schoolId={schoolId} onOpen={() => open('people')} />
      <div className="min-w-0">
      {group.classes.error && <ErrorState size="inline" onRetry={group.classes.retry} />}
      {scores.failed && <ErrorState size="inline" onRetry={scores.retry} />}
      <ClassStream
        schoolId={schoolId}
        sectionId={section.sectionId}
        siblings={group.ids}
        courses={courses}
        feedReady={!group.classes.loading}
        extras={[...register, ...scores.extras]}
        comingUp={<ClassComingUp section={section} schoolId={schoolId} />}
        now={day.periods.length > 0 ? clock(minutes, i18n.language) : undefined}
        failedTitle={t('classroom.failedNamed', { name: group.name })}
        firstDay={<FirstDay section={section} schoolId={schoolId} />}
        firstNote={t('classroom.firstStaff', { name: shortName ?? group.name })}
        teacher={{ courseName: section.courseName || courses.get(section.sectionId) || '' }}
        composer={
          // A phone posts from the dock, so the stream starts at what is coming.
          !isPhone && !closed && kinds.length > 0 ? (
            <StreamComposer author={{ name: user?.name ?? '' }} prompt={t('classroom.tell', { name: shortName ?? section.sectionName ?? section.courseName })} onCompose={compose} jobs={jobs} disabled={!online} />
          ) : undefined
        }
      />
      </div>
      {/* A phone has the class card above the stream and no rail; its teachers are in the week sheet. */}
      {!isPhone && (
        <aside className="flex flex-col gap-7 md:sticky md:top-19" aria-label={t('classroom.about')}>
          <ClassStudents section={section} schoolId={schoolId} onOpen={() => open('people')} />
          <ClassTeachers section={section} />
        </aside>
      )}
    </div>
  )
}
